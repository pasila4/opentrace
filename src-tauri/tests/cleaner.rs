//! Direct tests of the SVG cleaner with hand-written SVG the tracer itself would rarely produce.

mod common;

use common::*;
use opentrace_lib::cleaner::clean;

#[test]
fn group_fills_move_onto_each_path_and_a_view_box_is_added() {
    let input = r##"<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: visioncortex VTracer 1.0.0 -->
<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="24" height="16">
<g fill="#000000">
<path d="M4,4H8v8H4Z"/>
<path d="M12,4h4v8H12Z"/>
</g>
<path d="M18,4h4v8h-4Z" fill="#DC2828"/>
</svg>"##;

    let cleaned = clean(input).expect("clean");

    assert_eq!(
        cleaned.svg,
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 16" width="24" height="16">
<path d="M4,4H8v8H4Z" fill="#000000"/>
<path d="M12,4h4v8H12Z" fill="#000000"/>
<path d="M18,4h4v8h-4Z" fill="#DC2828"/>
</svg>
"##
    );
    assert_output_rules(&cleaned.svg);
}

#[test]
fn size_is_taken_from_the_view_box_when_width_and_height_are_missing() {
    let input = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30"><path d="M0,0h10v10h-10Z" fill="#112233"/></svg>"##;

    let cleaned = clean(input).expect("clean");

    assert!(cleaned.svg.starts_with(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30" width="40" height="30">"#
    ));
}

#[test]
fn forbidden_constructs_are_stripped_and_fills_stay_inline() {
    let input = r##"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100" height="100">
  <style>.a { fill: #ff0000; }</style>
  <defs>
    <linearGradient id="grad"><stop offset="0" stop-color="#fff"/></linearGradient>
    <clipPath id="clip"><path d="M0,0h50v50h-50Z"/></clipPath>
    <mask id="mask"><path d="M0,0h50v50h-50Z" fill="#ffffff"/></mask>
  </defs>
  <image xlink:href="data:image/png;base64,AAAA" width="100" height="100"/>
  <g transform="translate(0,0)" opacity="0.5" style="fill:#0a0b0c" clip-path="url(#clip)">
    <path class="a" d="M10,10h20v20h-20Z" fill-opacity="0.4" mask="url(#mask)"/>
    <g fill="#abc">
      <path d="M40,40h20v20h-20Z"/>
    </g>
  </g>
  <path d="M70,70h20v20h-20Z" style="fill: rgb(1, 2, 3); stroke: #000"/>
  <path d="M0,60h20v20h-20Z" fill="url(#grad)"/>
  <path d="M0,80h20v20h-20Z" fill="none"/>
  <rect x="1" y="1" width="5" height="5" fill="#00ff00"/>
</svg>"##;

    let cleaned = clean(input).expect("clean");

    assert_output_rules(&cleaned.svg);
    assert_eq!(fills(&cleaned.svg), ["#0A0B0C", "#AABBCC", "#010203"]);
}

#[test]
fn empty_and_zero_area_paths_are_removed() {
    let input = r##"<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50">
<path d="" fill="#111111"/>
<path d="M5,5" fill="#222222"/>
<path d="M5,5L20,20Z" fill="#333333"/>
<path d="M5,5h10h-10Z" fill="#444444"/>
<path d="M5,5c0,0,0,0,0,0Z" fill="#555555"/>
<path d="M5,5c-2.6-.02-4.24,.13-6.63,1.21c-.64,.35-1.25,.7-1.87,1.04L5,30Z" fill="#666666"/>
<path d="M1,1h4v4h-4ZM10,10h4v4h-4Z" fill="#777777"/>
</svg>"##;

    let cleaned = clean(input).expect("clean");

    assert_eq!(fills(&cleaned.svg), ["#666666", "#777777"]);
}

#[test]
fn a_path_whose_winding_cancels_out_is_kept() {
    // Two squares wound in opposite directions: the signed areas sum to zero but both are visible.
    let input = r##"<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50">
<path d="M0,0h10v10h-10ZM20,20v10h10v-10Z" fill="#123456"/>
</svg>"##;

    let cleaned = clean(input).expect("clean");

    assert_eq!(fills(&cleaned.svg), ["#123456"]);
}

#[test]
fn stats_describe_the_cleaned_svg() {
    let input = r##"<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50">
<path d="M0,0h10v10h-10Z" fill="#dc2828"/>
<path d="M20,0h10v10h-10Z" fill="#DC2828"/>
<path d="M0,20h10v10h-10Z" fill="#1e3cc8"/>
<path d="M0,40" fill="#00ff00"/>
</svg>"##;

    let cleaned = clean(input).expect("clean");

    assert_eq!(cleaned.stats.paths, 3);
    assert_eq!(cleaned.stats.colors, 2);
    assert_eq!(cleaned.stats.bytes, cleaned.svg.len());
}

#[test]
fn text_that_is_not_svg_is_an_error() {
    assert!(clean("this is not xml").is_err());
    assert!(clean("<html><body/></html>").is_err());
    assert!(clean(r#"<svg xmlns="http://www.w3.org/2000/svg"/>"#).is_err(), "no size at all");
}
