@echo off
chcp 65001 >nul
title SOFRA Platform Sunucusu
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden Node 18+ kurun.
  pause
  exit /b 1
)
echo Onceki SOFRA sunucusu varsa kapatiliyor...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\stop-server.ps1" >nul 2>nul
echo SOFRA baslatiliyor... (Bu pencereyi kapatirsaniz sunucu otomatik durur.)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000/admin/"
node server.js
echo.
echo Sunucu durduruldu. Pencereyi kapatabilirsiniz.
pause
