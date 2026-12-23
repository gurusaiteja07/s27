/* ============================================================
   charts.js — hand-rolled SVG charts (no external libs, offline)
   ring()  : progress ring (stats, hero)
   pie()   : attendance breakdown donut — rendered only when asked
   ============================================================ */
(function () {
  "use strict";

  function ring(pct, opts) {
    opts = opts || {};
    const size = opts.size || 86;
    const stroke = opts.stroke || 9;
    const color = opts.color || "var(--brand)";
    const track = opts.track || "var(--off)";
    const label = opts.label != null ? opts.label : (pct == null ? "—" : Math.round(pct) + "%");
    const sub = opts.sub || "";
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const p = pct == null ? 0 : Math.max(0, Math.min(100, pct));
    const dash = (p / 100) * c;
    const id = "rg" + Math.random().toString(36).slice(2, 8);
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="ring-svg" role="img" aria-label="${label}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
          stroke-linecap="round" stroke-dasharray="${dash} ${c - dash}"
          transform="rotate(-90 ${size / 2} ${size / 2})" style="animation: ringIn .9s cubic-bezier(.2,.8,.3,1) both">
          <animate attributeName="stroke-dasharray" from="0 ${c}" to="${dash} ${c - dash}" dur="0.9s" fill="freeze"/>
        </circle>
        <text x="50%" y="${sub ? "47%" : "50%"}" text-anchor="middle" dominant-baseline="central"
          font-size="${size * 0.22}" font-weight="800" fill="var(--ink)">${label}</text>
        ${sub ? `<text x="50%" y="66%" text-anchor="middle" font-size="${size * 0.11}" font-weight="600" fill="var(--muted)">${sub}</text>` : ""}
      </svg>`;
  }

  /**
   * Donut pie. segments: [{label, value, color}]
   * Animated sweep — only ever called when the user asks for it.
   */
  function pie(segments, opts) {
    opts = opts || {};
    const size = opts.size || 170;
    const stroke = opts.stroke || 26;
    const r = (size - stroke) / 2 - 2;
    const c = 2 * Math.PI * r;
    const total = segments.reduce((a, s) => a + s.value, 0);
    let offset = 0;
    const parts = segments.map((s, i) => {
      const frac = total > 0 ? s.value / total : 0;
      const len = frac * c;
      const seg = `
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none"
          stroke="${s.color}" stroke-width="${stroke}"
          stroke-dasharray="${Math.max(len - 2, 0)} ${c - Math.max(len - 2, 0)}"
          stroke-dashoffset="${-offset}"
          transform="rotate(-90 ${size / 2} ${size / 2})"
          style="opacity:0;animation: pieIn .5s ease ${i * 0.12}s forwards"/>`;
      offset += len;
      return seg;
    }).join("");
    const centerLabel = opts.centerLabel || String(total);
    const centerSub = opts.centerSub || "marked";
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Attendance pie chart">
        ${total === 0 ? `<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--off)" stroke-width="${stroke}"/>` : parts}
        <text x="50%" y="47%" text-anchor="middle" dominant-baseline="central" font-size="${size*0.19}" font-weight="800" fill="var(--ink)">${centerLabel}</text>
        <text x="50%" y="63%" text-anchor="middle" font-size="${size*0.095}" font-weight="600" fill="var(--muted)">${centerSub}</text>
      </svg>`;
  }

  const style = document.createElement("style");
  style.textContent = `
    @keyframes pieIn { from { opacity: 0; transform: scale(.6); transform-origin: center; } to { opacity: 1; transform: scale(1); } }
    @keyframes ringIn { from { opacity: .4; } to { opacity: 1; } }
  `;
  document.head.appendChild(style);

  window.Charts = { ring, pie };
})();
