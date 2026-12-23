# 📚 Spring 2027 Tracker — Attendance & Grades

A complete offline-first web app (PWA) + Android APK for tracking attendance
and grades at **IIT KGP · CSE, Spring 2027** (4 Jan – 20 Apr 2027).

## Run it

```bash
# website
python3 -m http.server 8000        # then open http://localhost:8000
# or just open index.html directly in a browser (data stays on-device)

# APK: apk/Spring2027-Tracker.apk  (install on Android, see apk/README.md)
```

## Features

| Area | What you get |
|---|---|
| **Daily Check-in** | Date stepper (‹ 4 Jan › / Today) **clamped to 4 Jan – 20 Apr 2027**, day progress ring, one-tap **Unmarked / Attended / Missed / Cancelled**, “Mark all attended”, ad-hoc **Extra class** (subject + **date + from/to time**, strictly **one-time — never repeats**), holiday banner with bulk-cancel |
| **Schedule** | Weekly timetable grid (Mon–Sun × periods 1–9 with lunch) — tap a block for details. **Tests & deadlines dated that week render inside the grid** (📝 in the day header + a chip row under that day) |
| **Weekly sheet** | Auto-generated vertical page for every week (like your timetable image) **with that week's tests, projects & deadlines** — view in app or download as **PNG** |
| **Stats** | Overall ring + counts, **Weekly analysis card** — step through *any* week of the term for attended/missed/cancelled/% + per-subject rows — per-subject rings, **pie chart only when you ask** (never default), per-subject **attendance calendar** (calendar icon → month view) |
| **Grades** | **Overall average % + letter** and **running SGPA** (Σ credits×grade point ÷ Σ credits; EX=10 A=9 B=8 C=7 D=6 P=5 F=0; editable per-subject **credits** in Settings — total is 17 by default and grows with every subject you add). Per subject: live **score / 100** + **letter grade (EX, A, B, C, D, P, F)**. Theory: attendance + mid/end + surprise tests. **Labs: attendance + lab tests + assignments only (no mid/end)**. Weights editable any time. Projects inside every subject card. **All input boxes are the same size; rows fit any width — no horizontal scrolling; on mobile each box sits under its own caption (SCORE / TOTAL / WEIGHT)** |
| **Grade scale** | **Lower-bound cutoffs only** (upper = next grade's lower; F below P). Defaults EX ≥80 · A ≥70 · B ≥60 · C ≥50 · D ≥40 · P ≥35. **Edit globally in Settings** or **per subject** by tapping its grade letter chip (descending order auto-enforced) |
| **Notifications** | The APK posts **real Android system notifications** (bridge + `POST_NOTIFICATIONS`). The PWA uses Service Worker / Notification API while open, with an in-app toast fallback. Daily check-in reminder, day-of test reminders, project due reminders |
| **More** (full pages) | Exams & tests (with countdown + day-of reminder), Holidays & exam windows (**optional From/To time** — half-days only cancel overlapping classes), Projects & deadlines (status tap-cycles), Settings, Install |
| **Settings** | **7 themes** (Light, Dark, Ocean, Sunset, Forest, Violet, Rose) — also pickable from the **header box** (tap the moon → mini picker, all 7) · **credits & SGPA editor** (per-subject credits, live total) · **marking mode: Any time (default) / only during class hours** · **grade scale editor** · reminders · **Class slots** (edit times, rooms, **any number of weekly sessions** for electives) · **Add subject** (with credits) · **Extra (one-time) classes list with delete** · export/import backup · reset |
| **Navigation** | **Hardware/back button from any section returns to More** (and only exits from More itself). Bottom bar is a floating **glass-style task bar** (Instagram-like slim translucent pill) |
| **Extras** | Daily **One Piece quote** (changes every day, tap to expand), floating motion only where it suits — **no blink/flash on button press** (press-scale, hover-lift and card re-animations removed) |

### Attendance rules (as requested)
- **No 75% rule** — pure tracking, your numbers only.
- **Cancelled ≠ Missed**: cancelled classes are excluded from the denominator;
  missed count against; unmarked are ignored until you set them.
- Percentage = attended ÷ (attended + missed).
- **Nothing outside the term**: date pickers, week navigation and the trend
  chart never leave 4 Jan – 20 Apr 2027.

## Project layout

```
iit-kgp-tracker/
├── index.html            # all pages (Check-in, Schedule, Stats, Grades, More + sub-pages)
├── css/styles.css        # design system: 7 themes, responsive grade rows, no press-flash
├── js/quotes.js          # 28 One Piece quotes, deterministic daily rotation
├── js/store.js           # state, timetable, grade/attendance math, letter cutoffs, week analysis
├── js/charts.js          # SVG rings + pie (pie rendered only on demand)
├── js/weeksheet.js       # weekly sheet: HTML page + canvas PNG export
├── js/app.js             # UI logic, navigation, notification pipeline, PWA hooks
├── manifest.webmanifest  # installable PWA
├── sw.js                 # offline cache + showNotification support
├── icons/                # SVG + 192/512 PNG
└── apk/                  # Spring2027-Tracker.apk + install notes
```

## Data & privacy
Everything lives in `localStorage` on your device. **Settings → Export backup**
downloads a JSON you can re-import anywhere. No servers, no tracking.

## Built-in timetable (editable under Settings → Class slots)

| Day | Classes |
|---|---|
| Mon | DBMS 2:00–2:55 PM · CN 3:00–4:55 PM |
| Tue | CN 2:00–3:55 PM · DBMS 4:00–4:55 PM |
| Wed | OS 12:00–12:55 PM · DBMS Lab 2:00–3:55 PM (SWLab) |
| Thu | OS 11:00–11:55 AM · Networks Lab 2:00–3:55 PM (SWLab) |
| Fri | OS 9:00–10:55 AM · OS Lab 2:00–3:55 PM (SWLab) |
