use serde::Serialize;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{Emitter, Manager, RunEvent};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Serialize)]
pub struct DesktopRuntimeInfo {
    pub app_name: &'static str,
    pub app_version: &'static str,
    pub platform: &'static str,
    pub is_desktop: bool,
    pub backend_url: String,
}

pub struct BackendState {
    pub child: Mutex<Option<Child>>,
    pub port: Mutex<u16>,
}

fn find_available_port() -> u16 {
    if is_backend_healthy(8000) {
        return 8000;
    }
    TcpListener::bind("127.0.0.1:0")
        .and_then(|listener| listener.local_addr())
        .map(|addr| addr.port())
        .unwrap_or(8000)
}

fn is_backend_healthy(port: u16) -> bool {
    let addr = format!("127.0.0.1:{}", port);
    if let Ok(mut stream) = TcpStream::connect_timeout(
        &addr.parse().expect("valid socket addr"),
        Duration::from_millis(250),
    ) {
        let _ = stream.write_all(b"GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
        let mut buf = [0u8; 64];
        if let Ok(n) = stream.read(&mut buf) {
            let text = String::from_utf8_lossy(&buf[..n]);
            return text.contains("200 OK");
        }
    }
    false
}

#[cfg(debug_assertions)]
fn resolve_dev_backend_paths() -> Option<(PathBuf, PathBuf)> {
    let cwd = std::env::current_dir().ok()?;
    let candidates = [cwd.join("backend"), cwd.join("..").join("backend")];
    for backend_dir in candidates {
        if backend_dir.exists() {
            let venv_win = backend_dir.join(".venv").join("Scripts").join("python.exe");
            let venv_unix = backend_dir.join(".venv").join("bin").join("python");
            let python_bin = if venv_win.exists() {
                venv_win
            } else if venv_unix.exists() {
                venv_unix
            } else {
                PathBuf::from("python")
            };
            return Some((backend_dir, python_bin));
        }
    }
    None
}

#[cfg(not(debug_assertions))]
fn resolve_release_sidecar() -> Option<PathBuf> {
    let exe_dir = std::env::current_exe().ok()?.parent()?.to_path_buf();
    let bin_name = if cfg!(windows) {
        "codeatlas-backend.exe"
    } else {
        "codeatlas-backend"
    };
    let direct = exe_dir.join(bin_name);
    if direct.exists() {
        return Some(direct);
    }
    let target_name = if cfg!(windows) {
        "codeatlas-backend-x86_64-pc-windows-msvc.exe"
    } else {
        "codeatlas-backend"
    };
    let dev_bundled = exe_dir.join("binaries").join(target_name);
    if dev_bundled.exists() {
        return Some(dev_bundled);
    }
    None
}

fn spawn_local_backend(port: u16) -> Option<Child> {
    if is_backend_healthy(port) {
        return None;
    }

    #[cfg(not(debug_assertions))]
    {
        let sidecar = resolve_release_sidecar()?;
        let mut cmd = Command::new(sidecar);
        cmd.args(["--port", &port.to_string()])
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW);
        return cmd.spawn().ok();
    }

    #[cfg(debug_assertions)]
    {
        let (backend_dir, python_bin) = resolve_dev_backend_paths()?;
        let mut cmd = Command::new(python_bin);
        cmd.args([
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            &port.to_string(),
        ])
        .current_dir(backend_dir)
        .stdout(Stdio::null())
        .stderr(Stdio::null());
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW);
        cmd.spawn().ok()
    }
}

fn terminate_backend_tree(child: &mut Child) {
    #[cfg(windows)]
    {
        let pid = child.id().to_string();
        let mut kill_cmd = Command::new("taskkill");
        kill_cmd
            .args(["/F", "/T", "/PID", &pid])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(CREATE_NO_WINDOW);
        let _ = kill_cmd.status();
    }
    let _ = child.kill();
    let _ = child.wait();
}

#[tauri::command]
fn get_desktop_runtime_info(state: tauri::State<'_, BackendState>) -> DesktopRuntimeInfo {
    let port = *state.port.lock().unwrap();
    DesktopRuntimeInfo {
        app_name: "CODEATLAS",
        app_version: env!("CARGO_PKG_VERSION"),
        platform: std::env::consts::OS,
        is_desktop: true,
        backend_url: format!("http://127.0.0.1:{}", port),
    }
}

#[tauri::command]
fn get_backend_url(state: tauri::State<'_, BackendState>) -> String {
    let port = *state.port.lock().unwrap();
    format!("http://127.0.0.1:{}", port)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let port = find_available_port();
    // Spawn asynchronously without blocking window creation; StartupSplash polls /health
    let child = spawn_local_backend(port);

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_shell::init())
        .manage(BackendState {
            child: Mutex::new(child),
            port: Mutex::new(port),
        })
        .setup(|app| {
            let open_local = MenuItem::with_id(app, "nav:/repositories", "Open Local Project...", true, Some("CmdOrCtrl+O"))?;
            let settings = MenuItem::with_id(app, "nav:/settings", "Settings", true, Some("CmdOrCtrl+,"))?;
            let file_menu = Submenu::with_items(
                app,
                "File",
                true,
                &[&open_local, &settings, &PredefinedMenuItem::separator(app)?, &PredefinedMenuItem::quit(app, None)?],
            )?;

            let nav_overview = MenuItem::with_id(app, "nav:/dashboard", "Overview", true, Some("CmdOrCtrl+1"))?;
            let nav_repos = MenuItem::with_id(app, "nav:/repositories", "Repositories", true, Some("CmdOrCtrl+2"))?;
            let nav_arch = MenuItem::with_id(app, "nav:/architecture", "Architecture", true, Some("CmdOrCtrl+3"))?;
            let nav_ai = MenuItem::with_id(app, "nav:/assistant", "AI Assistant", true, Some("CmdOrCtrl+4"))?;
            let nav_bugs = MenuItem::with_id(app, "nav:/bugs", "Bug Analysis", true, Some("CmdOrCtrl+5"))?;
            let nav_sec = MenuItem::with_id(app, "nav:/security", "Security", true, Some("CmdOrCtrl+6"))?;
            let nav_docs = MenuItem::with_id(app, "nav:/documentation", "Documentation", true, Some("CmdOrCtrl+7"))?;
            let nav_analytics = MenuItem::with_id(app, "nav:/analytics", "Analytics", true, Some("CmdOrCtrl+8"))?;

            let nav_menu = Submenu::with_items(
                app,
                "Navigate",
                true,
                &[
                    &nav_overview,
                    &nav_repos,
                    &nav_arch,
                    &nav_ai,
                    &nav_bugs,
                    &nav_sec,
                    &nav_docs,
                    &nav_analytics,
                ],
            )?;

            let menu = Menu::with_items(app, &[&file_menu, &nav_menu])?;
            app.set_menu(menu)?;

            app.on_menu_event(|app_handle, event| {
                let id = event.id().as_ref();
                if let Some(route) = id.strip_prefix("nav:") {
                    let _ = app_handle.emit("menu-navigate", route);
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_desktop_runtime_info,
            get_backend_url
        ])
        .build(tauri::generate_context!())
        .expect("error while building CODEATLAS desktop application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let state = app_handle.state::<BackendState>();
            if let Ok(mut guard) = state.child.lock() {
                if let Some(mut proc) = guard.take() {
                    terminate_backend_tree(&mut proc);
                }
            }
        }
    });
}
