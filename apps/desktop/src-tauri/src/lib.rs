//! DigiSol MediaDispatch for desktop.
//!
//! A thin, locked-down shell around the organisation's MediaDispatch web app:
//! - the first run asks for the MediaDispatch address (https only; http only for this computer) and keeps it in
//!   the app's configuration folder;
//! - the window only ever shows that address; any other link opens in the system browser;
//! - one window per computer: starting the app again, or opening a `mediadispatch://open/<path>` link, brings the
//!   existing window forward at that page;
//! - a tray icon offers Open, Reload, Change server address and Quit;
//! - window size and position are remembered.
//!
//! Remote pages get no access to the desktop bridge (see capabilities/default.json): only the local setup page
//! can call `set_server`.

use std::{fs, path::PathBuf, sync::Mutex};

use serde::{Deserialize, Serialize};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::TrayIconBuilder,
    AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_opener::OpenerExt;
use url::Url;

const MAIN: &str = "main";
const SCHEME: &str = "mediadispatch";

#[derive(Default)]
struct Server(Mutex<Option<Url>>);

#[derive(Serialize, Deserialize, Default)]
struct Settings {
    server: Option<String>,
}

/// Checks an address the person typed and returns its origin. Mirrors `normalise()` in src/setup.js.
pub fn normalise(raw: &str) -> Result<Url, &'static str> {
    let s = raw.trim();
    if s.is_empty() {
        return Err("empty");
    }
    let with_scheme = if s.contains("://") { s.to_string() } else { format!("https://{s}") };
    let u = Url::parse(&with_scheme).map_err(|_| "invalid")?;
    let host = u.host_str().ok_or("invalid")?;
    let local = matches!(host, "localhost" | "127.0.0.1" | "[::1]");
    match u.scheme() {
        "https" => {}
        "http" if local => {}
        _ => return Err("https"),
    }
    if !u.username().is_empty() || u.password().is_some() {
        return Err("invalid");
    }
    Url::parse(&u.origin().ascii_serialization()).map_err(|_| "invalid")
}

pub fn same_origin(a: &Url, b: &Url) -> bool {
    a.scheme() == b.scheme() && a.host_str() == b.host_str() && a.port_or_known_default() == b.port_or_known_default()
}

/// The page a `mediadispatch://open/<path>?<query>` link points to on the configured server, if it is safe.
pub fn deep_link_target(server: &Url, link: &Url) -> Option<Url> {
    if link.scheme() != SCHEME || link.host_str() != Some("open") {
        return None;
    }
    let path = link.path();
    if !path.starts_with('/') || path.starts_with("//") || path.contains('\\') {
        return None;
    }
    let mut target = server.join(path).ok()?;
    target.set_query(link.query());
    same_origin(server, &target).then_some(target)
}

/// The local setup page and Tauri's own asset origins.
fn is_local(u: &Url) -> bool {
    u.scheme() == "tauri" || u.host_str() == Some("tauri.localhost") || u.scheme() == "about"
}

/// Address set when the installers are built (MEDIADISPATCH_SERVER), used until the person saves their own.
pub fn default_server() -> Option<Url> {
    option_env!("MEDIADISPATCH_SERVER").and_then(|s| normalise(s).ok())
}

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("settings.json"))
}

fn load_server(app: &AppHandle) -> Option<Url> {
    let raw = fs::read_to_string(settings_path(app)?).ok()?;
    let s: Settings = serde_json::from_str(&raw).ok()?;
    normalise(s.server.as_deref()?).ok()
}

fn save_server(app: &AppHandle, server: Option<&Url>) -> Result<(), String> {
    let path = settings_path(app).ok_or("no configuration folder")?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let body = serde_json::to_string_pretty(&Settings { server: server.map(|u| u.to_string()) }).map_err(|e| e.to_string())?;
    fs::write(path, body).map_err(|e| e.to_string())
}

fn current_server(app: &AppHandle) -> Option<Url> {
    app.state::<Server>().0.lock().ok()?.clone()
}

fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(MAIN)
}

fn show(app: &AppHandle) {
    if let Some(w) = main_window(app) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn open_setup(app: &AppHandle) {
    if let Some(w) = main_window(app) {
        // The setup page is bundled; on every platform it is served from the app's own origin.
        let _ = w.eval("window.location.replace('/index.html')");
        show(app);
    }
}

fn open_link(app: &AppHandle, link: &Url) {
    let Some(server) = current_server(app) else { return show(app) };
    if let (Some(target), Some(w)) = (deep_link_target(&server, link), main_window(app)) {
        let _ = w.navigate(target);
    }
    show(app);
}

/// Called by the setup page. Saves the address and opens it.
#[tauri::command]
fn set_server(app: AppHandle, url: String) -> Result<(), String> {
    let server = normalise(&url).map_err(str::to_string)?;
    save_server(&app, Some(&server))?;
    *app.state::<Server>().0.lock().map_err(|e| e.to_string())? = Some(server.clone());
    let w = main_window(&app).ok_or("no window")?;
    w.navigate(server).map_err(|e| e.to_string())
}

fn build_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let start = match current_server(app) {
        Some(u) => WebviewUrl::External(u),
        None => WebviewUrl::App("index.html".into()),
    };
    let handle = app.clone();
    WebviewWindowBuilder::new(app, MAIN, start)
        .title("DigiSol MediaDispatch")
        .inner_size(1280.0, 800.0)
        .min_inner_size(960.0, 600.0)
        .on_navigation(move |u| {
            if is_local(u) || current_server(&handle).is_some_and(|s| same_origin(&s, u)) {
                return true;
            }
            // Everything else (platform sign-in pages excepted below) opens in the person's browser.
            if matches!(u.scheme(), "https" | "http" | "mailto" | "tel") {
                let _ = handle.opener().open_url(u.as_str(), None::<&str>);
            }
            false
        })
        .build()
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open MediaDispatch", true, None::<&str>)?;
    let reload = MenuItem::with_id(app, "reload", "Reload", true, None::<&str>)?;
    let server = MenuItem::with_id(app, "server", "Change server address…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&open, &reload, &server, &sep, &quit])?;
    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("DigiSol MediaDispatch")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show(app),
            "reload" => {
                if let Some(w) = main_window(app) {
                    let _ = w.eval("window.location.reload()");
                }
            }
            "server" => open_setup(app),
            "quit" => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Must be registered first: a second launch hands its arguments (and deep link) to this one and exits.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| show(app)))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        // Closing the window keeps the app in the tray; Quit in the tray menu ends it.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == MAIN {
                    let _ = window.hide();
                    api.prevent_close();
                }
            }
        })
        .manage(Server::default())
        .invoke_handler(tauri::generate_handler![set_server])
        .setup(|app| {
            let handle = app.handle().clone();
            *handle.state::<Server>().0.lock().expect("state") = load_server(&handle).or_else(default_server);
            #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
            if let Err(e) = app.deep_link().register_all() {
                // Not fatal: the .deb and the Windows installer register the scheme themselves; this covers the
                // AppImage and development runs, and needs xdg-utils on Linux.
                eprintln!("mediadispatch:// links not registered: {e}");
            }
            build_window(&handle)?;
            build_tray(&handle)?;
            let links = handle.clone();
            app.deep_link().on_open_url(move |event| {
                for u in event.urls() {
                    open_link(&links, &u);
                }
            });
            if let Ok(Some(urls)) = app.deep_link().get_current() {
                for u in urls {
                    open_link(&handle, &u);
                }
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while starting DigiSol MediaDispatch")
        .run(|_app, _event| {
            // macOS: clicking the Dock icon brings back a window that was closed to the tray.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event {
                show(_app);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalise_accepts_https_and_keeps_the_origin() {
        assert_eq!(normalise(" https://app.example.com/en/login?x=1 ").unwrap().as_str(), "https://app.example.com/");
        assert_eq!(normalise("app.example.com").unwrap().as_str(), "https://app.example.com/");
        assert_eq!(normalise("https://app.example.com:8443").unwrap().as_str(), "https://app.example.com:8443/");
    }

    #[test]
    fn normalise_allows_http_only_for_this_computer() {
        assert!(normalise("http://localhost:3000").is_ok());
        assert!(normalise("http://127.0.0.1:3000/x").is_ok());
        assert_eq!(normalise("http://app.example.com"), Err("https"));
        assert_eq!(normalise("ftp://app.example.com"), Err("https"));
        assert_eq!(normalise("javascript:alert(1)"), Err("invalid"));
    }

    #[test]
    fn normalise_refuses_empty_and_credentials() {
        assert_eq!(normalise("  "), Err("empty"));
        assert_eq!(normalise("https://user:pw@app.example.com"), Err("invalid"));
    }

    #[test]
    fn deep_links_stay_on_the_configured_server() {
        let s = Url::parse("https://app.example.com/").unwrap();
        let ok = Url::parse("mediadispatch://open/en/inbox/conversations?thread=42").unwrap();
        assert_eq!(deep_link_target(&s, &ok).unwrap().as_str(), "https://app.example.com/en/inbox/conversations?thread=42");
        for bad in [
            "mediadispatch://open//evil.example.com/x",
            "mediadispatch://elsewhere/en/inbox",
            "https://open/en/inbox",
            "mediadispatch://open/%5C%5Cevil.example.com",
        ] {
            let link = Url::parse(bad).unwrap();
            let t = deep_link_target(&s, &link);
            assert!(t.as_ref().is_none_or(|t| same_origin(&s, t)), "{bad} -> {t:?}");
        }
        assert!(deep_link_target(&s, &Url::parse("mediadispatch://open//evil.example.com/x").unwrap()).is_none());
    }

    #[test]
    fn same_origin_compares_scheme_host_and_port() {
        let a = Url::parse("https://app.example.com/").unwrap();
        assert!(same_origin(&a, &Url::parse("https://app.example.com:443/en").unwrap()));
        assert!(!same_origin(&a, &Url::parse("http://app.example.com/").unwrap()));
        assert!(!same_origin(&a, &Url::parse("https://app.example.com.evil.io/").unwrap()));
    }
}
