# AH TRADING — Portable Windows x64 Desktop Application

Thank you for using **AH TRADING** — Institutional Crypto, Forex, Gold (XAUUSD) & Indices Trading Terminal.

## Package Contents (`AH-TRADING.zip`)
Extract `AH-TRADING.zip` into any ordinary Windows folder (for example `C:\AH-TRADING\` or your Desktop). Inside the extracted folder you will find:
- `AH.exe` — Main AH TRADING Windows 64-bit desktop application executable.
- `resources/` — Bundled terminal assets, Electron runtime app package, and local fallback backend runtime.
- Required Chromium/Node runtime libraries (`*.dll`, `*.pak`, `locales/`).

No Windows installer, Chrome, Edge, Node.js, Python, or terminal commands are required.

## Launch Instructions
1. Right-click `AH-TRADING.zip` and choose **Extract All...**
2. Open the extracted folder.
3. Double-click **`AH.exe`** to launch AH TRADING.

## Data Persistence & Backend Connection
- **Centralized Backend:** When online, `AH.exe` connects to the centralized AH TRADING production server so your permanent UID, profile, photos, trades, AI permissions, and Meeting Room stay synchronized.
- **Persistent Local Data:** Local app settings, fallback data, and cache are stored persistently in `%APPDATA%\AH TRADING\ah-data` (so closing and reopening `AH.exe` never erases data).
- **Security:** Zero API secrets (`GEMINI_API_KEY`, `.env`, or server credentials) are bundled inside the ZIP.

## System Requirements
- Windows 10 or Windows 11 (64-bit)
- Internet connection for real-time market data feeds, centralized account sync, and AI analysis.
