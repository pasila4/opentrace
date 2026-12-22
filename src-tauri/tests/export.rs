//! Export: the stats shown to the user describe the SVG that is returned, and saving writes that
//! SVG to disk unchanged.

mod common;

use std::fs;
use std::path::PathBuf;

use common::*;
use opentrace_lib::export::save_svg;
use opentrace_lib::settings::{CurveFitting, Layering, TraceSettings};
use opentrace_lib::vectorizer::trace_bytes;

/// A fresh, empty directory for one test, removed again when the guard drops.
struct Scratch(PathBuf);

impl Scratch {
    fn new(test: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("opentrace-export-{}-{test}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("create scratch directory");
        Self(dir)
    }

    fn path(&self, name: &str) -> PathBuf {
        self.0.join(name)
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn returned_stats_match_the_returned_svg_in_every_mode() {
    let image = two_shapes_on_white();
    for layering in [Layering::Cutout, Layering::Stacked] {
        for curve_fitting in [CurveFitting::Spline, CurveFitting::Polygon, CurveFitting::Pixel] {
            let settings = TraceSettings { layering, curve_fitting, ..TraceSettings::default() };

            let traced = trace_bytes(&image, &settings).expect("trace");

            let doc = roxmltree::Document::parse(&traced.svg).expect("well-formed");
            let paths = doc.descendants().filter(|node| node.has_tag_name("path")).count();
            assert_eq!(traced.stats.bytes, traced.svg.len(), "{layering:?} {curve_fitting:?}");
            assert_eq!(traced.stats.paths, paths, "{layering:?} {curve_fitting:?}");
            assert_eq!(traced.stats.colors, unique_fills(&traced.svg).len(), "{layering:?} {curve_fitting:?}");
        }
    }
}

#[test]
fn the_saved_file_is_the_svg_and_has_the_reported_size() {
    let scratch = Scratch::new("saved");
    let traced = trace_bytes(&two_shapes_on_white(), &TraceSettings::default()).expect("trace");
    let target = scratch.path("logo.svg");

    save_svg(&target, &traced.svg).expect("save");

    assert_eq!(fs::read_to_string(&target).expect("read back"), traced.svg);
    assert_eq!(fs::metadata(&target).expect("metadata").len(), traced.stats.bytes as u64);
}

#[test]
fn saving_writes_edited_svg_text_exactly_as_given() {
    let scratch = Scratch::new("edited");
    let edited = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 2 2\" width=\"2\" height=\"2\">\n\
                  <path d=\"M0,0H2V2H0Z\" fill=\"#BBFE17\"/>\n</svg>\n";
    let target = scratch.path("édité logo.svg");

    save_svg(&target, edited).expect("save");

    assert_eq!(fs::read(&target).expect("read back"), edited.as_bytes());
}

#[test]
fn saving_over_an_existing_file_replaces_its_contents() {
    let scratch = Scratch::new("replace");
    let target = scratch.path("logo.svg");
    fs::write(&target, "an older and much longer export that must not leave a tail behind").expect("seed");

    save_svg(&target, "<svg/>").expect("save");

    assert_eq!(fs::read_to_string(&target).expect("read back"), "<svg/>");
}

#[test]
fn a_location_that_cannot_be_written_is_an_error_naming_the_file() {
    let scratch = Scratch::new("missing");
    let target = scratch.path("no-such-folder").join("logo.svg");

    let error = save_svg(&target, "<svg/>").expect_err("the folder does not exist");

    let message = error.to_string();
    assert!(message.contains("logo.svg"), "{message}");
    assert!(!target.exists());
}

#[test]
fn only_svg_files_can_be_written() {
    let scratch = Scratch::new("not-svg");
    for name in ["notes.txt", "logo", "logo.svg.sh"] {
        let target = scratch.path(name);

        let error = save_svg(&target, "<svg/>").expect_err("not an svg file name");

        assert!(error.to_string().contains(".svg"), "{error}");
        assert!(!target.exists(), "{name} must not be created");
    }

    save_svg(&scratch.path("LOGO.SVG"), "<svg/>").expect("upper-case extension is still an svg file");
}
