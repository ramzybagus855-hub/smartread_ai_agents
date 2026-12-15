@echo off
setlocal EnableExtensions
title SmartRead Langflow - Cloudflare Tunnel
cd /d "%~dp0"

echo ==================================================
echo   SmartRead Langflow - Cloudflare Tunnel
echo ==================================================
echo.

set "CLOUDFLARED_CMD="
where cloudflared >nul 2>&1
if not errorlevel 1 (
    set "CLOUDFLARED_CMD=cloudflared"
) else if exist "C:\Program Files (x86)\cloudflared\cloudflared.exe" (
    set "CLOUDFLARED_CMD=C:\Program Files (x86)\cloudflared\cloudflared.exe"
) else if exist "C:\Program Files\cloudflared\cloudflared.exe" (
    set "CLOUDFLARED_CMD=C:\Program Files\cloudflared\cloudflared.exe"
)

if "%CLOUDFLARED_CMD%"=="" (
    echo [ERROR] cloudflared tidak ditemukan.
    echo         Silakan instal dengan: winget install --id Cloudflare.cloudflared
    pause
    exit /b 1
)

echo [INFO] Memeriksa port 7860 (Langflow)...
curl.exe -s -m 2 http://127.0.0.1:7860/health >nul 2>&1
if errorlevel 1 (
    echo [PERHATIAN] Langflow belum merespons di http://127.0.0.1:7860.
    echo             Pastikan Langflow Desktop sudah dibuka agar tunnel dapat meneruskan request.
) else (
    echo [OK] Langflow aktif di http://127.0.0.1:7860
)
echo.

echo [INFO] Membuka Cloudflare Tunnel ke http://127.0.0.1:7860 ...
echo [INFO] Salin URL https://...trycloudflare.com yang muncul di bawah ini.
echo [INFO] Jangan tutup jendela ini selama tunnel digunakan oleh Vercel.
echo.

"%CLOUDFLARED_CMD%" tunnel --url http://127.0.0.1:7860
if errorlevel 1 (
    echo.
    echo [ERROR] Cloudflare Tunnel berhenti dengan error.
    pause
)
