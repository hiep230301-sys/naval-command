$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "  NAVAL COMMAND // MỞ PHÒNG ONLINE XUYÊN MẠNG (1-CLICK)" -ForegroundColor Green
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "[1/2] Đang đóng gói giao diện Production..." -ForegroundColor Yellow
& npm.cmd run build -w client
if ($LASTEXITCODE -ne 0) {
    Write-Host "Lỗi khi build giao diện Client!" -ForegroundColor Red
    exit 1
}

Write-Host "[2/2] Đang khởi chạy Game Server tại cổng 3001..." -ForegroundColor Yellow
$env:NODE_ENV = "production"
$env:PORT = "3001"
$ServerProcess = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "start", "-w", "server" -WorkingDirectory $ProjectRoot -PassThru -NoNewWindow

Start-Sleep -Seconds 2
Write-Host ""
Write-Host ">>> ĐANG CẤP ĐỊA CHỈ HTTPS ONLINE CÔNG KHAI..." -ForegroundColor Green
Write-Host ">>> Hãy copy đường link dạng https://xxxx.app.lhr.life bên dưới gửi cho bạn bè mở trên Điện thoại / Máy tính!" -ForegroundColor Cyan
Write-Host ">>> (Nhấn Ctrl + C để đóng phòng Online khi chơi xong)" -ForegroundColor DarkGray
Write-Host ""

try {
    & ssh.exe -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:127.0.0.1:3001 nokey@localhost.run
} finally {
    if ($ServerProcess -and -not $ServerProcess.HasExited) {
        Stop-Process -Id $ServerProcess.Id -Force -ErrorAction SilentlyContinue
    }
}
