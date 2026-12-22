//! The SVG cleaner: enforces the output rules on an SVG document and computes its stats.
//!
//! Output rules:
//! - the root carries the SVG namespace, `viewBox`, `width` and `height`;
//! - every shape is a `<path>` with only `d` and an inline six-digit hex `fill`;
//! - no groups, style blocks, classes, `style` attributes, gradients, masks, clip paths, opacity
//!   attributes, transforms or embedded images;
//! - empty and zero-area paths are removed.
//!
//! Fills set on a group or in a `style` attribute are moved onto each path. The cleaner never
//! reduces colours and never rewrites path data. Constructs it cannot express under the rules
//! are dropped rather than approximated: a path painted with a gradient or `none`, shapes that are
//! not paths, and the effect of transforms and style-sheet rules.

use std::fmt;

use roxmltree::{Document, Node};

const SVG_NAMESPACE: &str = "http://www.w3.org/2000/svg";

/// Elements whose children are definitions, not painted shapes.
const NON_RENDERED: [&str; 8] =
    ["defs", "clipPath", "mask", "pattern", "symbol", "marker", "linearGradient", "radialGradient"];

#[derive(Debug, Clone, PartialEq)]
pub struct CleanedSvg {
    pub svg: String,
    pub stats: SvgStats,
}

/// Facts about a cleaned SVG.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SvgStats {
    /// Size of the SVG text in bytes.
    pub bytes: usize,
    pub paths: usize,
    /// Number of unique fill colours.
    pub colors: usize,
}

#[derive(Debug, Clone, PartialEq)]
pub enum CleanError {
    Malformed(String),
    NotSvg,
    MissingSize,
}

impl fmt::Display for CleanError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Malformed(detail) => write!(f, "the SVG is not well-formed ({detail})"),
            Self::NotSvg => write!(f, "the document is not an SVG"),
            Self::MissingSize => write!(f, "the SVG has no width, height or viewBox"),
        }
    }
}

impl std::error::Error for CleanError {}

/// Rewrites `svg` so that it satisfies the output rules.
pub fn clean(svg: &str) -> Result<CleanedSvg, CleanError> {
    let doc = Document::parse(svg).map_err(|error| CleanError::Malformed(error.to_string()))?;
    let root = doc.root_element();
    if root.tag_name().name() != "svg" {
        return Err(CleanError::NotSvg);
    }

    let view_box = root.attribute("viewBox").and_then(parse_view_box);
    let width = root.attribute("width").and_then(parse_length).or(view_box.map(|vb| vb[2]));
    let height = root.attribute("height").and_then(parse_length).or(view_box.map(|vb| vb[3]));
    let (Some(width), Some(height)) = (width, height) else {
        return Err(CleanError::MissingSize);
    };
    let view_box = view_box.unwrap_or([0.0, 0.0, width, height]);

    let mut paths = Vec::new();
    collect_paths(root, &Paint::Color("#000000".to_string()), &mut paths);

    let mut out = format!(
        "<svg xmlns=\"{SVG_NAMESPACE}\" viewBox=\"{} {} {} {}\" width=\"{}\" height=\"{}\">\n",
        number(view_box[0]),
        number(view_box[1]),
        number(view_box[2]),
        number(view_box[3]),
        number(width),
        number(height),
    );
    let mut colors: Vec<&str> = Vec::new();
    for (d, fill) in &paths {
        out.push_str(&format!("<path d=\"{}\" fill=\"{fill}\"/>\n", escape_attribute(d)));
        if !colors.contains(&fill.as_str()) {
            colors.push(fill);
        }
    }
    out.push_str("</svg>\n");

    let stats = SvgStats { bytes: out.len(), paths: paths.len(), colors: colors.len() };
    Ok(CleanedSvg { svg: out, stats })
}

#[derive(Debug, Clone, PartialEq)]
enum Paint {
    /// A solid colour as `#RRGGBB`.
    Color(String),
    /// `none`, a gradient, or anything else that is not a solid colour.
    Unpaintable,
}

/// Walks the rendered tree, resolving each path's fill from itself or its ancestors.
fn collect_paths(node: Node, inherited: &Paint, paths: &mut Vec<(String, String)>) {
    for child in node.children().filter(Node::is_element) {
        let name = child.tag_name().name();
        if NON_RENDERED.contains(&name) {
            continue;
        }
        let paint = own_fill(child).unwrap_or_else(|| inherited.clone());
        if name == "path" {
            let d = child.attribute("d").unwrap_or("").split_whitespace().collect::<Vec<_>>().join(" ");
            if let Paint::Color(fill) = &paint
                && !is_zero_area(&d)
            {
                paths.push((d, fill.clone()));
            }
        } else {
            collect_paths(child, &paint, paths);
        }
    }
}

/// The fill an element declares itself: a `style` declaration wins over the `fill` attribute.
fn own_fill(node: Node) -> Option<Paint> {
    let from_style = node.attribute("style").and_then(|style| {
        style.split(';').find_map(|declaration| {
            let (property, value) = declaration.split_once(':')?;
            (property.trim() == "fill").then(|| value.trim())
        })
    });
    let value = from_style.or(node.attribute("fill"))?.trim();
    if value == "inherit" {
        return None;
    }
    Some(parse_color(value).map_or(Paint::Unpaintable, Paint::Color))
}

/// Parses a solid CSS colour into uppercase `#RRGGBB`.
fn parse_color(value: &str) -> Option<String> {
    let value = value.trim().to_ascii_lowercase();
    let hex = |r: u8, g: u8, b: u8| Some(format!("#{r:02X}{g:02X}{b:02X}"));
    if let Some(digits) = value.strip_prefix('#') {
        if !digits.chars().all(|c| c.is_ascii_hexdigit()) {
            return None;
        }
        return match digits.len() {
            3 | 4 => {
                let channel = |i: usize| u8::from_str_radix(&digits[i..=i], 16).ok().map(|v| v * 17);
                hex(channel(0)?, channel(1)?, channel(2)?)
            }
            6 | 8 => {
                let channel = |i: usize| u8::from_str_radix(&digits[i..i + 2], 16).ok();
                hex(channel(0)?, channel(2)?, channel(4)?)
            }
            _ => None,
        };
    }
    if let Some(body) = value.strip_prefix("rgb(").and_then(|rest| rest.strip_suffix(')')) {
        let channels: Vec<u8> = body
            .split(|c: char| c == ',' || c.is_whitespace())
            .filter(|part| !part.is_empty())
            .map(|part| match part.strip_suffix('%') {
                Some(percent) => percent.parse::<f64>().ok().map(|p| (p * 2.55).round().clamp(0.0, 255.0) as u8),
                None => part.parse::<f64>().ok().map(|v| v.round().clamp(0.0, 255.0) as u8),
            })
            .collect::<Option<_>>()?;
        return match channels[..] {
            [r, g, b] => hex(r, g, b),
            _ => None,
        };
    }
    let (r, g, b) = match value.as_str() {
        "black" => (0, 0, 0),
        "silver" => (192, 192, 192),
        "gray" | "grey" => (128, 128, 128),
        "white" => (255, 255, 255),
        "maroon" => (128, 0, 0),
        "red" => (255, 0, 0),
        "purple" => (128, 0, 128),
        "fuchsia" | "magenta" => (255, 0, 255),
        "green" => (0, 128, 0),
        "lime" => (0, 255, 0),
        "olive" => (128, 128, 0),
        "yellow" => (255, 255, 0),
        "navy" => (0, 0, 128),
        "blue" => (0, 0, 255),
        "teal" => (0, 128, 128),
        "aqua" | "cyan" => (0, 255, 255),
        "orange" => (255, 165, 0),
        _ => return None,
    };
    hex(r, g, b)
}

fn parse_length(value: &str) -> Option<f64> {
    let value = value.trim();
    let length: f64 = value.strip_suffix("px").unwrap_or(value).trim().parse().ok()?;
    (length.is_finite() && length > 0.0).then_some(length)
}

fn parse_view_box(value: &str) -> Option<[f64; 4]> {
    let parts: Vec<f64> = value
        .split(|c: char| c == ',' || c.is_whitespace())
        .filter(|part| !part.is_empty())
        .map(|part| part.parse().ok())
        .collect::<Option<_>>()?;
    let view_box: [f64; 4] = parts.try_into().ok()?;
    (view_box.iter().all(|v| v.is_finite()) && view_box[2] > 0.0 && view_box[3] > 0.0)
        .then_some(view_box)
}

/// Formats a number without a trailing `.0`.
fn number(value: f64) -> String {
    format!("{value}")
}

fn escape_attribute(value: &str) -> String {
    value.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// Areas below this many square pixels count as nothing.
const ZERO_AREA: f64 = 1e-9;

/// True when the path data encloses no area: it is empty, a lone point, or a line folded back on
/// itself. Path data the cleaner cannot measure (arcs, malformed input) is kept.
fn is_zero_area(d: &str) -> bool {
    enclosed_area(d).is_some_and(|area| area < ZERO_AREA)
}

type Point = (f64, f64);

/// Sum of the absolute areas of every subpath, with curves flattened to short lines. `None` when
/// the data contains something this parser does not handle.
fn enclosed_area(d: &str) -> Option<f64> {
    const STEPS: usize = 12;
    let tokens = tokenize(d)?;
    let mut tokens = tokens.iter().peekable();

    let mut total = 0.0;
    let mut outline: Vec<Point> = Vec::new();
    let mut current: Point = (0.0, 0.0);
    let mut start: Point = (0.0, 0.0);
    // The last control point, for the smooth-curve shorthands.
    let mut control: Option<(char, Point)> = None;

    while let Some(token) = tokens.next() {
        let Token::Command(command) = *token else { return None };
        let relative = command.is_ascii_lowercase();
        let kind = command.to_ascii_uppercase();
        if kind == 'Z' {
            total += shoelace(&outline);
            outline.clear();
            current = start;
            control = None;
            continue;
        }
        let arity = match kind {
            'M' | 'L' | 'T' => 2,
            'H' | 'V' => 1,
            'C' => 6,
            'S' | 'Q' => 4,
            _ => return None,
        };
        let mut first = true;
        // A command letter is followed by one or more full sets of arguments.
        while first || matches!(tokens.peek(), Some(Token::Number(_))) {
            let mut args = [0.0; 6];
            for arg in args.iter_mut().take(arity) {
                let Some(Token::Number(value)) = tokens.next() else { return None };
                *arg = *value;
            }
            let point = |x: f64, y: f64| if relative { (current.0 + x, current.1 + y) } else { (x, y) };
            match kind {
                'M' if first => {
                    total += shoelace(&outline);
                    outline.clear();
                    current = point(args[0], args[1]);
                    start = current;
                    outline.push(current);
                    control = None;
                }
                'M' | 'L' => {
                    current = point(args[0], args[1]);
                    outline.push(current);
                    control = None;
                }
                'H' => {
                    current = (if relative { current.0 + args[0] } else { args[0] }, current.1);
                    outline.push(current);
                    control = None;
                }
                'V' => {
                    current = (current.0, if relative { current.1 + args[0] } else { args[0] });
                    outline.push(current);
                    control = None;
                }
                'C' | 'S' => {
                    let (c1, c2, end) = if kind == 'C' {
                        (point(args[0], args[1]), point(args[2], args[3]), point(args[4], args[5]))
                    } else {
                        let reflected = match control {
                            Some(('C', c)) => (2.0 * current.0 - c.0, 2.0 * current.1 - c.1),
                            _ => current,
                        };
                        (reflected, point(args[0], args[1]), point(args[2], args[3]))
                    };
                    for step in 1..=STEPS {
                        let t = step as f64 / STEPS as f64;
                        let u = 1.0 - t;
                        let mix = |a: f64, b: f64, c: f64, d: f64| {
                            u * u * u * a + 3.0 * u * u * t * b + 3.0 * u * t * t * c + t * t * t * d
                        };
                        outline.push((mix(current.0, c1.0, c2.0, end.0), mix(current.1, c1.1, c2.1, end.1)));
                    }
                    current = end;
                    control = Some(('C', c2));
                }
                'Q' | 'T' => {
                    let (c, end) = if kind == 'Q' {
                        (point(args[0], args[1]), point(args[2], args[3]))
                    } else {
                        let reflected = match control {
                            Some(('Q', c)) => (2.0 * current.0 - c.0, 2.0 * current.1 - c.1),
                            _ => current,
                        };
                        (reflected, point(args[0], args[1]))
                    };
                    for step in 1..=STEPS {
                        let t = step as f64 / STEPS as f64;
                        let u = 1.0 - t;
                        let mix = |a: f64, b: f64, c: f64| u * u * a + 2.0 * u * t * b + t * t * c;
                        outline.push((mix(current.0, c.0, end.0), mix(current.1, c.1, end.1)));
                    }
                    current = end;
                    control = Some(('Q', c));
                }
                _ => return None,
            }
            first = false;
        }
    }
    Some(total + shoelace(&outline))
}

/// Absolute area of a polygon, closing it implicitly as a fill does.
fn shoelace(points: &[Point]) -> f64 {
    let doubled: f64 = points
        .iter()
        .zip(points.iter().cycle().skip(1))
        .map(|(a, b)| a.0 * b.1 - b.0 * a.1)
        .sum();
    doubled.abs() / 2.0
}

#[derive(Debug, Clone, Copy, PartialEq)]
enum Token {
    Command(char),
    Number(f64),
}

/// Splits path data into commands and numbers. Compact forms such as `c-2.6-.02-4.24,.13` have no
/// separator between numbers, so numbers are scanned character by character.
fn tokenize(d: &str) -> Option<Vec<Token>> {
    let bytes = d.as_bytes();
    let mut tokens = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        let c = bytes[i] as char;
        if c.is_ascii_whitespace() || c == ',' {
            i += 1;
        } else if c.is_ascii_alphabetic() {
            tokens.push(Token::Command(c));
            i += 1;
        } else {
            let begin = i;
            if c == '-' || c == '+' {
                i += 1;
            }
            let mut seen_dot = false;
            while i < bytes.len() {
                match bytes[i] {
                    b'0'..=b'9' => i += 1,
                    b'.' if !seen_dot => {
                        seen_dot = true;
                        i += 1;
                    }
                    b'e' | b'E'
                        if bytes.get(i + 1).is_some_and(|next| {
                            next.is_ascii_digit() || *next == b'-' || *next == b'+'
                        }) =>
                    {
                        // An exponent ends the mantissa: no further dot is allowed.
                        seen_dot = true;
                        i += 2;
                    }
                    _ => break,
                }
            }
            tokens.push(Token::Number(d[begin..i].parse().ok()?));
        }
    }
    Some(tokens)
}
