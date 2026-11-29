@echo off
chcp 65001 >nul
title NAVAL COMMAND - Local / LAN Dev Mode
cd /d "%~dp0"

echo ========================================================
echo   NAVAL COMMAND // HẢI CHIẾN RADAR CHIẾN THUẬT (LOCAL)
echo ========================================================
echo.
echo Đang khởi động Game Server (Port 3001) + Giao diện Radar (Port 5173)...
echo Sau vài giây, mở trình duyệt tại: http://localhost:5173
echo (Nếu chơi chung mạng Wi-Fi/LAN, máy thứ 2 truy cập qua IPv4:5173)
echo.

start "" http://localhost:5173
call npm.cmd run dev
pause
