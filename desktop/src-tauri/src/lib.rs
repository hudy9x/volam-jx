use std::collections::HashMap;
use std::fs::{self, File, OpenOptions};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use fs2::FileExt;
use serde::{Deserialize, Serialize};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use url::Url;

const DEFAULT_GAME_URL: &str = "http://localhost:5173";
const MAX_SLOTS: u32 = 256;
const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

const MENU_NEW_INSTANCE: &str = "new-instance";
const MENU_RELOAD_INSTANCE: &str = "reload-instance";
const MENU_TOGGLE_DEVTOOLS: &str = "toggle-devtools";
const MENU_OPEN_SETTINGS: &str = "open-settings";
const MENU_CLOSE_WINDOW: &str = "close-window";

const MENU_SIZE_LARGE: &str = "size-large";
const MENU_SIZE_SMALL: &str = "size-small";
const MENU_RESIZE_ALL: &str = "resize-all-windows";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
enum WindowSizePreset {
    #[default]
    #[serde(alias = "large16x9", alias = "large16x10")]
    Large,
    #[serde(alias = "small16x9", alias = "small16x10")]
    Small,
}

impl WindowSizePreset {
    fn dimensions(self) -> (f64, f64) {
        match self {
            Self::Large => (1291.0, 846.0),
            Self::Small => (640.0, 400.0),
        }
    }

    fn from_menu_id(id: &str) -> Option<Self> {
        match id {
            MENU_SIZE_LARGE => Some(Self::Large),
            MENU_SIZE_SMALL => Some(Self::Small),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct LauncherConfig {
    game_url: String,
    #[serde(default)]
    window_size: WindowSizePreset,
    #[serde(default)]
    devtools_enabled: bool,
}

impl Default for LauncherConfig {
    fn default() -> Self {
        Self {
            game_url: DEFAULT_GAME_URL.to_string(),
            window_size: WindowSizePreset::default(),
            devtools_enabled: false,
        }
    }
}

/// Manages exclusive per-slot file locks so multiple windows in the same process
/// AND multiple OS processes (`open -n`) never share the same WebView storage slot.
struct SlotAllocator {
    locks: Mutex<HashMap<u32, File>>,
}

impl SlotAllocator {
    fn new() -> Self {
        Self {
            locks: Mutex::new(HashMap::new()),
        }
    }

    fn acquire_next_slot(&self, locks_dir: &Path) -> Result<u32, String> {
        fs::create_dir_all(locks_dir)
            .map_err(|e| format!("Không tạo được thư mục lock: {e}"))?;

        let mut guard = self
            .locks
            .lock()
            .map_err(|_| "Lỗi khóa bộ cấp phát slot".to_string())?;

        for slot in 1..=MAX_SLOTS {
            if guard.contains_key(&slot) {
                continue;
            }
            let lock_path = locks_dir.join(format!("slot-{slot}.lock"));
            let file = OpenOptions::new()
                .create(true)
                .read(true)
                .write(true)
                .open(&lock_path)
                .map_err(|e| format!("Không mở được file lock slot-{slot}: {e}"))?;

            if file.try_lock_exclusive().is_ok() {
                guard.insert(slot, file);
                return Ok(slot);
            }
        }

        Err(format!("Đã đạt giới hạn tối đa {MAX_SLOTS} instance cùng lúc"))
    }

    fn release_slot(&self, slot: u32) {
        if let Ok(mut guard) = self.locks.lock() {
            if let Some(file) = guard.remove(&slot) {
                let _ = file.unlock();
            }
        }
    }
}

struct AppState {
    allocator: SlotAllocator,
    cli_url_override: Option<String>,
}

/// FNV-1a 128-bit deterministic identifier for WKWebsiteDataStore on macOS.
fn slot_store_id(slot: u32) -> [u8; 16] {
    const FNV_OFFSET_BASIS: u128 = 0x6c62272e07bb0142_62b821756295c58d;
    const FNV_PRIME: u128 = 0x0000000001000000_000000000000013b;

    let key = format!("com.vltk.jx.launcher.slot.{slot}");
    let mut hash = FNV_OFFSET_BASIS;
    for byte in key.as_bytes() {
        hash ^= *byte as u128;
        hash = hash.wrapping_mul(FNV_PRIME);
    }
    hash.to_be_bytes()
}

fn validate_game_url(raw: &str) -> Result<Url, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("URL không được để trống.".to_string());
    }
    let parsed = Url::parse(trimmed).map_err(|e| format!("URL không hợp lệ: {e}"))?;
    match parsed.scheme() {
        "http" | "https" => Ok(parsed),
        other => Err(format!("Chỉ hỗ trợ http:// hoặc https:// (nhận được '{other}').")),
    }
}

fn config_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Không tìm thấy thư mục config: {e}"))?;
    Ok(dir.join("config.json"))
}

fn locks_dir_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Không tìm thấy thư mục data: {e}"))?;
    Ok(dir.join("locks"))
}

fn load_config(app: &AppHandle) -> LauncherConfig {
    let Ok(path) = config_file_path(app) else {
        return LauncherConfig::default();
    };
    let Ok(content) = fs::read_to_string(path) else {
        return LauncherConfig::default();
    };
    let Ok(mut cfg) = serde_json::from_str::<LauncherConfig>(&content) else {
        return LauncherConfig::default();
    };
    if validate_game_url(&cfg.game_url).is_err() {
        cfg.game_url = DEFAULT_GAME_URL.to_string();
    }
    cfg
}

fn save_config(app: &AppHandle, cfg: &LauncherConfig) -> Result<(), String> {
    let path = config_file_path(app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Không tạo được thư mục config: {e}"))?;
    }
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Không serialize được config: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("Không lưu được config: {e}"))
}

fn load_saved_url(app: &AppHandle) -> String {
    load_config(app).game_url
}

fn resolve_game_url(app: &AppHandle) -> Result<Url, String> {
    let state = app.state::<AppState>();
    if let Some(cli_url) = &state.cli_url_override {
        if let Ok(parsed) = validate_game_url(cli_url) {
            return Ok(parsed);
        }
    }
    if let Ok(env_url) = std::env::var("JX_GAME_URL") {
        if let Ok(parsed) = validate_game_url(&env_url) {
            return Ok(parsed);
        }
    }
    validate_game_url(&load_saved_url(app))
}

fn parse_cli_url_arg() -> Option<String> {
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        if arg == "--url" {
            return args.next();
        }
        if let Some(rest) = arg.strip_prefix("--url=") {
            return Some(rest.to_string());
        }
    }
    None
}

fn open_game_instance(app: &AppHandle) -> Result<(), String> {
    let url = resolve_game_url(app)?;
    let cfg = load_config(app);
    let (width, height) = cfg.window_size.dimensions();
    let state = app.state::<AppState>();
    let locks_dir = locks_dir_path(app)?;
    let slot = state.allocator.acquire_next_slot(&locks_dir)?;

    let label = format!("game-{slot}");
    let offset = ((slot - 1) % 8) as f64 * 32.0;

    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::External(url))
        .title(format!("Võ Lâm JX v{APP_VERSION} — #{slot}"))
        .inner_size(width, height)
        .min_inner_size(640.0, 360.0)
        .resizable(true)
        .devtools(true)
        .position(40.0 + offset, 40.0 + offset);

    #[cfg(any(target_os = "macos", target_os = "windows"))]
    {
        builder = builder.profile_identifier(slot_store_id(slot));
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let data_dir = app
            .path()
            .app_data_dir()
            .map_err(|e| format!("Không tìm thấy thư mục data: {e}"))?
            .join("profiles")
            .join(format!("slot-{slot}"));
        fs::create_dir_all(&data_dir)
            .map_err(|e| format!("Không tạo được thư mục profile slot-{slot}: {e}"))?;
        builder = builder.data_directory(data_dir);
    }

    let window = match builder.build() {
        Ok(win) => win,
        Err(err) => {
            state.allocator.release_slot(slot);
            return Err(format!("Không mở được cửa sổ game #{slot}: {err}"));
        }
    };

    let app_handle = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Destroyed = event {
            app_handle.state::<AppState>().allocator.release_slot(slot);
        }
    });

    Ok(())
}

fn reload_focused_game_window(app: &AppHandle) {
    for (label, win) in app.webview_windows() {
        if label.starts_with("game-") && win.is_focused().unwrap_or(false) {
            let _ = win.eval("window.location.reload()");
            return;
        }
    }
}

fn toggle_focused_devtools(app: &AppHandle) {
    if !load_config(app).devtools_enabled {
        let _ = open_settings_window(app);
        return;
    }

    let mut fallback = None;
    for (label, win) in app.webview_windows() {
        if !label.starts_with("game-") {
            continue;
        }
        if win.is_focused().unwrap_or(false) {
            if win.is_devtools_open() {
                win.close_devtools();
            } else {
                win.open_devtools();
            }
            return;
        }
        if fallback.is_none() {
            fallback = Some(win);
        }
    }

    if let Some(win) = fallback {
        if win.is_devtools_open() {
            win.close_devtools();
        } else {
            win.open_devtools();
        }
    }
}

fn close_focused_window(app: &AppHandle) {
    for (_, win) in app.webview_windows() {
        if win.is_focused().unwrap_or(false) {
            let _ = win.close();
            return;
        }
    }
}

fn resize_focused_game_window(app: &AppHandle, preset: WindowSizePreset) {
    let mut cfg = load_config(app);
    cfg.window_size = preset;
    let _ = save_config(app, &cfg);

    let (w, h) = preset.dimensions();
    let size = tauri::LogicalSize::new(w, h);
    let mut fallback = None;

    for (label, win) in app.webview_windows() {
        if !label.starts_with("game-") {
            continue;
        }
        if win.is_focused().unwrap_or(false) {
            let _ = win.set_size(size);
            return;
        }
        if fallback.is_none() {
            fallback = Some(win);
        }
    }

    if let Some(win) = fallback {
        let _ = win.set_size(size);
    }
}

fn resize_all_game_windows(app: &AppHandle) {
    let (w, h) = load_config(app).window_size.dimensions();
    let size = tauri::LogicalSize::new(w, h);
    for (label, win) in app.webview_windows() {
        if label.starts_with("game-") {
            let _ = win.set_size(size);
        }
    }
}

fn open_settings_window(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.unminimize();
        let _ = win.set_focus();
        return Ok(());
    }

    WebviewWindowBuilder::new(app, "settings", WebviewUrl::App("settings.html".into()))
        .title(format!("Cài đặt (v{APP_VERSION})"))
        .inner_size(460.0, 265.0)
        .resizable(false)
        .center()
        .build()
        .map_err(|e| format!("Không mở được cửa sổ cài đặt: {e}"))?;

    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct LauncherSettings {
    game_url: String,
    devtools_enabled: bool,
}

#[tauri::command]
fn get_settings(app: AppHandle) -> LauncherSettings {
    let cfg = load_config(&app);
    LauncherSettings {
        game_url: cfg.game_url,
        devtools_enabled: cfg.devtools_enabled,
    }
}

#[tauri::command]
fn save_settings(app: AppHandle, url: String, devtools_enabled: bool) -> Result<(), String> {
    let parsed = validate_game_url(&url)?;
    let mut cfg = load_config(&app);
    cfg.game_url = parsed.to_string();
    cfg.devtools_enabled = devtools_enabled;
    save_config(&app, &cfg)?;

    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.close();
    }

    if devtools_enabled {
        let mut fallback = None;
        let mut opened = false;
        for (label, win) in app.webview_windows() {
            if !label.starts_with("game-") {
                continue;
            }
            if win.is_focused().unwrap_or(false) {
                win.open_devtools();
                opened = true;
                break;
            }
            if fallback.is_none() {
                fallback = Some(win);
            }
        }
        if !opened {
            if let Some(win) = fallback {
                win.open_devtools();
            }
        }
    } else {
        for (label, win) in app.webview_windows() {
            if label.starts_with("game-") && win.is_devtools_open() {
                win.close_devtools();
            }
        }
    }
    Ok(())
}

#[tauri::command]
fn get_game_url(app: AppHandle) -> String {
    load_saved_url(&app)
}

#[tauri::command]
fn set_game_url(app: AppHandle, url: String) -> Result<(), String> {
    let parsed = validate_game_url(&url)?;
    let mut cfg = load_config(&app);
    cfg.game_url = parsed.to_string();
    save_config(&app, &cfg)?;

    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.close();
    }
    Ok(())
}

fn build_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let new_instance = MenuItem::with_id(
        app,
        MENU_NEW_INSTANCE,
        "Mở Instance mới",
        true,
        Some("CmdOrCtrl+N"),
    )?;
    let reload_instance = MenuItem::with_id(
        app,
        MENU_RELOAD_INSTANCE,
        "Tải lại",
        true,
        Some("CmdOrCtrl+R"),
    )?;
    let toggle_devtools = MenuItem::with_id(
        app,
        MENU_TOGGLE_DEVTOOLS,
        "Mở / Đóng DevTools",
        true,
        Some("CmdOrCtrl+Alt+I"),
    )?;
    let open_settings = MenuItem::with_id(
        app,
        MENU_OPEN_SETTINGS,
        "Cài đặt…",
        true,
        Some("CmdOrCtrl+,"),
    )?;
    let close_window = MenuItem::with_id(
        app,
        MENU_CLOSE_WINDOW,
        "Đóng cửa sổ",
        true,
        Some("CmdOrCtrl+W"),
    )?;

    let instance_menu = Submenu::with_items(
        app,
        "Instance",
        true,
        &[
            &new_instance,
            &reload_instance,
            &toggle_devtools,
            &PredefinedMenuItem::separator(app)?,
            &open_settings,
            &PredefinedMenuItem::separator(app)?,
            &close_window,
        ],
    )?;

    let size_large = MenuItem::with_id(
        app,
        MENU_SIZE_LARGE,
        "To · 1291×846",
        true,
        Some("CmdOrCtrl+1"),
    )?;
    let size_small = MenuItem::with_id(
        app,
        MENU_SIZE_SMALL,
        "Nhỏ · 640×400",
        true,
        Some("CmdOrCtrl+2"),
    )?;
    let resize_all = MenuItem::with_id(
        app,
        MENU_RESIZE_ALL,
        "Áp dụng cho tất cả cửa sổ",
        true,
        Some("CmdOrCtrl+Shift+0"),
    )?;

    let size_menu = Submenu::with_items(
        app,
        "Kích thước",
        true,
        &[
            &size_large,
            &size_small,
            &PredefinedMenuItem::separator(app)?,
            &resize_all,
        ],
    )?;

    let edit_menu = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;

    #[cfg(target_os = "macos")]
    {
        let app_menu = Submenu::with_items(
            app,
            "JXLauncher",
            true,
            &[
                &PredefinedMenuItem::about(app, None, None)?,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::hide(app, None)?,
                &PredefinedMenuItem::hide_others(app, None)?,
                &PredefinedMenuItem::show_all(app, None)?,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::quit(app, None)?,
            ],
        )?;
        Menu::with_items(app, &[&app_menu, &instance_menu, &size_menu, &edit_menu])
    }

    #[cfg(not(target_os = "macos"))]
    {
        Menu::with_items(app, &[&instance_menu, &size_menu, &edit_menu])
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(AppState {
            allocator: SlotAllocator::new(),
            cli_url_override: parse_cli_url_arg(),
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            save_settings,
            get_game_url,
            set_game_url
        ])
        .setup(|app| {
            let menu = build_menu(app.handle())?;
            app.set_menu(menu)?;

            app.on_menu_event(|app_handle, event| {
                let id = event.id().as_ref();
                if let Some(preset) = WindowSizePreset::from_menu_id(id) {
                    resize_focused_game_window(app_handle, preset);
                    return;
                }
                match id {
                    MENU_NEW_INSTANCE => {
                        let _ = open_game_instance(app_handle);
                    }
                    MENU_RELOAD_INSTANCE => {
                        reload_focused_game_window(app_handle);
                    }
                    MENU_TOGGLE_DEVTOOLS => {
                        toggle_focused_devtools(app_handle);
                    }
                    MENU_OPEN_SETTINGS => {
                        let _ = open_settings_window(app_handle);
                    }
                    MENU_CLOSE_WINDOW => {
                        close_focused_window(app_handle);
                    }
                    MENU_RESIZE_ALL => {
                        resize_all_game_windows(app_handle);
                    }
                    _ => {}
                }
            });

            open_game_instance(app.handle())?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building JX Launcher");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        if let RunEvent::Reopen {
            has_visible_windows: false,
            ..
        } = event
        {
            let _ = open_game_instance(app_handle);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn slot_store_ids_are_distinct_and_stable() {
        let id1_a = slot_store_id(1);
        let id1_b = slot_store_id(1);
        let id2 = slot_store_id(2);
        let id3 = slot_store_id(3);

        assert_eq!(id1_a, id1_b);
        assert_ne!(id1_a, id2);
        assert_ne!(id2, id3);
        assert_ne!(id1_a, id3);
    }

    #[test]
    fn slot_allocator_reuses_released_slots() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("jx-launcher-test-{unique}"));

        let allocator = SlotAllocator::new();
        let s1 = allocator.acquire_next_slot(&dir).unwrap();
        let s2 = allocator.acquire_next_slot(&dir).unwrap();
        assert_eq!(s1, 1);
        assert_eq!(s2, 2);

        allocator.release_slot(s1);
        let s3 = allocator.acquire_next_slot(&dir).unwrap();
        assert_eq!(s3, 1);

        allocator.release_slot(s2);
        allocator.release_slot(s3);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn validate_game_url_accepts_http_and_rejects_invalid() {
        assert!(validate_game_url("http://localhost:5173").is_ok());
        assert!(validate_game_url("https://example.com/game").is_ok());
        assert!(validate_game_url("file:///etc/passwd").is_err());
        assert!(validate_game_url("   ").is_err());
    }

    #[test]
    fn window_size_presets_match_game_viewports() {
        assert_eq!(WindowSizePreset::Large.dimensions(), (1291.0, 846.0));
        assert_eq!(WindowSizePreset::Small.dimensions(), (640.0, 400.0));

        assert_eq!(
            WindowSizePreset::from_menu_id(MENU_SIZE_LARGE),
            Some(WindowSizePreset::Large)
        );
        assert_eq!(
            WindowSizePreset::from_menu_id(MENU_SIZE_SMALL),
            Some(WindowSizePreset::Small)
        );
        assert_eq!(WindowSizePreset::from_menu_id("unknown"), None);
    }

    #[test]
    fn launcher_config_deserializes_without_window_size() {
        let legacy_json = r#"{"game_url":"http://localhost:5173"}"#;
        let cfg: LauncherConfig = serde_json::from_str(legacy_json).unwrap();
        assert_eq!(cfg.game_url, "http://localhost:5173");
        assert_eq!(cfg.window_size, WindowSizePreset::Large);
        assert!(!cfg.devtools_enabled);
    }

    #[test]
    fn launcher_config_deserializes_with_devtools_enabled() {
        let json = r#"{"game_url":"http://localhost:5173","devtools_enabled":true}"#;
        let cfg: LauncherConfig = serde_json::from_str(json).unwrap();
        assert_eq!(cfg.game_url, "http://localhost:5173");
        assert!(cfg.devtools_enabled);
    }
}
