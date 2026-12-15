@echo off
setlocal EnableExtensions
title SmartRead AI Agent - Launcher
cd /d "%~dp0"

echo ==================================================
echo   SmartRead AI Agent - Asisten Baca Pintar
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    if exist "C:\Program Files\nodejs\node.exe" (
        set "PATH=C:\Program Files\nodejs;%PATH%"
    )
)

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js tidak ditemukan. Silakan instal Node.js v20+ terlebih dahulu.
    pause
    exit /b 1
)

if not exist ".env.local" (
    if exist ".env.example" (
        copy /y ".env.example" ".env.local" >nul
        echo [INFO] File .env.local dibuat dari .env.example.
        echo        Pastikan LANGFLOW_API_KEY diisi jika Langflow meminta autentikasi.
    )
)

if not exist "node_modules" (
    echo [INFO] Menginstal dependensi npm...
    call npm.cmd install
    if errorlevel 1 (
        echo [ERROR] npm install gagal.
        pause
        exit /b 1
    )
)

if not exist ".next\BUILD_ID" (
    echo [INFO] Membuat production build Next.js...
    call npm.cmd run build
    if errorlevel 1 (
        echo [ERROR] npm run build gagal.
        pause
        exit /b 1
    )
)

echo [INFO] Memeriksa status Langflow di http://127.0.0.1:7860 ...
curl.exe -s -m 2 http://127.0.0.1:7860/health >nul 2>&1
if errorlevel 1 (
    echo [PERHATIAN] Langflow belum aktif di port 7860.
    echo             Buka aplikasi Langflow Desktop agar chat dan upload dokumen berjalan live.
) else (
    echo [OK] Langflow aktif di http://127.0.0.1:7860
)
echo.

netstat -ano | findstr /R /C:":3000 .*LISTENING" >nul 2>&1
if not errorlevel 1 (
    echo [OK] Server SmartRead sudah berjalan di http://localhost:3000
    start "" http://localhost:3000
    pause
    exit /b 0
)

echo [INFO] Menyalakan server SmartRead di http://localhost:3000 ...
echo [INFO] Tekan Ctrl+C di jendela ini untuk menghentikan server.
echo.

start "" /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
call npm.cmd run start
if errorlevel 1 (
    echo.
    echo [ERROR] Server SmartRead berhenti dengan error.
    pause
)
