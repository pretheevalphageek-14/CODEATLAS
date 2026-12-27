# CODEATLAS Desktop Build Script (Run from project root)
# Prerequisites: Node.js 20+, Python 3.12+ (with PyInstaller), Rust (rustup), and Visual Studio C++ Build Tools

$ErrorActionPreference = "Stop"

function Assert-LastExitCode {
    param([string]$StepName)
    if ($LASTEXITCODE -ne 0) {
        throw "Step failed ($LASTEXITCODE): $StepName"
    }
}

Write-Host "1. Running backend unit & integration tests..." -ForegroundColor Cyan
Push-Location backend
try {
    .\.venv\Scripts\python.exe -m pytest -v
    Assert-LastExitCode "Backend pytest"
} finally {
    Pop-Location
}

Write-Host "2. Building standalone PyInstaller backend sidecar..." -ForegroundColor Cyan
Push-Location backend
try {
    .\.venv\Scripts\python.exe -m PyInstaller `
        --noconfirm `
        --clean `
        --onefile `
        --noconsole `
        --name codeatlas-backend `
        --collect-all tree_sitter `
        --collect-all tree_sitter_python `
        --collect-all tree_sitter_javascript `
        --collect-all tree_sitter_typescript `
        --hidden-import aiosqlite `
        --hidden-import sqlite3 `
        --hidden-import uvicorn.logging `
        --hidden-import uvicorn.loops.auto `
        --hidden-import uvicorn.protocols.http.auto `
        --hidden-import uvicorn.lifespan.on `
        desktop_entry.py
    Assert-LastExitCode "PyInstaller sidecar build"
} finally {
    Pop-Location
}

New-Item -ItemType Directory -Force -Path "src-tauri\binaries" | Out-Null
Copy-Item -Path "backend\dist\codeatlas-backend.exe" -Destination "src-tauri\binaries\codeatlas-backend-x86_64-pc-windows-msvc.exe" -Force

Write-Host "3. Running frontend lint, tests, and static export..." -ForegroundColor Cyan
Push-Location frontend
try {
    npm run lint
    Assert-LastExitCode "Frontend lint"
    npm test
    Assert-LastExitCode "Frontend tests"
    npm run build
    Assert-LastExitCode "Frontend static build"
} finally {
    Pop-Location
}

Write-Host "4. Building Tauri 2 Windows installers (NSIS / MSI) from project root..." -ForegroundColor Cyan
.\frontend\node_modules\.bin\tauri.cmd build
Assert-LastExitCode "Tauri desktop build"

Write-Host "Desktop installers created under src-tauri/target/release/bundle/" -ForegroundColor Green
