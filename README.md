# s27 — Spring 2027 Tracker

Offline-first **attendance + grades PWA** for IIT KGP CSE, Spring 2027
(4 Jan – 20 Apr 2027), plus a native **Android APK** wrapper.

## Repository layout

| Path | What it is |
|---|---|
| [`iit-kgp-tracker/`](iit-kgp-tracker/) | The app: HTML/CSS/JS PWA, icons, service worker, docs — and [`apk/Spring2027-Tracker.apk`](iit-kgp-tracker/apk/Spring2027-Tracker.apk), the prebuilt installable APK |
| [`android/`](android/) | Android WebView shell: notification bridge (`AndroidNotify`), hardware-back → More page, asset packaging via the `syncWebApp` Gradle task |
| [`android-setup.sh`](android-setup.sh) | One-shot toolchain installer (Temurin JDK 21, Android SDK 34, Gradle 8.7) for rebuilding the APK |

## Quick start

```bash
# run the website
cd iit-kgp-tracker && python3 -m http.server 8000   # → http://localhost:8000

# install on a phone
#   copy iit-kgp-tracker/apk/Spring2027-Tracker.apk → Android → Install

# rebuild the APK from source
bash android-setup.sh        # one-time: installs JDK/SDK/Gradle under $HOME
#   (then run the build command the script prints)
```

## Feature highlights

- **Check-in**: one-tap Unmarked / Attended / Missed / **Cancelled** (kept separate), date navigation hard-clamped to the term, one-time extra classes (date + from/to time)
- **Schedule**: weekly timetable grid with **tests/deadlines rendered inside it**, auto-generated weekly sheet + PNG export
- **Stats**: per-week analysis stepper (any week of the term), per-subject attendance calendars, pie chart on demand only — **no 75% rule anywhere**
- **Grades**: live score /100, letter grades **EX·A·B·C·D·P·F** with editable lower-bound cutoffs (global + per subject), running **SGPA** = Σ(credits × grade point) ÷ Σ credits (EX=10 … F=0), labs = attendance + lab tests + assignments only
- **11 themes**, glass-style floating task bar, no press-flash on buttons
- **Notifications**: real Android system notifications in the APK (bridge), Service Worker / Notification API on the web
- Data stays on-device (localStorage) with JSON export/import

Detailed docs: [`iit-kgp-tracker/README.md`](iit-kgp-tracker/README.md) ·
APK install/rebuild notes: [`iit-kgp-tracker/apk/README.md`](iit-kgp-tracker/apk/README.md)
