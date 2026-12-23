# 📲 APK — Spring 2027 Tracker

## Install on your phone

1. Copy **`Spring2027-Tracker.apk`** (= `app-debug.apk`) to your Android phone
   (WhatsApp/Google Drive/email it to yourself, or USB-transfer).
2. On the phone, open the file. Android will ask permission to
   **"Install unknown apps"** for your file manager/browser → allow it.
3. Tap **Install**. The app appears as **"S27 Tracker"** on your home screen.
4. **First launch** Android asks for the **notifications permission** (for
   attendance/exam/project reminders) → **Allow**. The APK posts real system
   notifications via its built-in bridge (`AndroidNotify`).

> The APK is **debug-signed** (fine for personal use / sideloading).
> It bundles the whole website, works **fully offline**, and stores your
> attendance/grades on the device (Settings → Export backup to move data).

## What's inside this build

- Whole PWA in `assets/` (7 themes incl. header mini-picker, term-clamped
  navigation 4 Jan – 20 Apr 2027, tests inside the timetable, weekly analysis,
  letter-grade scale with editable cutoffs, running **SGPA** with per-subject
  credits, one-time extra classes, holiday time windows, equal-size grade
  inputs, floating glass task bar).
- **Notification bridge**: `MainActivity` exposes `AndroidNotify.notify()` to the
  page; the app creates a `Reminders` channel and posts notifications with the
  app icon. `POST_NOTIFICATIONS` is requested at first start (Android 13+).
- **Hardware back**: from any section → **More page**; from More → exits the app
  (`window.__navBack` bridge).

## Rebuild the APK yourself

The Android Studio project lives in **`/home/user/android/`** (in the workspace).

```bash
cd android
echo "sdk.dir=/path/to/android-sdk" > local.properties   # already set in this workspace
gradle assembleDebug        # or open the folder in Android Studio → Build APK(s)
# output: app/build/outputs/apk/debug/app-debug.apk
```

- The build auto-copies the latest website files into `app/src/main/assets/`
  (task `syncWebApp`), so after editing the web app just rebuild.
- Requires JDK 17+ (with `jlink`), Android SDK 34, Gradle 8.x.
- This workspace uses: `JAVA_HOME=/home/user/jdk/jdk-21.0.13.1+2`,
  `ANDROID_HOME=/home/user/android-sdk`, Gradle at `/home/user/gradle-8.7/bin/gradle`.

## Alternative: install as PWA (no APK)

Serve the folder over HTTPS/localhost and use your browser's
**"Add to Home screen"** — same app, installable from
*More → Install App on Phone*. Browser notifications apply there.
