//! System tray icon so closing the main window keeps Sonolect running in the
//! background (visible under "Show hidden icons" on Windows).
//!
//! The main window describes what the icon, its tooltip and its menu say
//! (`tray_update`), in the interface language and only when something changed.
//! Open and Quit work without it.

use serde::Deserialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::image::Image;
use tauri::menu::{
    CheckMenuItem, CheckMenuItemBuilder, IsMenuItem, Menu, MenuItem, MenuItemBuilder,
    PredefinedMenuItem, Submenu,
};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Runtime};

const TRAY_ID: &str = "sonolect-tray";
const OPEN: &str = "open";
const QUIT: &str = "quit";
/// Windows cuts a tooltip after 127 characters, in the middle of one if need be.
const TOOLTIP_MAX: usize = 127;

static TRAY_AVAILABLE: AtomicBool = AtomicBool::new(false);
static QUITTING: AtomicBool = AtomicBool::new(false);

pub fn is_available() -> bool {
    TRAY_AVAILABLE.load(Ordering::SeqCst)
}

pub fn is_quitting() -> bool {
    QUITTING.load(Ordering::SeqCst)
}

/// Closing the main window hides it instead of exiting whenever the tray icon
/// is available and the user did not explicitly choose Quit.
pub fn should_hide_on_close(quitting: bool, tray_available: bool) -> bool {
    !quitting && tray_available
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TrayState {
    Idle,
    Listening,
    Working,
    Problem,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "lowercase", tag = "kind")]
pub enum TrayItem {
    Line,
    Action {
        id: String,
        label: String,
        enabled: bool,
    },
    Choice {
        id: String,
        label: String,
        checked: bool,
    },
    Menu {
        id: String,
        label: String,
        items: Vec<TrayItem>,
    },
}

/// Everything the tray shows.
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct TrayView {
    state: TrayState,
    tooltip: String,
    items: Vec<TrayItem>,
    /// The tooltip once the page can say nothing more.
    #[serde(default)]
    stopped: Option<String>,
}

impl TrayView {
    /// Until the main window has said what it is, and in which language.
    fn at_start() -> Self {
        let action = |id: &str, label: &str| TrayItem::Action {
            id: id.to_owned(),
            label: label.to_owned(),
            enabled: true,
        };
        TrayView {
            state: TrayState::Idle,
            tooltip: "Sonolect".to_owned(),
            items: vec![
                action("toggle", "Start / stop dictation"),
                TrayItem::Line,
                action(OPEN, "Open Sonolect"),
                action(QUIT, "Quit Sonolect"),
            ],
            stopped: None,
        }
    }

    /// The page crashed too often: what is left without it.
    fn without_page(&self) -> Self {
        let still_works = |item: &&TrayItem| matches!(item, TrayItem::Action { id, .. } if id == OPEN || id == QUIT);
        TrayView {
            state: TrayState::Problem,
            tooltip: self.stopped.clone().unwrap_or_else(|| {
                "Sonolect has stopped working. Open it to start it again.".to_owned()
            }),
            items: self.items.iter().filter(still_works).cloned().collect(),
            stopped: self.stopped.clone(),
        }
    }
}

/// The kinds and names of the items, without what they say. A menu whose
/// shape stays is changed in place, so that it can stay open meanwhile.
fn shape(items: &[TrayItem], out: &mut Vec<String>) {
    for item in items {
        match item {
            TrayItem::Line => out.push("-".to_owned()),
            TrayItem::Action { id, .. } => out.push(format!("a {id}")),
            TrayItem::Choice { id, .. } => out.push(format!("c {id}")),
            TrayItem::Menu { id, items, .. } => {
                out.push(format!("m {id} {}", items.len()));
                shape(items, out);
            }
        }
    }
}

fn same_shape(one: &[TrayItem], other: &[TrayItem]) -> bool {
    let (mut a, mut b) = (Vec::new(), Vec::new());
    shape(one, &mut a);
    shape(other, &mut b);
    a == b
}

fn has_action(items: &[TrayItem], wanted: &str) -> bool {
    items
        .iter()
        .any(|item| matches!(item, TrayItem::Action { id, .. } if id == wanted))
}

/// A menu takes "&" as the mark of an access key; the name of a microphone
/// can have one.
fn plain_label(label: &str) -> String {
    label.replace('&', "&&")
}

fn short_tooltip(text: &str) -> String {
    let mut units = 0;
    text.chars()
        .take_while(|character| {
            units += character.len_utf16();
            units <= TOOLTIP_MAX
        })
        .collect()
}

/// The marks differ in shape as well as in colour.
enum Mark {
    Disc,
    Ring,
    Diamond,
}

impl TrayState {
    fn mark(self) -> Option<(Mark, [u8; 3])> {
        match self {
            TrayState::Idle => None,
            TrayState::Listening => Some((Mark::Disc, [240, 62, 62])),
            TrayState::Working => Some((Mark::Ring, [77, 163, 255])),
            TrayState::Problem => Some((Mark::Diamond, [255, 176, 32])),
        }
    }
}

/// Draws the mark of a state in the bottom right corner of an RGBA picture,
/// with a clear gap around it so that it stands out from the icon.
fn draw_mark(rgba: &mut [u8], width: u32, height: u32, mark: &Mark, colour: [u8; 3]) {
    let side = width.min(height) as f32;
    let radius = side * 0.27;
    let gap = (side / 16.0).max(1.0);
    let (centre_x, centre_y) = (width as f32 - radius, height as f32 - radius);
    // How much of a pixel lies inside an edge that is `distance` away.
    let inside = |distance: f32| (distance + 0.5).clamp(0.0, 1.0);
    for (index, pixel) in rgba.as_chunks_mut::<4>().0.iter_mut().enumerate() {
        let x = (index as u32 % width) as f32 + 0.5 - centre_x;
        let y = (index as u32 / width) as f32 + 0.5 - centre_y;
        let away = match mark {
            Mark::Diamond => (x.abs() + y.abs()) * 0.8,
            Mark::Disc | Mark::Ring => x.hypot(y),
        };
        let cleared = inside(radius + gap - away);
        if cleared == 0.0 {
            continue;
        }
        let mut covered = inside(radius - away);
        if matches!(mark, Mark::Ring) {
            covered *= 1.0 - inside(radius * 0.5 - away);
        }
        let alpha = f32::from(pixel[3]) * (1.0 - cleared);
        let mixed = covered * 255.0 + alpha * (1.0 - covered);
        if mixed > 0.0 {
            for (channel, wanted) in pixel.iter_mut().zip(colour) {
                let kept = f32::from(*channel) * alpha * (1.0 - covered);
                *channel = ((f32::from(wanted) * covered * 255.0 + kept) / mixed).round() as u8;
            }
        }
        pixel[3] = mixed.round() as u8;
    }
}

fn icon_for(base: &Image<'_>, state: TrayState) -> Image<'static> {
    let (width, height) = (base.width(), base.height());
    let mut rgba = base.rgba().to_vec();
    if let Some((mark, colour)) = state.mark() {
        draw_mark(&mut rgba, width, height, &mark, colour);
    }
    Image::new_owned(rgba, width, height)
}

/// The icon without a mark.
fn plain_icon<R: Runtime>(app: &AppHandle<R>) -> Option<Image<'_>> {
    #[cfg(target_os = "windows")]
    if let Some(icon) = crate::app_icon::for_tray() {
        return Some(icon);
    }
    app.default_window_icon().cloned()
}

enum Shown<R: Runtime> {
    Action(MenuItem<R>),
    Choice(CheckMenuItem<R>),
    Menu(Submenu<R>),
}

/// The menu on screen and what it says.
struct TrayMenu<R: Runtime> {
    view: TrayView,
    items: HashMap<String, Shown<R>>,
    menu: Menu<R>,
    /// The menu before, which can still be open when a new one replaces it.
    before: Option<Menu<R>>,
}

type SharedMenu<R> = Mutex<TrayMenu<R>>;

fn build_items<R: Runtime>(
    app: &AppHandle<R>,
    items: &[TrayItem],
    shown: &mut HashMap<String, Shown<R>>,
) -> tauri::Result<Vec<Box<dyn IsMenuItem<R>>>> {
    let mut built: Vec<Box<dyn IsMenuItem<R>>> = Vec::new();
    for item in items {
        match item {
            TrayItem::Line => built.push(Box::new(PredefinedMenuItem::separator(app)?)),
            TrayItem::Action { id, label, enabled } => {
                let entry = MenuItemBuilder::with_id(id, plain_label(label))
                    .enabled(*enabled)
                    .build(app)?;
                shown.insert(id.clone(), Shown::Action(entry.clone()));
                built.push(Box::new(entry));
            }
            TrayItem::Choice { id, label, checked } => {
                let entry = CheckMenuItemBuilder::with_id(id, plain_label(label))
                    .checked(*checked)
                    .build(app)?;
                shown.insert(id.clone(), Shown::Choice(entry.clone()));
                built.push(Box::new(entry));
            }
            TrayItem::Menu { id, label, items } => {
                let inner = build_items(app, items, shown)?;
                let inner: Vec<&dyn IsMenuItem<R>> = inner.iter().map(AsRef::as_ref).collect();
                let entry = Submenu::with_id_and_items(app, id, plain_label(label), true, &inner)?;
                shown.insert(id.clone(), Shown::Menu(entry.clone()));
                built.push(Box::new(entry));
            }
        }
    }
    Ok(built)
}

/// A menu that is shown once, as the bubble's is. What is chosen there
/// arrives where the choices of the tray do.
pub fn passing_menu<R: Runtime>(app: &AppHandle<R>, items: &[TrayItem]) -> tauri::Result<Menu<R>> {
    let built = build_items(app, items, &mut HashMap::new())?;
    let built: Vec<&dyn IsMenuItem<R>> = built.iter().map(AsRef::as_ref).collect();
    Menu::with_items(app, &built)
}

fn build_menu<R: Runtime>(app: &AppHandle<R>, view: TrayView) -> tauri::Result<TrayMenu<R>> {
    let mut items = HashMap::new();
    let built = build_items(app, &view.items, &mut items)?;
    let built: Vec<&dyn IsMenuItem<R>> = built.iter().map(AsRef::as_ref).collect();
    Ok(TrayMenu {
        menu: Menu::with_items(app, &built)?,
        view,
        items,
        before: None,
    })
}

/// Gives the items on screen what they are to say now.
fn change_items<R: Runtime>(
    shown: &HashMap<String, Shown<R>>,
    items: &[TrayItem],
) -> tauri::Result<()> {
    for item in items {
        match item {
            TrayItem::Line => {}
            TrayItem::Action { id, label, enabled } => {
                if let Some(Shown::Action(entry)) = shown.get(id) {
                    entry.set_text(plain_label(label))?;
                    entry.set_enabled(*enabled)?;
                }
            }
            TrayItem::Choice { id, label, checked } => {
                if let Some(Shown::Choice(entry)) = shown.get(id) {
                    entry.set_text(plain_label(label))?;
                    entry.set_checked(*checked)?;
                }
            }
            TrayItem::Menu { id, label, items } => {
                if let Some(Shown::Menu(entry)) = shown.get(id) {
                    entry.set_text(plain_label(label))?;
                }
                change_items(shown, items)?;
            }
        }
    }
    Ok(())
}

fn lock<R: Runtime>(menu: &SharedMenu<R>) -> std::sync::MutexGuard<'_, TrayMenu<R>> {
    menu.lock().unwrap_or_else(|broken| broken.into_inner())
}

/// What the tray shows from now on. It also says that the main window
/// listens to what is chosen there. Not `async`: menus are made on the main
/// thread, and one description must not overtake another.
#[tauri::command]
pub fn tray_update(app: AppHandle, view: TrayView) -> Result<(), String> {
    crate::command_line::page_ready(&app);
    show(&app, view).map_err(|error| error.to_string())
}

/// Shows that Sonolect does nothing any more, and how to change that.
pub fn page_is_dead(app: &AppHandle) {
    let app = app.clone();
    // Menus are made on the main thread.
    let _ = app.clone().run_on_main_thread(move || {
        let view = app
            .try_state::<SharedMenu<tauri::Wry>>()
            .map(|shared| lock(&shared).view.without_page());
        if let Some(view) = view {
            let _ = show(&app, view);
        }
    });
}

fn show<R: Runtime>(app: &AppHandle<R>, view: TrayView) -> tauri::Result<()> {
    let (Some(tray), Some(shared)) = (app.tray_by_id(TRAY_ID), app.try_state::<SharedMenu<R>>())
    else {
        // No tray here, as on a Linux desktop without one.
        return Ok(());
    };
    // Whatever the page sends, there is a way to open Sonolect and to end it.
    if !has_action(&view.items, OPEN) || !has_action(&view.items, QUIT) {
        return Ok(());
    }
    let mut current = lock(&shared);
    if current.view.state != view.state {
        if let Some(icon) = plain_icon(app) {
            tray.set_icon(Some(icon_for(&icon, view.state)))?;
        }
    }
    if current.view.tooltip != view.tooltip {
        tray.set_tooltip(Some(short_tooltip(&view.tooltip)))?;
    }
    if same_shape(&current.view.items, &view.items) {
        change_items(&current.items, &view.items)?;
        current.view = view;
    } else {
        let mut next = build_menu(app, view)?;
        tray.set_menu(Some(next.menu.clone()))?;
        next.before = Some(current.menu.clone());
        *current = next;
    }
    Ok(())
}

/// Ends Sonolect for good, instead of hiding its window.
pub fn quit<R: Runtime>(app: &AppHandle<R>) {
    QUITTING.store(true, Ordering::SeqCst);
    app.exit(0);
}

fn chosen<R: Runtime>(app: &AppHandle<R>, id: &str) {
    match id {
        OPEN => {
            let _ = crate::bubble::show_main(app);
        }
        QUIT => quit(app),
        _ => {
            // A click ticks or unticks the item by itself; what is chosen is
            // what the page says next.
            if let Some(shared) = app.try_state::<SharedMenu<R>>() {
                let current = lock(&shared);
                let _ = change_items(&current.items, &current.view.items);
            }
            crate::command_line::tell_page(app, id);
        }
    }
}

/// Installs the system tray icon and menu. On headless environments without a
/// status notifier daemon, leaves `TRAY_AVAILABLE` false so closing still exits.
pub fn install<R: Runtime>(app: &AppHandle<R>) {
    // Also without a tray: the bubble has a menu too.
    app.on_menu_event(|app, event| chosen(app, event.id().as_ref()));
    let Ok(menu) = build_menu(app, TrayView::at_start()) else {
        return;
    };
    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(&menu.view.tooltip)
        .menu(&menu.menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            }
            | TrayIconEvent::DoubleClick {
                button: MouseButton::Left,
                ..
            } = event
            {
                let _ = crate::bubble::show_main(tray.app_handle());
            }
        });

    if let Some(icon) = plain_icon(app) {
        builder = builder.icon(icon);
    }

    if builder.build(app).is_ok() {
        app.manage::<SharedMenu<R>>(Mutex::new(menu));
        TRAY_AVAILABLE.store(true, Ordering::SeqCst);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hides_on_close_only_when_tray_is_available_and_not_quitting() {
        assert!(should_hide_on_close(false, true));
        assert!(!should_hide_on_close(true, true));
        assert!(!should_hide_on_close(false, false));
        assert!(!should_hide_on_close(true, false));
    }

    #[test]
    fn without_a_page_it_can_be_opened_and_ended() {
        let mut view = TrayView::at_start();
        let english = view.without_page();
        assert!(english.tooltip.contains("stopped"));
        view.stopped = Some("Sonolect s’est arrêté.".to_owned());
        let view = view.without_page();
        assert_eq!(view.state, TrayState::Problem);
        assert_eq!(view.tooltip, "Sonolect s’est arrêté.");
        assert_eq!(view.items.len(), 2);
        assert!(has_action(&view.items, OPEN) && has_action(&view.items, QUIT));
    }

    #[test]
    fn reads_what_the_page_sends() {
        let view: TrayView = serde_json::from_value(serde_json::json!({
            "state": "listening",
            "tooltip": "Sonolect : à l’écoute",
            "items": [
                { "kind": "action", "id": "toggle", "label": "Arrêter", "enabled": true },
                { "kind": "line" },
                { "kind": "menu", "id": "microphones", "label": "Microphone", "items": [
                    { "kind": "choice", "id": "microphone:", "label": "Par défaut", "checked": true }
                ] }
            ]
        }))
        .unwrap();
        assert_eq!(view.state, TrayState::Listening);
        assert_eq!(view.items.len(), 3);
        assert!(has_action(&view.items, "toggle"));
        assert!(!has_action(&view.items, OPEN));
    }

    #[test]
    fn starts_with_a_way_in_and_a_way_out() {
        let view = TrayView::at_start();
        assert!(has_action(&view.items, OPEN));
        assert!(has_action(&view.items, QUIT));
    }

    #[test]
    fn a_new_text_or_tick_keeps_the_shape_and_a_new_item_does_not() {
        let microphones = |names: &[&str], chosen: usize| {
            vec![TrayItem::Menu {
                id: "microphones".to_owned(),
                label: "Microphone".to_owned(),
                items: names
                    .iter()
                    .enumerate()
                    .map(|(index, name)| TrayItem::Choice {
                        id: format!("microphone:{name}"),
                        label: (*name).to_owned(),
                        checked: index == chosen,
                    })
                    .collect(),
            }]
        };
        let one = microphones(&["desk", "headset"], 0);
        assert!(same_shape(&one, &microphones(&["desk", "headset"], 1)));
        assert!(!same_shape(&one, &microphones(&["desk"], 0)));
        assert!(!same_shape(&one, &microphones(&["desk", "camera"], 0)));
    }

    #[test]
    fn a_name_keeps_its_ampersand() {
        assert_eq!(plain_label("Headset (B&O)"), "Headset (B&&O)");
    }

    #[test]
    fn a_long_tooltip_is_cut_between_characters() {
        assert_eq!(short_tooltip("Sonolect"), "Sonolect");
        let long = short_tooltip(&"𝄞".repeat(100));
        assert_eq!(long.encode_utf16().count(), 126);
    }

    fn pixel(rgba: &[u8], width: u32, x: u32, y: u32) -> [u8; 4] {
        let at = ((y * width + x) * 4) as usize;
        [rgba[at], rgba[at + 1], rgba[at + 2], rgba[at + 3]]
    }

    #[test]
    fn marks_the_corner_and_leaves_the_rest_of_the_icon() {
        for size in [16_u32, 20, 32, 512] {
            let base =
                Image::new_owned([10, 20, 30, 255].repeat((size * size) as usize), size, size);
            let centre = size - (size as f32 * 0.27) as u32 - 1;
            let listening = icon_for(&base, TrayState::Listening);
            assert_eq!(
                pixel(listening.rgba(), size, centre, centre),
                [240, 62, 62, 255]
            );
            assert_eq!(pixel(listening.rgba(), size, 0, 0), [10, 20, 30, 255]);
            assert_eq!(
                pixel(listening.rgba(), size, size - 1, 0),
                [10, 20, 30, 255]
            );
            // The middle of the ring is clear, the diamond's is not.
            let working = icon_for(&base, TrayState::Working);
            assert_eq!(pixel(working.rgba(), size, centre, centre)[3], 0);
            let problem = icon_for(&base, TrayState::Problem);
            assert_eq!(
                pixel(problem.rgba(), size, centre, centre),
                [255, 176, 32, 255]
            );
            assert_eq!(icon_for(&base, TrayState::Idle).rgba(), base.rgba());
        }
    }
}
