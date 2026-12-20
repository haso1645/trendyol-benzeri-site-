@echo off
chcp 65001 >nul
title SOFRA - Sunucuyu Durdur
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\stop-server.ps1"
ping -n 3 127.0.0.1 >nul
