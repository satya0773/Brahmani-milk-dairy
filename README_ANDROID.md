# Brahmani Milk Dairy, Gundau — Android App (Capacitor + Android Studio)

Complete **Android Tablet (12-inch Optimized)** & Android Mobile application built with React + TypeScript + Vite + Capacitor 7.

## Features Included
- **12-inch Android Tablet Ready**: Adaptive Landscape sidebar & Portrait slide-out drawer with touch-friendly controls (`44px+` tap targets)
- **Both Portrait & Landscape Supported**: Dynamic orientation & split-screen resize enabled in `AndroidManifest.xml`
- **Offline Persistent Database**: IndexedDB + WebView persistent DOM storage survives app restarts
- **Native Android PDF, Excel & Printing**:
  - Tap **Print** to open the native **Android System Print Dialog** (`PrintManager` in `MainActivity.java`) for Wi-Fi/USB/Bluetooth printers or "Save as PDF"
  - Tap **PDF (Landscape)**, **Excel (.xlsx)**, or **Download Backup (.json)** to save & share natively via Android Share Sheet (`@capacitor/filesystem` + `@capacitor/share`)
- **Windows ↔ Android Data Sync**: Use **Backup & Restore → Smart Merge Sync** to combine entries from Windows Desktop and Android Tablet without losing old records

---

## Prerequisites
1. **Node.js 20 or 22 LTS** (https://nodejs.org/)
2. **Android Studio** (Ladybug / Koala or newer) with **Android SDK Platform 35** & **JDK 17+**

---

## Method 1: Build APK via Android Studio (Recommended)
1. Extract `Brahmani_Milk_Dairy_Android_Source.zip` to a folder (e.g. `C:\BrahmaniDairyAndroid`).
2. Open Terminal / Command Prompt inside that folder and run:
   ```bash
   npm install
   npm run build
   npx cap sync android
   npx cap open android
   ```
3. Android Studio will open the `/android` project automatically. Wait for Gradle Sync to finish.
4. To build APK:
   - **Test / Install APK**: `Build → Build Bundle(s) / APK(s) → Build APK(s)`
   - **Signed Play Store / Release APK**: `Build → Generate Signed Bundle / APK... → APK`

---

## Method 2: One-Click Command Line APK Build (Windows)
- Double-click **`BUILD_ANDROID_APK.bat`**, or run:
  ```bash
  npm install
  npm run build
  npx cap sync android
  cd android
  gradlew.bat assembleDebug
  ```
- On macOS/Linux: `./gradlew assembleDebug`
- Output APK path:
  `android/app/build/outputs/apk/debug/app-debug.apk`
- For Release APK (unsigned or with keystore configured in `android/app/build.gradle`):
  `gradlew.bat assembleRelease`
