//! Reads the geometry back out of an exported SVG so tests can check where shapes ended up.
#![allow(dead_code)]

/// The box around the outline of one or more paths.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Bounds {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
}

impl Bounds {
    const EMPTY: Self = Self {
        min_x: f64::INFINITY,
        min_y: f64::INFINITY,
        max_x: f64::NEG_INFINITY,
        max_y: f64::NEG_INFINITY,
    };

    fn include(&mut self, x: f64, y: f64) {
        self.min_x = self.min_x.min(x);
        self.min_y = self.min_y.min(y);
        self.max_x = self.max_x.max(x);
        self.max_y = self.max_y.max(y);
    }

    /// True when every edge is within `tolerance` of the box `left, top, right, bottom`.
    pub fn is_close_to(&self, [left, top, right, bottom]: [f64; 4], tolerance: f64) -> bool {
        (self.min_x - left).abs() <= tolerance
            && (self.min_y - top).abs() <= tolerance
            && (self.max_x - right).abs() <= tolerance
            && (self.max_y - bottom).abs() <= tolerance
    }
}

/// The `d` attribute of every path filled with `fill`.
pub fn paths_filled(svg: &str, fill: &str) -> Vec<String> {
    let doc = roxmltree::Document::parse(svg).expect("well-formed SVG");
    doc.root_element()
        .children()
        .filter(|node| node.attribute("fill") == Some(fill))
        .map(|node| node.attribute("d").expect("path data").to_string())
        .collect()
}

/// The box around every path filled with `fill`. Panics when there is no such path.
pub fn bounds_of_fill(svg: &str, fill: &str) -> Bounds {
    let paths = paths_filled(svg, fill);
    assert!(!paths.is_empty(), "no path is filled {fill}: {svg}");
    let mut bounds = Bounds::EMPTY;
    for d in &paths {
        walk(d, |x, y| bounds.include(x, y));
    }
    bounds
}

/// The box around every path in the document.
pub fn bounds_of_all(svg: &str) -> Bounds {
    let doc = roxmltree::Document::parse(svg).expect("well-formed SVG");
    let mut bounds = Bounds::EMPTY;
    for node in doc.root_element().children().filter(|node| node.is_element()) {
        walk(node.attribute("d").expect("path data"), |x, y| bounds.include(x, y));
    }
    bounds
}

/// The box around each path in the document, in document order.
pub fn bounds_of_each(svg: &str) -> Vec<Bounds> {
    let doc = roxmltree::Document::parse(svg).expect("well-formed SVG");
    doc.root_element()
        .children()
        .filter(|node| node.is_element())
        .map(|node| {
            let mut bounds = Bounds::EMPTY;
            walk(node.attribute("d").expect("path data"), |x, y| bounds.include(x, y));
            bounds
        })
        .collect()
}

/// How many subpaths each path in the document has, in document order. A shape with one hole
/// has two.
pub fn subpath_counts(svg: &str) -> Vec<usize> {
    let doc = roxmltree::Document::parse(svg).expect("well-formed SVG");
    doc.root_element()
        .children()
        .filter(|node| node.is_element())
        .map(|node| {
            let d = node.attribute("d").expect("path data");
            d.chars().filter(|c| matches!(c, 'M' | 'm')).count()
        })
        .collect()
}

enum Token {
    Command(char),
    Number(f64),
}

fn tokens(d: &str) -> Vec<Token> {
    let mut tokens = Vec::new();
    let mut number = String::new();
    let flush = |number: &mut String, tokens: &mut Vec<Token>| {
        if !number.is_empty() {
            tokens.push(Token::Number(number.parse().expect("a number in path data")));
            number.clear();
        }
    };
    for c in d.chars() {
        match c {
            '0'..='9' => number.push(c),
            // A second dot or a minus sign starts the next number: `1.5.5` and `1-2` are legal.
            '.' if !number.contains('.') => number.push(c),
            '.' | '-' => {
                flush(&mut number, &mut tokens);
                number.push(c);
            }
            c if c.is_ascii_alphabetic() => {
                flush(&mut number, &mut tokens);
                tokens.push(Token::Command(c));
            }
            _ => flush(&mut number, &mut tokens),
        }
    }
    flush(&mut number, &mut tokens);
    tokens
}

/// How many points of each curve [`walk`] visits.
const CURVE_SAMPLES: u32 = 16;

/// Calls `visit` with absolute positions along the outline of the `M L C Z` path `d`: the end of
/// every segment, and points along every curve, which bulges past the line between its ends.
fn walk(d: &str, mut visit: impl FnMut(f64, f64)) {
    let (mut x, mut y, mut start) = (0.0, 0.0, (0.0, 0.0));
    let mut command = 'M';
    let mut pending: Vec<f64> = Vec::new();
    for token in tokens(d) {
        match token {
            Token::Command(c) => {
                assert!(pending.is_empty(), "command {command} is missing coordinates in {d}");
                command = c;
                if c == 'Z' || c == 'z' {
                    (x, y) = start;
                }
            }
            Token::Number(value) => {
                pending.push(value);
                let needed = match command {
                    'M' | 'm' | 'L' | 'l' => 2,
                    'C' | 'c' => 6,
                    other => panic!("unexpected path command {other} in {d}"),
                };
                if pending.len() < needed {
                    continue;
                }
                let (from_x, from_y) = (x, y);
                let absolute = |index: usize| {
                    if command.is_ascii_lowercase() {
                        (from_x + pending[index], from_y + pending[index + 1])
                    } else {
                        (pending[index], pending[index + 1])
                    }
                };
                if needed == 6 {
                    let (first, second, end) = (absolute(0), absolute(2), absolute(4));
                    for step in 1..CURVE_SAMPLES {
                        let t = f64::from(step) / f64::from(CURVE_SAMPLES);
                        let u = 1.0 - t;
                        let at = |from: f64, first: f64, second: f64, end: f64| {
                            u * u * u * from + 3.0 * u * u * t * first + 3.0 * u * t * t * second + t * t * t * end
                        };
                        visit(at(from_x, first.0, second.0, end.0), at(from_y, first.1, second.1, end.1));
                    }
                }
                (x, y) = absolute(needed - 2);
                pending.clear();
                match command {
                    'M' => (start, command) = ((x, y), 'L'),
                    'm' => (start, command) = ((x, y), 'l'),
                    _ => {}
                }
                visit(x, y);
            }
        }
    }
}
