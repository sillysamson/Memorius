# Memors 1.5

Homework reminder app. Web UI (React, JavaScript) in a Capacitor shell, native parts in Kotlin.
Package: `com.synapse.memors`. This is a new app on the phone: data from Memorius is not carried over.

## Build the APK with GitHub
1. Upload everything in this folder to a GitHub repo (branch `main`).
2. Open **Actions**, wait for "Build Memors APK" to turn green.
3. Download the artifact **memors-1.5-apk**, unzip, install `app-debug.apk`.

Or locally: `npm install`, `npm run build`, `npx cap sync android`, then `cd android && ./gradlew assembleDebug`.
Not compiled or run yet when written (no Android SDK there). Build it and check the first error.

## What changed from Memorius 1.4
- Renamed to **Memors**, new icon (your picture, as is), package `com.synapse.memors`, version 1.5.
- Rewritten: JavaScript UI + Kotlin native code (was pure Java).
- Look follows the Synapse Assetico guidelines: glass only on the functional layer (tab bar, round buttons, menu, sheets, dialogs); content (cards, lists) stays solid.
- Theme system deleted. **Corporate** is the only design. Still there: light/dark, text size, increased contrast, warmth, battery saver.
- Settings apply at once (no "Apply" banner). Window blur / motion blur options are gone (the glass material replaces them).

## Where things are
- `src/` web app. `glass.jsx`, `motion.js`, `haptics.js`, `Icon.jsx`, `fonts/` come from the asset pack.
- `src/strings.json` all 15 languages (from the old app). `src/i18n.js` loads them and the 4 fun dialects.
- `android/app/src/main/java/com/synapse/memors/`
  - `MemorsPlugin.kt` files, folders, PDF pages, notification permission, sounds, system bars
  - `Notifier.kt`, `ReminderReceiver.kt`, `BootReceiver.kt` daily alarm, works when the app is closed and after reboot
  - `HapticPlugin.kt`, `BackPlugin.kt` asset pack plugins (haptics, predictive back)

## Notes
- Needs Android 7.0 (API 24) or newer. Portrait only.
- Asset pack licence: Synapse Assetico is restricted. Allo font is SIL OFL.
