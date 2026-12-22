//! Seam 1, path precision: no coordinate in the SVG has more decimal places than the setting,
//! whether the trace ran on the original pixels, a 2x copy or a reduced copy.

mod common;

use common::*;
use opentrace_lib::settings::TraceSettings;
use opentrace_lib::vectorizer::trace_bytes;

/// The most decimal places of any number in any path of `svg`.
fn most_decimals(svg: &str) -> usize {
    let doc = roxmltree::Document::parse(svg).expect("well-formed SVG");
    let mut most = 0;
    let mut paths = 0;
    for node in doc.root_element().children().filter(|node| node.is_element()) {
        paths += 1;
        let d = node.attribute("d").expect("path data");
        // Every number is a run of digits with at most one dot; anything else separates numbers.
        for number in d.split(|c: char| !(c.is_ascii_digit() || c == '.')) {
            let mut parts = number.split('.');
            let _whole = parts.next();
            let mut decimals = parts.next().map_or(0, str::len);
            // `1.5.25` is two numbers, `1.5` and `.25`.
            for extra in parts {
                decimals = decimals.max(extra.len());
            }
            most = most.max(decimals);
        }
    }
    assert!(paths > 0, "nothing was traced: {svg}");
    most
}

/// A red disc on a white strip `width` px wide: curved, so its coordinates are rarely whole.
fn disc_strip(width: u32) -> Vec<u8> {
    let scale = f64::from(width) / 128.0;
    png(width, (40.0 * scale) as u32, move |x, y| {
        let (dx, dy) = (f64::from(x) + 0.5 - 30.3 * scale, f64::from(y) + 0.5 - 19.7 * scale);
        let coverage = (13.3 * scale - (dx * dx + dy * dy).sqrt() + 0.5).clamp(0.0, 1.0);
        let mix = |under: u8, over: u8| {
            (f64::from(under) * (1.0 - coverage) + f64::from(over) * coverage).round() as u8
        };
        [mix(255, RED[0]), mix(255, RED[1]), mix(255, RED[2]), 255]
    })
}

fn with_precision(path_precision: u32, upscale: bool) -> TraceSettings {
    TraceSettings { path_precision, upscale, ..TraceSettings::default() }
}

#[test]
fn coordinates_have_no_more_decimal_places_than_the_path_precision() {
    let image = disc_strip(128);
    for precision in [1, 2, 3, 5] {
        let traced = trace_bytes(&image, &with_precision(precision, false)).expect("trace");

        let decimals = most_decimals(&traced.svg);
        assert!(decimals <= precision as usize, "precision {precision}: {decimals} places in {}", traced.svg);
    }
    // The setting is what limits them: a finer precision really writes more places.
    let coarse = trace_bytes(&image, &with_precision(1, false)).expect("trace");
    let fine = trace_bytes(&image, &with_precision(5, false)).expect("trace");
    assert!(most_decimals(&fine.svg) > most_decimals(&coarse.svg));
}

#[test]
fn coordinates_respect_the_path_precision_after_the_upscale_is_mapped_back() {
    let image = disc_strip(128);
    for precision in [1, 2, 3] {
        let traced = trace_bytes(&image, &with_precision(precision, true)).expect("trace");

        let decimals = most_decimals(&traced.svg);
        assert!(decimals <= precision as usize, "precision {precision}: {decimals} places in {}", traced.svg);
    }
}

#[test]
fn coordinates_respect_the_path_precision_after_a_reduced_copy_is_mapped_back() {
    // 5000 px wide: traced at 4096 px, then stretched by 5000/4096, which is not a round factor.
    let image = disc_strip(5000);
    let precision = 3;

    let traced = trace_bytes(&image, &with_precision(precision, false)).expect("trace");

    assert!(traced.downscaled);
    let decimals = most_decimals(&traced.svg);
    assert!(decimals <= precision as usize, "{decimals} places");
}
