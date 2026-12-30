@echo off
title CityVerse Launcher
echo Starting CityVerse - Smart City Statistical Digital Twin...

if not exist "backend\.venv\Scripts\python.exe" (
    echo Creating Python virtual environment...
    python -m venv backend\.venv
    backend\.venv\Scripts\pip.exe install -r backend\requirements.txt
)

if not exist "frontend\node_modules" (
    echo Installing frontend dependencies...
    pushd frontend
    call npm.cmd install
    popd
)

start "CityVerse Backend (FastAPI)" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"
start "CityVerse Frontend (Vite)" cmd /k "cd /d "%~dp0frontend" && npm.cmd run dev"

echo.
echo CityVerse servers launched:
echo   Frontend : http://localhost:5173
echo   Backend  : http://127.0.0.1:8000/docs
echo.
pause
