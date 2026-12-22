//! Background removal: finds the flat backdrop of an opaque image and clears it before a trace.
//!
//! The result is an alpha-cut image, every pixel either clear or opaque, which is what the rest
//! of the raster work and the tracer already handle. Three things keep it accurate:
//!
//! - only backdrop connected to the image border is cleared, unless enclosed areas are asked for;
//! - the tolerance is measured from the image, so a clean file gets a tight match and a
//!   compressed one a looser match;
//! - the anti-aliased rim between a shape and the backdrop is unblended: each rim pixel is split
//!   into its backdrop share and its shape share, the half-way point decides whether it stays,
//!   and a pixel that stays takes the shape's own colour.

use std::collections::VecDeque;

use image::RgbaImage;

/// The largest tolerance a caller may ask for.
pub const MAX_TOLERANCE: u8 = 64;

/// The measured tolerance never goes below this, so rounding never leaves backdrop behind.
const MIN_MEASURED_TOLERANCE: u8 = 4;
/// The measured tolerance never goes above this, however noisy the image.
const MAX_MEASURED_TOLERANCE: u8 = 40;
/// Added on top of the measured spread of the backdrop.
const TOLERANCE_MARGIN: u8 = 2;

/// Border pixels this close to the most common border colour count as the same backdrop.
const BORDER_MATCH: u8 = 16;
/// The backdrop must cover at least this share of the border, in percent.
const BORDER_SHARE_PERCENT: usize = 60;

/// Pixels up to this many steps from the cleared area are examined as rim.
const RIM_DEPTH: u8 = 3;
/// How far into a shape the search for its own colour goes.
const WALK_STEPS: u8 = 4;
/// Two neighbouring pixels this close in colour are the same flat area of a shape.
const PLATEAU: u8 = 8;
/// The furthest a rim pixel may sit from the line between the backdrop colour and the shape's
/// colour, as a squared distance, and still be a blend of the two.
const OFF_LINE: i64 = 3 * 32 * 32;

const CLEAR: [u8; 4] = [0, 0, 0, 0];

/// The depth of a pixel that [`depths`] did not reach.
const FAR: u8 = u8::MAX;

type Rgb = [u8; 3];

/// What removing the background of an image produced.
pub struct Removed {
    /// The image with its backdrop cleared: alpha-cut, the same size as the input.
    pub image: RgbaImage,
    /// The backdrop colour that was found.
    pub color: Rgb,
    /// The tolerance that was used: the one asked for, or the measured one.
    pub tolerance: u8,
}

/// Clears the flat backdrop of a fully opaque `image`.
///
/// `enclosed` also clears backdrop-coloured areas the shapes surround. `tolerance` is the largest
/// difference in any colour channel that still counts as backdrop; `None` measures it from the
/// image, between 4 and 40. Returns `None` when the border has no dominant colour, so there is no flat backdrop.
pub fn remove(image: &RgbaImage, enclosed: bool, tolerance: Option<u8>) -> Option<Removed> {
    let color = backdrop_color(image)?;
    // A chosen tolerance is exact. A measured one also takes in the fainter noise that
    // compression leaves right beside the shapes, up to twice its value.
    let (tolerance, haze) = match tolerance {
        Some(asked) => (asked.min(MAX_TOLERANCE), asked.min(MAX_TOLERANCE)),
        None => {
            let measured = measured_tolerance(image, color);
            (measured, measured.saturating_mul(2))
        }
    };
    let cleared = cleared_mask(image, color, tolerance, enclosed);
    let image = unblend_rim(image, &cleared, color, haze);
    Some(Removed { image, color, tolerance })
}

fn rgb(pixel: &[u8]) -> Rgb {
    [pixel[0], pixel[1], pixel[2]]
}

/// The largest difference between two colours in any one channel.
fn distance(a: Rgb, b: Rgb) -> u8 {
    a.iter().zip(b).map(|(a, b)| a.abs_diff(b)).max().unwrap_or(0)
}

/// The colour of every pixel on the one-pixel frame around the image.
fn border_colors(image: &RgbaImage) -> Vec<Rgb> {
    let (width, height) = image.dimensions();
    let mut colors = Vec::with_capacity(2 * (width as usize + height as usize));
    for x in 0..width {
        colors.push(rgb(&image.get_pixel(x, 0).0));
        if height > 1 {
            colors.push(rgb(&image.get_pixel(x, height - 1).0));
        }
    }
    for y in 1..height.saturating_sub(1) {
        colors.push(rgb(&image.get_pixel(0, y).0));
        if width > 1 {
            colors.push(rgb(&image.get_pixel(width - 1, y).0));
        }
    }
    colors
}

/// The colour that dominates the border of the image, or `None` when no colour does.
///
/// The most common coarse colour on the border is the starting guess. Every border pixel near it
/// is a member of the backdrop, the backdrop colour is the median of the members channel by
/// channel, and the members must make up most of the border.
fn backdrop_color(image: &RgbaImage) -> Option<Rgb> {
    let border = border_colors(image);
    if border.is_empty() {
        return None;
    }
    let bucket = |color: &Rgb| {
        (usize::from(color[0] >> 4) << 8) | (usize::from(color[1] >> 4) << 4) | usize::from(color[2] >> 4)
    };
    let mut counts = vec![0u32; 1 << 12];
    for color in &border {
        counts[bucket(color)] += 1;
    }
    let (top, _) = counts.iter().enumerate().max_by_key(|(_, count)| **count)?;
    let median = |colors: &[Rgb]| -> Rgb {
        std::array::from_fn(|channel| {
            let mut values: Vec<u8> = colors.iter().map(|color| color[channel]).collect();
            values.sort_unstable();
            values[values.len() / 2]
        })
    };
    let in_top: Vec<Rgb> = border.iter().filter(|color| bucket(color) == top).copied().collect();
    let guess = median(&in_top);
    let members: Vec<Rgb> =
        border.iter().filter(|color| distance(**color, guess) <= BORDER_MATCH).copied().collect();
    (members.len() * 100 >= border.len() * BORDER_SHARE_PERCENT).then(|| median(&members))
}

/// The tolerance that takes in the backdrop and its compression noise and nothing more.
///
/// Counted by their distance from the backdrop colour, the backdrop's own pixels are a crowd that
/// starts at zero and thins out, while the rim of the shapes is only a few pixels at any one
/// distance. The crowd ends at the first distance that few pixels have; a clean image has no
/// crowd beyond zero. The border alone cannot tell: compression noise sits beside the shapes,
/// not along the edge of the image.
fn measured_tolerance(image: &RgbaImage, color: Rgb) -> u8 {
    let mut counts = [0usize; 256];
    for pixel in image.pixels() {
        counts[usize::from(distance(rgb(&pixel.0), color))] += 1;
    }
    let pixels = (image.width() as usize) * (image.height() as usize);
    let crowd = (pixels.isqrt() / 32).max(4);
    let spread = (1..=usize::from(MAX_MEASURED_TOLERANCE))
        .take_while(|distance| counts[*distance] >= crowd)
        .last()
        .unwrap_or(0) as u8;
    (spread + TOLERANCE_MARGIN).clamp(MIN_MEASURED_TOLERANCE, MAX_MEASURED_TOLERANCE)
}

/// Marks the pixels to clear, row by row: backdrop-coloured pixels reachable from the border
/// through their four neighbours, or every backdrop-coloured pixel when `enclosed` is set.
fn cleared_mask(image: &RgbaImage, color: Rgb, tolerance: u8, enclosed: bool) -> Vec<bool> {
    let (width, height) = (image.width() as usize, image.height() as usize);
    let raw = image.as_raw();
    let matches = |index: usize| distance(rgb(&raw[index * 4..]), color) <= tolerance;
    if enclosed {
        return (0..width * height).map(matches).collect();
    }
    let mut cleared = vec![false; width * height];
    let mut queue = VecDeque::new();
    let visit = |index: usize, cleared: &mut Vec<bool>, queue: &mut VecDeque<usize>| {
        if !cleared[index] && matches(index) {
            cleared[index] = true;
            queue.push_back(index);
        }
    };
    for x in 0..width {
        visit(x, &mut cleared, &mut queue);
        visit((height - 1) * width + x, &mut cleared, &mut queue);
    }
    for y in 0..height {
        visit(y * width, &mut cleared, &mut queue);
        visit(y * width + width - 1, &mut cleared, &mut queue);
    }
    while let Some(index) = queue.pop_front() {
        let (x, y) = (index % width, index / width);
        if x > 0 {
            visit(index - 1, &mut cleared, &mut queue);
        }
        if x + 1 < width {
            visit(index + 1, &mut cleared, &mut queue);
        }
        if y > 0 {
            visit(index - width, &mut cleared, &mut queue);
        }
        if y + 1 < height {
            visit(index + width, &mut cleared, &mut queue);
        }
    }
    cleared
}

/// The indexes of the up to eight pixels around `index`.
fn neighbours(index: usize, width: usize, height: usize) -> impl Iterator<Item = usize> {
    let (x, y) = ((index % width) as isize, (index / width) as isize);
    (-1isize..=1)
        .flat_map(move |dy| (-1isize..=1).map(move |dx| (x + dx, y + dy)))
        .filter(move |&(nx, ny)| {
            (nx, ny) != (x, y) && nx >= 0 && ny >= 0 && (nx as usize) < width && (ny as usize) < height
        })
        .map(move |(nx, ny)| ny as usize * width + nx as usize)
}

/// Steps from the nearest marked pixel to every other pixel, through the eight neighbours, as
/// far as `limit`: 0 is marked, and [`FAR`] is anything further than `limit` or out of reach.
/// Only pixels `passable` allows are stepped onto. The second value lists the pixels that were
/// reached, nearest first.
fn depths(
    marked: &[bool],
    width: usize,
    height: usize,
    limit: u8,
    passable: impl Fn(usize) -> bool,
) -> (Vec<u8>, Vec<usize>) {
    let mut depth = vec![FAR; marked.len()];
    let mut queue = VecDeque::new();
    for (index, _) in marked.iter().enumerate().filter(|(_, marked)| **marked) {
        depth[index] = 0;
        if neighbours(index, width, height).any(|near| !marked[near]) {
            queue.push_back(index);
        }
    }
    let mut reached = Vec::new();
    while let Some(index) = queue.pop_front() {
        let next = depth[index] + 1;
        for near in neighbours(index, width, height) {
            if depth[near] == FAR && passable(near) {
                depth[near] = next;
                reached.push(near);
                if next < limit {
                    queue.push_back(near);
                }
            }
        }
    }
    (depth, reached)
}

/// Builds the alpha-cut image: cleared pixels become clear, and the rim next to them is unblended.
///
/// Compression leaves a haze beside a shape, just outside the tolerance. Haze that touches the
/// cleared area is cleared first: pixels within `haze` of the backdrop colour, no more than a
/// few steps from the cleared area. Backdrop-coloured parts of the logo do not touch
/// the cleared area, so they are not haze.
///
/// What borders the cleared area after that is the rim. A rim pixel is a blend of the backdrop
/// and the shape it belongs to. The shape's own colour is found by walking from the pixel into
/// the shape, away from the cleared area, until the colour stops changing or starts to fall back
/// towards the backdrop, as it does on the far side of a thin stroke. How far the pixel sits
/// between the backdrop colour and the shape's colour is the share of the pixel the shape covers.
/// Under half, the pixel is backdrop and is cleared; from half up, it is the shape and takes the
/// shape's colour. A pixel that is not a blend, such as one in a pale flat area, finds its own
/// colour on the first step and is left as it is.
fn unblend_rim(image: &RgbaImage, cleared: &[bool], backdrop: Rgb, haze: u8) -> RgbaImage {
    let (width, height) = (image.width() as usize, image.height() as usize);
    let raw = image.as_raw();
    let color_at = |index: usize| rgb(&raw[index * 4..]);
    let distance_from_backdrop = |index: usize| distance(color_at(index), backdrop);

    let mut cleared = cleared.to_vec();
    let (_, hazy) = depths(&cleared, width, height, RIM_DEPTH, |index| distance_from_backdrop(index) <= haze);
    for index in hazy {
        cleared[index] = true;
    }

    let (depth, reached) = depths(&cleared, width, height, RIM_DEPTH + WALK_STEPS, |_| true);
    let mut out = image.clone();
    for (index, pixel) in out.pixels_mut().enumerate() {
        if cleared[index] {
            pixel.0 = CLEAR;
        } else {
            pixel[3] = 255;
        }
    }
    for index in reached.into_iter().filter(|index| depth[*index] <= RIM_DEPTH) {
        let mut at = index;
        for _ in 0..WALK_STEPS {
            let deeper = neighbours(at, width, height)
                .filter(|near| depth[*near] == depth[at] + 1)
                .min_by_key(|near| distance(color_at(*near), color_at(at)));
            let Some(next) = deeper else { break };
            if u16::from(distance_from_backdrop(next)) + u16::from(PLATEAU) < u16::from(distance_from_backdrop(at)) {
                break;
            }
            let settled = distance(color_at(next), color_at(at)) <= PLATEAU;
            at = next;
            if settled {
                break;
            }
        }
        let (own, shape) = (color_at(index), color_at(at));
        if distance_from_backdrop(at) <= haze {
            // Backdrop-coloured, but part of the logo: there is nothing to unblend it from.
            continue;
        }
        // Where `own` sits on the line from the backdrop colour to the shape colour.
        let along: i64 = (0..3)
            .map(|c| {
                (i64::from(own[c]) - i64::from(backdrop[c])) * (i64::from(shape[c]) - i64::from(backdrop[c]))
            })
            .sum();
        let whole: i64 = (0..3).map(|c| (i64::from(shape[c]) - i64::from(backdrop[c])).pow(2)).sum();
        if along >= whole {
            continue;
        }
        // A blend lies on the line between the two colours. A pixel well off that line is a
        // colour of its own, such as a one-pixel stroke around the shape, and is left alone.
        let own_offset: i64 = (0..3).map(|c| (i64::from(own[c]) - i64::from(backdrop[c])).pow(2)).sum();
        let off_line = own_offset - if along > 0 { along * along / whole } else { 0 };
        if off_line > OFF_LINE {
            continue;
        }
        let (x, y) = ((index % width) as u32, (index / width) as u32);
        out.get_pixel_mut(x, y).0 = if along * 2 < whole { CLEAR } else { [shape[0], shape[1], shape[2], 255] };
    }
    out
}
