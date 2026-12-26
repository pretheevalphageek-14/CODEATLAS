# CODEATLAS Desktop Packaging & Distribution

## Architecture
CODEATLAS Desktop combines:
- **Tauri 2 (Rust shell)** in `src-tauri/` bundling the static Next.js export (`frontend/out`)
- **Managed Python FastAPI Intelligence Engine** (`backend/`) launched on a free loopback port (`127.0.0.1:<port>`) with automatic shutdown on exit
- **OS AppData Persistence:** SQLite database stored at:
  - Windows: `%LOCALAPPDATA%\CODEATLAS\codeatlas.db`
  - macOS: `~/Library/Application Support/CODEATLAS/codeatlas.db`
  - Linux: `~/.local/share/CODEATLAS/codeatlas.db`

## Prerequisites (Windows)
1. **Node.js 20+** and **Python 3.12+**
2. **Rust toolchain:** `https://rustup.rs/`
3. **Visual Studio C++ Build Tools** (Desktop development with C++ workload)
4. **EdgeWebView2** (pre-installed on Windows 11)

## Development Launch
```powershell
cd frontend
npx tauri dev
```

## Production Windows Installer Build
```powershell
.\scripts\build-desktop.ps1
```
Outputs `.exe` (NSIS) and `.msi` installers under `src-tauri/target/release/bundle/`.

## Cross-Platform Notes (macOS & Linux)
- macOS: Run `npx tauri build --target universal-apple-darwin` (requires Xcode Command Line Tools).
- Linux: Run `npx tauri build` (requires `libwebkit2gtk-4.1-dev`, `libssl-dev`, `libayatana-appindicator3-dev`).
