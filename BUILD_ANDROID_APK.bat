@echo off
title Brahmani Milk Dairy, Gundau - Android APK Builder
echo ============================================================
echo   Brahmani Milk Dairy, Gundau - Android APK Builder
echo   Capacitor + Android Studio / Gradle (Debug & Release APK)
echo ============================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js not found! Please install Node.js 20/22 LTS from https://nodejs.org/
    pause
    exit /b 1
)

echo [1/4] Installing dependencies...
call npm install
if %errorlevel% neq 0 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
)

echo [2/4] Building React + TypeScript + Vite web bundle...
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] Build failed.
    pause
    exit /b 1
)

echo [3/4] Syncing Capacitor Android project...
call npx cap sync android
if %errorlevel% neq 0 (
    echo [ERROR] Capacitor sync failed.
    pause
    exit /b 1
)

echo [4/4] Building Android Debug APK via Gradle...
cd android
call gradlew.bat assembleDebug
if %errorlevel% neq 0 (
    echo [ERROR] Gradle APK build failed. Make sure Android SDK & JDK 17+ are installed.
    cd ..
    pause
    exit /b 1
)
cd ..

echo.
echo ============================================================
echo   SUCCESS! Android APK generated at:
echo   android\app\build\outputs\apk\debug\app-debug.apk
echo.
echo   To open in Android Studio: run "npx cap open android"
echo ============================================================
pause
