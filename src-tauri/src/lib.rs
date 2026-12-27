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
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    unsafe {
        let _ = SetWindowPos(
            hwnd.0,
            core::ptr::null_mut(),
            x,
            y,
            0,
            0,
            SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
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
    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn show_window_no_activate(window: &tauri::WebviewWindow) -> Result<(), String> {
    window.show().map_err(|e| e.to_string())?;
    let _ = window.set_always_on_top(true);
    Ok(())
}

fn pet_monitor_work_area(window: &tauri::WebviewWindow) -> Option<(i32, i32, i32, i32, f64)> {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())?;
    let scale = monitor.scale_factor().max(1.0);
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

#[tauri::command]
fn pet_set_click_through(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    let window = app
        .get_webview_window("pet")
        .ok_or_else(|| "pet window not found".to_string())?;
    window
        .set_ignore_cursor_events(enabled)
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            set_window_mode,
            open_external_url,
            pet_set_visible,
            pet_set_position,
            pet_get_work_area,
            pet_set_click_through,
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
