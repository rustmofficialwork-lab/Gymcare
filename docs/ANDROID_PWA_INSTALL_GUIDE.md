# GymCare AI — Android PWA Installation Guide

GymCare AI is configured as an installable Progressive Web App (PWA) with a Web App Manifest (`/manifest.webmanifest`), PNG & maskable app icons (`/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/icon-maskable-512.png`), standalone display mode, Obsidian theme color (`#07080A`), and a production Service Worker (`/sw.js`) with an honest offline fallback (`/offline.html`).

## Installing on Android (Google Chrome — Recommended)
1. Open **https://gymcare-ai.vercel.app/** in **Google Chrome** on your Android phone.
2. **Option A (One-Tap In-App Button)**: Open the navigation menu (`☰`) — if Chrome triggers `beforeinstallprompt`, tap **Install app** at the bottom of the drawer and confirm **Install**.
3. **Option B (Chrome Menu)**: Tap the **⋮** menu icon in the top-right corner of Chrome → tap **Add to Home screen** → tap **Install**.
4. GymCare AI will appear on your Android home screen and app drawer with its custom obsidian-teal icon and launch full-screen in **standalone mode** without the browser address bar.

## Installing on Android (Samsung Internet / Edge)
- **Samsung Internet**: Tap the download/install icon in the address bar (or Menu `≡` → **Add page to → Home screen**).
- **Microsoft Edge**: Tap Menu (`⋯`) → **Add to phone**.

## Offline Behavior (Honest Sync Guarantee)
- Static shell assets and `/offline.html` are precached by `/sw.js`.
- Authenticated Supabase API responses are **never** cached in the Service Worker for tenant privacy and data accuracy.
- If your phone loses internet connectivity:
  - Navigating to a new page displays the **Offline Mode** fallback screen (`/offline.html`).
  - Staying inside the app displays a clear amber banner: **"You are offline. Live data and changes cannot be saved or synchronized until your internet connection is restored."**
  - GymCare AI **never pretends** unsaved offline edits were synced to the server.
