//! The colour cap: reduces a trace to at most `max_colors` colours without losing thin strokes
//! that border a clear background.
//!
//! vtracer picks the capped palette in two rounds: fills, which have an interior, and the inks of
//! thin marks, which do not. It recognises a thin mark by its two flanks, the pixels on either
//! side of it, which must both be painted and alike. A stroke at the edge of a logo on a clear
//! background has nothing on its outer flank, so vtracer never sees its ink, leaves the colour
//! out of the palette, and repaints the stroke in the nearest colour that is in it: a black
//! outline around a white shape turns white and disappears.
//!
//! [`CappedPalette`] takes vtracer's palette and, while slots are free, adds the inks of thin
//! marks that have the clear background on at least one flank. A colour that is only the
//! anti-aliasing blend of two colours already chosen is not an ink and gets no slot.

use vtracer::colorfit::{AutoQuantize, ColorFitter, FixedPalette};
use vtracer::{Color, Segmentation};

/// An ink needs this share of the visible pixels, in percent, as vtracer's own inks do.
const INK_SUPPORT_PERCENT: usize = 1;
/// The fewest pixels an ink may have, whatever the size of the image.
const MIN_INK_PIXELS: usize = 4;
/// Two colours no further apart than this in any channel are the same ink.
const SAME_INK: u8 = 24;
/// The furthest a colour may sit from the line between two palette colours, as a squared
/// distance, and still be the anti-aliasing blend of the two.
const BLEND_ERROR: i64 = 3 * 32 * 32;

/// Owner of a pixel no layer covers: the clear background.
const CLEAR: u32 = u32::MAX;

type Rgb = [u8; 3];

/// Fits a segmentation to at most `max_colors` colours, keeping thin strokes beside the clear
/// background. Stands in for vtracer's `AutoQuantize` in the pipeline.
pub struct CappedPalette {
    pub max_colors: usize,
}

impl ColorFitter for CappedPalette {
    fn fit(&self, seg: &mut Segmentation) {
        let mut palette = AutoQuantize { max_colors: self.max_colors }.palette(seg);
        for [r, g, b] in edge_inks(seg) {
            if palette.len() >= self.max_colors {
                break;
            }
            let chosen: Vec<Rgb> = palette.iter().map(|color| [color.r, color.g, color.b]).collect();
            let taken = chosen.iter().any(|color| same_ink(*color, [r, g, b]));
            if !taken && !is_blend([r, g, b], &chosen) {
                palette.push(Color::new(r, g, b));
            }
        }
        FixedPalette::new(palette).fit(seg);
    }
}

fn same_ink(a: Rgb, b: Rgb) -> bool {
    a.iter().zip(b).all(|(a, b)| a.abs_diff(b) <= SAME_INK)
}

/// True when `color` lies between two of the `chosen` colours: the blend anti-aliasing leaves
/// where one meets the other, which is never given a slot of its own.
fn is_blend(color: Rgb, chosen: &[Rgb]) -> bool {
    let offset = |from: Rgb, to: Rgb| -> [i64; 3] { std::array::from_fn(|c| i64::from(to[c]) - i64::from(from[c])) };
    let dot = |a: [i64; 3], b: [i64; 3]| -> i64 { (0..3).map(|c| a[c] * b[c]).sum() };
    chosen.iter().enumerate().any(|(index, &from)| {
        chosen[index + 1..].iter().any(|&to| {
            let (line, own) = (offset(from, to), offset(from, color));
            let (along, whole) = (dot(own, line), dot(line, line));
            along > 0 && along < whole && dot(own, own) - along * along / whole <= BLEND_ERROR
        })
    })
}

/// The colours of thin marks that border the clear background, most pixels first.
///
/// A pixel is on such a mark when, along some line through it and one or two steps away on
/// either side, one flank is clear and the other is clear or painted by another layer. The edge
/// of a wide shape is not: its inner flank is the shape itself.
fn edge_inks(seg: &Segmentation) -> Vec<Rgb> {
    let (width, height) = (seg.width as usize, seg.height as usize);
    if width == 0 || height == 0 {
        return Vec::new();
    }
    // The topmost layer at each pixel, as vtracer resolves it: later layers paint over earlier.
    let mut owners = vec![CLEAR; width * height];
    for (id, layer) in seg.layers.iter().enumerate() {
        let mask = &layer.mask;
        let (left, top) = (mask.offset.x as usize, mask.offset.y as usize);
        for y in 0..mask.height() {
            for x in 0..mask.width() {
                if mask.image.get_pixel(x, y) {
                    owners[(top + y) * width + left + x] = id as u32;
                }
            }
        }
    }
    let visible = owners.iter().filter(|owner| **owner != CLEAR).count();
    if visible == owners.len() {
        return Vec::new();
    }
    let owner_at = |x: usize, y: usize, dx: isize, dy: isize| -> Option<u32> {
        let (x, y) = (x.checked_add_signed(dx)?, y.checked_add_signed(dy)?);
        (x < width && y < height).then(|| owners[y * width + x])
    };

    let mut pixels = vec![0usize; seg.layers.len()];
    for (index, &id) in owners.iter().enumerate().filter(|(_, id)| **id != CLEAR) {
        let (x, y) = (index % width, index / width);
        let on_mark = [(1isize, 0isize), (0, 1), (1, 1), (1, -1)].iter().any(|&(dx, dy)| {
            [1isize, 2].iter().any(|&reach| {
                let flanks = (owner_at(x, y, dx * reach, dy * reach), owner_at(x, y, -dx * reach, -dy * reach));
                match flanks {
                    (Some(CLEAR), Some(other)) | (Some(other), Some(CLEAR)) => other != id,
                    _ => false,
                }
            })
        });
        if on_mark {
            pixels[id as usize] += 1;
        }
    }

    // Layers of one ink count together, under the colour of the largest of them.
    let mut layers: Vec<(Rgb, usize)> = seg
        .layers
        .iter()
        .zip(&pixels)
        .filter(|(_, pixels)| **pixels > 0)
        .map(|(layer, pixels)| {
            let color = layer.paint.color();
            ([color.r, color.g, color.b], *pixels)
        })
        .collect();
    layers.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    let mut inks: Vec<(Rgb, usize)> = Vec::new();
    for (color, pixels) in layers {
        match inks.iter_mut().find(|(ink, _)| same_ink(*ink, color)) {
            Some((_, total)) => *total += pixels,
            None => inks.push((color, pixels)),
        }
    }
    let floor = (visible * INK_SUPPORT_PERCENT / 100).max(MIN_INK_PIXELS);
    inks.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    inks.into_iter().filter(|(_, pixels)| *pixels >= floor).map(|(color, _)| color).collect()
}
