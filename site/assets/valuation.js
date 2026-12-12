// Valuation pages: P/E vs its own history, from worldperatio.com via scripts/build_valuation.py.
// valuation.html (body data-set="indexes"): major indexes -> data/valuation.json, with a world map.
// sectors.html   (body data-set="sectors"): S&P 500 sectors -> data/valuation_sectors.json, with a bar chart.
(function () {
  const SET = document.body.dataset.set === "sectors" ? "sectors" : "indexes";
  const FILE = SET === "sectors" ? "data/valuation_sectors.json" : "data/valuation.json";
  const SECTOR_TH = {
    "Information Technology": "เทคโนโลยีสารสนเทศ", "Communication Services": "บริการสื่อสาร",
    "Consumer Discretionary": "สินค้าฟุ่มเฟือย", "Consumer Staples": "สินค้าจำเป็น", "Energy": "พลังงาน",
    "Financials": "การเงิน", "Health Care": "สุขภาพ", "Industrials": "อุตสาหกรรม", "Materials": "วัสดุ",
    "Real Estate": "อสังหาริมทรัพย์", "Utilities": "สาธารณูปโภค", "S&P 500 Index": "ทั้งดัชนี (เกณฑ์เทียบ)",
  };
  const BENCH = "SPY";   // on the sectors page the S&P 500 row is the yardstick
  const PERIODS = ["5", "10", "20"];
  const LEVELS = [   // from cheap to expensive; key = CSS suffix
    { key: "cheap", en: "Cheap", th: "ถูกมาก", rule: "≤ −2σ" },
    { key: "under", en: "Undervalued", th: "ถูก", rule: "−2σ ถึง −1σ" },
    { key: "fair", en: "Fair", th: "สมเหตุสมผล", rule: "−1σ ถึง +1σ" },
    { key: "over", en: "Overvalued", th: "แพง", rule: "+1σ ถึง +2σ" },
    { key: "exp", en: "Expensive", th: "แพงมาก", rule: "≥ +2σ" },
  ];
  const NA = { key: "na", en: "n/a", th: "ประวัติไม่ถึง", rule: "" };   // e.g. no 20-year history
  const levelOf = d => d == null ? NA : d <= -2 ? LEVELS[0] : d <= -1 ? LEVELS[1] : d < 1 ? LEVELS[2] : d < 2 ? LEVELS[3] : LEVELS[4];

  // flag -> ISO numeric id in countries-110m. Singapore and Hong Kong are too small for that map.
  const ISO = {
    us: "840", ca: "124", mx: "484", br: "076", ar: "032", cl: "152", co: "170", pe: "604",
    gb: "826", ie: "372", fr: "250", de: "276", it: "380", es: "724", nl: "528", be: "056", ch: "756",
    at: "040", dk: "208", se: "752", no: "578", pl: "616", gr: "300", tr: "792", il: "376", qa: "634",
    za: "710", in: "356", cn: "156", jp: "392", kr: "410", tw: "158", th: "764", my: "458", id: "360",
    ph: "608", vn: "704", au: "036", nz: "554",
  };
  const OFFMAP = { sg: 1, hk: 1 };
  // label position [lon, lat] (+ anchor lon, lat for a leader line) for countries that get a P/E label;
  // small European countries show their value on hover only.
  const LABEL = {
    us: [-99, 39], ca: [-104, 57], mx: [-102, 23], br: [-52, -10], ar: [-65, -34], cl: [-80, -27, -71, -27], co: [-74, 4],
    pe: [-86, -9, -75, -9.5], gb: [-24, 56, -2, 53.5], fr: [-22, 45, 2.5, 46.6], es: [-20, 37, -3.7, 40],
    de: [16, 59, 10.4, 51.2], it: [23, 37, 12.6, 42.6], tr: [35, 39], za: [24, -30], in: [78, 21], cn: [103, 35],
    jp: [147, 37, 138.5, 36.5], kr: [133, 42, 127.8, 36.4], au: [134, -25], id: [114, -1], th: [101, 16],
    nz: [173, -38], no: [-4, 66, 9, 61.5],
  };
  const US_MAP = "SPY";   // the US has several indexes; the map colour uses the S&P 500

  // indexes page: which rows the scatter and table show (the map always shows every country)
  const GROUPS = [["all", "ทั้งหมด"], ["major", "ดัชนีหลัก"], ["country", "รายประเทศ"]];
  let D, period = "5", group = "all";
  try { const p = localStorage.getItem("gmtd-val-period"); if (PERIODS.includes(p)) period = p; } catch (e) {}
  try { const g = localStorage.getItem("gmtd-val-group"); if (GROUPS.some(x => x[0] === g)) group = g; } catch (e) {}
  const shown = () => SET === "sectors" || group === "all" ? D.rows : D.rows.filter(r => (r.groups || []).includes(group));
  const byDev = (a, b) => (b.dev[period] ?? -99) - (a.dev[period] ?? -99);

  const f2 = v => v == null ? "–" : v.toFixed(2);
  const sig = v => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}σ`;
  const pctTxt = v => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}%`;
  const nameHTML = r => SET === "sectors" && SECTOR_TH[r.name]
    ? `${esc(r.name)} <span class="muted th">${SECTOR_TH[r.name]}</span>` : esc(r.name);
  const flagImg = r => SET === "sectors" ? "" : r.flag && (ISO[r.flag] || OFFMAP[r.flag])
    ? `<img class="flag" src="assets/vendor/flags/${r.flag}.svg" alt="" width="20" height="15">`
    : `<span class="globe" aria-hidden="true">🌐</span>`;
  const chip = (r, p) => { const L = levelOf(r.dev[p]); return `<span class="vchip v-${L.key}">${L.en}</span>`; };

  function tipHTML(r) {
    const L = levelOf(r.dev[period]);
    const rows = PERIODS.map(p => `<tr${p === period ? ' class="on"' : ""}><td>${p} ปี</td><td class="n">${f2(r.avg[p])}</td><td class="n">${sig(r.dev[p])}</td><td>${chip(r, p)}</td></tr>`).join("");
    const lowPE = r.pe < 5 ? `<div class="tt-n">⚠ P/E ต่ำผิดปกติ อาจเกิดจากกำไรผิดปกติของบางบริษัทในกอง</div>` : "";
    return `<div class="tt-h">${nameHTML(r)} <span class="muted">(${esc(r.code)})</span></div>
      <div>P/E <b>${f2(r.pe)}</b> · <span class="vchip v-${L.key}">${L.en}</span> เทียบ ${period} ปี (${L.th})</div>
      <table class="vtt"><tr><th></th><th>P/E เฉลี่ย</th><th>ห่าง</th><th></th></tr>${rows}</table>
      <div>ราคา ETF เทียบ SMA200: <b class="${r.trend >= 0 ? "pos" : "neg"}">${pctTxt(r.trend)}</b> ${r.trend >= 0 ? "(เหนือเส้น · ขาขึ้น)" : "(ใต้เส้น · ขาลง)"}</div>${lowPE}`;
  }
  function bindTip(el, r) {
    el.addEventListener("mousemove", ev => { Tip.show(tipHTML(r), ev); Tip.el.classList.add("wide"); });
    el.addEventListener("mouseleave", () => Tip.hide());
  }

  // ------------------------------------------------------------------ controls
  function renderControls() {
    const seg = document.getElementById("period");
    seg.innerHTML = PERIODS.map(p => `<button type="button" data-p="${p}" aria-pressed="${p === period}">${p} ปี</button>`).join("");
    seg.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      period = b.dataset.p;
      try { localStorage.setItem("gmtd-val-period", period); } catch (err) {}
      renderAll();
    };
    const gs = document.getElementById("group");
    if (gs) {
      gs.innerHTML = GROUPS.map(([k, t]) => `<button type="button" data-g="${k}" aria-pressed="${k === group}">${t} (${k === "all" ? D.rows.length : D.rows.filter(r => r.groups.includes(k)).length})</button>`).join("");
      gs.onclick = e => {
        const b = e.target.closest("button"); if (!b) return;
        group = b.dataset.g;
        try { localStorage.setItem("gmtd-val-group", group); } catch (err) {}
        gs.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x.dataset.g === group));
        renderScatter(); renderTable();
      };
    }
    document.getElementById("val-legend").innerHTML = LEVELS.map(L =>
      `<span title="${L.rule}"><i class="sw v-${L.key}"></i>${L.en} <span class="muted">${L.th}</span></span>`).join("");
  }

  // ------------------------------------------------------------------ map
  let world = null;
  async function renderMap() {
    const host = document.getElementById("vmap");
    document.getElementById("map-sub").textContent =
      `สีประเทศตามระยะห่างของ P/E จากค่าเฉลี่ย ${period} ปี · ตัวเลขคือ P/E ปัจจุบัน (ประเทศเล็กในยุโรปชี้เพื่อดู) · ประเทศสีขาวคือไม่มีข้อมูล`;
    if (!window.d3 || !window.topojson) { host.innerHTML = `<p class="muted">โหลดแผนที่ไม่สำเร็จ</p>`; return; }
    try { world = world || await getJSON("assets/vendor/countries-110m.json"); }
    catch (e) { host.innerHTML = `<p class="muted">โหลดแผนที่ไม่สำเร็จ: ${esc(e.message)}</p>`; return; }

    const W = 1000, H = 520;
    const countries = topojson.feature(world, world.objects.countries).features.filter(f => f.id !== "010");
    const proj = d3.geoNaturalEarth1().fitExtent([[10, 10], [W - 10, H - 10]],
      { type: "MultiPoint", coordinates: [[-128, -42], [152, -42], [-128, 62], [152, 62]] });
    const path = d3.geoPath(proj);

    // one row per country: a major-index row wins over the country-page row (US: the S&P 500)
    const byIso = {};
    for (const r of D.rows) {
      const iso = ISO[r.flag]; if (!iso) continue;
      if (r.flag === "us" && r.code !== US_MAP) continue;
      const cur = byIso[iso];
      if (!cur || (!cur.groups.includes("major") && r.groups.includes("major"))) byIso[iso] = r;
    }
    const g = [];
    g.push(countries.map(f => {
      const r = byIso[f.id];
      return r ? `<path class="land vc v-${levelOf(r.dev[period]).key}" data-code="${esc(r.code)}" d="${path(f)}"/>`
               : `<path class="land" d="${path(f)}"/>`;
    }).join(""));
    for (const r of Object.values(byIso)) {
      const c = LABEL[r.flag]; if (!c) continue;
      const [x, y] = proj([c[0], c[1]]);
      if (c[2] != null) {
        const [ax, ay] = proj([c[2], c[3]]);
        g.push(`<line class="leader" x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/><circle class="anchor" cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="2"/>`);
      }
      g.push(`<g class="vlab" data-code="${esc(r.code)}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})">
        <text y="-3">${esc(r.flag.toUpperCase())}</text><text class="v" y="12">${f2(r.pe)}</text></g>`);
    }
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="แผนที่โลกแสดงความถูกแพงของตลาดหุ้นตาม P/E">${g.join("")}</svg>`;
    const byCode = Object.fromEntries(D.rows.map(r => [r.code, r]));
    host.querySelectorAll("[data-code]").forEach(el => bindTip(el, byCode[el.dataset.code]));

    // side lists: indexes not tied to one country, and the US indexes not used for the map colour
    const item = r => `<div class="vreg" data-code="${esc(r.code)}">${flagImg(r)}<span class="nm">${esc(r.name)}</span>
      <span class="pe">${f2(r.pe)}</span>${chip(r, period)}</div>`;
    const regions = D.rows.filter(r => !ISO[r.flag]);   // regional / world, plus SG and HK (too small to draw)
    const us = D.rows.filter(r => r.flag === "us");
    document.getElementById("vregions").innerHTML = regions.map(item).join("") || `<p class="muted">–</p>`;
    document.getElementById("vus").innerHTML = us.map(item).join("");
    document.querySelectorAll(".vreg").forEach(el => bindTip(el, byCode[el.dataset.code]));
  }

  // ------------------------------------------------------------------ sector bars
  function renderBars() {
    const host = document.getElementById("vbars");
    document.getElementById("bars-sub").textContent =
      `P/E ห่างจากค่าเฉลี่ย ${period} ปีของแต่ละ sector กี่ σ · ขวา = แพงกว่าปกติ ซ้าย = ถูกกว่าปกติ · แถวเส้นประคือ S&P 500 ทั้งดัชนี`;
    const rows = [...D.rows].sort(byDev);
    const ROW = 34, M = { l: 300, r: 150, t: 26, b: 30 }, W = 1000, H = M.t + M.b + ROW * rows.length;
    const lim = Math.max(2.5, Math.ceil((d3.max(rows, r => Math.abs(r.dev[period])) + 0.3) * 2) / 2);
    const x = d3.scaleLinear([-lim, lim], [M.l, W - M.r]);
    const g = [];
    for (const [lo, hi, k] of [[-99, -2, "cheap"], [-2, -1, "under"], [1, 2, "over"], [2, 99, "exp"]]) {
      const a = Math.max(lo, -lim), b = Math.min(hi, lim);
      g.push(`<rect class="vband v-${k}" x="${x(a)}" width="${x(b) - x(a)}" y="${M.t}" height="${H - M.t - M.b}"/>`);
    }
    for (const t of d3.range(Math.ceil(-lim), Math.floor(lim) + 1)) {
      g.push(`<line class="grid${t === 0 ? " zero" : ""}" x1="${x(t)}" x2="${x(t)}" y1="${M.t - 4}" y2="${H - M.b}"/>`);
      g.push(`<text class="ax" x="${x(t)}" y="${H - M.b + 18}" text-anchor="middle">${t > 0 ? "+" : t < 0 ? "−" : ""}${Math.abs(t)}σ</text>`);
    }
    g.push(`<text class="corner" x="${M.l + 6}" y="${M.t - 8}">← ถูกกว่าปกติ</text><text class="corner" x="${W - M.r - 6}" y="${M.t - 8}" text-anchor="end">แพงกว่าปกติ →</text>`);
    rows.forEach((r, i) => {
      const d = r.dev[period], L = levelOf(d), yc = M.t + ROW * i + ROW / 2, x0 = x(0), x1 = x(d);
      const bench = r.code === BENCH;
      g.push(`<g class="vbar${bench ? " bench" : ""}" data-code="${esc(r.code)}">
        <rect class="hit" x="0" y="${yc - ROW / 2}" width="${W}" height="${ROW}"/>
        <text class="nm" x="${M.l - 12}" y="${yc + 4}" text-anchor="end">${esc(r.name)}${SECTOR_TH[r.name] && !bench ? ` <tspan class="th">${SECTOR_TH[r.name]}</tspan>` : ""}</text>
        <rect class="bar v-${L.key}" x="${Math.min(x0, x1).toFixed(1)}" y="${yc - 10}" width="${Math.max(2, Math.abs(x1 - x0)).toFixed(1)}" height="20" rx="3"/>
        <text class="val" x="${W - M.r + 10}" y="${yc + 4}">${sig(d)} · P/E ${f2(r.pe)}</text></g>`);
    });
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="ความถูกแพงของแต่ละ sector ใน S&P 500">${g.join("")}</svg>`;
    const byCode = Object.fromEntries(D.rows.map(r => [r.code, r]));
    host.querySelectorAll(".vbar").forEach(el => bindTip(el, byCode[el.dataset.code]));
  }

  // ------------------------------------------------------------------ scatter
  function renderScatter() {
    const host = document.getElementById("vscatter");
    const W = 1000, H = 560, M = { l: 64, r: 24, t: 20, b: 46 };
    const all = shown(), rows = all.filter(r => r.dev[period] != null);
    const missing = all.length - rows.length;
    const xMax = Math.max(6, Math.ceil(d3.max(rows, r => Math.abs(r.trend)) + 1));
    const YLIM = 4.5;   // points beyond ±4.5σ are pinned to the edge and say their real value
    // y range fits the data (at least ±2.5σ so every band shows), capped at ±4.5σ
    const devs = rows.map(r => r.dev[period]);
    const yLo = -Math.min(YLIM, Math.max(2.5, Math.ceil(-d3.min(devs) * 2) / 2 + 0.5));
    const yHi = Math.min(YLIM, Math.max(2.5, Math.ceil(d3.max(devs) * 2) / 2 + 0.5));
    const x = d3.scaleLinear([-xMax, xMax], [M.l, W - M.r]);
    const y = d3.scaleLinear([yLo, yHi], [H - M.b, M.t]);
    const rS = d3.scaleSqrt([0, d3.max(rows, r => r.pe)], [4, rows.length > 25 ? 15 : 22]);
    const g = [];

    // valuation bands (same colours as the levels, faint)
    const band = (lo, hi, k) => {
      const a = Math.max(lo, yLo), b = Math.min(hi, yHi); if (a >= b) return;
      g.push(`<rect class="vband v-${k}" x="${M.l}" width="${W - M.l - M.r}" y="${y(b).toFixed(1)}" height="${(y(a) - y(b)).toFixed(1)}"/>`);
    };
    band(-99, -2, "cheap"); band(-2, -1, "under"); band(1, 2, "over"); band(2, 99, "exp");
    for (const t of y.ticks(8)) {
      g.push(`<line class="grid${t === 0 ? " zero" : ""}" x1="${M.l}" x2="${W - M.r}" y1="${y(t)}" y2="${y(t)}"/>`);
      g.push(`<text class="ax" x="${M.l - 8}" y="${y(t) + 4}" text-anchor="end">${t > 0 ? "+" : ""}${t}σ</text>`);
    }
    for (const t of x.ticks(10)) {
      g.push(`<line class="grid${t === 0 ? " zero" : ""}" y1="${M.t}" y2="${H - M.b}" x1="${x(t)}" x2="${x(t)}"/>`);
      g.push(`<text class="ax" x="${x(t)}" y="${H - M.b + 17}" text-anchor="middle">${t > 0 ? "+" : ""}${t}%</text>`);
    }
    g.push(`<text class="axt" x="${(M.l + W - M.r) / 2}" y="${H - 6}" text-anchor="middle">ราคา ETF เทียบ SMA200 (%) →  ขาขึ้น</text>`);
    g.push(`<text class="axt" transform="translate(16,${(M.t + H - M.b) / 2}) rotate(-90)" text-anchor="middle">P/E ห่างจากค่าเฉลี่ย ${period} ปี (σ) →  แพง</text>`);
    // corner notes
    const fixed = [];   // corner notes: labels are pushed away from them
    const corner = (cx, cy, anchor, txt) => {
      g.push(`<text class="corner" x="${cx}" y="${cy}" text-anchor="${anchor}">${txt}</text>`);
      const w = txt.length * 9 + 8;
      fixed.push({ x: anchor === "end" ? cx - w / 2 : cx + w / 2, y: cy - 4, w, fixed: true });
    };
    corner(W - M.r - 8, M.t + 16, "end", "แพง · ขาขึ้น");
    corner(M.l + 8, M.t + 16, "start", "แพง · ขาลง");
    corner(W - M.r - 8, H - M.b - 8, "end", "ถูก · ขาขึ้น");
    corner(M.l + 8, H - M.b - 8, "start", "ถูก · ขาลง");

    // bubbles, biggest first so small ones stay on top
    const pts = rows.map(r => {
      const d = r.dev[period], pinned = d < yLo || d > yHi;
      return { r, cx: x(r.trend), cy: y(Math.max(yLo + 0.3, Math.min(yHi - 0.3, d))), rad: rS(Math.max(r.pe, 0)), pinned };
    }).sort((a, b) => b.rad - a.rad);
    // labels: start above each bubble, then nudge apart so codes don't overlap
    const labs = pts.map(p => {
      const txt = p.r.code + (p.pinned ? ` ${p.r.dev[period] < 0 ? "▼" : "▲"} ${sig(p.r.dev[period])}` : "");
      return { p, txt, w: txt.length * 7.4 + 6, tx: p.cx, ty: p.cy - p.rad - 8, x: p.cx, y: p.cy - p.rad - 8 };
    });
    for (let it = 0; it < 120; it++) {
      for (const L of labs) { L.x += (L.tx - L.x) * 0.1; L.y += (L.ty - L.y) * 0.1; }
      const all = [...labs, ...fixed];
      for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < all.length; j++) {
        const A = all[i], B = all[j], k = B.fixed ? 1 : 0.5;   // a fixed note never moves
        const ox = (A.w + B.w) / 2 - Math.abs(A.x - B.x), oy = 15 - Math.abs(A.y - B.y);
        if (ox > 0 && oy > 0) {
          if (oy < ox) { const s2 = (A.y <= B.y ? -1 : 1) * oy; A.y += s2 * k; if (!B.fixed) B.y -= s2 * k; }
          else { const s2 = (A.x <= B.x ? -1 : 1) * ox; A.x += s2 * k; if (!B.fixed) B.x -= s2 * k; }
        }
      }
    }
    for (const L of labs) { L.x = Math.max(M.l + L.w / 2, Math.min(W - M.r - L.w / 2, L.x)); L.y = Math.max(M.t + 12, Math.min(H - M.b - 4, L.y)); }
    const labOf = new Map(labs.map(L => [L.p, L]));
    for (const p of pts) {
      const L = levelOf(p.r.dev[period]);
      g.push(`<g class="vpt" data-code="${esc(p.r.code)}">
        <circle class="v-${L.key}" cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="${p.rad.toFixed(1)}"/>
      </g>`);
    }
    // labels after all bubbles so none is hidden under a bubble; a thin leader if it moved away
    for (const p of pts) {
      const L = labOf.get(p), dx = L.x - p.cx, dy = L.y + 4 - p.cy, far = Math.hypot(dx, dy) > p.rad + 16;
      g.push(`<g class="vpt" data-code="${esc(p.r.code)}">${far ? `<line class="vlead" x1="${p.cx.toFixed(1)}" y1="${p.cy.toFixed(1)}" x2="${L.x.toFixed(1)}" y2="${(L.y + 2).toFixed(1)}"/>` : ""}
        <text x="${L.x.toFixed(1)}" y="${(L.y + 4).toFixed(1)}">${esc(L.txt)}</text></g>`);
    }
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="กราฟความถูกแพงเทียบแนวโน้มของดัชนีหลัก">${g.join("")}</svg>`
      + (missing ? `<p class="muted note">${missing} รายการไม่แสดงเพราะประวัติ P/E ไม่ถึง ${period} ปี</p>` : "");
    const byCode = Object.fromEntries(rows.map(r => [r.code, r]));
    host.querySelectorAll(".vpt").forEach(el => bindTip(el, byCode[el.dataset.code]));
  }

  // ------------------------------------------------------------------ table
  function renderTable() {
    const rows = [...shown()].sort(byDev);
    const sel = p => p === period ? " sel" : "";
    const head = `<thead>
      <tr><th rowspan="2">${SET === "sectors" ? "Sector" : "ดัชนี"}</th><th rowspan="2">ETF</th><th rowspan="2" class="num">P/E</th>
        <th colspan="3" class="grp">ระดับ</th><th colspan="3" class="grp">P/E เฉลี่ย</th><th colspan="3" class="grp">ห่างจากค่าเฉลี่ย</th>
        <th rowspan="2" class="num">เทียบ SMA200</th></tr>
      <tr>${["c", "num", "num"].map(k => PERIODS.map(p => `<th class="${k}${sel(p)}">${p} ปี</th>`).join("")).join("")}</tr></thead>`;
    const body = rows.map(r => `<tr data-code="${esc(r.code)}"${r.code === BENCH && SET === "sectors" ? ' class="bench"' : ""}>
      <td class="nm">${flagImg(r)} ${nameHTML(r)}${r.pe < 5 ? ` <span class="warn" title="P/E ต่ำผิดปกติ">⚠</span>` : ""}</td>
      <td class="muted">${esc(r.code)}</td><td class="num"><b>${f2(r.pe)}</b></td>
      ${PERIODS.map(p => `<td class="c${sel(p)}">${chip(r, p)}</td>`).join("")}
      ${PERIODS.map(p => `<td class="num${sel(p)}">${f2(r.avg[p])}</td>`).join("")}
      ${PERIODS.map(p => `<td class="num${sel(p)}">${sig(r.dev[p])}</td>`).join("")}
      <td class="num ${r.trend >= 0 ? "pos" : "neg"}">${pctTxt(r.trend)}</td></tr>`).join("");
    const t = document.getElementById("vtable");
    t.innerHTML = head + `<tbody>${body}</tbody>`;
    const byCode = Object.fromEntries(D.rows.map(r => [r.code, r]));
    t.querySelectorAll("tbody tr").forEach(el => bindTip(el, byCode[el.dataset.code]));
  }

  function renderAll() {
    document.querySelectorAll("#period button").forEach(b => b.setAttribute("aria-pressed", b.dataset.p === period));
    if (SET === "sectors") renderBars(); else renderMap();
    renderScatter(); renderTable();
  }

  async function init() {
    try { D = await getJSON(FILE); }
    catch (e) {
      document.getElementById("asof").textContent = "โหลดข้อมูลไม่สำเร็จ";
      document.querySelector(".wrap").insertAdjacentHTML("afterbegin", `<p class="card">โหลดข้อมูลไม่สำเร็จ: ${esc(e.message)}</p>`);
      return;
    }
    const date = D.asOf ? thDate(D.asOf) : "–";
    document.getElementById("asof").innerHTML = `ข้อมูล P/E ณ <b>${date}</b> (เวลาสหรัฐฯ)`;
    const links = (D.sources || []).map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>`).join(", ");
    const src = `ที่มา: ${esc(D.source)} (${links}) · ข้อมูล ณ ${date} · ดึงข้อมูลเมื่อ ${new Date(D.fetchedAt).toLocaleString("th-TH-u-ca-gregory", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" })} น.`;
    document.getElementById("val-source").innerHTML = src;
    document.getElementById("foot").innerHTML = `${src} · ข้อมูลเพื่อการวิเคราะห์ ไม่ใช่คำแนะนำการลงทุน`;
    renderControls();
    renderAll();
  }
  init();
})();
