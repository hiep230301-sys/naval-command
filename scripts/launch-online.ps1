$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "  NAVAL COMMAND // CHẾ ĐỘ MỞ PHÒNG ONLINE XUYÊN MẠNG (1-CLICK)" -ForegroundColor Green
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "[1/3] Đang đóng gói giao diện Radar (Production Build)..." -ForegroundColor Yellow
& npm.cmd run build -w client
if ($LASTEXITCODE -ne 0) {
    Write-Host "Lỗi khi build giao diện Client!" -ForegroundColor Red
    exit 1
}

$ToolsDir = Join-Path $ProjectRoot "tools"
if (-not (Test-Path $ToolsDir)) {
    New-Item -ItemType Directory -Path $ToolsDir | Out-Null
}

$CloudflaredCmd = Get-Command "cloudflared" -ErrorAction SilentlyContinue
if ($CloudflaredCmd) {
    $CloudflaredExe = $CloudflaredCmd.Source
} else {
    $CloudflaredExe = Join-Path $ToolsDir "cloudflared.exe"
    if (-not (Test-Path $CloudflaredExe)) {
        Write-Host "[2/3] Đang tải công cụ mở đường hầm Cloudflare Tunnel (miễn phí, ~35MB)..." -ForegroundColor Yellow
        $DownloadUrl = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
        Invoke-WebRequest -Uri $DownloadUrl -OutFile $CloudflaredExe -UseBasicParsing
        Write-Host "      Đã tải thành công cloudflared.exe!" -ForegroundColor Green
    }
}

Write-Host "[3/3] Đang khởi chạy Game Server thống nhất tại cổng 3001..." -ForegroundColor Yellow
$env:NODE_ENV = "production"
$env:PORT = "3001"
$ServerProcess = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "start", "-w", "server" -WorkingDirectory $ProjectRoot -PassThru -NoNewWindow

Start-Sleep -Seconds 2
Write-Host ""
Write-Host ">>> ĐANG CẤP ĐỊA CHỈ HTTPS ONLINE CÔNG KHAI..." -ForegroundColor Green
Write-Host ">>> Hãy copy đường link dạng https://xxxx-xxxx.trycloudflare.com bên dưới để mở chơi và gửi cho bạn bè!" -ForegroundColor Cyan
Write-Host ">>> (Nhấn Ctrl + C để đóng phòng Online khi chơi xong)" -ForegroundColor DarkGray
Write-Host ""

try {
    & $CloudflaredExe tunnel --url http://localhost:3001
} finally {
    if ($ServerProcess -and -not $ServerProcess.HasExited) {
        Stop-Process -Id $ServerProcess.Id -Force -ErrorAction SilentlyContinue
    }
}
