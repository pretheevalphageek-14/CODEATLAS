use serde::Serialize;

#[derive(Serialize)]
pub struct DesktopRuntimeInfo {
    pub app_name: &'static str,
    pub app_version: &'static str,
    pub platform: &'static str,
    pub is_desktop: bool,
}

#[tauri::command]
fn get_desktop_runtime_info() -> DesktopRuntimeInfo {
    DesktopRuntimeInfo {
        app_name: "CODEATLAS",
        app_version: env!("CARGO_PKG_VERSION"),
        platform: std::env::consts::OS,
        is_desktop: true,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_desktop_runtime_info])
        .run(tauri::generate_context!())
        .expect("error while running CODEATLAS desktop application");
}
