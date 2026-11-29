@echo off
chcp 65001 >nul
title NAVAL COMMAND - Online Public Tunnel Mode
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launch-online.ps1"
pause
