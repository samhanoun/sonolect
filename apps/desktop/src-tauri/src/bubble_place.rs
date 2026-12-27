//! Where the bubble sits: on an edge of the screen, at a place of its own on
//! each screen. Numbers in and out, so that it is tested without a window.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Between the bubble and the edge of the screen, or of the taskbar.
const MARGIN: f64 = 18.0;
/// So close to the middle of an edge, the bubble goes to the middle.
const MIDDLE: f64 = 0.04;
/// Below the top of its window, in logical pixels: the middle of the small
/// pill, and of the one that has a line of text under it. The page draws them
/// there (`dictation-bubble.css`), so the pill stays where it is on a side
/// edge when it grows.
const SMALL_PILL: f64 = 20.0;
const PILL: f64 = 30.0;
const SMALL_WINDOW: f64 = 40.0;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Edge {
    #[default]
    Bottom,
    Top,
    Left,
    Right,
}

/// A place on an edge: `along` goes from 0, left or on top, to 1.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Place {
    pub edge: Edge,
    pub along: f64,
}

impl Place {
    pub fn middle_of(edge: Edge) -> Self {
        Self { edge, along: 0.5 }
    }
}

/// The part of a screen that windows can use, in physical pixels.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Screen {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale: f64,
}

/// A window in physical pixels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Spot {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

fn pill_middle(height: f64) -> f64 {
    if height <= SMALL_WINDOW {
        SMALL_PILL
    } else {
        PILL
    }
}

/// Keeps a window of `size` inside, away from the edges. One that is larger
/// than the room there is stays at the start, or in the middle of it.
fn inside(wanted: f64, from: i32, room: u32, size: f64, margin: f64) -> i32 {
    let (from, room) = (f64::from(from), f64::from(room));
    let least = from + margin;
    let most = from + room - size - margin;
    if least <= most {
        wanted.clamp(least, most).round() as i32
    } else {
        (from + (room - size) / 2.0).round() as i32
    }
}

/// Where a window of `width` × `height` logical pixels goes on this screen.
pub fn spot(screen: &Screen, place: Place, width: f64, height: f64) -> Spot {
    let (w, h) = (
        (width * screen.scale).round(),
        (height * screen.scale).round(),
    );
    let margin = (MARGIN * screen.scale).round();
    let (right, bottom) = (
        f64::from(screen.x) + f64::from(screen.width),
        f64::from(screen.y) + f64::from(screen.height),
    );
    let along = place.along.clamp(0.0, 1.0);
    let across_x = f64::from(screen.x) + along * f64::from(screen.width) - w / 2.0;
    let across_y =
        f64::from(screen.y) + along * f64::from(screen.height) - pill_middle(height) * screen.scale;
    let x = match place.edge {
        Edge::Bottom | Edge::Top => across_x,
        Edge::Left => f64::from(screen.x) + margin,
        Edge::Right => right - w - margin,
    };
    let y = match place.edge {
        Edge::Left | Edge::Right => across_y,
        Edge::Top => f64::from(screen.y) + margin,
        Edge::Bottom => bottom - h - margin,
    };
    Spot {
        x: inside(x, screen.x, screen.width, w, margin),
        // A screen that is too low shows the pill, not the text under it.
        y: inside(y, screen.y, screen.height, h, margin).max(screen.y),
        width: w as u32,
        height: h as u32,
    }
}

/// The place on the nearest edge for a bubble that was let go here.
pub fn nearest(screen: &Screen, let_go: Spot) -> Place {
    let logical_height = f64::from(let_go.height) / screen.scale;
    let x = f64::from(let_go.x) + f64::from(let_go.width) / 2.0 - f64::from(screen.x);
    let y = f64::from(let_go.y) + pill_middle(logical_height) * screen.scale - f64::from(screen.y);
    let (width, height) = (
        f64::from(screen.width).max(1.0),
        f64::from(screen.height).max(1.0),
    );
    let (edge, _) = [
        (Edge::Bottom, height - y),
        (Edge::Top, y),
        (Edge::Left, x),
        (Edge::Right, width - x),
    ]
    .into_iter()
    .min_by(|(_, one), (_, other)| one.total_cmp(other))
    .unwrap_or_default();
    let along = match edge {
        Edge::Bottom | Edge::Top => x / width,
        Edge::Left | Edge::Right => y / height,
    }
    .clamp(0.0, 1.0);
    Place {
        edge,
        along: if (along - 0.5).abs() <= MIDDLE {
            0.5
        } else {
            along
        },
    }
}

/// The screen the bubble comes up on.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Follows {
    /// The one with the window in front: the text goes in there.
    #[default]
    Window,
    /// The one with the pointer.
    Mouse,
}

/// Where the bubble was put, by the name of the screen.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Places {
    /// Files from before this choice have none. The places in them are those
    /// of each screen, so they hold on whichever the bubble comes up.
    pub follows: Follows,
    /// The edge on every screen where it was not moved.
    pub edge: Edge,
    pub screens: BTreeMap<String, Place>,
}

impl Places {
    /// A file that cannot be read puts the bubble back.
    pub fn read(saved: &str) -> Self {
        let mut places: Self = serde_json::from_str(saved).unwrap_or_default();
        places.screens.retain(|_, place| place.along.is_finite());
        places
    }

    /// The middle of `edge` on every screen, and `follows`. What is not given
    /// stays.
    pub fn with(self, edge: Option<Edge>, follows: Option<Follows>) -> Self {
        Self {
            follows: follows.unwrap_or(self.follows),
            edge: edge.unwrap_or(self.edge),
            screens: if edge.is_some() {
                BTreeMap::new()
            } else {
                self.screens
            },
        }
    }

    pub fn on(&self, screen: &str) -> Place {
        self.screens
            .get(screen)
            .copied()
            .unwrap_or(Place::middle_of(self.edge))
    }
}

/// How far into the window the pointer is, in parts of its size.
pub fn held(pointer: (i32, i32), window: Spot) -> (f64, f64) {
    let part = |at: i32, from: i32, size: u32| {
        (f64::from(at - from) / f64::from(size.max(1))).clamp(0.0, 1.0)
    };
    (
        part(pointer.0, window.x, window.width),
        part(pointer.1, window.y, window.height),
    )
}

/// Where a window of this size goes to be held there. Its size changes under
/// way on a screen with another scale, or when a dictation starts.
pub fn under(pointer: (i32, i32), size: (u32, u32), held: (f64, f64)) -> (i32, i32) {
    let start = |at: i32, size: u32, part: f64| at - (f64::from(size) * part).round() as i32;
    (
        start(pointer.0, size.0, held.0),
        start(pointer.1, size.1, held.1),
    )
}

/// A point on the way from one spot to the next. `done` goes from 0 to 1.
pub fn on_the_way(from: (i32, i32), to: (i32, i32), done: f64) -> (i32, i32) {
    let eased = 1.0 - (1.0 - done.clamp(0.0, 1.0)).powi(3);
    let between = |from: i32, to: i32| from + (f64::from(to - from) * eased).round() as i32;
    (between(from.0, to.0), between(from.1, to.1))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stays_under_the_pointer_when_its_size_changes() {
        let window = Spot {
            x: 100,
            y: 200,
            width: 264,
            height: 80,
        };
        let part = held((166, 240), window);
        assert_eq!(under((166, 240), (264, 80), part), (100, 200));
        // Half as large, on a screen with half the scale.
        assert_eq!(under((166, 240), (132, 40), part), (133, 220));
        // The pointer was faster than the first step.
        assert_eq!(held((90, 300), window), (0.0, 1.0));
    }

    const SMALL: (f64, f64) = (132.0, 40.0);
    const LARGE: (f64, f64) = (300.0, 92.0);

    fn screen(x: i32, y: i32, width: u32, height: u32, scale: f64) -> Screen {
        Screen {
            x,
            y,
            width,
            height,
            scale,
        }
    }

    fn origin(screen: &Screen, place: Place, (width, height): (f64, f64)) -> (i32, i32) {
        let spot = spot(screen, place, width, height);
        (spot.x, spot.y)
    }

    const BOTTOM: Place = Place {
        edge: Edge::Bottom,
        along: 0.5,
    };

    #[test]
    fn centres_the_bubble_above_the_bottom_edge() {
        // The taskbar takes 40 of 1080 pixels.
        let desk = screen(0, 0, 1920, 1040, 1.0);
        assert_eq!(origin(&desk, BOTTOM, LARGE), (810, 930));
    }

    #[test]
    fn respects_monitor_offsets_and_their_scale() {
        // Second monitor to the left of the primary one.
        let left = screen(-2560, 0, 2560, 1400, 2.0);
        assert_eq!(origin(&left, BOTTOM, LARGE), (-1580, 1180));
        assert_eq!(
            spot(&left, BOTTOM, 300.0, 92.0),
            Spot {
                x: -1580,
                y: 1180,
                width: 600,
                height: 184
            }
        );
    }

    #[test]
    fn never_goes_above_the_work_area() {
        let low = screen(0, 100, 400, 50, 1.0);
        assert_eq!(origin(&low, BOTTOM, LARGE), (50, 100));
    }

    #[test]
    fn stays_on_its_edge_and_inside() {
        let desk = screen(1920, -300, 2880, 1740, 1.5);
        for edge in [Edge::Bottom, Edge::Top, Edge::Left, Edge::Right] {
            for along in [0.0, 0.1, 0.5, 0.93, 1.0] {
                for (width, height) in [SMALL, LARGE, (300.0, 124.0), (300.0, 156.0)] {
                    let place = Place { edge, along };
                    let at = spot(&desk, place, width, height);
                    let gaps = [
                        desk.y + 1740 - at.y - at.height as i32,
                        at.y - desk.y,
                        at.x - desk.x,
                        desk.x + 2880 - at.x - at.width as i32,
                    ];
                    assert!(gaps.iter().all(|gap| *gap >= 27), "{place:?} {gaps:?}");
                    assert_eq!(gaps[edge as usize], 27, "{place:?}");
                }
            }
        }
    }

    #[test]
    fn the_pill_stays_where_it_is_on_a_side_when_it_grows() {
        let desk = screen(0, 0, 2560, 1400, 1.25);
        let place = Place {
            edge: Edge::Right,
            along: 0.3,
        };
        let middle = |(width, height): (f64, f64)| {
            spot(&desk, place, width, height).y + (pill_middle(height) * 1.25).round() as i32
        };
        assert!((middle(SMALL) - middle(LARGE)).abs() <= 1);
        assert!((middle(SMALL) - 420).abs() <= 1);
    }

    #[test]
    fn goes_to_the_nearest_edge_and_stays_there() {
        let desk = screen(-1920, 0, 1920, 1040, 1.0);
        let at = |x: i32, y: i32| {
            nearest(
                &desk,
                Spot {
                    x: x - 1920 - 66,
                    y: y - 20,
                    width: 132,
                    height: 40,
                },
            )
        };
        assert_eq!(at(960, 1000), BOTTOM);
        assert_eq!(at(1000, 990), BOTTOM, "close to the middle");
        assert_eq!(at(300, 60).edge, Edge::Top);
        assert_eq!(at(70, 500).edge, Edge::Left);
        assert_eq!(at(1890, 260), {
            Place {
                edge: Edge::Right,
                along: 0.25,
            }
        });
        // Beyond the screen, as when it is let go over the taskbar.
        assert_eq!(at(400, 1075).edge, Edge::Bottom);
        // Where it goes is the place it had.
        for place in [at(300, 60), at(70, 500), at(1890, 260)] {
            let settled = spot(&desk, place, 132.0, 40.0);
            let again = nearest(&desk, settled);
            assert_eq!(again.edge, place.edge);
            assert!((again.along - place.along).abs() < 0.001);
        }
    }

    #[test]
    fn each_screen_has_its_place_and_a_new_one_the_usual() {
        let mut places = Places::default();
        assert_eq!(places.on("one"), BOTTOM);
        let mine = Place {
            edge: Edge::Left,
            along: 0.2,
        };
        places.screens.insert("one".to_owned(), mine);
        places.edge = Edge::Top;
        let read = Places::read(&serde_json::to_string(&places).unwrap());
        assert_eq!(read, places);
        assert_eq!(read.on("one"), mine);
        assert_eq!(read.on("two"), Place::middle_of(Edge::Top));
        assert_eq!(Places::read("{ nonsense"), Places::default());
        // A file from before the choice of the screen: its places hold.
        let old = r#"{"edge":"top","screens":{"DISPLAY2":{"edge":"left","along":0.2}}}"#;
        let old = Places::read(old);
        assert_eq!(old.follows, Follows::Window);
        assert_eq!((old.edge, old.on("DISPLAY2").edge), (Edge::Top, Edge::Left));
    }

    #[test]
    fn the_screen_and_the_edge_are_chosen_apart() {
        let moved = Places {
            edge: Edge::Top,
            screens: [("DISPLAY1".to_owned(), BOTTOM)].into(),
            ..Places::default()
        };
        let mouse = moved.clone().with(None, Some(Follows::Mouse));
        assert_eq!(mouse.follows, Follows::Mouse);
        assert_eq!((mouse.edge, &mouse.screens), (Edge::Top, &moved.screens));
        let left = mouse.with(Some(Edge::Left), None);
        assert_eq!(left.follows, Follows::Mouse);
        assert_eq!((left.edge, left.screens.len()), (Edge::Left, 0));
    }

    #[test]
    fn glides_to_where_it_goes() {
        let (from, to) = ((100, 900), (0, 1000));
        assert_eq!(on_the_way(from, to, 0.0), from);
        assert_eq!(on_the_way(from, to, 1.0), to);
        assert_eq!(on_the_way(from, to, 7.0), to);
        let (x, y) = on_the_way(from, to, 0.5);
        assert!(x < 50 && y > 950, "fast first, then slow");
    }
}
