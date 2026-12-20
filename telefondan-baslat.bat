@echo off
chcp 65001 >nul
title SOFRA - Telefondan Baslat
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden Node 18+ kurun.
  pause
  exit /b 1
)
echo Onceki SOFRA sunucusu varsa kapatiliyor...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\stop-server.ps1" >nul 2>nul
echo Guvenlik duvari izni ekleniyor... Windows yonetici onayi sorarsa "Evet" secin.
powershell -NoProfile -Command "Start-Process -FilePath '%~dp0tools\firewall-allow.bat' -Verb RunAs -Wait -WindowStyle Hidden" >nul 2>nul
echo.
echo SOFRA baslatiliyor - asagida "Telefondan" basligi altindaki adresleri telefonun tarayicisina yazin.
echo (Telefon ve bu bilgisayar ayni Wi-Fi agina bagli olmali. Bu pencereyi kapatirsaniz sunucu otomatik durur.)
echo.
node server.js
echo.
echo Sunucu durduruldu. Pencereyi kapatabilirsiniz.
pause
