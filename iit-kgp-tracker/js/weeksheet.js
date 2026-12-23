/* ============================================================
   weeksheet.js — auto-generated weekly vertical sheet
   (styled page in the app + downloadable PNG, like your
   timetable reference, with this week's tests listed)
   ============================================================ */
(function () {
  "use strict";
  const S = window.Store;

  const PERIODS = [
    { n: 1, start: "08:00", end: "08:55" },
    { n: 2, start: "09:00", end: "09:55" },
    { n: 3, start: "10:00", end: "10:55" },
    { n: 4, start: "11:00", end: "11:55" },
    { n: 5, start: "12:00", end: "12:55" },
    { n: 6, start: "14:00", end: "14:55" },
    { n: 7, start: "15:00", end: "15:55" },
    { n: 8, start: "16:00", end: "16:55" },
    { n: 9, start: "17:00", end: "17:55" }
  ];
  const LUNCH_AFTER = 5;

  function buildData(mondayStr) {
    const { mon, sun, monStr, sunStr } = S.weekRange(mondayStr);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = S.addDays(mon, i);
      const ds = S.ymd(d);
      const occ = S.sessionsForDate(ds);
      days.push({
        dateStr: ds,
        label: S.DAYS_LONG[d.getDay()].slice(0, 3).toUpperCase(),
        full: S.DAYS_LONG[d.getDay()],
        num: d.getDate(),
        month: S.MONTHS[d.getMonth()],
        isToday: ds === S.todayStr(),
        classes: occ,
        holiday: S.holidayFor(ds)
      });
    }
    const items = S.itemsBetween(monStr, sunStr);
    return {
      monStr, sunStr,
      title: "Week of " + S.fmtDate(monStr) + " – " + S.fmtDate(sunStr),
      profile: S.state.profile,
      days, items
    };
  }

  /* ---------------- HTML render ---------------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function renderHTML(data) {
    const p = data.profile;
    const daysHtml = data.days.map(d => {
      let body;
      if (d.holiday) {
        const cls = d.classes.length
          ? d.classes.map(c => classRow(c, true)).join("")
          : "";
        body = `<div class="ws-none">🎉 ${esc(d.holiday.name)}${d.classes.length ? "" : " — no classes"}</div>` + cls;
      } else if (d.classes.length === 0) {
        body = `<div class="ws-none">${d.num > 5 || d.label === "SAT" || d.label === "SUN" ? "Weekend / no classes" : "No classes"}</div>`;
      } else {
        body = d.classes.map(c => classRow(c, false)).join("");
      }
      return `
        <div class="ws-day">
          <div class="ws-day-label">${d.label}<small>${d.num} ${d.month}</small>${d.isToday ? '<small style="color:var(--brand);font-weight:800">TODAY</small>' : ""}</div>
          <div class="ws-day-body">${body}</div>
        </div>`;
    }).join("");

    const itemsHtml = data.items.length
      ? data.items.map(it => `
          <div class="ws-item">
            <span class="wsi-date">${S.parseYmd(it.date).getDate()} ${S.MONTHS[S.parseYmd(it.date).getMonth()]}</span>
            <span class="wsi-kind">${esc(it.kind)}</span>
            <span>
              <span class="wsi-title">${esc(it.title)}</span>
              ${it.subject ? `<span class="wsi-sub"> · ${esc(it.subject.code)}</span>` : ""}
              ${it.time ? `<span class="wsi-sub"> · ${S.fmtTime(it.time)}</span>` : ""}
            </span>
          </div>`).join("")
      : `<div class="ws-none">No tests, projects or deadlines this week. Enjoy the calm 🌊</div>`;

    return `
      <div class="ws-head">
        <div>
          <h3>${esc(p.term)} · Weekly Sheet</h3>
          <p>${esc(p.institute)} · ${esc(data.title)}</p>
        </div>
        <span class="ws-badge">${data.items.length} item${data.items.length === 1 ? "" : "s"} this week</span>
      </div>
      ${daysHtml}
      <div class="ws-section">
        <h4>📝 Tests, Projects &amp; Deadlines this week</h4>
        ${itemsHtml}
      </div>
      <div class="ws-foot">
        <span>Generated automatically · ${S.fmtDate(S.todayStr())}</span>
        <span>Spring 2027 Tracker</span>
      </div>`;
  }

  function classRow(occ, isHoliday) {
    const sub = occ.subject;
    return `
      <div class="ws-class" style="--sc:${sub.color}">
        <div>
          <div class="wsc-code">${esc(sub.code)}</div>
          <strong>${esc(sub.name)}</strong>
        </div>
        <span class="wsc-time">${S.timeRange(occ.start, occ.end)} · ${esc(occ.room)}</span>
      </div>`;
  }

  /* ---------------- PNG render ---------------- */
  const PALETTE = {
    bg: "#f4f5fa", card: "#ffffff", ink: "#14162b", ink2: "#4b4f66",
    muted: "#8a8fa8", line: "#e6e8f2", brand: "#4f46e5",
    kind: "#eef0ff", kindInk: "#4f46e5"
  };

  function hexA(hex, a) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** Draws the sheet on a canvas; returns {canvas, dataURL} */
  function renderCanvas(mondayStr, opts) {
    opts = opts || {};
    const scale = opts.scale || 2;
    const data = buildData(mondayStr);
    const W = 860, PAD = 30;
    const innerW = W - PAD * 2;
    const font = '600 15px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

    // measure
    let y = 0;
    const headerH = 96;
    y += 14 + headerH + 18;
    const dayRows = data.days.map(d => {
      const rows = d.classes.length ? d.classes : [null];
      const rowH = Math.max(58, rows.length * 46 + 16);
      const startY = y;
      y += rowH + 8;
      return { d, startY, rowH, rows };
    });
    y += 10;
    const itemsTop = y;
    const itemsH = 66 + Math.max(1, data.items.length) * 38 + 16;
    y += itemsH + 16;
    const footH = 34;
    const H = y + footH + 10;

    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    // background
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, W, H);

    // header
    const grad = ctx.createLinearGradient(PAD, 14, PAD + innerW, 14 + headerH);
    grad.addColorStop(0, "#312e81");
    grad.addColorStop(1, "#4f46e5");
    roundRect(ctx, PAD, 14, innerW, headerH, 18);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = '800 24px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(data.profile.term + " · Weekly Sheet", PAD + 24, 14 + 40);
    ctx.font = '500 15px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.fillText(data.profile.institute + "  ·  " + data.title, PAD + 24, 14 + 66);
    // badge
    const badge = data.items.length + " item" + (data.items.length === 1 ? "" : "s");
    ctx.font = '700 14px ui-sans-serif, system-ui, sans-serif';
    const bw = ctx.measureText(badge).width + 28;
    roundRect(ctx, PAD + innerW - bw - 20, 14 + headerH / 2 - 16, bw, 32, 16);
    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.3)";
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.fillText(badge, PAD + innerW - bw - 6, 14 + headerH / 2 + 5);

    // day rows
    dayRows.forEach(row => {
      const { d, startY, rowH } = row;
      // card
      roundRect(ctx, PAD, startY, innerW, rowH, 14);
      ctx.fillStyle = PALETTE.card;
      ctx.fill();
      ctx.strokeStyle = PALETTE.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      // day label
      roundRect(ctx, PAD, startY, 96, rowH, 14);
      ctx.fillStyle = d.isToday ? hexA(PALETTE.brand, .12) : "#f8f9fe";
      ctx.fill();
      if (!d.isToday) {
        // square off right side of label
        ctx.fillStyle = "#f8f9fe";
        ctx.fillRect(PAD + 82, startY, 14, rowH);
      }
      ctx.strokeStyle = PALETTE.line;
      ctx.beginPath();
      ctx.moveTo(PAD + 96, startY + 6);
      ctx.lineTo(PAD + 96, startY + rowH - 6);
      ctx.stroke();
      ctx.fillStyle = PALETTE.ink2;
      ctx.font = '800 15px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(d.label, PAD + 18, startY + rowH / 2 - 4);
      ctx.font = '500 13px ui-sans-serif, system-ui, sans-serif';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(d.num + " " + d.month, PAD + 18, startY + rowH / 2 + 16);

      const bodyX = PAD + 112;
      const bodyW = innerW - 112 - 14;
      let cy = startY + 10;
      if (d.holiday) {
        ctx.font = font;
        ctx.fillStyle = "#d97706";
        ctx.fillText("🎉 " + d.holiday.name + (d.classes.length ? "" : " — no classes"), bodyX, cy + 26);
        cy += 36;
      }
      if (d.classes.length === 0 && !d.holiday) {
        ctx.font = 'italic 500 14px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText((d.label === "SAT" || d.label === "SUN") ? "Weekend — no classes" : "No classes", bodyX, startY + rowH / 2 + 5);
      }
      d.classes.forEach(c => {
        const sub = c.subject;
        const chipH = 38;
        roundRect(ctx, bodyX, cy, bodyW, chipH, 9);
        ctx.fillStyle = hexA(sub.color, .14);
        ctx.fill();
        ctx.fillStyle = sub.color;
        ctx.fillRect(bodyX, cy + 4, 4, chipH - 8);
        ctx.fillStyle = sub.color;
        ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
        ctx.fillText(sub.code, bodyX + 14, cy + 15);
        ctx.fillStyle = PALETTE.ink;
        ctx.font = '700 14px ui-sans-serif, system-ui, sans-serif';
        const nameMax = bodyW - 260;
        let name = sub.name;
        while (ctx.measureText(name).width > nameMax && name.length > 6) name = name.slice(0, -2);
        if (name !== sub.name) name += "…";
        ctx.fillText(name, bodyX + 90, cy + 24);
        ctx.fillStyle = PALETTE.ink2;
        ctx.font = '600 13px ui-sans-serif, system-ui, sans-serif';
        const t = S.timeRange(c.start, c.end);
        const tt = t + " · " + c.room;
        ctx.fillText(tt, bodyX + bodyW - ctx.measureText(tt).width - 12, cy + 24);
        cy += 46;
      });
    });

    // tests section
    roundRect(ctx, PAD, itemsTop, innerW, itemsH, 14);
    ctx.fillStyle = "#f8f9fe";
    ctx.fill();
    ctx.strokeStyle = PALETTE.line;
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '800 17px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText("📝 Tests, Projects & Deadlines this week", PAD + 20, itemsTop + 34);
    let iy = itemsTop + 66;
    if (data.items.length === 0) {
      ctx.font = 'italic 500 14px ui-sans-serif, system-ui, sans-serif';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText("No tests, projects or deadlines this week.", PAD + 20, iy + 6);
    } else {
      data.items.forEach(it => {
        ctx.font = '800 13px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = PALETTE.brand;
        const dstr = S.parseYmd(it.date).getDate() + " " + S.MONTHS[S.parseYmd(it.date).getMonth()];
        ctx.fillText(dstr, PAD + 20, iy + 5);
        const dx = PAD + 20 + 78;
        // kind pill
        ctx.font = '800 10px ui-sans-serif, system-ui, sans-serif';
        const kw = ctx.measureText(it.kind.toUpperCase()).width + 14;
        roundRect(ctx, dx, iy - 9, kw, 19, 6);
        ctx.fillStyle = PALETTE.kind;
        ctx.fill();
        ctx.fillStyle = PALETTE.kindInk;
        ctx.fillText(it.kind.toUpperCase(), dx + 7, iy + 4);
        ctx.font = '700 14px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = PALETTE.ink;
        let title = it.title + (it.subject ? "  ·  " + it.subject.code : "");
        while (ctx.measureText(title).width > innerW - (dx - PAD) - 40 && title.length > 8) title = title.slice(0, -2);
        if (title !== it.title + (it.subject ? "  ·  " + it.subject.code : "")) title += "…";
        ctx.fillText(title, dx + kw + 10, iy + 5);
        iy += 38;
      });
    }

    // footer
    ctx.font = '500 12px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText("Generated automatically · " + S.fmtDate(S.todayStr()), PAD, H - 18);
    const f = "Spring 2027 Tracker";
    ctx.fillText(f, W - PAD - ctx.measureText(f).width, H - 18);

    return { canvas, data, dataURL: canvas.toDataURL("image/png") };
  }

  function download(mondayStr) {
    const { dataURL, data } = renderCanvas(mondayStr);
    const a = document.createElement("a");
    a.href = dataURL;
    a.download = "weekly-sheet-" + data.monStr + ".png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  window.WeekSheet = { buildData, renderHTML, renderCanvas, download, PERIODS, LUNCH_AFTER, esc };
})();
