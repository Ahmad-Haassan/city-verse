$ErrorActionPreference = "Stop"
Write-Host "Starting CityVerse Smart City Statistical Digital Twin..." -ForegroundColor Cyan

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# Check backend venv
if (-not (Test-Path "$root\backend\.venv\Scripts\python.exe")) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Yellow
    python -m venv "$root\backend\.venv"
    & "$root\backend\.venv\Scripts\pip.exe" install -r "$root\backend\requirements.txt"
}

# Check frontend node_modules
if (-not (Test-Path "$root\frontend\node_modules")) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Yellow
    Push-Location "$root\frontend"
    npm.cmd install
    Pop-Location
}

Write-Host "Launching FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Green
$backendJob = Start-Process -FilePath "$root\backend\.venv\Scripts\python.exe" `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload" `
    -WorkingDirectory "$root\backend" -PassThru

Write-Host "Launching Vite frontend on http://localhost:5173 ..." -ForegroundColor Green
$frontendJob = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", "npm.cmd run dev" `
    -WorkingDirectory "$root\frontend" -PassThru

Write-Host ""
Write-Host "CityVerse is running!" -ForegroundColor Cyan
Write-Host "  Frontend UI : http://localhost:5173"
Write-Host "  Backend API : http://127.0.0.1:8000/docs"
Write-Host "Press Ctrl+C or close the spawned windows to stop."

try {
    Wait-Process -Id $backendJob.Id, $frontendJob.Id
} finally {
    if (-not $backendJob.HasExited) { Stop-Process -Id $backendJob.Id -Force }
    if (-not $frontendJob.HasExited) { Stop-Process -Id $frontendJob.Id -Force }
}
