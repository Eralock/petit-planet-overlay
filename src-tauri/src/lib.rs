mod ai;
mod db;
mod images;
mod sync;

use std::sync::Mutex;
use tauri::Manager;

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

#[tauri::command]
fn set_window_mode(window: tauri::WebviewWindow, mode: String) -> Result<String, String> {
    match mode.as_str() {
        "dock" => {
            window
                .set_size(clamp_logical_size(&window, 820.0, 84.0))
                .map_err(|e| e.to_string())?;
            Ok("dock".to_string())
        }
        "expanded" => {
            window
                .set_size(clamp_logical_size(&window, 1080.0, 700.0))
                .map_err(|e| e.to_string())?;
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            set_window_mode,
            open_external_url,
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
            app.manage(Mutex::new(conn));

            let window = app
                .get_webview_window("main")
                .ok_or("main window not found")?;
            let _ = window.set_shadow(false);
            let _ = window.set_size(clamp_logical_size(&window, 820.0, 84.0));

            #[cfg(target_os = "windows")]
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
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
