/* ============================================================
   app.js — Spring 2027 Tracker UI
   ============================================================ */
(function () {
  "use strict";
  const S = window.Store;
  const C = window.Charts;
  const WS = window.WeekSheet;
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));

  /* ---------------- stateful UI bits ---------------- */
  let state;
  let uiDate;            // check-in selected date (ymd, clamped to term)
  let uiWeek;            // schedule monday (ymd, clamped to term)
  let waWeek;            // weekly-analysis monday
  let pieShown = false;  // pie chart is opt-in, never default
  let calState = { open: false, subId: null, month: null };
  let openGrades = {};   // which grade cards are expanded
  let deferredInstall = null;
  let currentWsMonday = null;

  const THEMES = [
    { id: "light",    name: "Light",    dots: ["#f4f5fa", "#4f46e5", "#22c55e"] },
    { id: "dark",     name: "Dark",     dots: ["#0e101c", "#818cf8", "#4ade80"] },
    { id: "ocean",    name: "Ocean",    dots: ["#eef7fb", "#0284c7", "#0d9488"] },
    { id: "sunset",   name: "Sunset",   dots: ["#fff6ee", "#ea580c", "#f97316"] },
    { id: "forest",   name: "Forest",   dots: ["#f0f9f2", "#16a34a", "#84cc16"] },
    { id: "violet",   name: "Violet",   dots: ["#f6f3ff", "#7c3aed", "#a78bfa"] },
    { id: "rose",     name: "Rose",     dots: ["#fff1f5", "#e11d48", "#fb7185"] },
    { id: "midnight", name: "Midnight", dots: ["#0b1220", "#60a5fa", "#38bdf8"] },
    { id: "coral",    name: "Coral",    dots: ["#fff5f2", "#f43f5e", "#fb7185"] },
    { id: "mono",     name: "Mono",     dots: ["#f4f4f5", "#18181b", "#71717a"] },
    { id: "matcha",   name: "Matcha",   dots: ["#f2f8f0", "#4d7c0f", "#84cc16"] }
  ];
  const META_COLORS = {
    light: "#4f46e5", dark: "#0e101c", ocean: "#0284c7",
    sunset: "#ea580c", forest: "#16a34a", violet: "#7c3aed", rose: "#e11d48",
    midnight: "#0b1220", coral: "#f43f5e", mono: "#18181b", matcha: "#4d7c0f"
  };

  /* ---------------- helpers ---------------- */
  function esc(s) { return WS.esc(s); }
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove("show"), 2400);
  }
  function num(v) { return S.num(v); }
  function daysBetween(a, b) { return Math.round((S.parseYmd(b) - S.parseYmd(a)) / 86400000); }
  function relDay(dateStr) {
    const d = daysBetween(S.todayStr(), dateStr);
    if (d === 0) return "today";
    if (d === 1) return "tomorrow";
    if (d === -1) return "yesterday";
    return d > 0 ? "in " + d + " days" : Math.abs(d) + " days ago";
  }
  const clampYmd = ds => ds < state.profile.start ? state.profile.start
    : ds > state.profile.end ? state.profile.end : ds;
  const minWeek = () => S.ymd(S.mondayOf(S.parseYmd(state.profile.start)));
  const maxWeek = () => S.ymd(S.mondayOf(S.parseYmd(state.profile.end)));

  /* ---------------- modal ---------------- */
  let _modalGuard = 0;
  function openModal(html, opts) {
    opts = opts || {};
    const m = $("#modal"), card = $("#modal-card");
    // guard against double-fire on touch devices (modal would visibly re-render = "glitch")
    const now = Date.now();
    if (now - _modalGuard < 300 && !m.classList.contains("hidden") &&
        card.querySelector(".modal-head h3") && card.querySelector(".modal-head h3").textContent === (opts.title || "")) {
      return;
    }
    _modalGuard = now;
    card.classList.toggle("center", !!opts.center);
    card.innerHTML = `<div class="modal-head"><h3>${esc(opts.title || "")}</h3><button class="modal-x" id="modal-close" aria-label="Close">✕</button></div>` + html;
    m.classList.remove("hidden");
    $("#modal-close").onclick = closeModal;
    if (opts.onMount) opts.onMount(card);
  }
  function closeModal() { $("#modal").classList.add("hidden"); $("#modal-card").innerHTML = ""; }
  $("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

  /* ---------------- navigation ---------------- */
  function showPage(name, opts) {
    opts = opts || {};
    $$(".page").forEach(p => p.classList.toggle("active", p.dataset.page === name));
    const mainTab = ["checkin", "schedule", "stats", "grades", "more"].includes(name)
      ? name
      : ({ exams: "more", holidays: "more", projects: "more", settings: "more", install: "more",
           slots: "settings", addsubject: "settings", wsfull: "schedule" }[name] || "more");
    $$(".tab").forEach(t => t.classList.toggle("active", t.dataset.nav === mainTab));
    // keep history in step so browser/PWA back walks app pages
    if (!opts.fromHistory) {
      try {
        if (!history.state) history.replaceState({ page: name }, "", "#" + name);
        else if (history.state.page !== name) history.pushState({ page: name }, "", "#" + name);
      } catch (e) { /* file:// etc. */ }
    }
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    if (name === "checkin") renderCheckin();
    if (name === "schedule") renderSchedule();
    if (name === "stats") renderStats();
    if (name === "grades") renderGrades();
    if (name === "exams") renderExams();
    if (name === "holidays") renderHolidays();
    if (name === "projects") renderProjects();
    if (name === "settings") renderSettings();
    if (name === "slots") renderSlots();
    if (name === "addsubject") renderAddSubject();
    if (name === "install") renderInstall();
    if (name === "wsfull") renderWsFull();
    calState.open = false;
  }

  window.addEventListener("popstate", e => {
    if (e.state && e.state.page) showPage(e.state.page, { fromHistory: true });
  });

  /**
   * Hardware-back handler used by the APK (and available to the PWA):
   * from ANY section → go to the More page; already on More → false (exit).
   */
  window.__navBack = function () {
    const cur = document.querySelector(".page.active");
    const name = cur ? cur.dataset.page : "checkin";
    if (name === "more") return false;
    showPage("more", { fromHistory: true });
    try { history.replaceState({ page: "more" }, "", "#more"); } catch (e) {}
    return true;
  };

  /* ============================================================
     CHECK-IN
     ============================================================ */
  function defaultDate() {
    const t = S.todayStr();
    if (t >= state.profile.start && t <= state.profile.end) return t;
    return state.profile.start;
  }

  function canMark(occ, dateStr) {
    if (state.settings.attendanceMode !== "duringClass") return true;
    if (dateStr !== S.todayStr()) return false;
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    return mins >= S.minutesOf(occ.start) && mins <= S.minutesOf(occ.end);
  }

  function daySummary(dateStr) {
    const occ = S.sessionsForDate(dateStr);
    const s = { attended: 0, missed: 0, cancelled: 0, unmarked: 0 };
    occ.forEach(o => { s[S.getStatus(o.key)] = (s[S.getStatus(o.key)] || 0) + 1; });
    s.total = occ.length;
    s.marked = s.total - s.unmarked;
    return s;
  }

  function renderCheckin() {
    if (!uiDate) uiDate = defaultDate();
    uiDate = clampYmd(uiDate);
    const d = S.parseYmd(uiDate);
    const sum = daySummary(uiDate);
    const hol = S.holidayFor(uiDate);
    const strict = state.settings.attendanceMode === "duringClass";
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    $("#ci-date-big").textContent = S.DAYS_LONG[d.getDay()] + ", " + d.getDate() + " " + S.MONTHS[d.getMonth()];
    $("#ci-day-sub").textContent =
      sum.total === 0 ? "No classes scheduled" :
      `${sum.total} class${sum.total > 1 ? "es" : ""} · ${sum.marked}/${sum.total} marked` +
      (uiDate === S.todayStr() ? "" : " · " + relDay(uiDate));
    $("#ci-date-label").textContent = S.fmtDate(uiDate);
    const din = $("#ci-date-input");
    din.value = uiDate;
    din.min = state.profile.start;
    din.max = state.profile.end;

    // clamp navigation to the term (no classes before Jan 4 / after Apr 20)
    $("#ci-prev").disabled = uiDate <= state.profile.start;
    $("#ci-next").disabled = uiDate >= state.profile.end;

    const pct = sum.total ? (sum.marked / sum.total) * 100 : 0;
    $("#ci-day-ring").innerHTML = C.ring(sum.total ? pct : null, {
      size: 76, stroke: 8, color: "#fff", track: "rgba(255,255,255,.25)",
      label: sum.total ? sum.marked + "/" + sum.total : "—", sub: "marked"
    });
    $$("#ci-day-ring text").forEach(t => t.setAttribute("fill", "rgba(255,255,255,.92)"));

    $("#ci-summary").innerHTML = [
      ["✓ Attended", sum.attended], ["✗ Missed", sum.missed],
      ["⊘ Cancelled", sum.cancelled], ["○ Unmarked", sum.unmarked]
    ].map(([l, v]) => `<span class="sum-chip">${l} <b>&nbsp;${v}</b></span>`).join("");

    const hint = $("#ci-mode-hint");
    if (strict) {
      hint.classList.remove("hidden");
      hint.textContent = "🔒 Strict mode: attendance can only be marked while the class is running (now " +
        S.fmtTime(String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0")) + ").";
    } else hint.classList.add("hidden");

    const list = $("#ci-list");
    const empty = $("#ci-empty");
    if (sum.total === 0) {
      list.innerHTML = "";
      empty.classList.remove("hidden");
    } else {
      empty.classList.add("hidden");
      list.innerHTML = S.sessionsForDate(uiDate).map(occ => {
        const sub = occ.subject;
        const st = S.getStatus(occ.key);
        const allowed = canMark(occ, uiDate);
        const openWin = strict && uiDate === S.todayStr() && nowMins < S.minutesOf(occ.start);
        const lock = strict && !allowed
          ? (uiDate !== S.todayStr()
            ? `<p class="st-lock">🔒 Strict mode — only today's class hours allow marking.</p>`
            : openWin
              ? `<p class="st-lock">🔒 Opens at ${S.fmtTime(occ.start)}.</p>`
              : `<p class="st-lock">🔒 Class window ended at ${S.fmtTime(occ.end)} — marking locked.</p>`)
          : "";
        const btn = (key, label, icon) => `
          <button class="st-btn ${st === key ? "on-" + key : ""}" data-mark="${occ.key}" data-status="${key}" ${!allowed ? "disabled" : ""}>
            <span>${icon}</span>${label}</button>`;
        return `
        <div class="class-card" style="--sc:${sub.color}">
          <div class="cc-top">
            <span class="sub-chip">${esc(sub.code)}</span>
            <span class="cc-time">${S.timeRange(occ.start, occ.end)}</span>
            <span class="cc-room">· ${esc(occ.room)}</span>
            ${occ.adhoc ? `<span class="cc-badge">one-time</span>` : ""}
            ${st === "cancelled" ? `<span class="cc-badge">⊘ cancelled</span>` : ""}
          </div>
          <div class="cc-name">${esc(sub.name)}</div>
          <div class="status-row">
            ${btn("unmarked", "Unmarked", "○")}
            ${btn("attended", "Attended", "✓")}
            ${btn("missed", "Missed", "✗")}
            ${btn("cancelled", "Cancelled", "⊘")}
          </div>
          ${lock}
        </div>`;
      }).join("");
    }

    const oldHol = $("#ci-hol-banner");
    if (oldHol) oldHol.remove();
    if (hol) {
      const div = document.createElement("div");
      div.id = "ci-hol-banner";
      div.className = "list-item";
      div.style.background = "var(--warn-soft)";
      div.style.borderColor = "var(--warn)";
      const timeTxt = hol.startTime && hol.endTime ? ` · ${S.fmtTime(hol.startTime)} – ${S.fmtTime(hol.endTime)}` : "";
      div.innerHTML = `<div class="li-main"><strong>🎉 ${esc(hol.name)}</strong>
        <span>${hol.type === "examWindow" ? "Exam window" : "Holiday"} · ${S.fmtDate(hol.start)}${hol.end !== hol.start ? " – " + S.fmtDate(hol.end) : ""}${timeTxt}</span></div>
        <button class="btn warn small" id="ci-cancel-hol">Cancel classes</button>`;
      $("#ci-list").prepend(div);
      $("#ci-cancel-hol").onclick = () => {
        let n = 0;
        S.sessionsForDate(uiDate).forEach(o => {
          if (S.getStatus(o.key) !== "cancelled" && holidayCoversSession(hol, o)) { S.setStatus(o.key, "cancelled"); n++; }
        });
        S.save(); renderCheckin(); toast(n ? n + " classes marked cancelled" : "Nothing to cancel");
      };
    }
  }

  /** If a holiday has times, only sessions overlapping that window count. */
  function holidayCoversSession(hol, occ) {
    if (!hol.startTime || !hol.endTime) return true;
    return S.minutesOf(occ.start) < S.minutesOf(hol.endTime) &&
           S.minutesOf(occ.end) > S.minutesOf(hol.startTime);
  }

  function bindCheckin() {
    $("#ci-prev").onclick = () => { uiDate = clampYmd(S.ymd(S.addDays(S.parseYmd(uiDate), -1))); renderCheckin(); };
    $("#ci-next").onclick = () => { uiDate = clampYmd(S.ymd(S.addDays(S.parseYmd(uiDate), 1))); renderCheckin(); };
    $("#ci-today").onclick = () => { uiDate = defaultDate(); renderCheckin(); };
    $("#ci-date-input").onchange = e => { if (e.target.value) { uiDate = clampYmd(e.target.value); renderCheckin(); } };

    $("#ci-list").addEventListener("click", e => {
      const b = e.target.closest("[data-mark]");
      if (!b || b.disabled) return;
      const key = b.dataset.mark, status = b.dataset.status;
      const cur = S.getStatus(key);
      S.setStatus(key, cur === status ? "unmarked" : status);
      renderCheckin();   // no toast — the button itself shows the state (avoids flashing on every press)
    });

    $("#ci-mark-all").onclick = () => {
      const occ = S.sessionsForDate(uiDate);
      if (!occ.length) return toast("No classes this day");
      let n = 0, locked = 0;
      occ.forEach(o => {
        if (canMark(o, uiDate)) { S.setStatus(o.key, "attended"); n++; } else locked++;
      });
      S.save(); renderCheckin();
      toast(locked ? `${n} marked attended · ${locked} locked by timing rule` : `${n} classes marked attended`);
    };
    $("#ci-add-extra").onclick = () => openExtraClassModal();
    $("#ci-empty-add").onclick = () => openExtraClassModal();
  }

  /* One-time extra class: subject + date + from/to — never repeats */
  function openExtraClassModal() {
    const opts = state.subjects.map(s => `<option value="${s.id}">${esc(s.code)} — ${esc(s.name)}</option>`).join("");
    openModal(`
      <div class="field"><label>Subject (any subject)</label><select id="ex-sub">${opts}</select></div>
      <div class="field"><label>Date (one-time — will NOT repeat next week)</label>
        <input type="date" id="ex-date" value="${uiDate}" min="${state.profile.start}" max="${state.profile.end}"></div>
      <div class="field-row">
        <div class="field"><label>From</label><input type="time" id="ex-start" value="14:00"></div>
        <div class="field"><label>To</label><input type="time" id="ex-end" value="14:55"></div>
      </div>
      <div class="field"><label>Room</label><input id="ex-room" placeholder="TBD" value="TBD"></div>
      <p class="small muted">This class exists only on the date above — it is not added to your weekly timetable.</p>
      <div class="form-actions">
        <button class="btn primary full" id="ex-save">Add &amp; mark attended</button>
      </div>`, {
      title: "Extra (one-time) class",
      onMount(card) {
        $("#ex-save", card).onclick = () => {
          const sub = $("#ex-sub", card).value;
          const date = clampYmd($("#ex-date", card).value || uiDate);
          const start = $("#ex-start", card).value, end = $("#ex-end", card).value;
          if (!start || !end || S.minutesOf(end) <= S.minutesOf(start)) return toast("Check the times");
          const id = S.uid("adhoc");
          state.adhoc.push({ id, subjectId: sub, date, start, end, room: $("#ex-room", card).value || "TBD" });
          S.save();
          S.setStatus(sub + "|" + date + "|" + id, "attended");
          closeModal();
          uiDate = date;
          renderCheckin();
          toast("One-time class added ✓");
        };
      }
    });
  }

  /* ============================================================
     SCHEDULE (grid + tests + auto weekly sheet)
     ============================================================ */
  function defaultWeek() {
    const t = S.todayStr();
    const base = (t >= state.profile.start) ? t : state.profile.start;
    return clampWeek(S.ymd(S.mondayOf(S.parseYmd(base))));
  }
  function clampWeek(w) {
    if (w < minWeek()) return minWeek();
    if (w > maxWeek()) return maxWeek();
    return w;
  }

  function renderSchedule() {
    if (!uiWeek) uiWeek = defaultWeek();
    uiWeek = clampWeek(uiWeek);
    const { sun } = S.weekRange(uiWeek);
    $("#wk-label").textContent = S.fmtDate(uiWeek) + " – " + sun.getDate() + " " + S.MONTHS[sun.getMonth()];
    $("#wk-prev").disabled = uiWeek <= minWeek();
    $("#wk-next").disabled = uiWeek >= maxWeek();

    const P = WS.PERIODS;
    const days = [1, 2, 3, 4, 5, 6, 0];
    const dayNames = { 1: "MONDAY", 2: "TUESDAY", 3: "WEDNESDAY", 4: "THURSDAY", 5: "FRIDAY", 6: "SATURDAY", 0: "SUNDAY" };

    let head = `<thead>
      <tr><th class="day-col">Period</th>`;
    P.forEach((p, i) => {
      if (i === WS.LUNCH_AFTER) head += `<th class="tt-lunch" rowspan="2" style="min-width:34px">LUNCH</th>`;
      head += `<th style="min-width:74px">${p.n}</th>`;
    });
    head += `</tr><tr><th class="day-col">Time</th>`;
    P.forEach(p => {
      head += `<th>${S.fmtTime(p.start).replace(":00", "").replace(" ", "")}<br>${S.fmtTime(p.end).replace(":00", "").replace(" ", "")}</th>`;
    });
    head += `</tr></thead>`;

    let body = "<tbody>";
    days.forEach(day => {
      const dateStr = S.ymd(S.addDays(S.parseYmd(uiWeek), (day + 6) % 7));
      const hol = S.holidayFor(dateStr);
      const occ = S.sessionsForDate(dateStr).filter(o => !o.adhoc);
      // tests / deadlines dated this day → shown inside the timetable
      const dayItems = S.itemsBetween(dateStr, dateStr)
        .filter(it => it.kind !== "Holiday" && it.kind !== "Exam window");

      body += `<tr><td class="day-col">${dayNames[day].slice(0, 3)}${hol ? " 🎉" : ""}${dayItems.length ? ` <span class="day-mark">📝</span>` : ""}</td>`;
      [[0, WS.LUNCH_AFTER], [WS.LUNCH_AFTER, P.length]].forEach(([a, b], gi) => {
        let i = a;
        while (i < b) {
          const p = P[i];
          const covering = occ.filter(o =>
            S.minutesOf(o.start) <= S.minutesOf(p.start) && S.minutesOf(o.end) >= S.minutesOf(p.end));
          if (covering.length) {
            const occ1 = covering[0];
            let span = 1;
            while (i + span < b) {
              const np = P[i + span];
              const cov2 = covering.find(o => S.minutesOf(o.start) <= S.minutesOf(np.start) && S.minutesOf(o.end) >= S.minutesOf(np.end));
              if (!cov2 || cov2 !== occ1) break;
              span++;
            }
            const sub = occ1.subject;
            body += `<td colspan="${span}" style="padding:3px">
              <div class="tt-block ${sub.type === "lab" ? "lab" : ""}" style="--sc:${sub.color}" data-tt="${sub.id}" data-date="${dateStr}">
                ${esc(sub.code)}<small>${sub.type === "lab" ? "Lab · " : ""}${esc(sub.name.length > 22 ? sub.name.slice(0, 20) + "…" : sub.name)}</small>
              </div></td>`;
            i += span;
          } else {
            body += `<td class="tt-empty"></td>`;
            i++;
          }
        }
        if (gi === 0) body += `<td class="tt-lunch" style="padding:2px"></td>`;
      });
      body += `</tr>`;

      // full-width row of test chips for this day, right inside the timetable
      if (dayItems.length) {
        body += `<tr class="tt-testrow"><td colspan="${1 + P.length + 1}">` +
          dayItems.map(it => `
            <span class="test-chip">
              <span class="tc-kind">${esc(it.kind)}</span>
              ${esc(it.title)}
              ${it.time ? `<small>${S.fmtTime(it.time)}</small>` : it.date ? `<small>${S.parseYmd(it.date).getDate()} ${S.MONTHS[S.parseYmd(it.date).getMonth()]}</small>` : ""}
              ${it.subject ? `<small>· ${esc(it.subject.code)}</small>` : ""}
            </span>`).join("") +
          `</td></tr>`;
      }
    });
    body += "</tbody>";
    $("#tt-grid").innerHTML = head + body;

    currentWsMonday = uiWeek;
    $("#weeksheet-html").innerHTML = WS.renderHTML(S.weekRange(uiWeek) && WS.buildData(uiWeek));

    $$(".tt-block").forEach(b => {
      b.onclick = () => {
        const sub = S.subjectById(b.dataset.tt);
        const dateStr = b.dataset.date;
        const dayOcc = S.sessionsForDate(dateStr).filter(o => o.subject.id === sub.id);
        openModal(`
          <div class="cc-top" style="margin-bottom:8px">
            <span class="sub-chip" style="--sc:${sub.color}">${esc(sub.code)}</span>
            <span class="cc-room">${sub.type === "theory" ? "Theory" : "Lab"}</span>
          </div>
          <div class="cc-name" style="margin-bottom:10px">${esc(sub.name)}</div>
          ${dayOcc.map(o => `<div class="list-item"><div class="li-main">
              <strong>${S.timeRange(o.start, o.end)}</strong><span>${esc(o.room)}</span></div>
              <span class="countdown">${S.getStatus(o.key)}</span></div>`).join("")}
          <div class="form-actions">
            <button class="btn soft full" id="tt-goci">Open check-in for ${S.fmtDateShort(dateStr)}</button>
          </div>`, {
          title: "Class details",
          onMount(card) {
            $("#tt-goci", card).onclick = () => { uiDate = dateStr; closeModal(); showPage("checkin"); };
          }
        });
      };
    });
  }

  function bindSchedule() {
    $("#wk-prev").onclick = () => { uiWeek = clampWeek(S.ymd(S.addDays(S.parseYmd(uiWeek), -7))); renderSchedule(); };
    $("#wk-next").onclick = () => { uiWeek = clampWeek(S.ymd(S.addDays(S.parseYmd(uiWeek), 7))); renderSchedule(); };
    $("#wk-this").onclick = () => { uiWeek = defaultWeek(); renderSchedule(); };
    $("#ws-download").onclick = () => { WS.download(currentWsMonday || uiWeek); toast("PNG downloaded ⤓"); };
    $("#ws-full").onclick = () => showPage("wsfull");
  }

  function renderWsFull() {
    const data = WS.buildData(currentWsMonday || uiWeek || defaultWeek());
    $("#wsfull-body").innerHTML = `<div class="weeksheet">${WS.renderHTML(data)}</div>`;
  }

  /* ============================================================
     STATS — trend, weekly analysis, rings, opt-in pie, calendars
     ============================================================ */
  function renderStats() {
    if (!waWeek) waWeek = S.anchorWeek();
    waWeek = clampWeek(waWeek);
    const all = S.attendanceStats(null);
    const wa = S.weekAnalysis(waWeek);
    const { sun } = S.weekRange(waWeek);

    const pieCard = pieShown
      ? `<div class="card chart-card">
          <h3>Attendance breakdown</h3>
          <div class="pie-wrap">
            ${C.pie([
              { label: "Attended", value: all.attended, color: "#16a34a" },
              { label: "Missed", value: all.missed, color: "#dc2626" },
              { label: "Cancelled", value: all.cancelled, color: "#d97706" }
            ], { size: 168, centerLabel: String(all.counted), centerSub: "counted" })}
            <div class="legend">
              <div class="lg-row"><i style="background:#16a34a"></i>Attended<b>${all.attended}</b></div>
              <div class="lg-row"><i style="background:#dc2626"></i>Missed<b>${all.missed}</b></div>
              <div class="lg-row"><i style="background:#d97706"></i>Cancelled (excluded)<b>${all.cancelled}</b></div>
              <div class="lg-row"><i style="background:var(--off)"></i>Unmarked (so far)<b>${all.unmarked}</b></div>
            </div>
          </div>
          <p class="hint">Cancelled classes are excluded from the percentage — they never hurt you.</p>
          <button class="btn ghost small" id="pie-hide" style="margin-top:10px">Hide pie chart</button>
        </div>`
      : `<div class="card chart-card">
          <h3>Attendance breakdown</h3>
          <p class="hint" style="margin-top:2px">See attended vs missed vs cancelled as a pie chart.</p>
          <button class="btn soft" id="pie-show" style="margin-top:10px">🥧 Show pie chart</button>
        </div>`;

    $("#stats-body").innerHTML = `
      <div class="card">
        <div class="stat-hero">
          ${C.ring(all.ratio === null ? null : all.ratio * 100, { size: 116, stroke: 11, label: all.ratio === null ? "—" : Math.round(all.ratio * 100) + "%", sub: "attendance" })}
          <div>
            <p class="big-pct">${all.ratio === null ? "—" : Math.round(all.ratio * 100) + "<small>%</small>"}</p>
            <p class="muted small">attended ÷ (attended + missed)</p>
            <div class="stat-grid">
              <div class="stat-cell ok"><b>${all.attended}</b><span>Attended</span></div>
              <div class="stat-cell bad"><b>${all.missed}</b><span>Missed</span></div>
              <div class="stat-cell warn"><b>${all.cancelled}</b><span>Cancelled</span></div>
              <div class="stat-cell off"><b>${all.unmarked}</b><span>Unmarked</span></div>
            </div>
          </div>
        </div>
        <p class="hint">No 75% rule here — this is just your own tracking. Cancelled classes are never counted against you.</p>
      </div>

      <div class="card chart-card" style="margin-top:14px">
        <div class="page-head" style="margin:0 0 6px">
          <h3>Weekly analysis</h3>
          <div class="week-nav">
            <button class="chip-btn" id="wa-prev">‹</button>
            <span class="wk-label" id="wa-label" style="min-width:130px;font-size:.84rem">${S.fmtDate(waWeek)} – ${sun.getDate()} ${S.MONTHS[sun.getMonth()]}</span>
            <button class="chip-btn" id="wa-next">›</button>
            <button class="btn ghost small" id="wa-this">Week</button>
          </div>
        </div>
        <div class="stat-grid" style="margin-top:6px">
          <div class="stat-cell ok"><b>${wa.totals.attended}</b><span>Attended</span></div>
          <div class="stat-cell bad"><b>${wa.totals.missed}</b><span>Missed</span></div>
          <div class="stat-cell warn"><b>${wa.totals.cancelled}</b><span>Cancelled</span></div>
          <div class="stat-cell"><b>${wa.pct === null ? "—" : wa.pct + "%"}</b><span>Attendance</span></div>
        </div>
        <!-- weekly-trend bars intentionally removed (user request) -->
        <div class="wa-subjects">
          ${wa.subjects.length ? wa.subjects.map(r => `
            <div class="wa-row">
              <span class="wa-dot" style="background:${r.sub.color}"></span>
              <strong>${esc(r.sub.code)}</strong>
              <span class="wa-counts">${r.attended}✓ ${r.missed}✗ ${r.cancelled}⊘${r.unmarked ? " · " + r.unmarked + "○" : ""}</span>
              <span class="wa-pct">${r.pct === null ? "—" : r.pct + "%"}</span>
            </div>`).join("")
          : `<p class="muted small">No classes in this week (term runs ${S.fmtDate(state.profile.start)} – ${S.fmtDate(state.profile.end)}).</p>`}
        </div>
        <p class="hint">Step through any week of the term — or jump back to the current one.</p>
      </div>

      <h3 style="margin:20px 0 10px">Per subject (whole term)</h3>
      <div class="stack">
        ${state.subjects.map(sub => {
          const st = S.attendanceStats(s => s.id === sub.id);
          return `
          <div class="subject-stat" style="--sc:${sub.color}">
            ${C.ring(st.ratio === null ? null : st.ratio * 100, { size: 44, stroke: 6, color: sub.color, label: st.ratio === null ? "—" : Math.round(st.ratio * 100) + "%" })}
            <div>
              <div class="ss-name">${esc(sub.name)}</div>
              <div class="ss-sub">${esc(sub.code)} · ${st.attended}✓ ${st.missed}✗ ${st.cancelled}⊘${st.unmarked ? " · " + st.unmarked + " ○" : ""}</div>
            </div>
            <div class="ss-actions">
              <button class="ss-icon-btn" data-cal="${sub.id}" title="Calendar view of attendance" aria-label="Calendar view">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/></svg>
              </button>
            </div>
          </div>`;
        }).join("")}
      </div>

      <div style="margin-top:14px">${pieCard}</div>
    `;

    const ps = $("#pie-show"); if (ps) ps.onclick = () => { pieShown = true; renderStats(); };
    const ph = $("#pie-hide"); if (ph) ph.onclick = () => { pieShown = false; renderStats(); };
    $("#wa-prev").onclick = () => { waWeek = clampWeek(S.ymd(S.addDays(S.parseYmd(waWeek), -7))); renderStats(); };
    $("#wa-next").onclick = () => { waWeek = clampWeek(S.ymd(S.addDays(S.parseYmd(waWeek), 7))); renderStats(); };
    $("#wa-this").onclick = () => { waWeek = S.anchorWeek(); renderStats(); };
    $("#wa-prev").disabled = waWeek <= minWeek();
    $("#wa-next").disabled = waWeek >= maxWeek();

    $$("[data-cal]").forEach(b => b.onclick = () => openSubjectCalendar(b.dataset.cal));
  }

  /* ----- per-subject attendance calendar (opens only via icon) ----- */
  function openSubjectCalendar(subId) {
    const sub = S.subjectById(subId);
    calState = { open: true, subId, month: null };
    if (!calState.month) {
      const base = (S.todayStr() >= state.profile.start) ? S.parseYmd(S.todayStr()) : S.parseYmd(state.profile.start);
      calState.month = { y: base.getFullYear(), m: base.getMonth() };
    }
    renderSubjectCalendar();
  }

  function renderSubjectCalendar() {
    const sub = S.subjectById(calState.subId);
    const { y, m } = calState.month;
    const first = new Date(y, m, 1);
    const startDow = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const today = S.todayStr();

    const dows = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    let cells = dows.map(d => `<div class="cal-dow">${d}</div>`).join("");
    for (let i = 0; i < startDow; i++) cells += `<div class="cal-day blank"></div>`;

    const monthMarks = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const ds = S.ymd(new Date(y, m, day));
      const occ = S.sessionsForDate(ds).filter(o => o.subject.id === sub.id);
      let cls = "", dot = `<span class="dot"></span>`;
      if (ds > today) cls = "d-future";
      if (!occ.length) { cls = "d-none"; dot = ""; }
      else {
        const sts = occ.map(o => S.getStatus(o.key));
        const marked = sts.filter(s => s !== "unmarked");
        if (sts.every(s => s === "attended") && marked.length === sts.length) cls = "d-attended";
        else if (sts.every(s => s === "missed") && marked.length === sts.length) cls = "d-missed";
        else if (sts.every(s => s === "cancelled") && marked.length === sts.length) cls = "d-cancelled";
        else if (marked.length === sts.length && marked.length > 0) cls = "d-partial";
        if (marked.length) monthMarks.push({ ds, sts, occ });
      }
      if (ds === today) cls += " today";
      cells += `<div class="cal-day ${cls}" title="${S.fmtDate(ds)}">${day}${dot}</div>`;
    }

    const marksHtml = monthMarks.length
      ? monthMarks.map(r => `<div class="ws-item"><span class="wsi-date">${S.parseYmd(r.ds).getDate()} ${S.MONTHS[S.parseYmd(r.ds).getMonth()]}</span>
          <span>${r.occ.map(o => S.getStatus(o.key)).map(s =>
            s === "attended" ? "✓" : s === "missed" ? "✗" : s === "cancelled" ? "⊘" : "○").join(" ")}
          <span class="wsi-sub">· ${r.occ.map(o => S.timeRange(o.start, o.end)).join(", ")}</span></span></div>`).join("")
      : `<p class="muted small">Nothing marked in this month yet.</p>`;

    openModal(`
      <div class="cal-nav">
        <button class="chip-btn" id="cal-prev">‹</button>
        <strong>${S.MONTHS[m]} ${y}</strong>
        <button class="chip-btn" id="cal-next">›</button>
      </div>
      <div class="cal-grid">${cells}</div>
      <div class="cal-legend">
        <span><i style="background:var(--ok)"></i>Attended</span>
        <span><i style="background:var(--bad)"></i>Missed</span>
        <span><i style="background:repeating-linear-gradient(-45deg,var(--warn),var(--warn) 3px,var(--warn-soft) 3px,var(--warn-soft) 6px)"></i>Cancelled</span>
        <span><i style="background:linear-gradient(135deg,var(--ok-soft) 50%,var(--bad-soft) 50%)"></i>Mixed</span>
        <span><i style="background:var(--off)"></i>No class</span>
      </div>
      <div class="cal-day-list">
        <h4 style="font-size:.8rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:14px 0 6px">Marked days</h4>
        ${marksHtml}
      </div>`, {
      title: esc(sub.code) + " · attendance calendar",
      onMount(card) {
        $("#cal-prev", card).onclick = () => {
          let { y, m } = calState.month; m--; if (m < 0) { m = 11; y--; }
          calState.month = { y, m }; renderSubjectCalendar();
        };
        $("#cal-next", card).onclick = () => {
          let { y, m } = calState.month; m++; if (m > 11) { m = 0; y++; }
          calState.month = { y, m }; renderSubjectCalendar();
        };
      }
    });
  }

  /* ============================================================
     GRADES — scores, /100, letters EX–F, cutoffs, projects
     ============================================================ */
  function subjectEntry(sub) {
    const b = S.gradeBreakdown(sub);
    const pct = S.pctEntered(b);
    const letter = S.letterGrade(pct, S.getCutoffs(sub));
    return { sub, b, pct, letter };
  }

  function sgRowHtml(e) {
    const cr = Number(e.sub.credits) || 0;
    const gp = e.letter != null ? S.gradePointValue(e.letter) : null;
    return `
      <button class="sg-row" data-jump="${e.sub.id}">
        <span class="sg-name"><i style="background:${e.sub.color}"></i>${esc(e.sub.code)}</span>
        <span class="sg-score">${e.b.current.toFixed(1)} / ${e.b.totalWeight || 0}</span>
        <span>${e.letter ? `<span class="gp-chip">${e.letter}</span>` : `<span class="muted">–</span>`}</span>
        <span class="sg-crgp">${cr > 0 ? `${cr} × ${gp != null ? gp : "–"}` : "–"}</span>
      </button>`;
  }

  function renderGrades() {
    if (!state.subjects.length) {
      $("#grades-body").innerHTML = `<div class="empty"><div class="empty-emoji">🎓</div><p>No subjects yet — add one in Settings.</p>
        <button class="btn primary" id="gr-add">Add subject</button></div>`;
      const ga = $("#gr-add"); if (ga) ga.onclick = () => showPage("addsubject");
      return;
    }
    const entries = state.subjects.map(subjectEntry);
    const withPct = entries.filter(e => e.pct !== null);
    const avg = withPct.length ? withPct.reduce((a, e) => a + e.pct, 0) / withPct.length : null;
    const avgLetter = S.letterGrade(avg, S.getCutoffs(null));
    const cutoffs = S.getCutoffs(null);
    const sg = S.sgpa();

    const overview = `
      <div class="card" style="margin-bottom:14px">
        <div class="stat-hero">
          ${C.ring(avg, { size: 100, stroke: 10, label: avg === null ? "—" : Math.round(avg) + "%", sub: "overall" })}
          <div>
            <p class="big-pct">${avg === null ? "—" : Math.round(avg) + "<small>%</small>"} ${avgLetter ? `<span class="gp-chip" style="vertical-align:middle">${avgLetter}</span>` : ""}</p>
            <p class="muted small">average of ${withPct.length} subject${withPct.length === 1 ? "" : "s"} with scores entered</p>
            <p class="sgpa-line"><b>${sg.sgpa === null ? "—" : sg.sgpa.toFixed(2)}</b>
              <span>SGPA so far · ${sg.credits}/${sg.totalCredits} cr counted · EX=10 A=9 B=8 C=7 D=6 P=5 F=0</span></p>
            <p class="muted small" style="margin-top:4px">Scale: EX ≥${cutoffs.EX} · A ≥${cutoffs.A} · B ≥${cutoffs.B} · C ≥${cutoffs.C} · D ≥${cutoffs.D} · P ≥${cutoffs.P} · F</p>
          </div>
        </div>
        <div class="sgpa-table" id="sgpa-table">
          <div class="sg-row sg-head"><span>Subject</span><span>Score /100</span><span>Grade</span><span>cr × gp</span></div>
          ${entries.map(e => sgRowHtml(e)).join("")}
        </div>
        <p class="hint">Weights are marks out of 100. SGPA = Σ(cr × gp) ÷ Σcr counting graded subjects only. Tap a row to open it.</p>
      </div>`;

    const _y = window.scrollY;   // preserve scroll: full re-render must not jump the page
    $("#grades-body").innerHTML = `
      <div class="page-head"><h2>Grades</h2></div>
      ${overview}
      ${entries.map((e, i) => gradeCardHtml(e, openGrades[e.sub.id] !== undefined ? openGrades[e.sub.id] : i === 0)).join("")}
    `;
    window.scrollTo(0, _y);
    state.subjects.forEach((sub, i) => {
      if (openGrades[sub.id] === undefined) openGrades[sub.id] = i === 0;
    });

    $$(".gc-head").forEach(h => h.onclick = () => {
      const id = h.dataset.toggle;
      openGrades[id] = !openGrades[id];
      $("#gc-" + id).classList.toggle("open", openGrades[id]);
    });
    $$("[data-jump]").forEach(b => b.onclick = () => {
      const id = b.dataset.jump;
      openGrades[id] = true;
      renderGrades();
      const el = $("#gc-" + id);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $$("[data-scale]").forEach(b => b.onclick = e => {
      e.stopPropagation();
      openScaleModal(S.subjectById(b.dataset.scale));
    });
    $$("[data-add]").forEach(b => b.onclick = () => openAddComponent(b.dataset.add, b.dataset.sid));
    $$("[data-del-item]").forEach(b => b.onclick = e => {
      e.stopPropagation();
      const { sid, group, item } = b.dataset;
      const sub = S.subjectById(sid);
      confirmDialog("Delete this item?", "", () => {
        sub.grade[group] = (sub.grade[group] || []).filter(x => x.id !== item);
        S.save(); renderGrades(); toast("Deleted");
      });
    });
  }

  function gradeCardHtml(entry, open) {
    const { sub, b, pct, letter } = entry;
    const isTheory = sub.type === "theory";
    const typeLabel = isTheory ? "Theory" : "Lab";
    const cutoffs = S.getCutoffs(sub);

    const head = `
      <div class="gc-head" data-toggle="${sub.id}" style="--sc:${sub.color}">
        <span class="gc-dot"></span>
        <div class="gc-title">
          <strong>${esc(sub.name)}</strong>
          <span>${esc(sub.code)} · ${typeLabel}${pct !== null ? ` · ${Math.round(pct)}% of entered` : ""}</span>
        </div>
        <div class="gc-score">
          <b data-total="${sub.id}">${b.current.toFixed(1)}</b>
          <span data-weight="${sub.id}">of ${b.totalWeight || 0} configured</span>
        </div>
        <span class="gp-chip" data-scale="${sub.id}" title="Grade scale (tap to customise): EX≥${cutoffs.EX}, A≥${cutoffs.A}…">${letter || "–"}</span>
      </div>`;

    let rowsHtml = "";
    rowsHtml += gRow(sub, "attendance", {
      label: "Attendance",
      score: b.rows[0].score, total: "100", weight: num(sub.grade.attendanceWeight),
      marks: (num(sub.grade.attendanceWeight) || 0) > 0 && b.ratio !== null ? b.attendanceMarks : null,
      note: b.rows[0].note, computedScore: true
    }, false);

    if (isTheory) {
      rowsHtml += gRow(sub, "mid", {
        label: "Mid-term", score: num(sub.grade.mid.score), total: num(sub.grade.mid.total),
        weight: num(sub.grade.mid.weight),
        marks: S.marksOf(sub.grade.mid.score, sub.grade.mid.total, sub.grade.mid.weight)
      }, false);
      rowsHtml += gRow(sub, "end", {
        label: "End-term", score: num(sub.grade.end.score), total: num(sub.grade.end.total),
        weight: num(sub.grade.end.weight),
        marks: S.marksOf(sub.grade.end.score, sub.grade.end.total, sub.grade.end.weight)
      }, false);
      (sub.grade.surprise || []).forEach(t => {
        rowsHtml += gRow(sub, "surprise", {
          label: t.name || "Surprise test", id: t.id, date: t.date,
          score: num(t.score), total: num(t.total), weight: num(t.weight),
          marks: S.marksOf(t.score, t.total, t.weight)
        }, true);
      });
      rowsHtml += `<div style="margin-top:10px"><button class="btn soft small" data-add="surprise" data-sid="${sub.id}">＋ Surprise test</button></div>`;
    } else {
      // Labs: NO mid/end — only lab tests + assignments (+ attendance)
      (sub.grade.labTests || []).forEach(t => {
        rowsHtml += gRow(sub, "labTests", {
          label: t.name || "Lab test", id: t.id, date: t.date,
          score: num(t.score), total: num(t.total), weight: num(t.weight),
          marks: S.marksOf(t.score, t.total, t.weight)
        }, true);
      });
      rowsHtml += `<div style="margin-top:10px"><button class="btn soft small" data-add="labTests" data-sid="${sub.id}">＋ Lab test</button></div>`;
      (sub.grade.assignments || []).forEach(t => {
        rowsHtml += gRow(sub, "assignments", {
          label: t.name || "Assignment", id: t.id, date: t.date || t.due,
          score: num(t.score), total: num(t.total), weight: num(t.weight),
          marks: S.marksOf(t.score, t.total, t.weight)
        }, true);
      });
      rowsHtml += `<div style="margin-top:10px"><button class="btn soft small" data-add="assignments" data-sid="${sub.id}">＋ Assignment</button></div>`;
    }

    const projHtml = (sub.projects || []).length
      ? sub.projects.map(p => projectItemHtml(sub, p, true)).join("")
      : `<p class="muted small" style="padding:6px 0">No projects yet.</p>`;

    return `
    <div class="grade-card ${open ? "open" : ""}" id="gc-${sub.id}">
      ${head}
      <div class="gc-body" style="--sc:${sub.color}">
        <div class="gc-section">
          <h4>${isTheory ? "Theory components" : "Lab components"} <span class="muted" style="font-weight:600;text-transform:none;letter-spacing:0">weights = marks out of 100</span></h4>
          <div class="g-row g-head-row"><div>Component</div><div>Score</div><div>Total</div><div>Weight</div><div>Marks</div><div></div></div>
          ${rowsHtml}
          <div class="g-total-row">
            <span>Current score <small class="muted">(${b.weightEntered} weighted so far${b.remainingWeight ? " · " + b.remainingWeight + " remaining" : ""})</small></span>
            <b data-total2="${sub.id}">${b.current.toFixed(1)} / ${b.totalWeight || 0}</b>
          </div>
          <p class="hint" style="margin-top:8px">
            ${pct !== null ? `Entered average: <b>${Math.round(pct)}%</b> → grade <b>${letter || "—"}</b> (scale EX≥${cutoffs.EX}…P≥${cutoffs.P})`
              : "Enter scores to see your grade. "}
            <button class="btn ghost small" data-scale="${sub.id}" style="margin-left:6px">Scale</button>
          </p>
        </div>
        <div class="gc-section">
          <h4>📂 Projects &amp; submissions
            <button class="btn soft small" data-add="project" data-sid="${sub.id}">＋ Project</button>
          </h4>
          ${projHtml}
        </div>
      </div>
    </div>`;
  }

  function gRow(sub, group, r, deletable) {
    const isAtt = group === "attendance";
    const marks = r.marks == null ? "–" : (Math.round(r.marks * 100) / 100);
    const markKey = r.id ? group + ":" + r.id : group;
    const input = (field, val) =>
      `<input type="number" step="any" inputmode="decimal" data-sid="${sub.id}" data-group="${group}"
        ${r.id ? `data-item="${r.id}"` : ""} data-field="${field}" value="${val == null ? "" : val}" placeholder="–">`;
    return `
      <div class="g-row" data-markkey="${markKey}" data-sid="${sub.id}">
        <div class="gr-label">${esc(r.label)}
          ${r.note ? `<small>${esc(r.note)}</small>` : r.date ? `<small>${S.fmtDate(r.date)}</small>` : ""}
        </div>
        <div class="g-cell" data-col="score">
          ${isAtt
            ? `<div style="font-weight:700;color:var(--muted)" data-computed-score>${r.score == null ? "–" : r.score + "%"}</div>`
            : input("score", r.score)}
        </div>
        <div class="g-cell" data-col="total">
          ${isAtt
            ? `<div style="color:var(--muted);font-weight:600">${r.total == null ? "–" : r.total}</div>`
            : input("total", r.total)}
        </div>
        <div class="g-cell" data-col="weight">
          ${isAtt
            ? input("weight", r.weight)
            : input("weight", r.weight)}
        </div>
        <div class="g-marks" data-marks>${marks}</div>
        ${deletable
          ? `<button class="g-del" data-del-item data-sid="${sub.id}" data-group="${group}" data-item="${r.id}" title="Delete">✕</button>`
          : `<span></span>`}
      </div>`;
  }

  function projectItemHtml(sub, p, inGrades) {
    const stCls = p.status === "submitted" ? "s-submitted" : p.status === "inprogress" ? "s-inprogress" : "s-notstarted";
    const stLbl = p.status === "submitted" ? "Submitted" : p.status === "inprogress" ? "In progress" : "Not started";
    return `
      <div class="project-item">
        <div class="pi-top">
          <strong>${esc(p.title)}</strong>
          <button class="pi-status ${stCls}" data-proj-status="${sub.id}:${p.id}">${stLbl}</button>
        </div>
        <div class="pi-meta">
          ${p.due ? `<span>📅 Due ${S.fmtDate(p.due)} · ${relDay(p.due)}</span>` : `<span>📅 No due date</span>`}
          <span style="color:${sub.color};font-weight:700">${esc(sub.code)}</span>
          ${p.remind ? `<span>🔔 reminder</span>` : ""}
        </div>
        ${p.notes ? `<div class="pi-notes">${esc(p.notes)}</div>` : ""}
        <div class="pi-actions">
          <button class="btn ghost small" data-proj-edit="${sub.id}:${p.id}">Edit</button>
          <button class="btn danger small" data-proj-del="${sub.id}:${p.id}">Delete</button>
        </div>
      </div>`;
  }

  function onGradeInput(e) {
    const inp = e.target;
    if (!inp.matches("input[data-sid][data-group]")) return;
    const sub = S.subjectById(inp.dataset.sid);
    if (!sub) return;
    const group = inp.dataset.group;
    const field = inp.dataset.field;
    const item = inp.dataset.item;
    const raw = inp.value;
    const val = raw === "" ? null : Number(raw);
    if (val !== null && isNaN(val)) return;

    if (group === "attendance") sub.grade.attendanceWeight = val;
    else if (group === "mid" || group === "end") sub.grade[group][field] = val;
    else if (["surprise", "labTests", "assignments"].includes(group)) {
      const arr = sub.grade[group] || [];
      const it = arr.find(x => x.id === item);
      if (it) it[field] = val;
    }
    S.save();
    updateGradeDisplays(sub.id);
  }

  function updateGradeDisplays(sid) {
    const sub = S.subjectById(sid);
    const b = S.gradeBreakdown(sub);
    const pct = S.pctEntered(b);
    const letter = S.letterGrade(pct, S.getCutoffs(sub));
    const card = $("#gc-" + sid);
    if (!card) return;
    const t1 = card.querySelector(`[data-total="${sid}"]`); if (t1) t1.textContent = b.current.toFixed(1);
    const wEl = card.querySelector(`[data-weight="${sid}"]`); if (wEl) wEl.textContent = `of ${b.totalWeight || 0} configured`;
    const t2 = card.querySelector(`[data-total2="${sid}"]`); if (t2) t2.textContent = `${b.current.toFixed(1)} / ${b.totalWeight || 0}`;
    const gpEl = card.querySelector(`[data-scale="${sub.id}"].gp-chip`);
    if (gpEl) gpEl.textContent = letter || "–";
    const titleSub = card.querySelector(".gc-title span");
    if (titleSub) titleSub.textContent = `${sub.code} · ${sub.type === "theory" ? "Theory" : "Lab"}${pct !== null ? ` · ${Math.round(pct)}% of entered` : ""}`;
    card.querySelectorAll(".g-row[data-markkey]").forEach(row => {
      const key = row.dataset.markkey;
      let marks = null;
      if (key === "attendance") marks = (num(sub.grade.attendanceWeight) || 0) > 0 && b.ratio !== null ? b.attendanceMarks : null;
      else if (key === "mid") marks = S.marksOf(sub.grade.mid.score, sub.grade.mid.total, sub.grade.mid.weight);
      else if (key === "end") marks = S.marksOf(sub.grade.end.score, sub.grade.end.total, sub.grade.end.weight);
      else {
        const [g, id] = key.split(":");
        const it = (sub.grade[g] || []).find(x => x.id === id);
        if (it) marks = S.marksOf(it.score, it.total, it.weight);
      }
      const mEl = row.querySelector("[data-marks]");
      if (mEl) mEl.textContent = marks == null ? "–" : Math.round(marks * 100) / 100;
    });
    // refresh overview chips + average (cheap: re-render only the overview card)
    refreshOverview();
  }

  function refreshOverview() {
    const first = $("#grades-body .card");
    if (!first || !first.querySelector(".stat-hero")) return;
    const entries = state.subjects.map(subjectEntry);
    const withPct = entries.filter(e => e.pct !== null);
    const avg = withPct.length ? withPct.reduce((a, e) => a + e.pct, 0) / withPct.length : null;
    const avgLetter = S.letterGrade(avg, S.getCutoffs(null));
    const ring = first.querySelector(".stat-hero .ring-svg");
    if (ring) {
      const holder = ring.parentElement;
      holder.innerHTML = C.ring(avg, { size: 100, stroke: 10, label: avg === null ? "—" : Math.round(avg) + "%", sub: "overall" });
    }
    const pctEl = first.querySelector(".big-pct");
    if (pctEl) pctEl.innerHTML = `${avg === null ? "—" : Math.round(avg) + "<small>%</small>"} ${avgLetter ? `<span class="gp-chip" style="vertical-align:middle">${avgLetter}</span>` : ""}`;
    const sg = S.sgpa();
    const sgEl = first.querySelector(".sgpa-line b");
    if (sgEl) sgEl.textContent = sg.sgpa === null ? "—" : sg.sgpa.toFixed(2);
    const sgSpan = first.querySelector(".sgpa-line span");
    if (sgSpan) sgSpan.textContent = `SGPA so far · ${sg.credits}/${sg.totalCredits} cr counted · EX=10 A=9 B=8 C=7 D=6 P=5 F=0`;
    const tbl = first.querySelector("#sgpa-table");
    if (tbl) {
      tbl.innerHTML = `<div class="sg-row sg-head"><span>Subject</span><span>Score /100</span><span>Grade</span><span>cr × gp</span></div>` +
        entries.map(e => sgRowHtml(e)).join("");
      // rebind jump buttons inside the rebuilt table
      $$("[data-jump]", tbl).forEach(b => b.onclick = () => {
        const id = b.dataset.jump;
        openGrades[id] = true;
        renderGrades();
        const el = $("#gc-" + id);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  function openScaleModal(sub) {
    const global = state.settings.gradeCutoffs || S.defaultCutoffs();
    const custom = sub.grade.cutoffs || null;
    const eff = S.getCutoffs(sub);
    const inputs = S.GRADE_ORDER.map(g => `
      <div class="field"><label>${g} ≥</label>
        <input type="number" id="sc-${g}" min="0" max="100" step="0.5" value="${eff[g]}" ${custom ? "" : "disabled"}></div>`).join("");
    openModal(`
      <label class="switch-row" style="border:none;padding:2px 0 12px">
        <div class="sr-text"><strong>Custom scale for ${esc(sub.code)}</strong>
          <span>Off = use the global scale from Settings</span></div>
        <span class="switch"><input type="checkbox" id="sc-custom" ${custom ? "checked" : ""}><span class="track"></span></span>
      </label>
      <p class="small muted" style="margin-bottom:10px">Only lower cutoffs — each grade's upper bound is the next grade's lower bound. F = below P.</p>
      <div class="field-row-3">${inputs}</div>
      <div class="form-actions">
        <button class="btn ghost" id="sc-reset">Use global</button>
        <button class="btn primary" style="flex:1" id="sc-save">Save scale</button>
      </div>`, {
      title: "Grade scale · " + sub.code,
      onMount(card) {
        const toggle = $("#sc-custom", card);
        toggle.onchange = () => {
          S.GRADE_ORDER.forEach(g => { $("#sc-" + g, card).disabled = !toggle.checked; });
          if (toggle.checked) S.GRADE_ORDER.forEach(g => { if (!custom) $("#sc-" + g, card).value = global[g]; });
        };
        $("#sc-reset", card).onclick = () => {
          sub.grade.cutoffs = null; S.save(); closeModal(); renderGrades(); toast("Using global scale");
        };
        $("#sc-save", card).onclick = () => {
          if (!toggle.checked) { sub.grade.cutoffs = null; }
          else {
            const c = {};
            S.GRADE_ORDER.forEach(g => { c[g] = Number($("#sc-" + g, card).value); });
            sub.grade.cutoffs = S.normalizeCutoffs(c);
          }
          S.save(); closeModal(); renderGrades(); toast("Scale saved ✓");
        };
      }
    });
  }

  function openAddComponent(kind, sid) {
    const sub = S.subjectById(sid);
    const titles = { surprise: "Surprise test", labTests: "Lab test", assignments: "Assignment", project: "Project" };
    if (kind === "project") return openProjectModal(sub);

    openModal(`
      <div class="field"><label>Name</label><input id="ac-name" placeholder="${titles[kind]} ${((sub.grade[kind] || []).length + 1)}"></div>
      <div class="field"><label>Date ${kind === "assignments" ? "(optional)" : ""}</label><input type="date" id="ac-date"></div>
      <div class="field-row-3">
        <div class="field"><label>Score</label><input type="number" step="any" id="ac-score" placeholder="–"></div>
        <div class="field"><label>Total</label><input type="number" step="any" id="ac-total" placeholder="–"></div>
        <div class="field"><label>Weight</label><input type="number" step="any" id="ac-weight" placeholder="–"></div>
      </div>
      <p class="small muted">Weight = marks this item is worth in the /100 total. Leave score blank to fill later.</p>
      <div class="form-actions"><button class="btn primary full" id="ac-save">Add ${titles[kind].toLowerCase()}</button></div>`, {
      title: "Add " + titles[kind],
      onMount(card) {
        $("#ac-save", card).onclick = () => {
          const arr = sub.grade[kind] || (sub.grade[kind] = []);
          arr.push({
            id: S.uid(kind),
            name: $("#ac-name", card).value || titles[kind] + " " + (arr.length + 1),
            date: $("#ac-date", card).value || null,
            score: num($("#ac-score", card).value),
            total: num($("#ac-total", card).value),
            weight: num($("#ac-weight", card).value)
          });
          S.save(); closeModal(); renderGrades(); toast(titles[kind] + " added");
        };
      }
    });
  }

  /* ============================================================
     PROJECTS (shared)
     ============================================================ */
  function projectById(sid, pid) {
    const sub = S.subjectById(sid);
    if (!sub) return {};
    return { sub, p: (sub.projects || []).find(x => x.id === pid) };
  }

  function bindProjectActions(root) {
    root.addEventListener("click", e => {
      const st = e.target.closest("[data-proj-status]");
      if (st) {
        const [sid, pid] = st.dataset.projStatus.split(":");
        const { p } = projectById(sid, pid);
        if (!p) return;
        p.status = p.status === "notstarted" ? "inprogress" : p.status === "inprogress" ? "submitted" : "notstarted";
        S.save();
        refreshProjectsEverywhere();
        return;
      }
      const del = e.target.closest("[data-proj-del]");
      if (del) {
        const [sid, pid] = del.dataset.projDel.split(":");
        confirmDialog("Delete this project?", "This can't be undone.", () => {
          const sub = S.subjectById(sid);
          sub.projects = (sub.projects || []).filter(x => x.id !== pid);
          S.save(); refreshProjectsEverywhere(); toast("Deleted");
        });
        return;
      }
      const ed = e.target.closest("[data-proj-edit]");
      if (ed) {
        const [sid, pid] = ed.dataset.projEdit.split(":");
        const { sub, p } = projectById(sid, pid);
        if (p) openProjectModal(sub, p);
      }
    });
  }

  function refreshProjectsEverywhere() {
    const active = $(".page.active");
    const name = active && active.dataset.page;
    if (name === "grades") renderGrades();
    else if (name === "projects") renderProjects();
  }

  function openProjectModal(sub, existing) {
    const subjOpts = state.subjects.map(s =>
      `<option value="${s.id}" ${s.id === sub.id ? "selected" : ""}>${esc(s.code)} — ${esc(s.name)}</option>`).join("");
    openModal(`
      <div class="field"><label>Subject</label><select id="pj-sub" ${existing ? "disabled" : ""}>${subjOpts}</select></div>
      <div class="field"><label>Title</label><input id="pj-title" value="${existing ? esc(existing.title) : ""}" placeholder="e.g. DBMS mini-project"></div>
      <div class="field-row">
        <div class="field"><label>Due date</label><input type="date" id="pj-due" value="${existing && existing.due ? existing.due : ""}" min="${state.profile.start}" max="${state.profile.end}"></div>
        <div class="field"><label>Status</label><select id="pj-status">
          <option value="notstarted" ${existing && existing.status === "notstarted" ? "selected" : ""}>Not started</option>
          <option value="inprogress" ${existing && existing.status === "inprogress" ? "selected" : ""}>In progress</option>
          <option value="submitted" ${existing && existing.status === "submitted" ? "selected" : ""}>Submitted</option>
        </select></div>
      </div>
      <div class="field"><label>Notes / details</label><textarea id="pj-notes" placeholder="Repo link, requirements, partner…">${existing && existing.notes ? esc(existing.notes) : ""}</textarea></div>
      <label class="switch-row" style="border:none;padding:4px 0 14px">
        <div class="sr-text"><strong>🔔 Remind me before due date</strong><span>Fires while the app is open</span></div>
        <span class="switch"><input type="checkbox" id="pj-remind" ${existing && existing.remind ? "checked" : ""}><span class="track"></span></span>
      </label>
      <div class="form-actions">
        <button class="btn primary full" id="pj-save">${existing ? "Save changes" : "Add project"}</button>
      </div>`, {
      title: existing ? "Edit project" : "New project",
      onMount(card) {
        $("#pj-save", card).onclick = () => {
          const title = $("#pj-title", card).value.trim();
          if (!title) return toast("Give the project a title");
          const target = existing || { id: S.uid("proj"), status: "notstarted" };
          target.title = title;
          target.due = $("#pj-due", card).value || null;
          target.status = $("#pj-status", card).value;
          target.notes = $("#pj-notes", card).value.trim();
          target.remind = $("#pj-remind", card).checked;
          if (!existing) {
            const s = S.subjectById($("#pj-sub", card).value);
            s.projects = s.projects || [];
            s.projects.push(target);
          }
          S.save(); closeModal(); refreshProjectsEverywhere(); toast("Project saved ✓");
        };
      }
    });
  }

  function confirmDialog(title, msg, onYes) {
    openModal(`
      <p style="color:var(--ink-2);margin-bottom:16px">${esc(msg)}</p>
      <div class="form-actions">
        <button class="btn ghost full" id="cd-no">Cancel</button>
        <button class="btn danger full" id="cd-yes">Yes, delete</button>
      </div>`, {
      title, center: true,
      onMount(card) {
        $("#cd-no", card).onclick = closeModal;
        $("#cd-yes", card).onclick = () => { closeModal(); onYes(); };
      }
    });
  }

  function renderProjects() {
    const all = [];
    state.subjects.forEach(s => (s.projects || []).forEach(p => all.push({ s, p })));
    all.sort((a, b) => (a.p.due || "9999").localeCompare(b.p.due || "9999"));
    const withProjects = state.subjects.filter(s => (s.projects || []).length);
    $("#projects-body").innerHTML = all.length
      ? withProjects.map(sub => `
          <div class="page-head sub-head" style="margin-top:6px">
            <h3 style="display:flex;align-items:center;gap:8px"><span style="width:10px;height:10px;border-radius:50%;background:${sub.color}"></span>${esc(sub.name)}</h3>
            <button class="btn soft small" data-newproj="${sub.id}">＋ Project</button>
          </div>
          ${(sub.projects || []).map(p => projectItemHtml(sub, p, false)).join("")}
        `).join("")
      : `<div class="empty"><div class="empty-emoji">📂</div><p>No projects yet. Add one for any subject.</p>
          <button class="btn primary" id="pj-empty-add">＋ Add project</button></div>`;
    $$("[data-newproj]").forEach(b => b.onclick = () => openProjectModal(S.subjectById(b.dataset.newproj)));
    const ea = $("#pj-empty-add"); if (ea) ea.onclick = () => openProjectModal(state.subjects[0]);
  }

  /* ============================================================
     EXAMS & TESTS
     ============================================================ */
  function renderExams() {
    const list = [...(state.exams || [])].sort((a, b) => a.date.localeCompare(b.date));
    $("#exams-body").innerHTML = list.length
      ? list.map(e => {
          const sub = e.subjectId ? S.subjectById(e.subjectId) : null;
          const d = S.parseYmd(e.date);
          const future = e.date >= S.todayStr();
          return `
          <div class="list-item" data-exam="${e.id}" style="cursor:pointer">
            <div class="li-date">${d.getDate()}<small>${S.MONTHS[d.getMonth()].toUpperCase()}</small></div>
            <div class="li-main">
              <strong>${esc(e.title)}</strong>
              <span>${sub ? esc(sub.code) + " · " + esc(sub.name) : "General"}${e.time ? " · " + S.fmtTime(e.time) : ""}${e.syllabus ? "<br>📚 " + esc(e.syllabus) : ""}</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">
              ${future ? `<span class="countdown">${relDay(e.date)}</span>` : `<span class="countdown" style="background:var(--off);color:var(--muted)">past</span>`}
              ${e.remind ? `<span class="small">🔔</span>` : ""}
            </div>
            <button class="li-del" data-exam-del="${e.id}">🗑</button>
          </div>`;
        }).join("")
      : `<div class="empty"><div class="empty-emoji">📝</div><p>No exams or tests scheduled yet.</p>
          <button class="btn primary" id="ex-empty-add">＋ Add test</button></div>`;

    $$("[data-exam]").forEach(el => el.addEventListener("click", e => {
      if (e.target.closest("[data-exam-del]")) return;
      const exam = state.exams.find(x => x.id === el.dataset.exam);
      if (exam) openExamModal(exam);
    }));
    $$("[data-exam-del]").forEach(b => b.onclick = e => {
      e.stopPropagation();
      confirmDialog("Delete this test?", "", () => {
        state.exams = state.exams.filter(x => x.id !== b.dataset.examDel);
        S.save(); renderExams(); toast("Deleted");
      });
    });
    const ea = $("#ex-empty-add"); if (ea) ea.onclick = () => openExamModal(null);
  }

  function openExamModal(existing) {
    const subjOpts = `<option value="">General / institute</option>` + state.subjects.map(s =>
      `<option value="${s.id}" ${existing && existing.subjectId === s.id ? "selected" : ""}>${esc(s.code)} — ${esc(s.name)}</option>`).join("");
    openModal(`
      <div class="field"><label>Title</label><input id="ee-title" value="${existing ? esc(existing.title) : ""}" placeholder="e.g. Mid-term exam / Surprise test"></div>
      <div class="field"><label>Subject</label><select id="ee-sub">${subjOpts}</select></div>
      <div class="field-row">
        <div class="field"><label>Date</label><input type="date" id="ee-date" value="${existing ? existing.date : ""}" min="${state.profile.start}" max="${state.profile.end}"></div>
        <div class="field"><label>Time (optional)</label><input type="time" id="ee-time" value="${existing && existing.time ? existing.time : ""}"></div>
      </div>
      <div class="field"><label>Syllabus / notes</label><textarea id="ee-syl" placeholder="Chapters, room, duration…">${existing && existing.syllabus ? esc(existing.syllabus) : ""}</textarea></div>
      <label class="switch-row" style="border:none;padding:4px 0 14px">
        <div class="sr-text"><strong>🔔 Remind me on the day</strong><span>System notification while the app is open</span></div>
        <span class="switch"><input type="checkbox" id="ee-rem" ${!existing || existing.remind ? "checked" : ""}><span class="track"></span></span>
      </label>
      <div class="form-actions"><button class="btn primary full" id="ee-save">${existing ? "Save" : "Add test"}</button></div>`, {
      title: existing ? "Edit test" : "New test / exam",
      onMount(card) {
        $("#ee-save", card).onclick = () => {
          const title = $("#ee-title", card).value.trim();
          const date = $("#ee-date", card).value;
          if (!title) return toast("Enter a title");
          if (!date) return toast("Pick a date");
          const t = existing || { id: S.uid("exam") };
          t.title = title; t.date = date;
          t.subjectId = $("#ee-sub", card).value || null;
          t.time = $("#ee-time", card).value || null;
          t.syllabus = $("#ee-syl", card).value.trim();
          t.remind = $("#ee-rem", card).checked;
          if (!existing) (state.exams = state.exams || []).push(t);
          S.save(); closeModal(); renderExams();
          toast("Saved — visible in that week's timetable ✓");
        };
      }
    });
  }

  /* ============================================================
     HOLIDAYS & EXAM WINDOWS (with optional times)
     ============================================================ */
  function renderHolidays() {
    const list = [...(state.holidays || [])].sort((a, b) => a.start.localeCompare(b.start));
    $("#holidays-body").innerHTML = `
      <p class="hint" style="margin-bottom:12px">Optional <b>time window</b>: with times set, only classes overlapping that window are bulk-cancelled. Without times, the whole day is cancelled.</p>
      ` + (list.length
      ? list.map(h => {
          const timeTxt = h.startTime && h.endTime ? `<br>${S.fmtTime(h.startTime)} – ${S.fmtTime(h.endTime)}` : "";
          return `
          <div class="list-item">
            <div class="li-date" style="background:${h.type === "examWindow" ? "var(--warn-soft)" : "var(--ok-soft)"};color:${h.type === "examWindow" ? "var(--warn)" : "var(--ok)"}">
              ${S.parseYmd(h.start).getDate()}<small>${S.MONTHS[S.parseYmd(h.start).getMonth()].toUpperCase()}</small>
            </div>
            <div class="li-main">
              <strong>${h.type === "examWindow" ? "🗓️ " : "🎉 "}${esc(h.name)}</strong>
              <span>${S.fmtDate(h.start)}${h.end !== h.start ? " – " + S.fmtDate(h.end) : ""} · ${daysBetween(h.start, h.end) + 1} day${daysBetween(h.start, h.end) + 1 > 1 ? "s" : ""} · ${h.type === "examWindow" ? "Exam window" : "Holiday"}${timeTxt}</span>
            </div>
            <button class="btn warn small" data-hol-cancel="${h.id}">Cancel classes</button>
            <button class="li-del" data-hol-del="${h.id}">🗑</button>
          </div>`;
        }).join("")
      : `<div class="empty"><div class="empty-emoji">🎉</div><p>No holidays added yet.</p>
          <button class="btn primary" id="hl-empty-add">＋ Add holiday</button></div>`);

    $$("[data-hol-del]").forEach(b => b.onclick = () => confirmDialog("Delete this entry?", "", () => {
      state.holidays = state.holidays.filter(x => x.id !== b.dataset.holDel);
      S.save(); renderHolidays(); toast("Deleted");
    }));
    $$("[data-hol-cancel]").forEach(b => b.onclick = () => {
      const h = state.holidays.find(x => x.id === b.dataset.holCancel);
      if (!h) return;
      let n = 0;
      let cur = S.parseYmd(h.start);
      const end = S.parseYmd(h.end);
      while (cur <= end) {
        const ds = S.ymd(cur);
        S.sessionsForDate(ds).forEach(o => {
          if (S.getStatus(o.key) !== "cancelled" && holidayCoversSession(h, o)) { S.setStatus(o.key, "cancelled"); n++; }
        });
        cur = S.addDays(cur, 1);
      }
      toast(n ? n + " classes marked cancelled ✓" : "All already cancelled");
    });
    const ea = $("#hl-empty-add"); if (ea) ea.onclick = () => openHolidayModal();
  }

  function openHolidayModal() {
    openModal(`
      <div class="field"><label>Name</label><input id="hl-name" placeholder="e.g. Republic Day"></div>
      <div class="field"><label>Type</label><select id="hl-type">
        <option value="holiday">Holiday — no classes</option>
        <option value="examWindow">Exam window — no regular classes</option>
      </select></div>
      <div class="field-row">
        <div class="field"><label>From date</label><input type="date" id="hl-from"></div>
        <div class="field"><label>To date</label><input type="date" id="hl-to"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>From time (optional)</label><input type="time" id="hl-t1"></div>
        <div class="field"><label>To time (optional)</label><input type="time" id="hl-t2"></div>
      </div>
      <p class="small muted">Add times for half-day / window holidays (e.g. exam2:00–5:00 PM). Leave blank for a full-day holiday.</p>
      <div class="form-actions"><button class="btn primary full" id="hl-save">Add</button></div>`, {
      title: "New holiday / window",
      onMount(card) {
        $("#hl-save", card).onclick = () => {
          const name = $("#hl-name", card).value.trim();
          const from = $("#hl-from", card).value;
          const to = $("#hl-to", card).value || from;
          const t1 = $("#hl-t1", card).value || null;
          const t2 = $("#hl-t2", card).value || null;
          if (!name || !from) return toast("Name and date required");
          if (to < from) return toast("To date must be after From");
          if (t1 && t2 && S.minutesOf(t2) <= S.minutesOf(t1)) return toast("End time must be after start time");
          state.holidays.push({
            id: S.uid("hol"), name, start: from, end: to,
            type: $("#hl-type", card).value,
            startTime: t1, endTime: t2
          });
          S.save(); closeModal(); renderHolidays(); toast("Added ✓");
        };
      }
    });
  }

  /* ============================================================
     SETTINGS / SLOTS / ADD SUBJECT / INSTALL
     ============================================================ */
  function renderSettings() {
    const st = state.settings;
    const notifOn = ("Notification" in window) && Notification.permission === "granted";
    const bridge = !!window.AndroidNotify;
    const co = st.gradeCutoffs || S.defaultCutoffs();

    $("#settings-body").innerHTML = `
      <div class="form-card">
        <h4>🎨 Theme</h4>
        <div class="theme-grid">
          ${THEMES.map(t => `
            <button class="theme-opt ${st.theme === t.id ? "on" : ""}" data-theme-v="${t.id}">
              <span class="t-dots">${t.dots.map(c => `<i style="background:${c}"></i>`).join("")}</span>
              ${t.name}
            </button>`).join("")}
        </div>
      </div>

      <div class="form-card">
        <h4>✅ Attendance marking</h4>
        <div class="seg" id="seg-mode">
          <button data-mode="anytime" class="${st.attendanceMode === "anytime" ? "on" : ""}">Any time (default)</button>
          <button data-mode="duringClass" class="${st.attendanceMode === "duringClass" ? "on" : ""}">Only during class timing</button>
        </div>
        <p class="hint" style="margin-top:10px">
          <b>Any time</b> — mark whenever you remember.<br>
          <b>During class timing</b> — buttons unlock only inside that class's start–end window on the day itself.
        </p>
      </div>

      <div class="form-card">
        <h4>🎓 Grade scale — EX, A, B, C, D, P, F</h4>
        <p class="hint" style="margin-top:-4px">Lower cutoffs only (upper bound = next grade's lower). F = below P.</p>
        <div class="field-row-3">
          ${S.GRADE_ORDER.map(g => `
            <div class="field"><label>${g} ≥</label>
              <input type="number" id="gsc-${g}" min="0" max="100" step="0.5" value="${co[g]}" data-cutoff="${g}"></div>`).join("")}
        </div>
        <p class="hint" id="gsc-summary">EX ≥${co.EX} · A ≥${co.A} · B ≥${co.B} · C ≥${co.C} · D ≥${co.D} · P ≥${co.P} · F</p>
        <p class="hint">Per-subject override: tap the grade letter chip on any subject in Grades.</p>
        <div class="form-actions"><button class="btn ghost small" id="gsc-reset">Reset to default</button></div>
      </div>

      <div class="form-card">
        <h4>🔔 Reminders &amp; notifications</h4>
        <div class="switch-row">
          <div class="sr-text"><strong>Notifications</strong>
            <span>${bridge ? "System notifications (app) ready ✓" : notifOn ? "Permission granted ✓" : "Permission not granted yet"}</span></div>
          <button class="btn soft small" id="notif-enable">${bridge || notifOn ? "Re-enable" : "Enable"}</button>
        </div>
        <div class="switch-row">
          <div class="sr-text"><strong>Daily check-in reminder</strong><span>Reminds you to mark attendance</span></div>
          <div class="row-gap">
            <input type="time" id="rem-time" value="${st.dailyReminderTime}" style="height:38px;border-radius:9px;border:1px solid var(--line);background:var(--card-2);padding:0 8px">
            <label class="switch"><input type="checkbox" id="rem-daily" ${st.reminderEnabled ? "checked" : ""}><span class="track"></span></label>
          </div>
        </div>
        <div class="switch-row">
          <div class="sr-text"><strong>Exam &amp; test reminders</strong><span>On the day of each test</span></div>
          <label class="switch"><input type="checkbox" id="rem-exams" ${st.remindExams ? "checked" : ""}><span class="track"></span></label>
        </div>
        <div class="switch-row">
          <div class="sr-text"><strong>Project deadline reminders</strong><span>Due date &amp; day before</span></div>
          <label class="switch"><input type="checkbox" id="rem-proj" ${st.remindProjects ? "checked" : ""}><span class="track"></span></label>
        </div>
        <p class="hint">The APK posts real Android notifications. The website uses browser notifications while it's open.</p>
      </div>

      <div class="form-card">
        <h4>📚 Subjects &amp; class slots</h4>
        <div class="form-actions" style="flex-direction:column">
          <button class="btn ghost full" id="go-slots">🗓️ Class slots — weekly times, multiple sessions</button>
          <button class="btn ghost full" id="go-addsub">＋ Add subject</button>
        </div>
        <p class="hint" style="margin-top:10px">${state.subjects.length} subject(s) · electives can have any number of weekly sessions.</p>
      </div>

      <div class="form-card">
        <h4>🎓 Subjects, credits &amp; SGPA</h4>
        <p class="hint" style="margin-top:-4px">SGPA = Σ(credits × grade point) ÷ Σ credits ·
          EX=10 · A=9 · B=8 · C=7 · D=6 · P=5 · F=0. Change a credit value and the total updates.
          Use 🗑 to remove a subject you don't take.</p>
        ${state.subjects.map(sub => `
          <div class="switch-row">
            <div class="sr-text"><strong><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${sub.color};margin-right:6px"></span>${esc(sub.code)}</strong>
              <span>${esc(sub.name)}</span></div>
            <span style="display:flex;gap:8px;align-items:center">
              <input type="number" data-cr="${sub.id}" min="0" step="0.5" inputmode="decimal"
                value="${sub.credits != null ? sub.credits : (sub.type === "lab" ? 2 : 3)}"
                style="width:70px;height:38px;border:1px solid var(--line);border-radius:9px;background:var(--card-2);padding:0 8px;text-align:center;font-weight:700">
              <button class="li-del" data-subj-del="${sub.id}" title="Remove subject" aria-label="Remove ${esc(sub.code)}">🗑</button>
            </span>
          </div>`).join("")}
        <p class="hint" id="cr-total">Total: <b>${state.subjects.reduce((a, s) => a + (Number(s.credits) || 0), 0)} credits</b>
          · SGPA shown on the Grades page</p>
        <div class="form-actions"><button class="btn ghost small" id="go-addsub2">＋ Add subject</button></div>
      </div>

      <div class="form-card">
        <h4>⏱ Extra (one-time) classes</h4>
        ${(state.adhoc || []).length
          ? [...state.adhoc].sort((a, b) => a.date.localeCompare(b.date)).map(a => {
              const sub = S.subjectById(a.subjectId);
              return `
              <div class="list-item">
                <div class="li-date">${S.parseYmd(a.date).getDate()}<small>${S.MONTHS[S.parseYmd(a.date).getMonth()].toUpperCase()}</small></div>
                <div class="li-main">
                  <strong>${sub ? esc(sub.code) : "?"} · ${S.timeRange(a.start, a.end)}</strong>
                  <span>${sub ? esc(sub.name) : ""} · ${esc(a.room || "TBD")} · ${S.fmtDate(a.date)} (never repeats)</span>
                </div>
                <button class="li-del" data-adhoc-del="${a.id}">🗑</button>
              </div>`;
            }).join("")
          : `<p class="hint" style="margin-top:-4px">None yet — add one from Check-in → <b>＋ Extra class</b> (subject + date + from/to time). They never repeat.</p>`}
      </div>

      <div class="form-card">
        <h4>💾 Data</h4>
        <div class="form-actions" style="flex-wrap:wrap">
          <button class="btn soft" id="data-export">Export backup</button>
          <label class="btn ghost" style="cursor:pointer">Import backup<input type="file" id="data-import" accept="application/json" hidden></label>
          <button class="btn danger" id="data-reset">Reset all data</button>
        </div>
      </div>

      <div class="form-card">
        <h4>📲 App</h4>
        <div class="form-actions">
          <button class="btn soft full" id="go-install">Install App on Phone</button>
        </div>
      </div>
    `;

    $$("[data-theme-v]").forEach(b => b.onclick = () => {
      state.settings.theme = b.dataset.themeV; S.save(); applyTheme(); renderSettings();
    });
    $$("#seg-mode button").forEach(b => b.onclick = () => {
      state.settings.attendanceMode = b.dataset.mode; S.save(); renderSettings();
      toast(b.dataset.mode === "anytime" ? "Marking allowed any time ✓" : "Marking locked to class hours");
    });

    // grade cutoffs (normalize on change so typing never fights back)
    $$("[data-cutoff]").forEach(inp => inp.onchange = () => {
      const c = {};
      S.GRADE_ORDER.forEach(g => { c[g] = Number($(`[data-cutoff="${g}"]`).value); });
      state.settings.gradeCutoffs = S.normalizeCutoffs(c);
      S.save(); renderSettings();
      toast("Scale updated ✓");
    });
    $("#gsc-reset").onclick = () => {
      state.settings.gradeCutoffs = S.defaultCutoffs(); S.save(); renderSettings(); toast("Default scale restored");
    };

    $("#notif-enable").onclick = requestNotifications;
    $("#rem-time").onchange = e => { state.settings.dailyReminderTime = e.target.value; S.save(); };
    $("#rem-daily").onchange = e => { state.settings.reminderEnabled = e.target.checked; S.save(); toast(e.target.checked ? "Daily reminder on" : "Daily reminder off"); };
    $("#rem-exams").onchange = e => { state.settings.remindExams = e.target.checked; S.save(); };
    $("#rem-proj").onchange = e => { state.settings.remindProjects = e.target.checked; S.save(); };
    $$("[data-cr]").forEach(inp => inp.onchange = () => {
      const sub = S.subjectById(inp.dataset.cr);
      if (!sub) return;
      const v = Number(inp.value);
      sub.credits = isNaN(v) || v < 0 ? 0 : Math.round(v * 100) / 100;
      S.save();
      const tot = state.subjects.reduce((a, s) => a + (Number(s.credits) || 0), 0);
      const t = $("#cr-total");
      if (t) t.innerHTML = `Total: <b>${tot} credits</b> · SGPA shown on the Grades page`;
      toast("Credits updated ✓");
    });
    const ga2 = $("#go-addsub2"); if (ga2) ga2.onclick = () => showPage("addsubject");
    $$("[data-subj-del]").forEach(b => b.onclick = () => {
      const sub = S.subjectById(b.dataset.subjDel);
      if (!sub) return;
      if (state.subjects.length <= 1) return toast("Keep at least one subject");
      confirmDialog("Remove " + sub.code + "?",
        "Its attendance marks and one-time classes are removed. Scheduled exams stay as General.",
        () => {
          Object.keys(state.attendance).forEach(k => {
            if (k.startsWith(sub.id + "|")) delete state.attendance[k];
          });
          state.adhoc = (state.adhoc || []).filter(a => a.subjectId !== sub.id);
          (state.exams || []).forEach(e => { if (e.subjectId === sub.id) e.subjectId = null; });
          state.subjects = state.subjects.filter(s => s.id !== sub.id);
          delete openGrades[sub.id];
          S.save(); renderSettings(); toast("Subject removed ✓");
        });
    });
    $("#go-slots").onclick = () => showPage("slots");
    $("#go-addsub").onclick = () => showPage("addsubject");
    $("#go-install").onclick = () => showPage("install");

    $$("[data-adhoc-del]").forEach(b => b.onclick = () => confirmDialog("Delete this extra class?", "Its attendance mark goes with it.", () => {
      const id = b.dataset.adhocDel;
      const entry = state.adhoc.find(a => a.id === id);
      state.adhoc = state.adhoc.filter(a => a.id !== id);
      if (entry) {
        const prefix = entry.subjectId + "|" + entry.date + "|" + id;
        Object.keys(state.attendance).forEach(k => { if (k === prefix) delete state.attendance[k]; });
      }
      S.save(); renderSettings(); toast("Deleted");
    }));

    $("#data-export").onclick = () => {
      const blob = new Blob([S.exportJSON()], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "spring2027-tracker-backup.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast("Backup downloaded");
    };
    $("#data-import").onchange = e => {
      const f = e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          S.importJSON(r.result);
          state = S.state;
          uiDate = uiWeek = waWeek = null;
          renderSettings(); toast("Backup restored ✓");
        } catch (err) { toast("Invalid backup file"); }
      };
      r.readAsText(f);
    };
    $("#data-reset").onclick = () => confirmDialog2("Reset everything?", "All attendance, grades and settings on this device will be erased.", "Erase", () => {
      S.reset(); state = S.state; uiDate = uiWeek = waWeek = null; pieShown = false; openGrades = {};
      applyTheme(); renderSettings(); toast("All data reset");
    });
  }

  function confirmDialog2(title, msg, yesLabel, onYes) {
    openModal(`
      <p style="color:var(--ink-2);margin-bottom:16px">${esc(msg)}</p>
      <div class="form-actions">
        <button class="btn ghost full" id="cd-no">Cancel</button>
        <button class="btn danger full" id="cd-yes">${esc(yesLabel)}</button>
      </div>`, {
      title, center: true,
      onMount(card) {
        $("#cd-no", card).onclick = closeModal;
        $("#cd-yes", card).onclick = () => { closeModal(); onYes(); };
      }
    });
  }

  /* ----- class slots ----- */
  function renderSlots() {
    const dayOpts = sel => [1, 2, 3, 4, 5, 6, 0].map(d =>
      `<option value="${d}" ${sel === d ? "selected" : ""}>${S.DAYS_LONG[d]}</option>`).join("");
    $("#slots-body").innerHTML = `
      <p class="hint" style="margin-bottom:12px">
        Every subject can have <b>multiple sessions per week</b> — perfect for electives that meet on different days.
        Changes save instantly. Your term is ${S.fmtDate(state.profile.start)} – ${S.fmtDate(state.profile.end)}.
      </p>
      ${state.subjects.map(sub => `
        <div class="slot-subject">
          <h4><span class="gc-dot" style="background:${sub.color}"></span>${esc(sub.code)} — ${esc(sub.name)}
            <span class="muted small" style="margin-left:auto;font-weight:500">${sub.type === "theory" ? "Theory" : "Lab"}</span>
          </h4>
          ${(sub.sessions || []).map(sess => `
            <div class="slot-row">
              <select data-slot="${sub.id}:${sess.id}:day">${dayOpts(sess.day)}</select>
              <input type="time" data-slot="${sub.id}:${sess.id}:start" value="${sess.start}">
              <input type="time" data-slot="${sub.id}:${sess.id}:end" value="${sess.end}">
              <button class="g-del" data-slot-del="${sub.id}:${sess.id}">✕</button>
            </div>
            <div class="slot-row" style="border-top:none;padding-top:0">
              <input placeholder="Room" data-slot="${sub.id}:${sess.id}:room" value="${esc(sess.room || "")}" style="grid-column:1/4">
            </div>`).join("") || `<p class="muted small">No sessions — add one below.</p>`}
          <div style="margin-top:10px"><button class="btn soft small" data-slot-add="${sub.id}">＋ Add session</button></div>
        </div>`).join("")}
    `;

    $$("[data-slot]").forEach(inp => inp.onchange = () => {
      const [sid, sessId, field] = inp.dataset.slot.split(":");
      const sub = S.subjectById(sid);
      const sess = (sub.sessions || []).find(x => x.id === sessId);
      if (!sess) return;
      sess[field] = field === "day" ? Number(inp.value) : inp.value;
      if (field === "start" && S.minutesOf(sess.end) <= S.minutesOf(sess.start)) toast("End time must be after start");
      S.save(); toast("Saved");
    });
    $$("[data-slot-del]").forEach(b => b.onclick = () => {
      const [sid, sessId] = b.dataset.slotDel.split(":");
      const sub = S.subjectById(sid);
      confirmDialog("Remove this session?", "Attendance already marked for it stays in your stats.", () => {
        sub.sessions = (sub.sessions || []).filter(x => x.id !== sessId);
        S.save(); renderSlots(); toast("Session removed");
      });
    });
    $$("[data-slot-add]").forEach(b => b.onclick = () => {
      const sub = S.subjectById(b.dataset.slotAdd);
      sub.sessions = sub.sessions || [];
      sub.sessions.push({ id: S.uid("s"), day: 1, start: "14:00", end: "14:55", room: "TBD" });
      S.save(); renderSlots(); toast("Session added — set its day/time");
    });
  }

  /* ----- add subject ----- */
  const SWATCHES = ["#F59E0B", "#3B82F6", "#22C55E", "#8B5CF6", "#EC4899", "#EF4444", "#14B8A6", "#64748B"];
  let newSubj = null;

  function renderAddSubject() {
    if (!newSubj) {
      newSubj = {
        code: "", name: "", aw: "",
        type: "theory", color: SWATCHES[0],
        sessions: [{ id: S.uid("s"), day: 1, start: "14:00", end: "14:55", room: "TBD" }]
      };
    }
    const dayOpts = sel => [1, 2, 3, 4, 5, 6, 0].map(d =>
      `<option value="${d}" ${sel === d ? "selected" : ""}>${S.DAYS_LONG[d]}</option>`).join("");
    $("#addsubject-body").innerHTML = `
      <div class="form-card">
        <div class="field"><label>Course code</label><input id="ns-code" value="${esc(newSubj.code || "")}" placeholder="e.g. CS4xxx"></div>
        <div class="field"><label>Subject name</label><input id="ns-name" value="${esc(newSubj.name || "")}" placeholder="e.g. Depth Elective II"></div>
        <div class="field"><label>Type</label>
          <div class="seg" id="ns-type">
            <button data-t="theory" class="${newSubj.type === "theory" ? "on" : ""}">Theory</button>
            <button data-t="lab" class="${newSubj.type === "lab" ? "on" : ""}">Lab</button>
          </div>
          <p class="hint">Labs use attendance + lab tests + assignments only (no mid/end).</p>
        </div>
        <div class="field"><label>Colour</label>
          <div class="color-swatches" id="ns-colors">
            ${SWATCHES.map(c => `<button class="swatch ${newSubj.color === c ? "on" : ""}" data-c="${c}" style="background:${c}"></button>`).join("")}
          </div>
        </div>
        <div class="field"><label>Weekly sessions (add every day it meets)</label>
          <div id="ns-sessions">
            ${newSubj.sessions.map((s, i) => `
              <div class="slot-row">
                <select data-ns="day:${i}">${dayOpts(s.day)}</select>
                <input type="time" data-ns="start:${i}" value="${s.start}">
                <input type="time" data-ns="end:${i}" value="${s.end}">
                <button class="g-del" data-ns-del="${i}">✕</button>
              </div>
              <div class="slot-row" style="border-top:none;padding-top:0">
                <input placeholder="Room" data-ns="room:${i}" value="${esc(s.room || "")}" style="grid-column:1/4">
              </div>`).join("")}
          </div>
          <button class="btn soft small" id="ns-add-session" style="margin-top:8px">＋ Add another session</button>
        </div>
        <div class="field"><label>Attendance weight (marks out of 100, optional)</label>
          <input type="number" id="ns-aw" value="${esc(newSubj.aw || "")}" placeholder="e.g. 10" step="any"></div>
        <div class="field"><label>Credits (for SGPA)</label>
          <input type="number" id="ns-cr" value="${esc(newSubj.cr != null ? newSubj.cr : "3")}" placeholder="e.g. 3" step="any" min="0" inputmode="decimal"></div>
        <div class="form-actions"><button class="btn primary full" id="ns-save">Save subject</button></div>
      </div>`;

    $$("#ns-type button").forEach(b => b.onclick = () => { syncNewSubjForm(); newSubj.type = b.dataset.t; renderAddSubject(); });
    $$("#ns-colors .swatch").forEach(b => b.onclick = () => { syncNewSubjForm(); newSubj.color = b.dataset.c; renderAddSubject(); });
    $("#ns-add-session").onclick = () => {
      syncNewSubjForm(); syncNewSubjSessions();
      newSubj.sessions.push({ id: S.uid("s"), day: 1, start: "14:00", end: "14:55", room: "TBD" });
      renderAddSubject();
    };
    $$("[data-ns-del]").forEach(b => b.onclick = () => {
      syncNewSubjForm(); syncNewSubjSessions();
      newSubj.sessions.splice(Number(b.dataset.nsDel), 1);
      if (!newSubj.sessions.length) newSubj.sessions.push({ id: S.uid("s"), day: 1, start: "14:00", end: "14:55", room: "TBD" });
      renderAddSubject();
    });
    $("#ns-save").onclick = () => {
      syncNewSubjForm(); syncNewSubjSessions();
      const code = String(newSubj.code || "").trim().toUpperCase();
      const name = String(newSubj.name || "").trim();
      if (!code || !name) return toast("Code and name required");
      if (state.subjects.some(s => s.code === code)) return toast("That code already exists");
      const id = code.toLowerCase().replace(/[^a-z0-9]/g, "") + "-" + Math.random().toString(36).slice(2, 5);
      state.subjects.push({
        id, code, name, type: newSubj.type, color: newSubj.color,
        credits: num(newSubj.cr) != null ? num(newSubj.cr) : 3,
        sessions: newSubj.sessions,
        grade: {
          attendanceWeight: num(newSubj.aw) || 0,
          mid: { score: null, total: null, weight: null },
          end: { score: null, total: null, weight: null },
          surprise: [], labTests: [], assignments: []
        },
        projects: []
      });
      S.save(); newSubj = null;
      toast("Subject added ✓");
      showPage("settings");
    };
  }

  function syncNewSubjForm() {
    if (!newSubj) return;
    const c = $("#ns-code"); if (c) newSubj.code = c.value;
    const n = $("#ns-name"); if (n) newSubj.name = n.value;
    const a = $("#ns-aw"); if (a) newSubj.aw = a.value;
    const cr = $("#ns-cr"); if (cr) newSubj.cr = cr.value;
  }
  function syncNewSubjSessions() {
    $$("[data-ns]").forEach(inp => {
      const [field, idxS] = inp.dataset.ns.split(":");
      const i = Number(idxS);
      if (!newSubj.sessions[i]) return;
      newSubj.sessions[i][field] = field === "day" ? Number(inp.value) : inp.value;
    });
  }

  /* ----- install ----- */
  function renderInstall() {
    $("#install-body").innerHTML = `
      <div class="install-hero">
        <div class="ph">📲</div>
        <h3>Spring 2027 Tracker</h3>
        <p>Install it like a native app — home-screen icon, full-screen, offline data, real notifications in the APK.</p>
        ${deferredInstall ? `<button class="btn primary" id="btn-install" style="margin-top:16px">⬇ Install now</button>` : ""}
      </div>
      <div class="steps">
        <div class="step"><div><strong>Android · APK</strong><span>Install <code>Spring2027-Tracker.apk</code> (see <code>apk/README.md</code>) — gets system notifications for reminders.</span></div></div>
        <div class="step"><div><strong>Android · Chrome PWA</strong><span>Open the ⋮ menu → <b>Add to Home screen</b> → Install.</span></div></div>
        <div class="step"><div><strong>iPhone · Safari</strong><span>Share → <b>Add to Home Screen</b> → Add.</span></div></div>
        <div class="step"><div><strong>Your data</strong><span>Everything is stored on-device. Use Settings → Export backup before switching phones.</span></div></div>
      </div>`;
    const bi = $("#btn-install");
    if (bi && deferredInstall) bi.onclick = async () => {
      deferredInstall.prompt();
      const r = await deferredInstall.userChoice;
      toast(r.outcome === "accepted" ? "Installing…" : "Install dismissed");
      deferredInstall = null;
      renderInstall();
    };
  }

  /* ============================================================
     QUOTE / THEME / NOTIFICATIONS / PWA
     ============================================================ */
  function renderQuote() {
    const q = window.quoteOfTheDay(new Date());
    $("#quote-text").textContent = "“" + q.text + "”";
    $("#quote-who").textContent = "— " + q.who;
    $("#quote-strip").onclick = () => {
      openModal(`
        <div style="text-align:center;padding:18px 6px 8px">
          <div style="font-size:2.6rem">👒</div>
          <p style="font-size:1.18rem;font-weight:600;line-height:1.5;margin:14px 0">“${esc(q.text)}”</p>
          <p class="muted">— ${esc(q.who)}</p>
          <p class="small muted" style="margin-top:14px">A new quote every day. Now go conquer your semester!</p>
          <button class="btn soft" id="q-close" style="margin-top:10px">Onwards! 🏴‍☠️</button>
        </div>`, {
        title: "Quote of the day", center: true,
        onMount(card) { $("#q-close", card).onclick = closeModal; }
      });
    };
  }

  function applyTheme() {
    const t = state.settings.theme || "light";
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = META_COLORS[t] || "#4f46e5";
  }

  /* header box → all 7 themes in a small popover */
  function renderThemePop() {
    const pop = $("#theme-pop");
    if (!pop) return;
    const cur = state.settings.theme || "light";
    pop.innerHTML = THEMES.map(t => `
      <button class="theme-opt-row ${cur === t.id ? "on" : ""}" data-theme-pick="${t.id}" role="menuitemradio" aria-checked="${cur === t.id}">
        <span class="t-dots">${t.dots.map(c => `<i style="background:${c}"></i>`).join("")}</span>
        ${t.name}
        <span class="t-check">${cur === t.id ? "✓" : ""}</span>
      </button>`).join("");
    $$("[data-theme-pick]", pop).forEach(b => b.onclick = e => {
      e.stopPropagation();
      state.settings.theme = b.dataset.themePick;
      S.save(); applyTheme(); renderThemePop();
      if ($(".page.active") && $(".page.active").dataset.page === "settings") renderSettings();
      // keep the popover open so you can try several quickly
    });
  }
  function toggleThemePop() {
    const pop = $("#theme-pop");
    if (!pop) return;
    const opening = pop.classList.contains("hidden");
    if (opening) renderThemePop();
    pop.classList.toggle("hidden", !opening);
  }

  /**
   * Notification pipeline:
   * 1) Android bridge (APK WebView → real system notification)
   * 2) Service Worker showNotification (Android Chrome PWA)
   * 3) plain Notification API
   * 4) in-app toast fallback
   */
  function notify(title, body) {
    try {
      if (window.AndroidNotify && typeof window.AndroidNotify.notify === "function") {
        window.AndroidNotify.notify(String(title), String(body));
        return;
      }
    } catch (e) { /* fall through */ }
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
          navigator.serviceWorker.ready
            .then(reg => reg.showNotification(title, { body, icon: "icons/icon-192.png" }))
            .catch(() => { try { new Notification(title, { body }); } catch (e) { toast(title); } });
          return;
        }
      } catch (e) { /* fall through */ }
      try { new Notification(title, { body }); return; } catch (e) { /* fall through */ }
    }
    toast(title + (body ? " — " + body : ""));
  }
  window.__notify = notify; // small test hook

  function requestNotifications() {
    // APK: Android bridge handles the real permission — just confirm
    if (window.AndroidNotify && window.AndroidNotify.supported && window.AndroidNotify.supported()) {
      state.settings.reminderEnabled = true; S.save();
      toast("System notifications enabled ✓");
      renderSettings();
      return;
    }
    if (!("Notification" in window)) { toast("Notifications not supported here"); return; }
    Notification.requestPermission().then(p => {
      if (p === "granted") { toast("Notifications enabled 🔔"); state.settings.reminderEnabled = true; S.save(); renderSettings(); }
      else toast("Permission denied — reminders will show as in-app alerts");
    });
  }

  function remindersTick() {
    const st = state.settings;
    const today = S.todayStr();
    const now = new Date();
    const hhmm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");

    if (st.reminderEnabled && hhmm === st.dailyReminderTime && !state.notified["daily-" + today]) {
      const sum = daySummary(today);
      if (sum.total > 0 && sum.unmarked > 0) {
        notify("📚 Time to mark attendance", `${sum.unmarked} class(es) still unmarked for today.`);
        state.notified["daily-" + today] = 1; S.save();
      } else if (sum.total > 0) {
        state.notified["daily-" + today] = 1; S.save();
      }
    }
    if (st.remindExams) (state.exams || []).forEach(e => {
      if (e.remind && e.date === today && !state.notified["exam-" + e.id + "-" + today]) {
        notify("📝 " + e.title, (e.syllabus ? e.syllabus + " · " : "") + "Today!");
        state.notified["exam-" + e.id + "-" + today] = 1; S.save();
      }
    });
    if (st.remindProjects) state.subjects.forEach(sub => (sub.projects || []).forEach(p => {
      if (p.remind && p.due && !state.notified["proj-" + p.id + "-" + today] &&
          (p.due === today || p.due === S.ymd(S.addDays(now, 1)))) {
        notify("📂 " + p.title, (p.due === today ? "Due today" : "Due tomorrow") + " · " + sub.code);
        state.notified["proj-" + p.id + "-" + today] = 1; S.save();
      }
    }));
    state.subjects.forEach(sub => {
      [...(sub.grade.labTests || []), ...(sub.grade.assignments || []), ...(sub.grade.surprise || [])].forEach(t => {
        const d = t.date || t.due;
        const k = "item-" + (t.id || "") + "-" + today;
        if (d === today && !state.notified[k]) {
          notify("🧪 " + (t.name || "Test"), "Today · " + sub.code);
          state.notified[k] = 1; S.save();
        }
      });
    });
  }

  function setupPWA() {
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
    window.addEventListener("beforeinstallprompt", e => {
      e.preventDefault();
      deferredInstall = e;
      if ($("#page-install") && $("#page-install").classList.contains("active")) renderInstall();
    });
  }

  /* ============================================================
     INIT
     ============================================================ */
  function bindGlobal() {
    $$(".tab").forEach(t => t.onclick = () => showPage(t.dataset.nav));
    $$("[data-go]").forEach(b => b.onclick = () => showPage(b.dataset.go));
    $$("[data-back]").forEach(b => b.onclick = () => showPage(b.dataset.back));
    $("#theme-btn").onclick = e => {
      // the header box opens the full 7-theme picker
      e.stopPropagation();
      toggleThemePop();
    };
    document.addEventListener("click", e => {
      const pop = $("#theme-pop");
      if (pop && !pop.classList.contains("hidden") &&
          !pop.contains(e.target) && !e.target.closest("#theme-btn")) {
        pop.classList.add("hidden");
      }
    });
    $("#exam-fab").onclick = () => openExamModal(null);
    $("#holiday-fab").onclick = () => openHolidayModal();
    $("#project-fab").onclick = () => openProjectModal(state.subjects[0]);
    $("#wsfull-download").onclick = () => { WS.download(currentWsMonday || uiWeek || defaultWeek()); toast("PNG downloaded ⤓"); };
  }

  function init() {
    state = S.load();
    applyTheme();
    uiDate = defaultDate();
    uiWeek = defaultWeek();
    waWeek = S.anchorWeek();
    const p = state.profile;
    $("#term-sub").textContent = `${p.institute} · ${S.fmtDate(p.start).replace(/ \d{4}$/, "")} – ${S.fmtDate(p.end)}`;
    bindGlobal();
    bindCheckin();
    bindSchedule();
    // delegated listeners — bound ONCE (bodies re-render inside)
    $("#grades-body").addEventListener("input", onGradeInput);
    bindProjectActions($("#grades-body"));
    bindProjectActions($("#projects-body"));
    renderQuote();
    renderCheckin();
    setupPWA();
    remindersTick();
    setInterval(remindersTick, 15000);
    setInterval(() => {
      if ($("#page-checkin").classList.contains("active")) renderCheckin();
    }, 60000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
