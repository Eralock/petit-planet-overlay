mod ai;
mod db;
mod images;
mod sync;

use std::sync::Mutex;
use serde::Serialize;
use tauri::Manager;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct WorkAreaInfo {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    scale_factor: f64,
}

#[cfg(target_os = "windows")]
fn apply_windows_dwm(window: &tauri::WebviewWindow) {
    if let Ok(hwnd) = window.hwnd() {
        #[link(name = "dwmapi")]
        unsafe extern "system" {
            fn DwmSetWindowAttribute(
                hwnd: *mut core::ffi::c_void,
                dw_attribute: u32,
                pv_attribute: *const core::ffi::c_void,
                cb_attribute: u32,
            ) -> i32;
        }
        const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
        const DWMWCP_DONOTROUND: u32 = 1;
        const DWMWA_BORDER_COLOR: u32 = 34;
        const DWMWA_COLOR_NONE: u32 = 0xFFFFFFFE;

        let hwnd_ptr = hwnd.0;
        let corner_pref: u32 = DWMWCP_DONOTROUND;
        let border_color: u32 = DWMWA_COLOR_NONE;
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd_ptr,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                (&raw const corner_pref).cast(),
                core::mem::size_of::<u32>() as u32,
            );
            let _ = DwmSetWindowAttribute(
                hwnd_ptr,
                DWMWA_BORDER_COLOR,
                (&raw const border_color).cast(),
                core::mem::size_of::<u32>() as u32,
            );
        }
    }
}

#[cfg(target_os = "windows")]
fn ensure_window_topmost_no_activate(window: &tauri::WebviewWindow) {
    if let Ok(hwnd) = window.hwnd() {
        #[link(name = "user32")]
        unsafe extern "system" {
            fn SetWindowPos(
                hwnd: *mut core::ffi::c_void,
                hwnd_insert_after: *mut core::ffi::c_void,
                x: i32,
                y: i32,
                cx: i32,
                cy: i32,
                flags: u32,
            ) -> i32;
        }
        const HWND_TOPMOST: isize = -1;
        const SWP_NOSIZE: u32 = 0x0001;
        const SWP_NOMOVE: u32 = 0x0002;
        const SWP_NOACTIVATE: u32 = 0x0010;
        const SWP_NOOWNERZORDER: u32 = 0x0200;
        unsafe {
            let _ = SetWindowPos(
                hwnd.0,
                HWND_TOPMOST as *mut core::ffi::c_void,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER,
            );
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn ensure_window_topmost_no_activate(window: &tauri::WebviewWindow) {
    let _ = window.set_always_on_top(true);
}

#[cfg(target_os = "windows")]
fn set_window_pos_no_activate(window: &tauri::WebviewWindow, x: i32, y: i32) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|e| e.to_string())?;
    #[link(name = "user32")]
    unsafe extern "system" {
        fn SetWindowPos(
            hwnd: *mut core::ffi::c_void,
            hwnd_insert_after: *mut core::ffi::c_void,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            flags: u32,
        ) -> i32;
    }
    const HWND_TOPMOST: isize = -1;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_NOOWNERZORDER: u32 = 0x0200;
    unsafe {
        let _ = SetWindowPos(
            hwnd.0,
            HWND_TOPMOST as *mut core::ffi::c_void,
            x,
            y,
            0,
            0,
            SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER,
        );
    }
    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn set_window_pos_no_activate(window: &tauri::WebviewWindow, x: i32, y: i32) -> Result<(), String> {
    window
        .set_position(tauri::PhysicalPosition::new(x, y))
        .map_err(|e| e.to_string())
}

#[cfg(target_os = "windows")]
fn show_window_no_activate(window: &tauri::WebviewWindow) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|e| e.to_string())?;
    #[link(name = "user32")]
    unsafe extern "system" {
        fn ShowWindow(hwnd: *mut core::ffi::c_void, cmd_show: i32) -> i32;
    }
    const SW_SHOWNOACTIVATE: i32 = 4;
    unsafe {
        let _ = ShowWindow(hwnd.0, SW_SHOWNOACTIVATE);
    }
    let _ = window.set_always_on_top(true);
    ensure_window_topmost_no_activate(window);
    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn show_window_no_activate(window: &tauri::WebviewWindow) -> Result<(), String> {
    window.show().map_err(|e| e.to_string())?;
    let _ = window.set_always_on_top(true);
    Ok(())
}

#[cfg(target_os = "windows")]
fn is_fullscreen_app_on_monitor(mx: i32, my: i32, mw: i32, mh: i32) -> bool {
    #[repr(C)]
    struct WinRect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetTopWindow(hwnd: *mut core::ffi::c_void) -> *mut core::ffi::c_void;
        fn GetWindow(hwnd: *mut core::ffi::c_void, cmd: u32) -> *mut core::ffi::c_void;
        fn IsWindowVisible(hwnd: *mut core::ffi::c_void) -> i32;
        fn IsIconic(hwnd: *mut core::ffi::c_void) -> i32;
        fn GetWindowRect(hwnd: *mut core::ffi::c_void, rect: *mut WinRect) -> i32;
        fn GetWindowThreadProcessId(hwnd: *mut core::ffi::c_void, pid: *mut u32) -> u32;
        fn GetClassNameW(hwnd: *mut core::ffi::c_void, buf: *mut u16, max_count: i32) -> i32;
        fn GetWindowLongW(hwnd: *mut core::ffi::c_void, index: i32) -> i32;
    }

    #[link(name = "dwmapi")]
    unsafe extern "system" {
        fn DwmGetWindowAttribute(
            hwnd: *mut core::ffi::c_void,
            dw_attribute: u32,
            pv_attribute: *mut core::ffi::c_void,
            cb_attribute: u32,
        ) -> i32;
    }

    const GW_HWNDNEXT: u32 = 2;
    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_TOOLWINDOW: i32 = 0x00000080;
    const DWMWA_CLOAKED: u32 = 14;

    let self_pid = std::process::id();
    let mut cur = unsafe { GetTopWindow(core::ptr::null_mut()) };
    let mut visited = 0_u32;

    while !cur.is_null() && visited < 64 {
        visited += 1;
        let hwnd = cur;
        cur = unsafe { GetWindow(hwnd, GW_HWNDNEXT) };

        if unsafe { IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 } {
            continue;
        }

        let mut pid: u32 = 0;
        unsafe {
            let _ = GetWindowThreadProcessId(hwnd, &raw mut pid);
        }
        if pid == self_pid {
            continue;
        }

        let mut cloaked: u32 = 0;
        let hr = unsafe {
            DwmGetWindowAttribute(
                hwnd,
                DWMWA_CLOAKED,
                (&raw mut cloaked).cast(),
                core::mem::size_of::<u32>() as u32,
            )
        };
        if hr == 0 && cloaked != 0 {
            continue;
        }

        let ex_style = unsafe { GetWindowLongW(hwnd, GWL_EXSTYLE) };
        if (ex_style & WS_EX_TOOLWINDOW) != 0 {
            continue;
        }

        let mut class_buf = [0_u16; 64];
        let class_len = unsafe { GetClassNameW(hwnd, class_buf.as_mut_ptr(), class_buf.len() as i32) };
        if class_len > 0 {
            let class_name = String::from_utf16_lossy(&class_buf[..class_len as usize]);
            if matches!(
                class_name.as_str(),
                "Progman"
                    | "WorkerW"
                    | "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "Windows.UI.Core.CoreWindow"
            ) {
                continue;
            }
        }

        let mut rect = WinRect {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        if unsafe { GetWindowRect(hwnd, &raw mut rect) == 0 } {
            continue;
        }

        let w = rect.right - rect.left;
        let h = rect.bottom - rect.top;
        if w < 200 || h < 200 {
            continue;
        }

        let center_x = rect.left + w / 2;
        let center_y = rect.top + h / 2;
        if center_x < mx || center_x >= mx + mw || center_y < my || center_y >= my + mh {
            continue;
        }

        return rect.left <= mx + 4
            && rect.top <= my + 4
            && rect.right >= mx + mw - 4
            && rect.bottom >= my + mh - 4;
    }

    false
}

#[cfg(not(target_os = "windows"))]
fn is_fullscreen_app_on_monitor(_mx: i32, _my: i32, _mw: i32, _mh: i32) -> bool {
    false
}

fn pet_monitor_work_area(window: &tauri::WebviewWindow) -> Option<(i32, i32, i32, i32, f64)> {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())?;
    let scale = monitor.scale_factor().max(1.0);
    let full_pos = monitor.position();
    let full_size = monitor.size();
    let mx = full_pos.x;
    let my = full_pos.y;
    let mw = full_size.width as i32;
    let mh = full_size.height as i32;

    if is_fullscreen_app_on_monitor(mx, my, mw, mh) {
        return Some((mx, my, mw, mh, scale));
    }

    let area = monitor.work_area();
    Some((
        area.position.x,
        area.position.y,
        area.size.width as i32,
        area.size.height as i32,
        scale,
    ))
}

fn clamp_logical_size(
    window: &tauri::WebviewWindow,
    target_w: f64,
    target_h: f64,
) -> tauri::LogicalSize<f64> {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());

    if let Some(monitor) = monitor {
        let scale = monitor.scale_factor().max(1.0);
        let work_area = monitor.work_area();
        let work_w = (work_area.size.width as f64) / scale;
        let work_h = (work_area.size.height as f64) / scale;
        let width = target_w.min((work_w - 16.0).max(320.0));
        let height = target_h.min((work_h - 16.0).max(84.0));
        return tauri::LogicalSize::new(width, height);
    }

    tauri::LogicalSize::new(target_w, target_h)
}

const DOCK_LOGICAL_W: f64 = 820.0;
const DOCK_LOGICAL_H: f64 = 84.0;
const EXPANDED_LOGICAL_W: f64 = 1080.0;
const EXPANDED_LOGICAL_H: f64 = 700.0;
// Différence de padding-top dans OverlayShell : pt-7 (28px) - pt-3.5 (14px) = 14px
const TOP_PADDING_DELTA_LOGICAL: f64 = 14.0;

fn apply_anchored_window_size(
    window: &tauri::WebviewWindow,
    target_w: f64,
    target_h: f64,
    expanding: bool,
) -> Result<(), String> {
    let target_size = clamp_logical_size(window, target_w, target_h);

    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());

    let next_pos = if let (Some(monitor), Ok(pos), Ok(cur_size)) = (
        monitor,
        window.outer_position(),
        window.outer_size(),
    ) {
        let scale = monitor.scale_factor().max(1.0);
        let cur_logical_h = (cur_size.height as f64) / scale;
        let pad_delta_px = (TOP_PADDING_DELTA_LOGICAL * scale).round() as i32;

        let mut next_y = pos.y;
        if expanding && cur_logical_h < 200.0 {
            next_y -= pad_delta_px;
        } else if !expanding && cur_logical_h >= 200.0 {
            next_y += pad_delta_px;
        }

        let work_area = monitor.work_area();
        let target_w_px = (target_size.width * scale).round() as i32;
        let target_h_px = (target_size.height * scale).round() as i32;
        let max_x = (work_area.position.x + work_area.size.width as i32 - target_w_px)
            .max(work_area.position.x);
        let max_y = (work_area.position.y + work_area.size.height as i32 - target_h_px)
            .max(work_area.position.y);

        let clamped_x = pos.x.clamp(work_area.position.x, max_x);
        let clamped_y = next_y.clamp(work_area.position.y, max_y);

        if clamped_x != pos.x || clamped_y != pos.y {
            Some(tauri::PhysicalPosition::new(clamped_x, clamped_y))
        } else {
            None
        }
    } else {
        None
    };

    if expanding {
        if let Some(pos) = next_pos {
            let _ = window.set_position(pos);
        }
        window.set_size(target_size).map_err(|e| e.to_string())?;
    } else {
        window.set_size(target_size).map_err(|e| e.to_string())?;
        if let Some(pos) = next_pos {
            let _ = window.set_position(pos);
        }
    }

    Ok(())
}

#[tauri::command]
fn set_window_mode(window: tauri::WebviewWindow, mode: String) -> Result<String, String> {
    match mode.as_str() {
        "dock" => {
            apply_anchored_window_size(&window, DOCK_LOGICAL_W, DOCK_LOGICAL_H, false)?;
            Ok("dock".to_string())
        }
        "expanded" => {
            apply_anchored_window_size(&window, EXPANDED_LOGICAL_W, EXPANDED_LOGICAL_H, true)?;
            Ok("expanded".to_string())
        }
        _ => Err(format!("Unsupported window mode: {mode}")),
    }
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err("URL externe invalide (http/https requis).".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .spawn()
            .map_err(|e| format!("Impossible d'ouvrir l'URL: {e}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Impossible d'ouvrir l'URL: {e}"))?;
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Impossible d'ouvrir l'URL: {e}"))?;
    }

    Ok(())
}

#[tauri::command]
fn pet_set_visible(app: tauri::AppHandle, visible: bool) -> Result<(), String> {
    let window = app
        .get_webview_window("pet")
        .ok_or_else(|| "pet window not found".to_string())?;
    if visible {
        show_window_no_activate(&window)?;
    } else {
        window.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn pet_set_position(app: tauri::AppHandle, x: f64, y: f64) -> Result<(), String> {
    let window = app
        .get_webview_window("pet")
        .ok_or_else(|| "pet window not found".to_string())?;
    if !x.is_finite() || !y.is_finite() {
        return Err("Invalid coordinates".to_string());
    }

    let (clamped_x, clamped_y) = if let Some((wx, wy, ww, wh, scale)) = pet_monitor_work_area(&window) {
        let size = window.outer_size().unwrap_or(tauri::PhysicalSize::new(
            (180.0 * scale).round() as u32,
            (180.0 * scale).round() as u32,
        ));
        let win_w = size.width as i32;
        let win_h = size.height as i32;
        let max_x = (wx + ww - win_w).max(wx);
        let max_y = (wy + wh - win_h).max(wy);
        let px = (x * scale).round() as i32;
        let py = (y * scale).round() as i32;
        (px.clamp(wx, max_x), py.clamp(wy, max_y))
    } else {
        (x.round() as i32, y.round() as i32)
    };

    set_window_pos_no_activate(&window, clamped_x, clamped_y)
}

#[tauri::command]
fn pet_get_work_area(app: tauri::AppHandle) -> Result<WorkAreaInfo, String> {
    if let Some(pet_win) = app.get_webview_window("pet") {
        if pet_win.is_visible().unwrap_or(false) {
            ensure_window_topmost_no_activate(&pet_win);
        }
    }
    let window = app
        .get_webview_window("pet")
        .or_else(|| app.get_webview_window("main"))
        .ok_or_else(|| "window not found".to_string())?;
    if let Some((wx, wy, ww, wh, scale)) = pet_monitor_work_area(&window) {
        Ok(WorkAreaInfo {
            x: (wx as f64) / scale,
            y: (wy as f64) / scale,
            width: (ww as f64) / scale,
            height: (wh as f64) / scale,
            scale_factor: scale,
        })
    } else {
        Ok(WorkAreaInfo {
            x: 0.0,
            y: 0.0,
            width: 1920.0,
            height: 1040.0,
            scale_factor: 1.0,
        })
    }
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct PetDragResult {
    x: f64,
    y: f64,
    work_area: WorkAreaInfo,
}

#[cfg(target_os = "windows")]
fn get_cursor_physical_pos() -> Option<(i32, i32)> {
    #[repr(C)]
    struct WinPoint {
        x: i32,
        y: i32,
    }
    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetCursorPos(lp_point: *mut WinPoint) -> i32;
    }
    let mut pt = WinPoint { x: 0, y: 0 };
    if unsafe { GetCursorPos(&raw mut pt) != 0 } {
        Some((pt.x, pt.y))
    } else {
        None
    }
}

#[cfg(not(target_os = "windows"))]
fn get_cursor_physical_pos() -> Option<(i32, i32)> {
    None
}

#[cfg(target_os = "windows")]
fn refresh_layered_topmost_window(window: &tauri::WebviewWindow) {
    if let Ok(hwnd) = window.hwnd() {
        #[link(name = "user32")]
        unsafe extern "system" {
            fn SetWindowPos(
                hwnd: *mut core::ffi::c_void,
                hwnd_insert_after: *mut core::ffi::c_void,
                x: i32,
                y: i32,
                cx: i32,
                cy: i32,
                flags: u32,
            ) -> i32;
            fn ShowWindow(hwnd: *mut core::ffi::c_void, cmd_show: i32) -> i32;
            fn UpdateWindow(hwnd: *mut core::ffi::c_void) -> i32;
        }
        const HWND_TOPMOST: isize = -1;
        const SW_SHOWNOACTIVATE: i32 = 4;
        const SWP_NOSIZE: u32 = 0x0001;
        const SWP_NOMOVE: u32 = 0x0002;
        const SWP_NOACTIVATE: u32 = 0x0010;
        const SWP_FRAMECHANGED: u32 = 0x0020;
        const SWP_SHOWWINDOW: u32 = 0x0040;
        const SWP_NOOWNERZORDER: u32 = 0x0200;
        unsafe {
            let _ = ShowWindow(hwnd.0, SW_SHOWNOACTIVATE);
            let _ = SetWindowPos(
                hwnd.0,
                HWND_TOPMOST as *mut core::ffi::c_void,
                0,
                0,
                0,
                0,
                SWP_NOMOVE
                    | SWP_NOSIZE
                    | SWP_NOACTIVATE
                    | SWP_NOOWNERZORDER
                    | SWP_FRAMECHANGED
                    | SWP_SHOWWINDOW,
            );
            let _ = UpdateWindow(hwnd.0);
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn refresh_layered_topmost_window(window: &tauri::WebviewWindow) {
    let _ = window.show();
    let _ = window.set_always_on_top(true);
}

#[tauri::command]
fn pet_drag_to_cursor(
    app: tauri::AppHandle,
    grab_offset_x: f64,
    grab_offset_y: f64,
) -> Result<PetDragResult, String> {
    let window = app
        .get_webview_window("pet")
        .ok_or_else(|| "pet window not found".to_string())?;

    let (cx, cy) = get_cursor_physical_pos()
        .ok_or_else(|| "Unable to read cursor position".to_string())?;

    let monitors = window.available_monitors().unwrap_or_default();
    let target_monitor = monitors
        .into_iter()
        .find(|m| {
            let pos = m.position();
            let size = m.size();
            cx >= pos.x
                && cx < pos.x + (size.width as i32)
                && cy >= pos.y
                && cy < pos.y + (size.height as i32)
        })
        .or_else(|| window.current_monitor().ok().flatten())
        .or_else(|| window.primary_monitor().ok().flatten());

    let Some(monitor) = target_monitor else {
        return Err("No monitor available".to_string());
    };

    let scale = monitor.scale_factor().max(1.0);
    let full_pos = monitor.position();
    let full_size = monitor.size();
    let mx = full_pos.x;
    let my = full_pos.y;
    let mw = full_size.width as i32;
    let mh = full_size.height as i32;

    let pet_phys = (180.0 * scale).round() as i32;
    let off_x = grab_offset_x.clamp(0.0, 180.0);
    let off_y = grab_offset_y.clamp(0.0, 180.0);
    let raw_x = cx - (off_x * scale).round() as i32;
    let raw_y = cy - (off_y * scale).round() as i32;

    let max_x = (mx + mw - pet_phys).max(mx);
    let max_y = (my + mh - pet_phys).max(my);
    let clamped_x = raw_x.clamp(mx, max_x);
    let clamped_y = raw_y.clamp(my, max_y);

    set_window_pos_no_activate(&window, clamped_x, clamped_y)?;

    let (wx, wy, ww, wh) = if is_fullscreen_app_on_monitor(mx, my, mw, mh) {
        (mx, my, mw, mh)
    } else {
        let area = monitor.work_area();
        (
            area.position.x,
            area.position.y,
            area.size.width as i32,
            area.size.height as i32,
        )
    };

    Ok(PetDragResult {
        x: (clamped_x as f64) / scale,
        y: (clamped_y as f64) / scale,
        work_area: WorkAreaInfo {
            x: (wx as f64) / scale,
            y: (wy as f64) / scale,
            width: (ww as f64) / scale,
            height: (wh as f64) / scale,
            scale_factor: scale,
        },
    })
}

#[tauri::command]
fn pet_set_click_through(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    let window = app
        .get_webview_window("pet")
        .ok_or_else(|| "pet window not found".to_string())?;
    let was_visible = window.is_visible().unwrap_or(false);
    window
        .set_ignore_cursor_events(enabled)
        .map_err(|e| e.to_string())?;
    if was_visible {
        refresh_layered_topmost_window(&window);
    }
    Ok(())
}

#[tauri::command]
fn pet_set_easter_egg_fullscreen(
    app: tauri::AppHandle,
    active: bool,
    restore_x: f64,
    restore_y: f64,
    restore_click_through: bool,
) -> Result<(), String> {
    let window = app
        .get_webview_window("pet")
        .ok_or_else(|| "pet window not found".to_string())?;

    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());

    if active {
        let _ = window.set_ignore_cursor_events(true);
        if let Some(monitor) = monitor {
            let pos = monitor.position();
            let size = monitor.size();
            window
                .set_size(tauri::PhysicalSize::new(size.width, size.height))
                .map_err(|e| e.to_string())?;
            set_window_pos_no_activate(&window, pos.x, pos.y)?;
        } else {
            window
                .set_size(tauri::LogicalSize::new(1920.0, 1080.0))
                .map_err(|e| e.to_string())?;
            set_window_pos_no_activate(&window, 0, 0)?;
        }
        show_window_no_activate(&window)?;
    } else {
        let scale = monitor
            .as_ref()
            .map(|m| m.scale_factor().max(1.0))
            .unwrap_or(1.0);
        let pet_phys = (180.0 * scale).round() as u32;
        window
            .set_size(tauri::PhysicalSize::new(pet_phys, pet_phys))
            .map_err(|e| e.to_string())?;

        let (clamped_x, clamped_y) =
            if let Some((wx, wy, ww, wh, s)) = pet_monitor_work_area(&window) {
                let win_size = pet_phys as i32;
                let max_x = (wx + ww - win_size).max(wx);
                let max_y = (wy + wh - win_size).max(wy);
                let px = if restore_x.is_finite() {
                    (restore_x * s).round() as i32
                } else {
                    wx
                };
                let py = if restore_y.is_finite() {
                    (restore_y * s).round() as i32
                } else {
                    wy
                };
                (px.clamp(wx, max_x), py.clamp(wy, max_y))
            } else {
                (restore_x.round() as i32, restore_y.round() as i32)
            };

        set_window_pos_no_activate(&window, clamped_x, clamped_y)?;
        let _ = window.set_ignore_cursor_events(restore_click_through);
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            set_window_mode,
            open_external_url,
            pet_set_visible,
            pet_set_position,
            pet_drag_to_cursor,
            pet_get_work_area,
            pet_set_click_through,
            pet_set_easter_egg_fullscreen,
            images::fetch_image_cached,
            db::commands::search_all,
            db::commands::upsert_entry,
            db::commands::toggle_collected,
            db::commands::delete_entry,
            db::commands::list_maps,
            db::commands::upsert_map,
            db::commands::delete_map,
            db::commands::list_map_pins,
            db::commands::upsert_map_pin,
            db::commands::delete_map_pin,
            db::commands::list_notes,
            db::commands::upsert_note,
            db::commands::delete_note,
            db::commands::list_tasks,
            db::commands::upsert_task,
            db::commands::toggle_task_done,
            db::commands::delete_task,
            db::commands::reset_daily_tasks_if_needed,
            db::commands::reorder_tasks,
            db::commands::get_setting,
            db::commands::set_setting,
            sync::sync_wikis,
            ai::ai_complete,
            ai::ai_list_models,
        ])
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            let db_path = app_data_dir.join("petit_planet.db");
            let conn = db::init_db_at(&db_path).map_err(std::io::Error::other)?;
            let pet_enabled = db::queries::get_setting(&conn, "pet.enabled")
                .ok()
                .flatten()
                .map(|v| v != "false" && v != "0")
                .unwrap_or(true);
            let pet_click_through = db::queries::get_setting(&conn, "pet.click_through")
                .ok()
                .flatten()
                .map(|v| v == "true" || v == "1")
                .unwrap_or(false);
            app.manage(Mutex::new(conn));

            let window = app
                .get_webview_window("main")
                .ok_or("main window not found")?;
            let _ = window.set_shadow(false);
            let _ = window.set_size(clamp_logical_size(&window, 820.0, 84.0));

            #[cfg(target_os = "windows")]
            apply_windows_dwm(&window);

            if let Some(pet_window) = app.get_webview_window("pet") {
                let _ = pet_window.set_shadow(false);
                let _ = pet_window.set_focusable(false);
                let _ = pet_window.set_always_on_top(true);
                let _ = pet_window.set_skip_taskbar(true);
                #[cfg(target_os = "windows")]
                apply_windows_dwm(&pet_window);

                if let Some((wx, wy, ww, wh, scale)) = pet_monitor_work_area(&pet_window) {
                    let pet_px = (180.0 * scale).round() as i32;
                    let margin_px = (24.0 * scale).round() as i32;
                    let init_x = (wx + ww - pet_px - margin_px).max(wx);
                    let init_y = (wy + wh - pet_px).max(wy);
                    let _ = set_window_pos_no_activate(&pet_window, init_x, init_y);
                }
                let _ = pet_window.set_ignore_cursor_events(pet_click_through);
                if pet_enabled {
                    let _ = show_window_no_activate(&pet_window);
                } else {
                    let _ = pet_window.hide();
                }
            }

            #[cfg(desktop)]
            {
                use tauri_plugin_global_shortcut::{Code, Modifiers, ShortcutState};

                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
                app.handle().plugin(tauri_plugin_process::init())?;

                app.handle().plugin(
                    tauri_plugin_global_shortcut::Builder::new()
                        .with_shortcuts(["Alt+P"])?
                        .with_handler(|app, shortcut, event| {
                            if event.state == ShortcutState::Pressed
                                && shortcut.matches(Modifiers::ALT, Code::KeyP)
                            {
                                if let Some(win) = app.get_webview_window("main") {
                                    if let Ok(visible) = win.is_visible() {
                                        if visible {
                                            let _ = win.hide();
                                        } else {
                                            let _ = win.show();
                                            let _ = win.set_focus();
                                        }
                                    }
                                }
                            }
                        })
                        .build(),
                )?;
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::Destroyed = event {
                    if let Some(pet) = window.app_handle().get_webview_window("pet") {
                        let _ = pet.close();
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
