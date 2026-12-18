@echo off
cd /d "%~dp0"
setlocal EnableExtensions
title SmartRead AI Agent - Launcher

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
        echo        Isi GEMINI_API_KEY agar status Terhubung dan analisis aktif.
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

echo [INFO] Membuat production build Next.js terbaru...
call npm.cmd run build
if errorlevel 1 (
    echo [ERROR] npm run build gagal.
    pause
    exit /b 1
)

echo [OK] Build terbaru siap.
echo [INFO] Pastikan GEMINI_API_KEY sudah diisi di .env.local.
echo [INFO] Alamat lokal: http://localhost:3000
echo [INFO] Jika browser masih menampilkan tampilan lama, tekan Ctrl+Shift+R.
echo.

netstat -ano | findstr /C:":3000" | findstr /C:"LISTENING" >nul 2>&1
if not errorlevel 1 (
    echo [INFO] Menghentikan server lama pada port 3000 ...
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr /C:":3000" ^| findstr /C:"LISTENING"') do taskkill /PID %%a /F >nul 2>&1
)

echo [INFO] Menyalakan server SmartRead di http://localhost:3000 ...
echo [INFO] Tekan Ctrl+C di jendela ini untuk menghentikan server.
echo.

start "" /b cmd /c "ping -n 4 127.0.0.1 >nul && start http://localhost:3000"
call npm.cmd run start
if errorlevel 1 (
    echo.
    echo [ERROR] Server SmartRead berhenti dengan error.
    pause
    exit /b 1
)
