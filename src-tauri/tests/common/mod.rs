//! Helpers shared by the integration tests: images are generated in the tests, never read from disk.
#![allow(dead_code)]

use std::io::Cursor;

use image::{ImageFormat, Rgba, RgbaImage};

pub const WHITE: [u8; 4] = [255, 255, 255, 255];
pub const RED: [u8; 4] = [220, 40, 40, 255];
pub const BLUE: [u8; 4] = [30, 60, 200, 255];

/// Encodes a `width` x `height` PNG whose pixels come from `pixel(x, y)`.
pub fn png(width: u32, height: u32, pixel: impl Fn(u32, u32) -> [u8; 4]) -> Vec<u8> {
    encode(width, height, pixel, ImageFormat::Png)
}

pub fn encode(
    width: u32,
    height: u32,
    pixel: impl Fn(u32, u32) -> [u8; 4],
    format: ImageFormat,
) -> Vec<u8> {
    let image = RgbaImage::from_fn(width, height, |x, y| Rgba(pixel(x, y)));
    let mut bytes = Cursor::new(Vec::new());
    if format == ImageFormat::Jpeg {
        image::DynamicImage::ImageRgba8(image)
            .to_rgb8()
            .write_to(&mut bytes, format)
            .expect("encode test image");
    } else {
        image.write_to(&mut bytes, format).expect("encode test image");
    }
    bytes.into_inner()
}

fn blend(under: [u8; 4], over: [u8; 4], coverage: f64) -> [u8; 4] {
    let mix = |a: u8, b: u8| (f64::from(a) * (1.0 - coverage) + f64::from(b) * coverage).round() as u8;
    [mix(under[0], over[0]), mix(under[1], over[1]), mix(under[2], over[2]), 255]
}

/// A red disc with an anti-aliased edge and a blue square on a white 128 x 96 canvas.
pub fn two_shapes_pixel(x: u32, y: u32) -> [u8; 4] {
    if (70..110).contains(&x) && (40..80).contains(&y) {
        return BLUE;
    }
    let (dx, dy) = (f64::from(x) + 0.5 - 36.0, f64::from(y) + 0.5 - 36.0);
    let coverage = (24.0 - (dx * dx + dy * dy).sqrt() + 0.5).clamp(0.0, 1.0);
    blend(WHITE, RED, coverage)
}

pub fn two_shapes_on_white() -> Vec<u8> {
    png(128, 96, two_shapes_pixel)
}

/// Every `fill` attribute value in document order.
pub fn fills(svg: &str) -> Vec<String> {
    svg.split("fill=\"")
        .skip(1)
        .map(|rest| rest[..rest.find('"').expect("closing quote")].to_string())
        .collect()
}

pub fn unique_fills(svg: &str) -> Vec<String> {
    let mut all = fills(svg);
    all.sort();
    all.dedup();
    all
}

/// Asserts the output rules every exported SVG must satisfy.
pub fn assert_output_rules(svg: &str) {
    let doc = roxmltree::Document::parse(svg).expect("output is well-formed XML");
    let root = doc.root_element();
    assert_eq!(root.tag_name().name(), "svg");
    assert_eq!(root.tag_name().namespace(), Some("http://www.w3.org/2000/svg"));
    for attribute in ["viewBox", "width", "height"] {
        assert!(root.attribute(attribute).is_some(), "root is missing {attribute}: {svg}");
    }
    let shapes: Vec<_> = root.children().filter(|node| node.is_element()).collect();
    assert!(!shapes.is_empty(), "no shapes in {svg}");
    for shape in shapes {
        assert_eq!(shape.tag_name().name(), "path", "only <path> elements are allowed: {svg}");
        let fill = shape.attribute("fill").expect("every path has an inline fill");
        assert!(
            fill.len() == 7
                && fill.starts_with('#')
                && fill[1..].chars().all(|c| c.is_ascii_hexdigit()),
            "fill {fill} is not six-digit hex"
        );
        let names: Vec<_> = shape.attributes().map(|a| a.name()).collect();
        assert_eq!(names, ["d", "fill"], "unexpected attributes on a path");
        assert!(!shape.attribute("d").unwrap().trim().is_empty(), "empty path data");
        assert!(!shape.has_children(), "paths have no children");
    }
    for forbidden in [
        "<g", "<style", "class=", "style=", "Gradient", "<mask", "<clipPath", "clip-path",
        "opacity", "transform", "<image", "<defs", "<use",
    ] {
        assert!(!svg.contains(forbidden), "forbidden `{forbidden}` in {svg}");
    }
}

/// Deterministic xorshift generator for building busy test images.
pub struct Rng(pub u64);

impl Rng {
    pub fn below(&mut self, n: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % n
    }
}

/// A 160 x 120 PNG of overlapping anti-aliased discs and rectangles in many colours, several of
/// them near-duplicates: the kind of image where merging similar neighbours invents new colours.
pub fn busy_image(seed: u64) -> Vec<u8> {
    let mut rng = Rng(seed);
    let (width, height) = (160u32, 120u32);
    let base: Vec<[u8; 3]> = (0..4 + rng.below(14))
        .map(|_| [rng.below(256) as u8, rng.below(256) as u8, rng.below(256) as u8])
        .collect();
    let mut colors = base.clone();
    for c in &base {
        colors.push([
            c[0].saturating_add(rng.below(30) as u8),
            c[1].saturating_sub(rng.below(30) as u8),
            c[2],
        ]);
    }
    let background = colors[0];
    let mut canvas = RgbaImage::from_pixel(
        width,
        height,
        Rgba([background[0], background[1], background[2], 255]),
    );
    for _ in 0..10 + rng.below(40) {
        let color = colors[rng.below(colors.len() as u64) as usize];
        let (cx, cy) = (rng.below(u64::from(width)) as f64, rng.below(u64::from(height)) as f64);
        let radius = 3.0 + rng.below(30) as f64;
        let rectangle = rng.below(2) == 0;
        for (x, y, pixel) in canvas.enumerate_pixels_mut() {
            let (dx, dy) = (f64::from(x) + 0.5 - cx, f64::from(y) + 0.5 - cy);
            let coverage = if rectangle {
                if dx.abs() < radius && dy.abs() < radius * 0.6 { 1.0 } else { 0.0 }
            } else {
                (radius - (dx * dx + dy * dy).sqrt() + 0.5).clamp(0.0, 1.0)
            };
            if coverage > 0.0 {
                for (channel, over) in pixel.0.iter_mut().zip(color) {
                    *channel = (f64::from(*channel) * (1.0 - coverage) + f64::from(over) * coverage) as u8;
                }
            }
        }
    }
    let mut bytes = Cursor::new(Vec::new());
    canvas.write_to(&mut bytes, ImageFormat::Png).expect("encode test image");
    bytes.into_inner()
}
