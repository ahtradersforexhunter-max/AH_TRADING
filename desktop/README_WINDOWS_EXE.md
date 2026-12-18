# AH TRADING — Portable Windows Desktop App (`AH-TRADING.zip` -> `AH.exe`)

This folder contains the Electron + `electron-builder` desktop wrapper and portable packaging pipeline for **AH TRADING**.

## Portable Deliverable
Building produces a single portable Windows 10/11 (64-bit) archive containing `AH.exe` directly at the root:
- `AH_TRADING_WINDOWS/AH-TRADING.zip` (also output at `desktop/dist/AH-TRADING.zip` and downloadable from `/downloads/AH-TRADING.zip`)
- Extracting `AH-TRADING.zip` yields `AH.exe`, `resources/`, and all required Chromium/Node runtime DLLs and assets with zero setup installer required.

## Architecture & Security
- **Centralized Production Backend:** On launch, `AH.exe` checks `desktop/desktop-config.json` (or `AH_BACKEND_URL`) and connects to the centralized AH TRADING production server (`https://ais-pre-pmcynef5gebro3xs35e3uc-1016384191330.asia-northeast1.run.app`). If unreachable or offline, it launches its bundled local backend (`resources/server-bundle/server.mjs` + `resources/app-dist/`) storing persistent state under `%APPDATA%\AH TRADING\ah-data`.
- **Zero Server Secrets:** `GEMINI_API_KEY`, `.env*`, and server `.data*` folders are never bundled inside `AH.exe` or `AH-TRADING.zip`.
- **Microphone & Media Permissions:** `session.defaultSession` authorizes `media`, `audioCapture`, `microphone`, and `notifications` for the trusted app origin.

## Build Steps
From the repository root:

```bash
npm install
npm run build
cd desktop
npm install
npm run build:win
```

Outputs:
- `AH_TRADING_WINDOWS/AH-TRADING.zip`
- `desktop/dist/AH-TRADING.zip`
- `desktop/dist/win-unpacked/AH.exe`
