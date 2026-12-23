/* ============================================================
   store.js — state, defaults (from your timetable), persistence
   and all grade / attendance calculations
   ============================================================ */
(function () {
  "use strict";

  const STORAGE_KEY = "spring2027-tracker-v3";

  /* ---------------- date helpers (local timezone safe) ---------------- */
  function ymd(d) {
    return (
      d.getFullYear() +
      "-" + String(d.getMonth() + 1).padStart(2, "0") +
      "-" + String(d.getDate()).padStart(2, "0")
    );
  }
  function parseYmd(s) {
    const p = String(s).split("-").map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function addDays(d, n) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }
  function todayStr() { return ymd(new Date()); }
  function mondayOf(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = x.getDay(); // 0 Sun .. 6 Sat
    const diff = day === 0 ? -6 : 1 - day;
    return addDays(x, diff);
  }
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const DAYS_LONG = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const DAYS_SHORT = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

  function fmtDate(s) { // "4 Jan 2027"
    const d = parseYmd(s);
    return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
  }
  function fmtDateShort(s) { // "Mon, 4 Jan"
    const d = parseYmd(s);
    return DAYS_SHORT[d.getDay()] + ", " + d.getDate() + " " + MONTHS[d.getMonth()];
  }
  function fmtTime(t) { // "14:00" -> "2:00 PM"
    if (!t) return "";
    const [h, m] = t.split(":").map(Number);
    const ap = h >= 12 ? "PM" : "AM";
    const hh = h % 12 === 0 ? 12 : h % 12;
    return hh + ":" + String(m).padStart(2, "0") + " " + ap;
  }
  function timeRange(a, b) { return fmtTime(a) + " – " + fmtTime(b); }
  function minutesOf(t) { const [h, m] = t.split(":").map(Number); return h * 60 + m; }

  /* ---------------- default subjects (from Timetable.jpeg) ---------------- */
  function defaultSubjects() {
    return [
      {
        id: "cs30202", code: "CS30202", name: "Database Management Systems",
        type: "theory", color: "#F59E0B",
        credits: 3,        sessions: [
          { id: "s1", day: 1, start: "14:00", end: "14:55", room: "TBD" },
          { id: "s2", day: 2, start: "16:00", end: "16:55", room: "TBD" }
        ],
        grade: {
          attendanceWeight: 0,
          mid: { score: null, total: null, weight: null },
          end: { score: null, total: null, weight: null },
          surprise: [], labTests: [], assignments: []
        },
        projects: []
      },
      {
        id: "cs39202", code: "CS39202", name: "Database Management Systems Laboratory",
        type: "lab", color: "#F59E0B",
        credits: 2,        sessions: [
          { id: "s1", day: 3, start: "14:00", end: "15:55", room: "SWLab" }
        ],
        grade: {
          attendanceWeight: 0,
          mid: null, end: null, surprise: [],
          labTests: [], assignments: []
        },
        projects: []
      },
      {
        id: "cs31202", code: "CS31202", name: "Operating Systems",
        type: "theory", color: "#22C55E",
        credits: 4,        sessions: [
          { id: "s1", day: 3, start: "12:00", end: "12:55", room: "TBD" },
          { id: "s2", day: 4, start: "11:00", end: "11:55", room: "TBD" },
          { id: "s3", day: 5, start: "09:00", end: "10:55", room: "TBD" }
        ],
        grade: {
          attendanceWeight: 0,
          mid: { score: null, total: null, weight: null },
          end: { score: null, total: null, weight: null },
          surprise: [], labTests: [], assignments: []
        },
        projects: []
      },
      {
        id: "cs39002", code: "CS39002", name: "Operating Systems Laboratory",
        type: "lab", color: "#22C55E",
        credits: 2,        sessions: [
          { id: "s1", day: 5, start: "14:00", end: "15:55", room: "SWLab" }
        ],
        grade: {
          attendanceWeight: 0,
          mid: null, end: null, surprise: [],
          labTests: [], assignments: []
        },
        projects: []
      },
      {
        id: "cs31204", code: "CS31204", name: "Computer Networks",
        type: "theory", color: "#3B82F6",
        credits: 4,        sessions: [
          { id: "s1", day: 1, start: "15:00", end: "16:55", room: "TBD" },
          { id: "s2", day: 2, start: "14:00", end: "15:55", room: "TBD" }
        ],
        grade: {
          attendanceWeight: 0,
          mid: { score: null, total: null, weight: null },
          end: { score: null, total: null, weight: null },
          surprise: [], labTests: [], assignments: []
        },
        projects: []
      },
      {
        id: "cs39006", code: "CS39006", name: "Networks Laboratory",
        type: "lab", color: "#3B82F6",
        credits: 2,        sessions: [
          { id: "s1", day: 4, start: "14:00", end: "15:55", room: "SWLab" }
        ],
        grade: {
          attendanceWeight: 0,
          mid: null, end: null, surprise: [],
          labTests: [], assignments: []
        },
        projects: []
      }
    ];
  }

  function defaultState() {
    return {
      version: 3,
      profile: {
        institute: "IIT KGP • CSE",
        term: "Spring 2027",
        start: "2027-01-04",
        end: "2027-04-20"
      },
      settings: {
        theme: "light",
        attendanceMode: "anytime",   // "anytime" (default) | "duringClass"
        reminderEnabled: false,
        dailyReminderTime: "20:30",
        remindExams: true,
        remindProjects: true,
        // lower cutoffs only — each grade's upper bound = next grade's lower bound
        gradeCutoffs: { EX: 80, A: 70, B: 60, C: 50, D: 40, P: 35 }
      },
      subjects: defaultSubjects(),
      adhoc: [],            // one-day extra classes: {id, subjectId, date, start, end, room}
      holidays: [],         // {id, name, start, end, type: "holiday"|"examWindow"}
      exams: [],            // {id, date, time, subjectId, title, syllabus, remind}
      attendance: {},       // "subjectId|date|sessionId" -> "attended"|"missed"|"cancelled"
      notified: {},
      createdAt: new Date().toISOString()
    };
  }

  /* ---------------- persistence ---------------- */
  let state = null;
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 3) {
          state = parsed;
          // migrations for older saves
          if (!state.settings) state.settings = defaultState().settings;
          if (!state.settings.gradeCutoffs) state.settings.gradeCutoffs = defaultCutoffs();
          if (!Array.isArray(state.exams)) state.exams = [];
          if (!Array.isArray(state.adhoc)) state.adhoc = [];
          if (!Array.isArray(state.holidays)) state.holidays = [];
          const CR = { CS30202: 3, CS39202: 2, CS31202: 4, CS39002: 2, CS31204: 4, CS39006: 2 };
          (state.subjects || []).forEach(s => {
            if (s.credits == null || isNaN(Number(s.credits))) {
              s.credits = CR[s.code] != null ? CR[s.code] : (s.type === "lab" ? 2 : 3);
            }
          });
          return state;
        }
      }
    } catch (e) { console.warn("load failed", e); }
    state = defaultState();
    save();
    return state;
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { console.warn("save failed", e); }
  }
  function reset() {
    state = defaultState();
    save();
    return state;
  }
  function exportJSON() { return JSON.stringify(state, null, 2); }
  function importJSON(text) {
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.subjects)) throw new Error("Invalid backup file");
    parsed.version = 3;
    state = parsed;
    save();
    return state;
  }

  /* ---------------- lookups ---------------- */
  function subjectById(id) { return state.subjects.find(s => s.id === id); }
  function uid(prefix) { return (prefix || "id") + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7); }

  /* ---------------- schedule ---------------- */
  /** All class occurrences for a date: recurring sessions + ad-hoc extras. */
  function sessionsForDate(dateStr) {
    const d = parseYmd(dateStr);
    const day = d.getDay(); // 0..6
    const out = [];
    state.subjects.forEach(sub => {
      (sub.sessions || []).forEach(sess => {
        if (sess.day === day) {
          out.push({
            key: sub.id + "|" + dateStr + "|" + sess.id,
            subject: sub, sessionId: sess.id,
            start: sess.start, end: sess.end, room: sess.room || "TBD",
            adhoc: false
          });
        }
      });
    });
    (state.adhoc || []).forEach(a => {
      if (a.date === dateStr) {
        const sub = subjectById(a.subjectId);
        if (sub) out.push({
          key: sub.id + "|" + dateStr + "|" + a.id,
          subject: sub, sessionId: a.id,
          start: a.start, end: a.end, room: a.room || "TBD",
          adhoc: true
        });
      }
    });
    out.sort((a, b) => minutesOf(a.start) - minutesOf(b.start));
    return out;
  }

  function holidayFor(dateStr) {
    return (state.holidays || []).find(h => dateStr >= h.start && dateStr <= h.end);
  }

  /* ---------------- attendance ---------------- */
  function getStatus(key) { return state.attendance[key] || "unmarked"; }
  function setStatus(key, status) {
    if (status === "unmarked") delete state.attendance[key];
    else state.attendance[key] = status;
    save();
  }
  /**
   * Attendance ratio for a subject (or all subjects).
   * attended / (attended + missed). Cancelled & unmarked are excluded.
   */
  function attendanceStats(filterFn) {
    let attended = 0, missed = 0, cancelled = 0, unmarked = 0;
    const keys = Object.keys(state.attendance);
    // count marked
    keys.forEach(k => {
      const st = state.attendance[k];
      const subId = k.split("|")[0];
      const sub = subjectById(subId);
      if (!sub) return;
      if (filterFn && !filterFn(sub)) return;
      if (st === "attended") attended++;
      else if (st === "missed") missed++;
      else if (st === "cancelled") cancelled++;
    });
    // count unmarked occurrences (past & today only? count all scheduled up to term end)
    const today = todayStr();
    state.subjects.forEach(sub => {
      if (filterFn && !filterFn(sub)) return;
      const seen = new Set();
      (sub.sessions || []).forEach(sess => {
        // walk term range is expensive; instead walk dates that are <= today
        // approximate: iterate from term start to min(today, term end)
      });
    });
    // efficient unmarked count: iterate days from start to today
    const start = state.profile.start;
    const endLimit = today < state.profile.end ? today : state.profile.end;
    if (start <= endLimit) {
      let cur = parseYmd(start);
      const stop = parseYmd(endLimit);
      while (cur <= stop) {
        const ds = ymd(cur);
        sessionsForDate(ds).forEach(occ => {
          if (filterFn && !filterFn(occ.subject)) return;
          if (!state.attendance[occ.key]) unmarked++;
        });
        cur = addDays(cur, 1);
      }
    }
    const counted = attended + missed;
    return {
      attended, missed, cancelled, unmarked, counted,
      ratio: counted > 0 ? attended / counted : null
    };
  }

  /* ---------------- week helpers ---------------- */
  function weekRange(mondayDate) {
    const mon = mondayDate instanceof Date ? mondayDate : parseYmd(mondayDate);
    const sun = addDays(mon, 6);
    return { mon, sun, monStr: ymd(mon), sunStr: ymd(sun) };
  }
  function weekDates(mondayDate) {
    const { mon } = weekRange(mondayDate);
    const out = [];
    for (let i = 0; i < 7; i++) out.push(ymd(addDays(mon, i)));
    return out;
  }
  /** Anchor week: current week, but clamped inside the term. */
  function anchorWeek() {
    const t = todayStr();
    if (t < state.profile.start) return ymd(mondayOf(parseYmd(state.profile.start)));
    if (t > state.profile.end) return ymd(mondayOf(parseYmd(state.profile.end)));
    return ymd(mondayOf(new Date()));
  }

  /** Weekly attendance % for trend chart (last `n` weeks ending at the anchor week). */
  function weeklyTrend(n) {
    n = n || 8;
    const thisMon = parseYmd(anchorWeek());
    const weeks = [];
    for (let i = n - 1; i >= 0; i--) {
      const mon = addDays(thisMon, -7 * i);
      const dates = weekDates(mon);
      let att = 0, mis = 0;
      dates.forEach(ds => {
        sessionsForDate(ds).forEach(occ => {
          const st = state.attendance[occ.key];
          if (st === "attended") att++;
          else if (st === "missed") mis++;
        });
      });
      const counted = att + mis;
      weeks.push({
        label: parseYmd(dates[0]).getDate() + " " + MONTHS[parseYmd(dates[0]).getMonth()],
        monStr: dates[0],
        attended: att, missed: mis,
        pct: counted > 0 ? Math.round((att / counted) * 100) : null
      });
    }
    return weeks;
  }

  /* ---------------- grades ---------------- */
  function num(v) {
    if (v === null || v === undefined || v === "") return null;
    const x = Number(v);
    return isNaN(x) ? null : x;
  }
  /** Marks contribution of a score/weight pair (null if not entered). */
  function marksOf(score, total, weight) {
    const s = num(score), t = num(total), w = num(weight);
    if (s === null || t === null || t <= 0 || w === null) return null;
    return (s / t) * w;
  }

  /**
   * Full grade breakdown for a subject.
   * returns { rows:[{group,label,score,total,weight,marks,entered}], scored, weightEntered,
   *           remainingWeight, totalWeight, ratio, attendanceMarks, current, gradePoint }
   */
  function gradeBreakdown(sub) {
    const rows = [];
    const g = sub.grade || {};
    const att = attendanceStats(s => s.id === sub.id);
    const aw = num(g.attendanceWeight) || 0;
    const attMarks = att.ratio !== null ? att.ratio * aw : 0;

    rows.push({
      group: "attendance", label: "Attendance",
      score: att.ratio !== null ? Math.round(att.ratio * 1000) / 10 + "" : null,
      total: "100", weight: aw, marks: aw > 0 ? attMarks : (aw === 0 ? null : 0),
      entered: aw > 0 && att.ratio !== null,
      note: att.ratio !== null
        ? att.attended + "/" + att.counted + " counted (cancelled excluded)"
        : "No classes marked yet"
    });

    if (sub.type === "theory") {
      const m = g.mid || {};
      const midMarks = marksOf(m.score, m.total, m.weight);
      rows.push({
        group: "mid", label: "Mid-term",
        score: num(m.score), total: num(m.total), weight: num(m.weight),
        marks: midMarks, entered: midMarks !== null,
        note: (num(m.weight) !== null && midMarks === null) ? "Score pending" : ""
      });
      const e = g.end || {};
      const endMarks = marksOf(e.score, e.total, e.weight);
      rows.push({
        group: "end", label: "End-term",
        score: num(e.score), total: num(e.total), weight: num(e.weight),
        marks: endMarks, entered: endMarks !== null,
        note: (num(e.weight) !== null && endMarks === null) ? "Score pending" : ""
      });
      (g.surprise || []).forEach((t, i) => {
        const tm = marksOf(t.score, t.total, t.weight);
        rows.push({
          group: "surprise", label: t.name || ("Surprise test " + (i + 1)),
          id: t.id, date: t.date,
          score: num(t.score), total: num(t.total), weight: num(t.weight),
          marks: tm, entered: tm !== null
        });
      });
    } else {
      (g.labTests || []).forEach((t, i) => {
        const tm = marksOf(t.score, t.total, t.weight);
        rows.push({
          group: "labTests", label: t.name || ("Lab test " + (i + 1)),
          id: t.id, date: t.date,
          score: num(t.score), total: num(t.total), weight: num(t.weight),
          marks: tm, entered: tm !== null
        });
      });
      (g.assignments || []).forEach((t, i) => {
        const tm = marksOf(t.score, t.total, t.weight);
        rows.push({
          group: "assignments", label: t.name || ("Assignment " + (i + 1)),
          id: t.id, date: t.date || t.due,
          score: num(t.score), total: num(t.total), weight: num(t.weight),
          marks: tm, entered: tm !== null
        });
      });
    }

    let scored = 0, weightEntered = 0, totalWeight = 0;
    rows.forEach(r => {
      const w = num(r.weight) || 0;
      totalWeight += w;
      if (r.entered && r.marks !== null) { scored += r.marks; weightEntered += w; }
    });
    // components entered but weight 0 still count 0
    const remaining = Math.max(0, totalWeight - weightEntered);
    return {
      rows, scored, weightEntered, remainingWeight: remaining, totalWeight,
      ratio: att.ratio, attendanceMarks: attMarks, attendance: att,
      current: Math.round(scored * 100) / 100
    };
  }

  /* ---------------- grade scale: EX, A, B, C, D, P, F ---------------- */
  function defaultCutoffs() { return { EX: 80, A: 70, B: 60, C: 50, D: 40, P: 35 }; }
  const GRADE_ORDER = ["EX", "A", "B", "C", "D", "P"];

  /** Effective cutoffs for a subject (subject override else global else defaults). */
  function getCutoffs(sub) {
    const base = defaultCutoffs();
    const global = (state && state.settings && state.settings.gradeCutoffs) || {};
    const custom = (sub && sub.grade && sub.grade.cutoffs) || null;
    const merged = Object.assign(base, global);
    if (custom) Object.assign(merged, custom);
    return merged;
  }

  /** Enforce descending order EX≥A≥B≥C≥D≥P≥0, all numbers ≥0. */
  function normalizeCutoffs(c) {
    const out = {};
    let prev = Infinity;
    GRADE_ORDER.forEach(g => {
      let v = Number(c[g]);
      if (isNaN(v)) v = defaultCutoffs()[g];
      v = Math.max(0, Math.min(prev, v));   // never above the previous (higher) grade
      out[g] = Math.round(v * 100) / 100;
      prev = out[g];
    });
    return out;
  }

  /** Letter grade from a percentage using lower-bound cutoffs (upper = next grade's lower). */
  function letterGrade(pct, cutoffs) {
    if (pct === null || pct === undefined || isNaN(pct)) return null;
    const c = cutoffs || getCutoffs(null);
    for (const g of GRADE_ORDER) {
      if (pct >= c[g]) return g;
    }
    return "F";
  }

  /** Percentage of what has actually been scored (marks ÷ entered weight). */
  function pctEntered(breakdown) {
    if (!breakdown || !breakdown.weightEntered) return null;
    return (breakdown.current / breakdown.weightEntered) * 100;
  }

  /** Letter → grade point (IIT-style scale requested by user). */
  const GRADE_POINTS = { EX: 10, A: 9, B: 8, C: 7, D: 6, P: 5, F: 0 };
  function gradePointValue(letter) {
    return letter == null ? null : (GRADE_POINTS[letter] != null ? GRADE_POINTS[letter] : null);
  }

  /**
   * Running SGPA = Σ(credits × grade point) ÷ Σ(credits), counting only
   * subjects that already have a letter (a percentage). Credits are editable
   * per subject, so adding a subject with its credits changes the total.
   */
  function sgpa() {
    let pts = 0, crSum = 0, counted = 0, totalCredits = 0;
    (state.subjects || []).forEach(sub => {
      const cr = Number(sub.credits) || 0;
      totalCredits += cr;
      const b = gradeBreakdown(sub);
      const pct = pctEntered(b);
      if (pct === null || cr <= 0) return;
      const letter = letterGrade(pct, getCutoffs(sub));
      const gp = gradePointValue(letter);
      if (gp === null) return;
      pts += cr * gp;
      crSum += cr;
      counted++;
    });
    return {
      sgpa: crSum > 0 ? Math.round((pts / crSum) * 100) / 100 : null,
      points: pts, credits: crSum, counted, totalCredits
    };
  }

  /** Per-week analysis for a given Monday: totals + per-subject breakdown. */
  function weekAnalysis(mondayStr) {
    const dates = weekDates(mondayStr);
    const totals = { attended: 0, missed: 0, cancelled: 0, unmarked: 0 };
    const bySubject = new Map();
    const ensure = sub => {
      if (!bySubject.has(sub.id)) bySubject.set(sub.id, { sub, attended: 0, missed: 0, cancelled: 0, unmarked: 0 });
      return bySubject.get(sub.id);
    };
    dates.forEach(ds => {
      sessionsForDate(ds).forEach(occ => {
        const st = state.attendance[occ.key] || "unmarked";
        totals[st] = (totals[st] || 0) + 1;
        const row = ensure(occ.subject);
        row[st] = (row[st] || 0) + 1;
      });
    });
    const counted = totals.attended + totals.missed;
    const subjects = Array.from(bySubject.values()).map(r => {
      const c = r.attended + r.missed;
      return Object.assign(r, { pct: c > 0 ? Math.round((r.attended / c) * 100) : null });
    }).sort((a, b) => a.sub.code.localeCompare(b.sub.code));
    return {
      totals, subjects,
      pct: counted > 0 ? Math.round((totals.attended / counted) * 100) : null
    };
  }

  /* ---------------- due items (week sheet / reminders) ---------------- */
  function itemsBetween(fromStr, toStr) {
    const out = [];
    (state.exams || []).forEach(e => {
      if (e.date >= fromStr && e.date <= toStr) {
        const sub = subjectById(e.subjectId);
        out.push({ kind: "Exam", date: e.date, title: e.title, subject: sub, time: e.time });
      }
    });
    state.subjects.forEach(sub => {
      (sub.projects || []).forEach(p => {
        if (p.due && p.due >= fromStr && p.due <= toStr && p.status !== "submitted") {
          out.push({ kind: "Project", date: p.due, title: p.title, subject: sub });
        }
      });
      (sub.grade.labTests || []).forEach(t => {
        if (t.date && t.date >= fromStr && t.date <= toStr) {
          out.push({ kind: "Lab test", date: t.date, title: t.name, subject: sub });
        }
      });
      (sub.grade.assignments || []).forEach(t => {
        const d = t.date || t.due;
        if (d && d >= fromStr && d <= toStr) {
          out.push({ kind: "Assignment", date: d, title: t.name, subject: sub });
        }
      });
      (sub.grade.surprise || []).forEach(t => {
        if (t.date && t.date >= fromStr && t.date <= toStr) {
          out.push({ kind: "Surprise test", date: t.date, title: t.name, subject: sub });
        }
      });
    });
    (state.holidays || []).forEach(h => {
      if (h.start <= toStr && h.end >= fromStr) {
        out.push({ kind: h.type === "examWindow" ? "Exam window" : "Holiday",
          date: h.start, endDate: h.end, title: h.name, subject: null });
      }
    });
    out.sort((a, b) => a.date.localeCompare(b.date));
    return out;
  }

  /* ---------------- exports ---------------- */
  window.Store = {
    STORAGE_KEY,
    ymd, parseYmd, addDays, todayStr, mondayOf, fmtDate, fmtDateShort, fmtTime, timeRange,
    minutesOf, MONTHS, DAYS_LONG, DAYS_SHORT,
    load, save, reset, get state() { return state; }, set state(v) { state = v; },
    exportJSON, importJSON,
    subjectById, uid,
    sessionsForDate, holidayFor,
    getStatus, setStatus, attendanceStats,
    weekRange, weekDates, weeklyTrend, anchorWeek, weekAnalysis,
    gradeBreakdown, marksOf, num,
    defaultCutoffs, getCutoffs, normalizeCutoffs, letterGrade, pctEntered, GRADE_ORDER,
    GRADE_POINTS, gradePointValue, sgpa,
    itemsBetween, defaultState
  };
})();
