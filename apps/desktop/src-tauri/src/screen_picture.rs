//! A picture of the window the user is in, or of the whole screen, for a
//! question to the assistant.
//!
//! It is taken only when the user asks for it, or for a question by voice when
//! the settings say so. It stays in the memory of this process: no file, no
//! log and no record ever holds it, and the page of the app gets a small one
//! to show and a number for the rest. `text_engine` puts the picture behind a
//! number into a request, after it has asked whether the request may go.
//!
//! What is sent is cut into strips. A server shrinks a picture that has more
//! pixels than its model takes, and then the model reads wrong digits without
//! a doubt: of 14 questions about two made-up pages, gemma4:12b answered 4
//! with one picture, and 12 to 14 with four strips.
use crate::diagnostics::line;
use crate::target::{App, Kind};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Instant;
use tauri::{ipc::Response, AppHandle};

/// More is made smaller. A screen of 2560 x 1440 at 150 % has 1.64 million
/// once its text has the usual size, and can still be read well with this.
const MOST_PIXELS: f64 = 1_500_000.0;
/// Of one strip. Ollama takes 645,120 for Gemma and shrinks what has more.
const STRIP_PIXELS: usize = 500_000;
/// A line of text that is cut is whole in the next strip.
const OVERLAP: usize = 20;
/// What the page shows.
const SMALL: (f64, f64) = (480.0, 300.0);
/// As many conversations as somebody goes back to.
const MOST_KEPT: usize = 6;
/// A model that looks closest makes one token of 28 x 28 pixels.
const PIXELS_A_TOKEN: usize = 28 * 28;

const NO_APP: &str = "No app is in front.";
const GONE: &str = "The picture is no longer there. Take it again.";
const FAILED: &str = "The picture could not be taken.";

#[derive(Deserialize, Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum What {
    Window,
    Screen,
}

/// What the page knows of a picture.
#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Taken {
    id: u32,
    what: What,
    /// What it takes of the context of a model, at most.
    tokens: u32,
    app: Option<App>,
    /// The window it is of, for a text that goes there.
    target: Option<u32>,
}

/// Three bytes a pixel, from the top left.
#[derive(Clone, PartialEq, Debug)]
struct Pixels {
    width: usize,
    height: usize,
    rgb: Vec<u8>,
}

/// Which pixels of a row make up each new one, and how much of each: most of
/// the one in the middle, and less the farther away. Letters stay sharper than
/// with a plain mean. Of 16 questions about small text, gemma4:12b answered 15
/// with this and 12 with the mean.
fn shares(from: usize, to: usize) -> Vec<(usize, Vec<f32>)> {
    let step = from as f64 / to as f64;
    let reach = step.max(1.0);
    (0..to)
        .map(|at| {
            let middle = (at as f64 + 0.5) * step;
            let first = (middle - reach).floor().max(0.0) as usize;
            let last = ((middle + reach).ceil() as usize).min(from);
            let weights: Vec<f64> = (first..last)
                .map(|pixel| (1.0 - (pixel as f64 + 0.5 - middle).abs() / reach).max(0.0))
                .collect();
            let all: f64 = weights.iter().sum();
            let parts = weights.iter().map(|one| (one / all) as f32).collect();
            (first, parts)
        })
        .collect()
}

impl Pixels {
    /// Only this part of it, as far as it is there.
    fn cropped(&self, left: usize, top: usize, width: usize, height: usize) -> Self {
        let (left, top) = (left.min(self.width), top.min(self.height));
        let width = width.min(self.width - left);
        let height = height.min(self.height - top);
        let rgb = (top..top + height)
            .flat_map(|row| {
                let from = (row * self.width + left) * 3;
                &self.rgb[from..from + width * 3]
            })
            .copied()
            .collect();
        Self { width, height, rgb }
    }

    /// Smaller, in one direction and then in the other.
    fn resized(&self, width: usize, height: usize) -> Self {
        if (width, height) == (self.width, self.height) {
            return self.clone();
        }
        let across = shares(self.width, width);
        let mut rows = vec![0f32; width * self.height * 3];
        for (row, new) in self
            .rgb
            .chunks_exact(self.width * 3)
            .zip(rows.chunks_exact_mut(width * 3))
        {
            for ((first, parts), pixel) in across.iter().zip(new.as_chunks_mut::<3>().0) {
                for (part, old) in parts.iter().zip(row[first * 3..].as_chunks::<3>().0) {
                    for (sum, value) in pixel.iter_mut().zip(old) {
                        *sum += part * f32::from(*value);
                    }
                }
            }
        }
        let mut rgb = Vec::with_capacity(width * height * 3);
        let mut sums = vec![0f32; width * 3];
        for (first, parts) in shares(self.height, height) {
            sums.fill(0.0);
            for (part, row) in parts
                .iter()
                .zip(rows[first * width * 3..].chunks_exact(width * 3))
            {
                for (sum, value) in sums.iter_mut().zip(row) {
                    *sum += part * value;
                }
            }
            rgb.extend(sums.iter().map(|sum| sum.round().clamp(0.0, 255.0) as u8));
        }
        Self { width, height, rgb }
    }

    /// Nothing but black: Windows gives that for a window that does not want
    /// to be in a picture, as password managers and some players do.
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    fn is_black(&self) -> bool {
        self.rgb.iter().all(|value| *value == 0)
    }

    fn png(&self) -> Result<Vec<u8>, String> {
        let mut file = vec![];
        let mut encoder = png::Encoder::new(&mut file, self.width as u32, self.height as u32);
        encoder.set_color(png::ColorType::Rgb);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_compression(png::Compression::Fast);
        encoder
            .write_header()
            .and_then(|mut writer| writer.write_image_data(&self.rgb))
            .map_err(|_| FAILED)?;
        Ok(file)
    }
}

/// The size that is sent: the text as large as on a screen without scaling,
/// and no more than `most` pixels.
fn sent_size(width: usize, height: usize, scale: f64, most: f64) -> (usize, usize) {
    let (wide, high) = (width as f64, height as f64);
    let by = (1.0 / scale.max(1.0)).min((most / (wide * high)).sqrt());
    let size = |length: f64| ((length * by).round() as usize).max(1);
    (size(wide), size(high))
}

/// Where each strip begins, and how high it is.
fn strips(width: usize, height: usize) -> Vec<(usize, usize)> {
    let count = (width * height).div_ceil(STRIP_PIXELS).clamp(1, height);
    (0..count)
        .map(|at| {
            let end = height * (at + 1) / count;
            let begin = (height * at / count).saturating_sub(if at > 0 { OVERLAP } else { 0 });
            (begin, end - begin)
        })
        .collect()
}

/// A picture as it is kept.
struct Picture {
    id: u32,
    /// PNG in base 64, as every server takes it. From top to bottom.
    strips: Arc<[String]>,
    /// The same in one piece, for a server that takes one picture only.
    whole: Arc<[String]>,
    /// PNG for the page.
    small: Vec<u8>,
    /// Taken without the user having seen it: it goes to no other computer.
    by_itself: bool,
}

#[derive(Default)]
struct Kept {
    last: u32,
    pictures: VecDeque<Picture>,
}

fn kept() -> MutexGuard<'static, Kept> {
    static KEPT: Mutex<Kept> = Mutex::new(Kept {
        last: 0,
        pictures: VecDeque::new(),
    });
    KEPT.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Gets a picture ready and keeps it. Returns its number, and its tokens.
fn keep(pixels: &Pixels, scale: f64, by_itself: bool) -> Result<(u32, u32), String> {
    let (width, height) = sent_size(pixels.width, pixels.height, scale, MOST_PIXELS);
    let sent = pixels.resized(width, height);
    let places = strips(width, height);
    let whole = (places.len() > 1).then_some((0, height));
    // Each on a thread of its own: most of the time goes into the PNG.
    let mut strips = std::thread::scope(|threads| {
        let works: Vec<_> = places
            .iter()
            .chain(&whole)
            .map(|(top, height)| {
                let strip = sent.cropped(0, *top, width, *height);
                threads.spawn(move || strip.png().map(|file| STANDARD.encode(file)))
            })
            .collect();
        works
            .into_iter()
            .map(|work| work.join().unwrap_or_else(|_| Err(FAILED.into())))
            .collect::<Result<Vec<_>, _>>()
    })?;
    let whole = strips.split_off(places.len());
    let strips: Arc<[String]> = strips.into();
    let whole = if whole.is_empty() {
        strips.clone()
    } else {
        whole.into()
    };
    let by = (SMALL.0 / width as f64)
        .min(SMALL.1 / height as f64)
        .min(1.0);
    let small = |length: usize| ((length as f64 * by).round() as usize).max(1);
    let small = sent.resized(small(width), small(height)).png()?;
    let tokens = places
        .iter()
        .map(|(_, height)| (width * height).div_ceil(PIXELS_A_TOKEN) + 8)
        .sum::<usize>() as u32;
    let mut kept = kept();
    kept.last = kept.last.wrapping_add(1);
    let id = kept.last;
    if kept.pictures.len() == MOST_KEPT {
        kept.pictures.pop_front();
    }
    kept.pictures.push_back(Picture {
        id,
        strips,
        whole,
        small,
        by_itself,
    });
    Ok((id, tokens))
}

fn with<T>(id: u32, read: impl FnOnce(&Picture) -> T) -> Result<T, String> {
    kept()
        .pictures
        .iter()
        .find(|picture| picture.id == id)
        .map(read)
        .ok_or_else(|| GONE.to_owned())
}

/// The strips of a picture, for a request to a model.
pub(crate) fn strips_of(id: u32) -> Result<Arc<[String]>, String> {
    with(id, |picture| picture.strips.clone())
}

/// The picture in one piece, as a list of one.
pub(crate) fn whole_of(id: u32) -> Result<Arc<[String]>, String> {
    with(id, |picture| picture.whole.clone())
}

/// Whether the user has not seen this one: then it stays on this computer.
pub(crate) fn must_stay(id: u32) -> Result<bool, String> {
    with(id, |picture| picture.by_itself)
}

/// For the tests that need a picture: nobody else forgets it meanwhile.
#[cfg(test)]
pub(crate) fn kept_alone(
    width: usize,
    height: usize,
    by_itself: bool,
) -> (MutexGuard<'static, ()>, u32) {
    static ALONE: Mutex<()> = Mutex::new(());
    let alone = ALONE.lock().unwrap_or_else(PoisonError::into_inner);
    let rgb = vec![200; width * height * 3];
    let (id, _) = keep(&Pixels { width, height, rgb }, 1.0, by_itself).unwrap();
    (alone, id)
}

/// Takes a picture of the window the user is in or was in last, or of the
/// screen that window is on. `target` names another window than that one, and
/// `by_itself` says that the user will not see it before it is sent.
#[tauri::command]
pub async fn screen_picture_take(
    app: AppHandle,
    what: What,
    target: Option<u32>,
    by_itself: Option<bool>,
) -> Result<Taken, String> {
    let started = Instant::now();
    let taken = tauri::async_runtime::spawn_blocking(move || {
        let (pixels, scale, from) = system::take(&app, what, target)?;
        let (id, tokens) = keep(&pixels, scale, by_itself == Some(true))?;
        Ok::<_, String>(Taken {
            id,
            what,
            tokens,
            target: from.as_ref().map(|(target, _)| *target),
            app: from.and_then(|(_, app)| app),
        })
    })
    .await
    .unwrap_or_else(|_| Err(FAILED.into()))?;
    line("screen picture").ms("ms", started.elapsed()).write();
    Ok(taken)
}

/// A small one, to show what was taken.
#[tauri::command]
pub fn screen_picture_small(id: u32) -> Result<Response, String> {
    with(id, |picture| Response::new(picture.small.clone()))
}

/// Forgets these pictures, or all of them.
#[tauri::command]
pub fn screen_picture_forget(ids: Option<Vec<u32>>) {
    let goes = |picture: &Picture| ids.as_ref().is_none_or(|ids| ids.contains(&picture.id));
    kept().pictures.retain(|picture| !goes(picture));
}

/// The window a picture is of: its number for a paste, and its app.
type From = (u32, Option<App>);

/// Whether there is anything to take a picture of: not of an empty desktop.
fn is_window(app: Option<&App>) -> bool {
    app.is_none_or(|app| app.kind != Kind::Shell)
}

#[cfg(not(target_os = "windows"))]
mod system {
    use super::{is_window, AppHandle, From, Pixels, What, NO_APP};

    pub(super) fn take(
        _app: &AppHandle,
        _what: What,
        _target: Option<u32>,
    ) -> Result<(Pixels, f64, Option<From>), String> {
        // The same order as on Windows, so that nothing here is unused.
        if !is_window(None) {
            return Err(NO_APP.into());
        }
        Err("Pictures of the screen work on Windows only.".into())
    }
}

#[cfg(target_os = "windows")]
mod system {
    use super::{is_window, AppHandle, From, Pixels, What, FAILED, NO_APP};
    use crate::bubble::OutOfPictures;
    use crate::target;
    use std::ffi::c_void;
    use std::ptr::null_mut;
    use std::sync::mpsc;
    use std::time::Duration;
    use windows_sys::Win32::Foundation::{HWND, POINT, RECT};
    use windows_sys::Win32::Graphics::Dwm::{
        DwmFlush, DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS,
    };
    use windows_sys::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GdiFlush, GetDC,
        GetMonitorInfoW, MonitorFromPoint, MonitorFromWindow, ReleaseDC, SelectObject, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, CAPTUREBLT, DIB_RGB_COLORS, HBITMAP, HDC, HGDIOBJ, HMONITOR,
        MONITORINFO, MONITOR_DEFAULTTONEAREST, SRCCOPY,
    };
    use windows_sys::Win32::Storage::Xps::PrintWindow;
    use windows_sys::Win32::UI::HiDpi::{
        GetAwarenessFromDpiAwarenessContext, GetDpiForMonitor, GetDpiForWindow,
        GetWindowDpiAwarenessContext, SetThreadDpiAwarenessContext,
        DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, DPI_AWARENESS_PER_MONITOR_AWARE,
        MDT_EFFECTIVE_DPI,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetCursorPos, GetWindowRect, IsHungAppWindow, IsIconic, PW_RENDERFULLCONTENT,
    };

    /// A window that answers takes a few hundredths of a second.
    const PATIENCE: Duration = Duration::from_secs(4);
    /// Windows gives coordinates up to 32,767.
    const LONGEST_SIDE: i32 = 32_767;

    const MINIMISED: &str = "This window is minimised, so there is nothing to see in it.";
    const HANGS: &str = "This app does not answer at the moment.";
    const HIDES: &str = "This app does not let others take a picture of its window.";

    /// A picture in memory that Windows can draw into.
    struct Canvas {
        dc: HDC,
        bitmap: HBITMAP,
        before: HGDIOBJ,
        bits: *const u8,
        width: i32,
        height: i32,
    }

    impl Canvas {
        fn new(width: i32, height: i32) -> Result<Self, String> {
            if !(1..=LONGEST_SIDE).contains(&width) || !(1..=LONGEST_SIDE).contains(&height) {
                return Err(FAILED.into());
            }
            let info = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: width,
                    // From the top down.
                    biHeight: -height,
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB,
                    ..Default::default()
                },
                ..Default::default()
            };
            let mut bits: *mut c_void = null_mut();
            // SAFETY: a context of its own, and a bitmap of the size that
            // `info` says. Both are freed in `drop`, or here when one fails.
            unsafe {
                let dc = CreateCompatibleDC(null_mut());
                if dc.is_null() {
                    return Err(FAILED.into());
                }
                let bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
                if bitmap.is_null() || bits.is_null() {
                    DeleteDC(dc);
                    return Err(FAILED.into());
                }
                Ok(Self {
                    before: SelectObject(dc, bitmap),
                    dc,
                    bitmap,
                    bits: bits.cast_const().cast(),
                    width,
                    height,
                })
            }
        }

        fn pixels(&self) -> Pixels {
            let (width, height) = (self.width as usize, self.height as usize);
            // SAFETY: the bitmap has four bytes for each pixel and lives as
            // long as `self`. What was drawn is in it after the flush.
            let bytes = unsafe {
                GdiFlush();
                std::slice::from_raw_parts(self.bits, width * height * 4)
            };
            Pixels {
                width,
                height,
                rgb: bytes
                    .as_chunks::<4>()
                    .0
                    .iter()
                    .flat_map(|pixel| [pixel[2], pixel[1], pixel[0]])
                    .collect(),
            }
        }
    }

    impl Drop for Canvas {
        fn drop(&mut self) {
            // SAFETY: both are its own, and the bitmap is out of the context
            // before it is deleted.
            unsafe {
                SelectObject(self.dc, self.before);
                DeleteObject(self.bitmap);
                DeleteDC(self.dc);
            }
        }
    }

    /// What is on the screen there.
    fn on_screen(at: RECT) -> Result<Pixels, String> {
        let canvas = Canvas::new(at.right - at.left, at.bottom - at.top)?;
        // SAFETY: the context of the screen is given back, and the canvas is
        // as large as what is copied.
        let done = unsafe {
            let screen = GetDC(null_mut());
            if screen.is_null() {
                return Err(FAILED.into());
            }
            let how = SRCCOPY | CAPTUREBLT;
            let (width, height) = (canvas.width, canvas.height);
            let done = BitBlt(canvas.dc, 0, 0, width, height, screen, at.left, at.top, how);
            ReleaseDC(null_mut(), screen);
            done
        };
        if done == 0 {
            return Err(FAILED.into());
        }
        Ok(canvas.pixels())
    }

    /// The points to an inch of this screen: 96 without scaling.
    fn points_of(monitor: HMONITOR) -> f64 {
        let (mut x, mut y) = (96, 96);
        // SAFETY: only writes into the two numbers.
        let known = unsafe { GetDpiForMonitor(monitor, MDT_EFFECTIVE_DPI, &mut x, &mut y) } == 0;
        f64::from(if known { x.max(1) } else { 96 })
    }

    fn monitor_of(window: isize) -> HMONITOR {
        // SAFETY: accepts any value, and gives the nearest screen.
        unsafe { MonitorFromWindow(window as HWND, MONITOR_DEFAULTTONEAREST) }
    }

    /// All of this window, also what is behind another one, and its scale.
    fn of_window(window: isize) -> Result<(Pixels, f64), String> {
        let handle = window as HWND;
        // SAFETY: both accept any window and only look.
        unsafe {
            if IsIconic(handle) != 0 {
                return Err(MINIMISED.into());
            }
            if IsHungAppWindow(handle) != 0 {
                return Err(HANGS.into());
            }
        }
        let (mut all, mut seen) = (RECT::default(), RECT::default());
        // SAFETY: writes into `all`, and into `seen` no more than its size.
        let (known, framed) = unsafe {
            (
                GetWindowRect(handle, &mut all) != 0,
                DwmGetWindowAttribute(
                    handle,
                    DWMWA_EXTENDED_FRAME_BOUNDS as u32,
                    (&raw mut seen).cast(),
                    std::mem::size_of::<RECT>() as u32,
                ) == 0,
            )
        };
        if !known {
            return Err(NO_APP.into());
        }
        // An app that knows nothing of the scaling of this screen draws in its
        // own size, and Windows makes it larger or smaller. Here it comes as it
        // was drawn.
        let screen = points_of(monitor_of(window));
        // SAFETY: both accept any window.
        let own = unsafe {
            let context = GetWindowDpiAwarenessContext(handle);
            let knows = GetAwarenessFromDpiAwarenessContext(context);
            (knows != DPI_AWARENESS_PER_MONITOR_AWARE).then(|| f64::from(GetDpiForWindow(handle)))
        };
        let own = own.filter(|own| *own > 0.0).unwrap_or(screen);
        let drawn = own / screen;
        let size = |length: i32| (f64::from(length) * drawn.max(1.0)).ceil() as i32;
        let canvas = Canvas::new(size(all.right - all.left), size(all.bottom - all.top))?;
        // SAFETY: the canvas is as large as the window, or as what it draws.
        if unsafe { PrintWindow(handle, canvas.dc, PW_RENDERFULLCONTENT) } == 0 {
            return Err(FAILED.into());
        }
        // Without the edge that nobody sees: it is there to be grabbed.
        let part = if framed && seen.right > seen.left && seen.bottom > seen.top {
            seen
        } else {
            all
        };
        let length = |from: i32, to: i32| (f64::from((to - from).max(0)) * drawn).round() as usize;
        let pixels = canvas.pixels().cropped(
            length(all.left, part.left),
            length(all.top, part.top),
            length(part.left, part.right),
            length(part.top, part.bottom),
        );
        if pixels.width == 0 || pixels.height == 0 {
            return Err(FAILED.into());
        }
        if pixels.is_black() {
            return Err(HIDES.into());
        }
        Ok((pixels, own / 96.0))
    }

    /// The whole screen that this window is on, or the pointer without one.
    fn of_screen(window: Option<isize>) -> Result<(Pixels, f64), String> {
        let monitor = window.map_or_else(
            || {
                let mut at = POINT::default();
                // SAFETY: writes into `at`, and any point has a nearest screen.
                unsafe {
                    GetCursorPos(&mut at);
                    MonitorFromPoint(at, MONITOR_DEFAULTTONEAREST)
                }
            },
            monitor_of,
        );
        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        // SAFETY: the size is set, and only `info` is written.
        if unsafe { GetMonitorInfoW(monitor, &mut info) } == 0 {
            return Err(FAILED.into());
        }
        Ok((on_screen(info.rcMonitor)?, points_of(monitor) / 96.0))
    }

    /// Does `work` on a thread that knows the real size of every screen, and
    /// does not wait for ever for an app that hangs.
    fn patiently<T: Send + 'static>(
        work: impl FnOnce() -> Result<T, String> + Send + 'static,
    ) -> Result<T, String> {
        let (send, done) = mpsc::channel();
        std::thread::spawn(move || {
            // SAFETY: changes this thread only, which ends after the work.
            unsafe { SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) };
            let _ = send.send(work());
        });
        done.recv_timeout(PATIENCE)
            .unwrap_or_else(|_| Err(HANGS.into()))
    }

    pub(super) fn take(
        app: &AppHandle,
        what: What,
        target: Option<u32>,
    ) -> Result<(Pixels, f64, Option<From>), String> {
        let window = target::seen(target);
        let from = window
            .as_ref()
            .map(|window| (window.id, window.app.clone()));
        let handle = window.as_ref().map(|window| window.window as isize);
        let (pixels, scale) = match what {
            What::Window => {
                let there = is_window(window.as_ref().and_then(|window| window.app.as_ref()));
                let handle = handle.filter(|_| there).ok_or(NO_APP)?;
                patiently(move || of_window(handle))?
            }
            What::Screen => {
                // Without the windows that are only here to ask.
                let _hidden = OutOfPictures::new(app);
                patiently(move || {
                    // SAFETY: waits until the screen was drawn without them.
                    unsafe {
                        DwmFlush();
                        DwmFlush();
                    }
                    of_screen(handle)
                })?
            }
        };
        Ok((pixels, scale, from))
    }

    /// With windows of its own, which nobody has to look at: a red half, a
    /// blue one and a green corner. No picture of anything else is taken.
    #[cfg(test)]
    mod tests {
        use super::*;
        use std::sync::{Mutex, MutexGuard, PoisonError};
        use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
        use windows_sys::Win32::Graphics::Gdi::{
            BeginPaint, CreateSolidBrush, EndPaint, FillRect, UpdateWindow, PAINTSTRUCT,
        };
        use windows_sys::Win32::UI::HiDpi::{DPI_AWARENESS_CONTEXT, DPI_AWARENESS_CONTEXT_UNAWARE};
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, PostMessageW,
            PostQuitMessage, RegisterClassW, SetWindowDisplayAffinity, ShowWindow, MSG,
            SW_SHOWNOACTIVATE, WDA_EXCLUDEFROMCAPTURE, WM_CLOSE, WM_DESTROY, WM_PAINT, WNDCLASSW,
            WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
        };

        const WIDTH: i32 = 200;
        const HEIGHT: i32 = 120;
        const RED: u32 = 0x0000ff;
        const BLUE: u32 = 0xff0000;
        const GREEN: u32 = 0x00ff00;

        unsafe extern "system" fn painted(
            window: HWND,
            message: u32,
            first: WPARAM,
            second: LPARAM,
        ) -> LRESULT {
            match message {
                WM_PAINT => {
                    let mut paint: PAINTSTRUCT = std::mem::zeroed();
                    let dc = BeginPaint(window, &mut paint);
                    for (left, top, right, bottom, colour) in [
                        (0, 0, WIDTH / 2, HEIGHT, RED),
                        (WIDTH / 2, 0, WIDTH, HEIGHT, BLUE),
                        (WIDTH - 20, HEIGHT - 20, WIDTH, HEIGHT, GREEN),
                    ] {
                        let part = RECT {
                            left,
                            top,
                            right,
                            bottom,
                        };
                        let brush = CreateSolidBrush(colour);
                        FillRect(dc, &part, brush);
                        DeleteObject(brush);
                    }
                    EndPaint(window, &paint);
                    0
                }
                WM_DESTROY => {
                    PostQuitMessage(0);
                    0
                }
                _ => DefWindowProcW(window, message, first, second),
            }
        }

        /// One after the other: they are at the same place of the screen.
        fn alone() -> MutexGuard<'static, ()> {
            static ALONE: Mutex<()> = Mutex::new(());
            ALONE.lock().unwrap_or_else(PoisonError::into_inner)
        }

        struct Shown(isize);

        impl Shown {
            /// At the top left, without taking the keyboard from anybody.
            fn new(knows: DPI_AWARENESS_CONTEXT) -> Self {
                let (send, handle) = mpsc::channel();
                let knows = knows as isize;
                std::thread::spawn(move || {
                    let name: Vec<u16> = "SonolectPictureTest\0".encode_utf16().collect();
                    // SAFETY: a window of this thread, which has its messages
                    // here until it is closed. The name outlives the calls.
                    unsafe {
                        SetThreadDpiAwarenessContext(knows as DPI_AWARENESS_CONTEXT);
                        let class = WNDCLASSW {
                            lpfnWndProc: Some(painted),
                            lpszClassName: name.as_ptr(),
                            ..Default::default()
                        };
                        // Again for the second window: it is there already.
                        RegisterClassW(&class);
                        let window = CreateWindowExW(
                            WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TOPMOST,
                            name.as_ptr(),
                            name.as_ptr(),
                            WS_POPUP,
                            0,
                            0,
                            WIDTH,
                            HEIGHT,
                            null_mut(),
                            null_mut(),
                            null_mut(),
                            std::ptr::null(),
                        );
                        ShowWindow(window, SW_SHOWNOACTIVATE);
                        UpdateWindow(window);
                        DwmFlush();
                        send.send(window as isize).unwrap();
                        let mut message: MSG = std::mem::zeroed();
                        while GetMessageW(&mut message, null_mut(), 0, 0) > 0 {
                            DispatchMessageW(&message);
                        }
                    }
                });
                Self(handle.recv_timeout(Duration::from_secs(10)).unwrap())
            }
        }

        impl Drop for Shown {
            fn drop(&mut self) {
                // SAFETY: accepts any window.
                unsafe { PostMessageW(self.0 as HWND, WM_CLOSE, 0, 0) };
            }
        }

        fn colours(pixels: &Pixels) -> [[u8; 3]; 3] {
            let at = |x: usize, y: usize| {
                let from = (y * pixels.width + x) * 3;
                pixels.rgb[from..from + 3].try_into().unwrap()
            };
            let (right, bottom) = (pixels.width - 1, pixels.height - 1);
            [at(2, 2), at(right - 2, 2), at(right - 2, bottom - 2)]
        }

        const ALL: [[u8; 3]; 3] = [[255, 0, 0], [0, 0, 255], [0, 255, 0]];

        #[test]
        fn all_of_a_window_is_seen_however_large_windows_makes_it() {
            let _alone = alone();
            for knows in [
                DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
                DPI_AWARENESS_CONTEXT_UNAWARE,
            ] {
                let window = Shown::new(knows);
                let handle = window.0;
                let (pixels, scale) = patiently(move || of_window(handle)).unwrap();
                assert_eq!(
                    (pixels.width, pixels.height),
                    (WIDTH as usize, HEIGHT as usize)
                );
                assert_eq!(colours(&pixels), ALL);
                if knows == DPI_AWARENESS_CONTEXT_UNAWARE {
                    assert_eq!(scale, 1.0);
                }
            }
        }

        #[test]
        fn a_window_that_is_kept_out_shows_what_is_behind_it() {
            let _alone = alone();
            let behind = Shown::new(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let front = Shown::new(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let (behind, front) = (behind.0, front.0);
            let pixels = patiently(move || {
                // SAFETY: a window of this process, moved a little to the left
                // of the other one, so that its colours are not the same.
                unsafe {
                    use windows_sys::Win32::UI::WindowsAndMessaging::{
                        SetWindowPos, SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER,
                    };
                    let how = SWP_NOACTIVATE | SWP_NOSIZE | SWP_NOZORDER;
                    SetWindowPos(behind as HWND, null_mut(), 60, 0, 0, 0, how);
                    let out = SetWindowDisplayAffinity(front as HWND, WDA_EXCLUDEFROMCAPTURE);
                    assert_ne!(out, 0);
                    DwmFlush();
                    DwmFlush();
                }
                on_screen(RECT {
                    left: 60,
                    top: 0,
                    right: 60 + WIDTH,
                    bottom: HEIGHT,
                })
            })
            .unwrap();
            assert_eq!(colours(&pixels), ALL);
            // Red of the one behind, where the one in front is blue.
            let at = 70 * 3;
            assert_eq!(pixels.rgb[at..at + 3], [255, 0, 0]);
        }

        #[test]
        fn a_window_that_is_gone_is_no_picture() {
            assert_eq!(of_window(0x7fff_fff0), Err(NO_APP.to_owned()));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// One colour for each pixel, by its place.
    fn drawn(width: usize, height: usize, colour: impl Fn(usize, usize) -> [u8; 3]) -> Pixels {
        Pixels {
            width,
            height,
            rgb: (0..height)
                .flat_map(|y| (0..width).map(move |x| (x, y)))
                .flat_map(|(x, y)| colour(x, y))
                .collect(),
        }
    }

    fn read(file: &[u8]) -> Pixels {
        let mut reader = png::Decoder::new(std::io::Cursor::new(file))
            .read_info()
            .unwrap();
        let mut rgb = vec![0; reader.output_buffer_size().unwrap()];
        let info = reader.next_frame(&mut rgb).unwrap();
        assert_eq!(info.color_type, png::ColorType::Rgb);
        Pixels {
            width: info.width as usize,
            height: info.height as usize,
            rgb,
        }
    }

    #[test]
    fn a_smaller_picture_keeps_its_colours_where_they_were() {
        let plain = drawn(97, 61, |_, _| [7, 130, 251]);
        assert_eq!(plain.resized(40, 23), drawn(40, 23, |_, _| [7, 130, 251]));
        assert_eq!(plain.resized(97, 61), plain);
        assert_eq!(plain.resized(1, 1), drawn(1, 1, |_, _| [7, 130, 251]));
        // Each side keeps its colour, but for the pixels where they meet.
        let side = |middle: usize| {
            move |x: usize, _: usize| match x < middle {
                true => [255, 0, 0],
                false => [0, 0, 255],
            }
        };
        let small = drawn(300, 200, side(150)).resized(100, 50);
        assert_eq!((small.width, small.height), (100, 50));
        for (from, width) in [(0, 49), (51, 49)] {
            assert_eq!(
                small.cropped(from, 0, width, 50),
                drawn(100, 50, side(50)).cropped(from, 0, width, 50)
            );
        }
        // A line of one pixel is paler, and all of it is still there.
        let line = drawn(90, 3, |x, _| [if x == 44 { 240 } else { 0 }; 3]).resized(60, 2);
        let light: u32 = line.rgb.iter().map(|value| u32::from(*value)).sum();
        assert!((940..=980).contains(&light), "{light}");
    }

    #[test]
    fn a_part_of_it_is_cut_out_as_far_as_it_is_there() {
        let picture = drawn(10, 8, |x, y| [x as u8, y as u8, 0]);
        let part = picture.cropped(3, 2, 4, 5);
        assert_eq!(part, drawn(4, 5, |x, y| [x as u8 + 3, y as u8 + 2, 0]));
        let part = picture.cropped(8, 6, 50, 50);
        assert_eq!((part.width, part.height), (2, 2));
        assert_eq!(picture.cropped(20, 20, 5, 5).rgb.len(), 0);
    }

    #[test]
    fn it_is_sent_as_large_as_its_text_has_to_be() {
        // A window of 1,000 x 800 at 150 %, and one on a screen without it.
        assert_eq!(sent_size(1500, 1200, 1.5, MOST_PIXELS), (1000, 800));
        assert_eq!(sent_size(1000, 800, 1.0, MOST_PIXELS), (1000, 800));
        // Nothing is made larger.
        assert_eq!(sent_size(300, 200, 0.5, MOST_PIXELS), (300, 200));
        for (width, height, scale) in [(2560, 1440, 1.5), (3840, 2160, 1.0), (1080, 1920, 1.0)] {
            let (w, h) = sent_size(width, height, scale, MOST_PIXELS);
            let pixels = (w * h) as f64;
            assert!(pixels < MOST_PIXELS * 1.002 && pixels > MOST_PIXELS * 0.99);
            let bent = w as f64 / h as f64 - width as f64 / height as f64;
            assert!(bent.abs() < 0.005);
        }
    }

    #[test]
    fn strips_hold_all_of_it_and_every_line_whole() {
        assert_eq!(strips(700, 500), [(0, 500)]);
        for (width, height) in [(1633, 918), (918, 1633), (2000, 251), (5000, 300), (30, 9)] {
            let strips = strips(width, height);
            let mut end = 0;
            for (index, (top, high)) in strips.iter().enumerate() {
                assert_eq!(*top, if index == 0 { 0 } else { end - OVERLAP });
                end = top + high;
                // Gemma would not take more.
                assert!(width * high <= 645_120, "{width} x {high}");
            }
            assert_eq!(end, height);
        }
        assert_eq!(strips(1633, 918).len(), 3);
    }

    #[test]
    fn a_picture_is_kept_for_the_model_and_for_the_page_until_it_is_forgotten() {
        let (_alone, _) = kept_alone(9, 9, false);
        let picture = drawn(1500, 900, |x, y| [(x / 8) as u8, (y / 8) as u8, 99]);
        let (id, tokens) = keep(&picture, 1.0, false).unwrap();
        let strips = strips_of(id).unwrap();
        assert_eq!(strips.len(), 3);
        let files: Vec<Pixels> = strips
            .iter()
            .map(|strip| read(&STANDARD.decode(strip).unwrap()))
            .collect();
        assert_eq!(files[0], picture.cropped(0, 0, 1500, 300));
        assert_eq!(
            files[2],
            picture.cropped(0, 600 - OVERLAP, 1500, 300 + OVERLAP)
        );
        let whole = whole_of(id).unwrap();
        assert_eq!(whole.len(), 1);
        assert_eq!(read(&STANDARD.decode(&whole[0]).unwrap()), picture);
        // No fewer than the model that looks closest makes of it.
        let pixels: usize = files.iter().map(|file| file.width * file.height).sum();
        assert!(tokens as usize >= pixels / PIXELS_A_TOKEN && tokens < 2100);

        let small = {
            let kept = kept();
            let small = &kept.pictures.iter().find(|one| one.id == id).unwrap().small;
            read(small)
        };
        assert_eq!((small.width, small.height), (480, 288));

        let (other, _) = keep(&picture.cropped(0, 0, 90, 60), 1.5, true).unwrap();
        assert_ne!(other, id);
        assert_eq!((must_stay(id), must_stay(other)), (Ok(false), Ok(true)));
        screen_picture_forget(Some(vec![id]));
        assert_eq!(strips_of(id), Err(GONE.to_owned()));
        assert!(screen_picture_small(id).is_err());
        let files = strips_of(other).unwrap();
        let file = read(&STANDARD.decode(&files[0]).unwrap());
        assert_eq!((files.len(), file.width, file.height), (1, 60, 40));
        assert_eq!(whole_of(other).unwrap(), files);
        // The oldest one makes room.
        for _ in 0..MOST_KEPT {
            keep(&picture.cropped(0, 0, 9, 9), 1.0, false).unwrap();
        }
        assert!(strips_of(other).is_err());
        assert_eq!(kept().pictures.len(), MOST_KEPT);
        screen_picture_forget(None);
        assert!(kept().pictures.is_empty());
    }
}
