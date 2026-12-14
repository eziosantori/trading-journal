@echo off
REM Double-click to build (first time / after git pull) and start the Trade Journal.
cd /d "%~dp0"
docker compose up -d --build
if errorlevel 1 (
  echo.
  echo Avvio fallito: Docker Desktop e' acceso? Il file .env esiste?
  pause
  exit /b 1
)
start "" http://localhost:8090
