# CODEATLAS Desktop Build Script (Windows)
# Prerequisites: Node.js 20+, Python 3.12+, Rust (rustup), and Visual Studio C++ Build Tools

$ErrorActionPreference = "Stop"

Write-Host "1. Running backend unit & integration tests..." -ForegroundColor Cyan
Push-Location backend
.\.venv\Scripts\python.exe -m pytest -v
Pop-Location

Write-Host "2. Building Next.js static export for Tauri..." -ForegroundColor Cyan
Push-Location frontend
npm test
npm run lint
npm run build
Pop-Location

Write-Host "3. Building Tauri 2 Windows installers (NSIS / MSI)..." -ForegroundColor Cyan
Push-Location frontend
npx tauri build
Pop-Location

Write-Host "Desktop build artifacts generated under src-tauri/target/release/bundle/" -ForegroundColor Green
