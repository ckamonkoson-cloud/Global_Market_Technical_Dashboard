// Commodity page: prices, technicals, term structure, ratios, CFTC positioning, gold drivers,
// seasonality and the Thai gold price, from data/commodity.json written by scripts/build_commodity.py.
(function () {
  let D, byId, retSort = "1m", rrgGroup = "all", curvePick = "WTI", cotPick = "XAUUSD";
  const load = (k, ok, def) => { try { const v = localStorage.getItem("gmtd-cmd-" + k); return ok(v) ? v : def; } catch (e) { return def; } };
  const save = (k, v) => { try { localStorage.setItem("gmtd-cmd-" + k, v); } catch (e) {} };

  const WINS = [["1w", "1 สัปดาห์"], ["1m", "1 เดือน"], ["3m", "3 เดือน"], ["ytd", "YTD"], ["1y", "1 ปี"]];
  const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  const dpOf = v => Math.abs(v) >= 10 ? 2 : 3;
  const px = v => v == null ? "–" : v.toLocaleString("en-US", { minimumFractionDigits: dpOf(v), maximumFractionDigits: dpOf(v) });
  const pc = (v, dp = 1) => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(dp)}%`;
  const pp = (v, dp = 1) => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(dp)}%`;   // already in %
  const sg = (v, dp = 1, u = "") => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(dp)}${u}`;
  const baht = v => v == null ? "–" : Math.round(v).toLocaleString("en-US");
  const dirOf = v => v == null || Math.abs(v) < 1e-9 ? "flat" : v > 0 ? "up" : "down";
  const arrow = v => ({ up: "▲", down: "▼", flat: "■" })[dirOf(v)];
  const segHTML = (opts, cur, attr) => opts.map(([k, t]) => `<button type="button" data-${attr}="${k}" aria-pressed="${k === cur}">${t}</button>`).join("");
  function bindSeg(id, attr, fn) {
    document.getElementById(id).onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      document.querySelectorAll(`#${id} button`).forEach(x => x.setAttribute("aria-pressed", x === b));
      fn(b.dataset[attr]);
    };
  }
  const tip = (el, html) => {
    el.addEventListener("mousemove", ev => Tip.show(typeof html === "function" ? html() : html, ev));
    el.addEventListener("mouseleave", () => Tip.hide());
  };
  const heat = (v, lim) => {
    if (v == null) return "";
    const a = Math.min(1, Math.abs(v) / lim), k = Math.round(10 + a * 55);
    return `background: color-mix(in srgb, var(${v >= 0 ? "--up-fill" : "--down-fill"}) ${k}%, transparent)`;
  };
  const grpName = g => (D.groups.find(x => x.id === g) || {}).th || g;
  const nm = r => `<b>${esc(r.th)}</b>`;
  const short = r => esc(r.th.replace(/ \(.+\)$/, "").replace("น้ำมันดิบ ", ""));
  // a range bar: track lo..hi with a dot at pos (0-100)
  const rbar = pos => pos == null ? "" : `<svg class="rbar" viewBox="0 0 90 16" width="90" height="16"><line class="trk" x1="5" x2="85" y1="8" y2="8"/><circle class="now" cx="${(5 + pos / 100 * 80).toFixed(1)}" cy="8" r="5"/></svg>`;
  const pctTag = p => p == null ? "" : p >= 90 ? ` <span class="tag hot">สูงสุดขั้ว</span>` : p <= 10 ? ` <span class="tag os">ต่ำสุดขั้ว</span>` : "";
  const fillPick = (id, ids, cur, fn) => {
    const el = document.getElementById(id);
    el.innerHTML = D.groups.map(g => `<optgroup label="${esc(g.th)}">${D.rows.filter(r => r.group === g.id && ids.includes(r.id))
      .map(r => `<option value="${r.id}"${r.id === cur ? " selected" : ""}>${esc(r.th)}</option>`).join("")}</optgroup>`).join("");
    el.onchange = () => fn(el.value);
  };

  // ------------------------------------------------------------------ overview
  function renderToday() {
    const tiles = [];
    const add = (id, k) => { const r = byId[id]; if (r) tiles.push({ k: k || r.th, v: px(r.last), u: r.unit, c: r.chg["1d"], per: "1 วัน", spark: r.spark, sub: `${esc(r.source)} · ${thDate(r.date)}` }); };
    add("BRN", "น้ำมัน Brent"); add("XAUUSD"); add("HG"); add("NATGAS");
    const T = D.thai;
    if (T) tiles.push({ k: "ทองคำแท่งไทย (คำนวณ)", v: baht(T.price), u: "บาท", c: T.dec["1d"] && T.dec["1d"].total / 100, per: "1 วัน", spark: T.spark, sub: `96.5% ต่อบาททองคำ · ${thDate(T.date)}` });
    const I = D.index;
    if (I) tiles.push({ k: "DBC (ETF ดัชนีรวม)", v: I.last.toFixed(2), u: "$", c: I.chg["1d"], per: "1 วัน", spark: I.spark, sub: `${esc(I.source)} · ${thDate(I.date)}` });
    document.getElementById("tiles").innerHTML = tiles.map(t => `<div class="ctile">
      <div class="k">${t.k}</div><div class="v">${t.v}<small>${esc(t.u)}</small></div>
      <div class="d"><span class="${dirOf(t.c)}">${arrow(t.c)} ${pc(t.c, 2)}</span> ${t.per}</div>
      ${sparkSVG(t.spark, dirOf(t.c))}<div class="d muted">${t.sub}</div></div>`).join("");

    const R = D.rows, up = R.filter(r => r.trend === "UPTREND"), dn = R.filter(r => r.trend === "DOWNTREND");
    const s = [...R].filter(r => r.chg["1m"] != null).sort((a, b) => b.chg["1m"] - a.chg["1m"]);
    const back = R.filter(r => r.curve && r.curve.spread > 0).length, withCurve = R.filter(r => r.curve).length;
    const ex = R.filter(r => r.cot && r.cot.pct3y != null && (r.cot.pct3y >= 90 || r.cot.pct3y <= 10));
    document.getElementById("lead").innerHTML =
      `Uptrend <b>${up.length}</b> · Downtrend <b>${dn.length}</b> · Sideways <b>${R.length - up.length - dn.length}</b> จาก ${R.length} รายการ`
      + ` · 1 เดือนที่ผ่านมา ขึ้นมากสุด <b>${esc(s[0].th)}</b> ${pc(s[0].chg["1m"])} ลงมากสุด <b>${esc(s[s.length - 1].th)}</b> ${pc(s[s.length - 1].chg["1m"])}`
      + ` · backwardation ${back} จาก ${withCurve} รายการ`
      + (ex.length ? ` · สถานะกองทุนสุดขั้ว (3 ปี): ${ex.map(r => `${esc(r.th)} ${r.cot.pct3y >= 90 ? "ซื้อสุทธิสูง" : "ซื้อสุทธิต่ำ"}`).join(", ")}` : "");
  }

  // ------------------------------------------------------------------ board: price + technicals
  function renderBoard() {
    const rsiTag = v => v >= 70 ? ` <span class="tag ob">ซื้อมาก</span>` : v <= 30 ? ` <span class="tag os">ขายมาก</span>` : "";
    const zTag = z => z == null ? "" : Math.abs(z) >= 2 ? ` <span class="tag hot">ยืดมาก</span>` : Math.abs(z) >= 1.5 ? ` <span class="tag warm">ยืด</span>` : "";
    const head = `<thead><tr><th>สินค้า</th><th class="num">ราคา</th><th class="num">1 วัน</th><th class="num">1 เดือน</th><th class="num">YTD</th><th class="num">1 ปี</th>
      <th>Trend</th><th class="num">RSI</th><th class="num">ห่าง EMA200</th><th>กรอบ 52 สัปดาห์</th><th class="num">ผันผวน</th><th>3 เดือน</th></tr></thead>`;
    let body = "";
    for (const g of D.groups) {
      const rows = D.rows.filter(r => r.group === g.id); if (!rows.length) continue;
      body += `<tr class="grp"><td colspan="12">${esc(g.th)}</td></tr>`;
      body += rows.map(r => `<tr data-id="${r.id}"><td class="nm"><a href="chart.html?s=${encodeURIComponent(r.chart)}">${nm(r)}</a> <span class="muted">${esc(r.en)}</span>${r.stale ? ` <span class="tag warm">ข้อมูลเก่า</span>` : ""}${r.intraday ? ` <span class="tag warm" title="ดึงข้อมูลก่อนตลาดปิด ราคานี้ยังไม่ใช่ราคาปิด">ระหว่างวัน</span>` : ""}</td>
        <td class="num"><b>${px(r.last)}</b> <span class="muted unit">${esc(r.unit)}</span></td>
        ${["1d", "1m", "ytd", "1y"].map(k => `<td class="num"><span class="${dirOf(r.chg[k])}">${pc(r.chg[k])}</span></td>`).join("")}
        <td>${trendChip(r.trend)}</td><td class="num">${r.rsi.toFixed(0)}${rsiTag(r.rsi)}</td>
        <td class="num">${pp(r.dist200)} <span class="muted">(${r.z200 == null ? "–" : sg(r.z200, 1, "σ")})</span>${zTag(r.z200)}</td>
        <td class="rb">${rbar(r.pos52)} <span class="muted">${r.pos52 == null ? "" : Math.round(r.pos52) + "%"}</span></td>
        <td class="num">${r.vol20 == null ? "–" : r.vol20.toFixed(0) + "%"} <span class="muted ${r.volPct >= 80 ? "vhi" : ""}">${r.volPct == null ? "" : "(" + Math.round(r.volPct) + ")"}</span></td>
        <td class="spk">${sparkSVG(r.spark, dirOf(r.chg["1m"]))}</td></tr>`).join("");
    }
    const t = document.getElementById("t-board");
    t.innerHTML = head + `<tbody>${body}</tbody>`;
    t.querySelectorAll("tbody tr[data-id]").forEach(el => {
      const r = byId[el.dataset.id];
      tip(el, () => `<div class="tt-h">${esc(r.th)} <span class="muted">${esc(r.source)} · ${thDate(r.date)}</span></div>
        <div>ราคา ${px(r.last)} ${esc(r.unit)} · EMA50 ${px(r.ema50)} · EMA200 ${px(r.ema200)} · RSI ${r.rsi.toFixed(1)}</div>
        <div>1 สัปดาห์ ${pc(r.chg["1w"])} · 3 เดือน ${pc(r.chg["3m"])} · กรอบ 52 สัปดาห์ ${px(r.lo52)}–${px(r.hi52)}</div>
        <div>ความผันผวน 20 วัน ${r.vol20 == null ? "–" : r.vol20.toFixed(1) + "%"} ต่อปี · สูงกว่า ${r.volPct == null ? "–" : Math.round(r.volPct) + "%"} ของช่วง ~4 ปี</div>
        ${r.rolls != null ? `<div class="muted">เปลี่ยนสัญญา ${r.rolls} ครั้งในข้อมูล ~16 ปี</div>` : ""}
        <div class="muted">คลิกเพื่อเปิดกราฟเทคนิค (EMA, RSI, แนวรับแนวต้าน)</div>`);
    });
  }

  // ------------------------------------------------------------------ returns heatmap
  function renderReturns() {
    const rows = D.rows.filter(r => r.chg[retSort] != null).sort((a, b) => b.chg[retSort] - a.chg[retSort]);
    const lim = {}; for (const [k] of WINS) lim[k] = Math.max(0.02, ...D.rows.map(r => Math.abs(r.chg[k] || 0)));
    const head = `<thead><tr><th>สินค้า</th>${WINS.map(([k, t]) => `<th class="num${k === retSort ? " sel" : ""}"><button type="button" data-w="${k}">${t}${k === retSort ? " ▼" : ""}</button></th>`).join("")}</tr></thead>`;
    const body = rows.map((r, i) => `<tr><td class="nm" title="${esc(r.en)} · ${esc(grpName(r.group))}"><span class="rk">${i + 1}</span>${esc(r.th)}</td>
      ${WINS.map(([k]) => `<td class="num hm${k === retSort ? " sel" : ""}" style="${heat(r.chg[k], lim[k])}">${pc(r.chg[k])}</td>`).join("")}</tr>`).join("");
    const t = document.getElementById("t-returns");
    t.innerHTML = head + `<tbody>${body}</tbody>`;
    t.querySelectorAll("th button").forEach(b => b.onclick = () => { retSort = b.dataset.w; save("ret", retSort); renderReturns(); });
  }

  // ------------------------------------------------------------------ RRG
  function renderRRG() {
    const host = document.getElementById("ch-rrg");
    const ids = D.rows.filter(r => (rrgGroup === "all" || r.group === rrgGroup) && D.rrg[r.id]).map(r => r.id);
    const pts = ids.flatMap(c => D.rrg[c].pts);
    if (!pts.length) { host.innerHTML = `<p class="muted">ไม่มีข้อมูล</p>`; return; }
    const W = 560, H = 560, M = { l: 46, r: 30, t: 14, b: 38 };
    const ext = k => { const v = pts.map(p => p[k]); const d = Math.max(1.2, ...v.map(x => Math.abs(x - 100))) * 1.12; return [100 - d, 100 + d]; };
    const x = d3.scaleLinear(ext("x"), [M.l, W - M.r]), y = d3.scaleLinear(ext("y"), [H - M.b, M.t]);
    const g = [];
    const quad = [["Leading", 100, 200, 100, 200, "lead"], ["Weakening", 100, 200, 0, 100, "weak"], ["Lagging", 0, 100, 0, 100, "lag"], ["Improving", 0, 100, 100, 200, "imp"]];
    for (const [name, x0, x1, y0, y1, k] of quad) {
      const a = Math.max(x0, x.domain()[0]), b = Math.min(x1, x.domain()[1]), c = Math.max(y0, y.domain()[0]), d = Math.min(y1, y.domain()[1]);
      g.push(`<rect class="q-${k}" x="${x(a)}" y="${y(d)}" width="${x(b) - x(a)}" height="${y(c) - y(d)}"/>`);
      g.push(`<text class="corner" x="${x0 >= 100 ? W - M.r - 8 : M.l + 8}" y="${y0 >= 100 ? M.t + 16 : H - M.b - 8}" text-anchor="${x0 >= 100 ? "end" : "start"}">${name}</text>`);
    }
    for (const t of x.ticks(6)) g.push(`<text class="ax" x="${x(t)}" y="${H - M.b + 16}" text-anchor="middle">${t}</text>`);
    for (const t of y.ticks(6)) g.push(`<text class="ax" x="${M.l - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`);
    g.push(`<line class="mid" x1="${x(100)}" x2="${x(100)}" y1="${M.t}" y2="${H - M.b}"/><line class="mid" y1="${y(100)}" y2="${y(100)}" x1="${M.l}" x2="${W - M.r}"/>`);
    g.push(`<text class="axt" x="${(M.l + W - M.r) / 2}" y="${H - 6}" text-anchor="middle">RS-Ratio (แข็งกว่าตะกร้า →)</text>`);
    g.push(`<text class="axt" transform="translate(12,${(M.t + H - M.b) / 2}) rotate(-90)" text-anchor="middle">RS-Momentum (กำลังเร่งขึ้น →)</text>`);
    const labs = ids.map(c => { const t = D.rrg[c].pts, h = t[t.length - 1]; return { c, x: x(h.x) + 7, y: y(h.y) + 4 }; }).sort((a, b) => a.y - b.y);
    for (let it = 0; it < 40; it++) for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) {
      const A = labs[i], B = labs[j];
      if (Math.abs(A.x - B.x) < 60 && Math.abs(A.y - B.y) < 13) { const d = (13 - Math.abs(A.y - B.y)) / 2; if (A.y <= B.y) { A.y -= d; B.y += d; } else { A.y += d; B.y -= d; } }
    }
    const labAt = Object.fromEntries(labs.map(L => [L.c, L]));
    for (const c of ids) {
      const tail = D.rrg[c].pts, hd = tail[tail.length - 1], q = D.rrg[c].quadrant;
      const path = d3.line().x(p => x(p.x)).y(p => y(p.y)).curve(d3.curveCatmullRom)(tail);
      g.push(`<g class="rs q-${q}" data-c="${c}"><path d="${path}"/>
        ${tail.slice(0, -1).map(p => `<circle class="tp" cx="${x(p.x)}" cy="${y(p.y)}" r="2"/>`).join("")}
        <circle class="hd" cx="${x(hd.x)}" cy="${y(hd.y)}" r="5"/><text x="${labAt[c].x.toFixed(1)}" y="${labAt[c].y.toFixed(1)}">${short(byId[c])}</text></g>`);
    }
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="RRG สินค้าโภคภัณฑ์เทียบตะกร้าถ่วงเท่ากัน">${g.join("")}</svg>`;
    host.querySelectorAll(".rs").forEach(el => {
      const c = el.dataset.c, R = D.rrg[c], hd = R.pts[R.pts.length - 1];
      tip(el, `<div class="tt-h">${esc(byId[c].th)}</div><div>${R.quadrant} · RS-Ratio ${hd.x.toFixed(2)} · RS-Momentum ${hd.y.toFixed(2)}</div>
        <div class="muted">รายสัปดาห์ ถึง ${thDate(hd.d)} · หาง ${R.pts.length} สัปดาห์</div>`);
      el.addEventListener("mouseenter", () => host.classList.add("hl"));
      el.addEventListener("mouseleave", () => host.classList.remove("hl"));
    });
  }

  // ------------------------------------------------------------------ term structure
  function renderCurve() {
    const rows = D.rows.filter(r => r.curve);
    const lim = 4;   // % at full bar length; larger spreads (natural gas in winter) are clipped
    const sbar = v => {   // diverging bar around zero: + backwardation (right), − contango (left)
      const w = 110, c = w / 2, len = Math.min(1, Math.abs(v) / lim) * (c - 4);
      return `<svg class="sbar" viewBox="0 0 ${w} 14" width="${w}" height="14"><line class="z" x1="${c}" x2="${c}" y1="0" y2="14"/>
        <rect class="${v >= 0 ? "bw" : "ct"}" x="${(v >= 0 ? c : c - len).toFixed(1)}" y="3" width="${Math.max(1.5, len).toFixed(1)}" height="8" rx="2"/></svg>`;
    };
    const head = `<thead><tr><th>สินค้า</th><th class="num">สัญญาใกล้</th><th class="num">สัญญาถัดไป</th><th class="num">ส่วนต่าง</th><th>ภาวะ</th>
      <th class="num">เทียบ 3 ปี</th><th class="num">1 เดือนก่อน</th><th class="num">1 ปีก่อน</th><th class="num">ราคา 1 ปี</th><th class="num">ถือสัญญา 1 ปี</th></tr></thead>`;
    let body = "";
    for (const g of D.groups) {
      const rs = rows.filter(r => r.group === g.id); if (!rs.length) continue;
      body += `<tr class="grp"><td colspan="10">${esc(g.th)}</td></tr>`;
      body += rs.map(r => {
        const C = r.curve, st = C.spread > 0.05 ? `<span class="tag bw">Backwardation</span>` : C.spread < -0.05 ? `<span class="tag ct">Contango</span>` : `<span class="muted">ราบ</span>`;
        return `<tr data-id="${r.id}"><td class="nm">${nm(r)}</td><td class="num">${px(C.f1)}</td><td class="num">${px(C.f2)}</td>
          <td class="num">${sbar(C.spread)} <b>${pp(C.spread, 2)}</b></td><td>${st}</td>
          <td class="rb">${rbar(C.pct3y)} <span class="muted">${C.pct3y == null ? "" : Math.round(C.pct3y) + "%"}</span></td>
          <td class="num">${pp(C.ago1m, 2)}</td><td class="num">${pp(C.ago1y, 2)}</td>
          <td class="num"><span class="${dirOf(r.chg["1y"])}">${pc(r.chg["1y"])}</span></td>
          <td class="num"><span class="${dirOf(r.tr && r.tr["1y"])}">${r.tr && r.group !== "precious" ? pc(r.tr["1y"]) : "–"}</span></td></tr>`;
      }).join("");
    }
    const t = document.getElementById("t-curve");
    t.innerHTML = head + `<tbody>${body}</tbody>`;
    t.querySelectorAll("tbody tr[data-id]").forEach(el => {
      const r = byId[el.dataset.id], C = r.curve;
      tip(el, () => `<div class="tt-h">${esc(r.th)} <span class="muted">${esc(C.sym)} · ${thDate(C.date)}</span></div>
        <div>สัญญาใกล้ ${px(C.f1)} · สัญญาถัดไป ${px(C.f2)} ${esc(r.unit)} · ส่วนต่าง ${pp(C.spread, 2)}</div>
        <div>ช่วง 3 ปี ${pp(C.lo3y, 2)} ถึง ${pp(C.hi3y, 2)} · วันนี้สูงกว่า ${C.pct3y == null ? "–" : Math.round(C.pct3y) + "%"} ของวัน</div>
        ${r.tr && r.group !== "precious" ? `<div>ราคา 1 ปี ${pc(r.chg["1y"])} · ถือสัญญาและเลื่อนสัญญา 1 ปี ${pc(r.tr["1y"])} → roll yield ราว ${pp(100 * ((1 + r.tr["1y"]) / (1 + r.chg["1y"]) - 1))}</div>` : ""}
        <div class="muted">คลิกเพื่อดูกราฟย้อนหลังด้านล่าง</div>`);
      el.onclick = () => { curvePick = r.id; save("curve", r.id); document.getElementById("curve-pick").value = r.id; renderCurveChart(); };
    });
    fillPick("curve-pick", rows.map(r => r.id), curvePick, v => { curvePick = v; save("curve", v); renderCurveChart(); });
    renderCurveChart();
  }
  function renderCurveChart() {
    const H = D.termHist, v = H && H.v[curvePick]; if (!v) return;
    const r = byId[curvePick];
    lineChart("ch-curve", H.dates, [{ name: `${r.th}: สัญญาใกล้ ÷ สัญญาถัดไป − 1`, v }], {
      W: 1000, H: 220, compact: true, zero: true, noLegend: true, yFmt: t => `${t}%`, vFmt: x => pp(x, 2), dateFmt: thDate,
      label: `ส่วนต่างสัญญาใกล้กับสัญญาถัดไปของ ${r.th}` });
  }

  // ------------------------------------------------------------------ ratios (small multiples)
  function renderRatios() {
    const host = document.getElementById("multiples");
    host.innerHTML = D.ratios.map(R => `<div class="mini"><h3>${esc(R.name)} <span class="muted">${R.last.toFixed(R.dp)}</span></h3>
      <p class="rmeta">${esc(R.unit)} · เปอร์เซ็นไทล์ 10 ปี <b>${R.pct == null ? "–" : Math.round(R.pct) + "%"}</b>${pctTag(R.pct)} · 1 ปี ${sg(R.chg1y, R.dp)}</p>
      <div class="cchart" id="r-${R.id}"></div><p class="rnote muted">${esc(R.note)}</p></div>`).join("");
    for (const R of D.ratios) {
      lineChart("r-" + R.id, R.dates, [{ name: R.name, v: R.v, cls: "s1" }, { name: "ค่าเฉลี่ย 10 ปี", v: R.v.map(() => R.avg), cls: "ref" }], {
        W: 380, H: 180, compact: true, noLegend: true, yearEvery: 2, zero: R.id === "brentwti",
        yFmt: t => t, vFmt: (x, s) => x.toFixed(R.dp), dateFmt: thDate, label: R.name });
    }
  }

  // ------------------------------------------------------------------ COT
  function renderCOT() {
    const rows = D.rows;
    document.getElementById("cot-sub").innerHTML = `Managed money (กองทุนเก็งกำไร) สถานะซื้อสุทธิเป็น % ของ open interest · ข้อมูล ณ วันอังคาร ${thDate(D.cotDate)} (CFTC ประกาศวันศุกร์) · เปอร์เซ็นไทล์เทียบ 3 ปี: ใกล้ 0% หรือ 100% = สุดขั้ว มักใกล้จุดกลับตัว`;
    const head = `<thead><tr><th>สินค้า</th><th class="num">ซื้อสุทธิ</th><th>เทียบ 3 ปี</th><th class="num">ช่วง 3 ปี</th><th class="num">1 สัปดาห์</th><th class="num">4 สัปดาห์</th>
      <th class="num">สัญญาซื้อ</th><th class="num">สัญญาขาย</th></tr></thead>`;
    let body = "";
    for (const g of D.groups) {
      const rs = rows.filter(r => r.group === g.id); if (!rs.length) continue;
      body += `<tr class="grp"><td colspan="8">${esc(g.th)}</td></tr>`;
      body += rs.map(r => {
        const T = r.cot;
        if (!T) return `<tr><td class="nm">${nm(r)}</td><td colspan="7" class="muted">${esc(r.cotNote || "ไม่มีข้อมูล")}</td></tr>`;
        return `<tr data-id="${r.id}"><td class="nm">${nm(r)}</td><td class="num"><b class="${dirOf(T.net)}">${pp(T.net)}</b></td>
          <td class="rb">${rbar(T.pct3y)} <span class="muted">${T.pct3y == null ? "" : Math.round(T.pct3y) + "%"}</span>${pctTag(T.pct3y)}</td>
          <td class="num muted">${pp(T.lo3y, 0)} ถึง ${pp(T.hi3y, 0)}</td>
          <td class="num">${sg(T.chg1w, 1, " pp")}</td><td class="num">${sg(T.chg4w, 1, " pp")}</td>
          <td class="num">${T.long.toLocaleString("en-US")}</td><td class="num">${T.short.toLocaleString("en-US")}</td></tr>`;
      }).join("");
    }
    const t = document.getElementById("t-cot");
    t.innerHTML = head + `<tbody>${body}</tbody>`;
    t.querySelectorAll("tbody tr[data-id]").forEach(el => {
      const r = byId[el.dataset.id], T = r.cot;
      tip(el, () => `<div class="tt-h">${esc(r.th)} <span class="muted">CFTC · ${thDate(T.date)}</span></div>
        <div>Managed money ซื้อ ${T.long.toLocaleString("en-US")} ขาย ${T.short.toLocaleString("en-US")} สัญญา · open interest ${T.oi.toLocaleString("en-US")}</div>
        <div>ซื้อสุทธิ ${pp(T.net)} ของ OI · สูงกว่า ${T.pct3y == null ? "–" : Math.round(T.pct3y) + "%"} ของสัปดาห์ใน 3 ปี</div>
        <div class="muted">คลิกเพื่อดูกราฟย้อนหลังด้านล่าง</div>`);
      el.onclick = () => { cotPick = r.id; save("cot", r.id); document.getElementById("cot-pick").value = r.id; renderCOTChart(); };
    });
    const ids = rows.filter(r => r.cot && D.cotHist && D.cotHist.v[r.id]).map(r => r.id);
    if (!ids.includes(cotPick)) cotPick = ids[0];
    fillPick("cot-pick", ids, cotPick, v => { cotPick = v; save("cot", v); renderCOTChart(); });
    renderCOTChart();
  }
  function renderCOTChart() {
    const H = D.cotHist, v = H && H.v[cotPick]; if (!v) return;
    const r = byId[cotPick];
    lineChart("ch-cot", H.dates, [{ name: `${r.th}: managed money ซื้อสุทธิ % ของ OI`, v }], {
      W: 1000, H: 220, compact: true, zero: true, noLegend: true, yFmt: t => `${t}%`, vFmt: x => pp(x), dateFmt: thDate,
      label: `สถานะซื้อสุทธิของกองทุนใน ${r.th}` });
  }

  // ------------------------------------------------------------------ gold drivers
  function renderGold() {
    const G = D.gold; if (!G) { document.getElementById("gold-lead").textContent = "ไม่มีข้อมูล"; return; }
    const o = { compact: true, noLegend: true, W: 520, H: 200, yearEvery: 2, dateFmt: thDate };
    lineChart("ch-gold", G.dates, [{ name: "ทองคำ ($/oz)", v: G.gold }], { ...o, yFmt: t => t.toLocaleString("en-US"), vFmt: x => x.toLocaleString("en-US", { maximumFractionDigits: 0 }), label: "ราคาทองคำรายสัปดาห์" });
    lineChart("ch-ry", G.dates, [{ name: "TIPS 10 ปี", v: G.ry, cls: "s2" }], { ...o, zero: true, yFmt: t => `${t}%`, vFmt: x => `${x.toFixed(2)}%`, label: "ดอกเบี้ยแท้จริง 10 ปี" });
    lineChart("ch-gcorr", G.corrDates, [{ name: "กับดอกเบี้ยแท้จริง", v: G.corrRy }, { name: "กับดอลลาร์", v: G.corrUsd }], {
      ...o, noLegend: false, zero: true, yDomain: [-1, 1], yFmt: t => t.toFixed(1), vFmt: x => sg(x, 2), label: "Correlation ทองคำกับดอกเบี้ยแท้จริงและดอลลาร์" });
    lineChart("ch-gfit", G.fitDates, [{ name: "ราคาจริง", v: G.actual }, { name: "ราคาที่ปัจจัยอธิบาย (fit 3 ปี)", v: G.fitted }], {
      ...o, noLegend: false, yearEvery: 1, yFmt: t => t.toLocaleString("en-US"), vFmt: x => x.toLocaleString("en-US", { maximumFractionDigits: 0 }), label: "ราคาทองจริงเทียบราคาจากแบบจำลอง" });
    document.getElementById("fit-note").textContent = `(fit ${thDate(G.fitFrom)} ถึงปัจจุบัน · R² ${G.r2.toFixed(2)})`;
    const g = G.gold[G.gold.length - 1];
    document.getElementById("gold-lead").innerHTML =
      `ดอกเบี้ยแท้จริง 10 ปี <b>${G.ryLast.toFixed(2)}%</b> (${thDate(G.ryDate)}, ${sg(G.ryChg1y, 2, " pp")} ใน 1 ปี)`
      + ` · correlation 52 สัปดาห์: ทองกับดอกเบี้ยแท้จริง <b>${sg(G.corrRyLast, 2)}</b> ทองกับดอลลาร์ <b>${sg(G.corrUsdLast, 2)}</b> (ติดลบ = สวนทางตามตำรา)`
      + `<br>สมการช่วง ${G.oldFrom.slice(0, 4)}–${G.oldTo.slice(0, 4)}: ดอกเบี้ยแท้จริง +1 pp → ทอง ${sg(G.oldBRy, 0, "%")} · ถ้าความสัมพันธ์แบบเดิมยังใช้ได้ ราคาทองวันนี้ควรอยู่ราว <b>$${G.oldNow.toLocaleString("en-US")}</b> เทียบราคาจริง $${g.toLocaleString("en-US", { maximumFractionDigits: 0 })}`
      + ` · สมการ 3 ปีล่าสุด: +1 pp → ทอง ${sg(G.bRy, 0, "%")} (R² ${G.r2.toFixed(2)}) ราคาจริงสูงกว่าที่สมการนี้อธิบาย ${sg(G.resid, 1, "%")}`
      + (G.bRy > 0 && G.oldBRy < 0 ? ` · <b>ความสัมพันธ์กลับทิศ:</b> ช่วงหลังทองขึ้นพร้อมดอกเบี้ยแท้จริง ราคาทองจึงขึ้นกับปัจจัยอื่นนอกจากดอกเบี้ยแท้จริงและดอลลาร์มากกว่าในอดีต` : "");
  }

  // ------------------------------------------------------------------ seasonality
  function renderSeason() {
    const S = D.season, ids = D.rows.map(r => r.id).filter(id => S[id]);
    if (!ids.length) return;
    const cur = new Date().getMonth();
    const yrs = ids.map(id => S[id].from).filter(Boolean);
    document.getElementById("season-sub").innerHTML = `ผลตอบแทนเฉลี่ยของแต่ละเดือน ${Math.min(...yrs)}–${S[ids[0]].to} (ตัดช่องว่างการเปลี่ยนสัญญา) · กรอบ = เดือนปัจจุบัน · ชี้ที่ช่องเพื่อดูว่าขึ้นกี่ปีจากกี่ปี`;
    const head = `<thead><tr><th>สินค้า</th>${MONTHS.map((m, i) => `<th class="num${i === cur ? " sel" : ""}">${m}</th>`).join("")}</tr></thead>`;
    let body = "";
    for (const g of D.groups) {
      const rs = ids.filter(id => byId[id].group === g.id); if (!rs.length) continue;
      body += `<tr class="grp"><td colspan="13">${esc(g.th)}</td></tr>`;
      body += rs.map(id => `<tr><td class="nm">${nm(byId[id])}</td>${S[id].months.map((m, i) =>
        `<td class="num hm${i === cur ? " sel" : ""}" style="${heat(m.avg, 6)}" data-tip="${esc(byId[id].th)} · ${MONTHS[i]}: เฉลี่ย ${pp(m.avg)} · ขึ้น ${m.up == null ? "–" : Math.round(m.up) + "%"} ของ ${m.n} ปี (${S[id].from}–${S[id].to})">${m.avg == null ? "–" : sg(m.avg, 1)}</td>`).join("")}</tr>`).join("");
    }
    const t = document.getElementById("t-season");
    t.innerHTML = head + `<tbody>${body}</tbody>`;
    t.querySelectorAll("td[data-tip]").forEach(el => tip(el, `<div>${el.dataset.tip}</div>`));
  }

  // ------------------------------------------------------------------ Thai gold
  function renderThai() {
    const T = D.thai; if (!T) return;
    const d1 = T.dec["1d"];
    document.getElementById("thai-big").innerHTML = `<div class="k">ทองคำแท่ง 96.5% · บาทละ</div>
      <div class="v">${baht(T.price)} <small>บาท</small></div>
      <div class="d"><span class="${dirOf(d1 && d1.baht)}">${arrow(d1 && d1.baht)} ${d1 ? sg(d1.baht, 0) : "–"} บาท</span> จากวันก่อน · ทอง $${T.xau.toLocaleString("en-US", { minimumFractionDigits: 2 })} × ${T.thb.toFixed(3)} บาท/$ · ${thDate(T.date)}</div>`;
    const head = `<thead><tr><th>ช่วง</th><th class="num">เปลี่ยน (บาท)</th><th class="num">รวม</th><th class="num">จากราคาทองโลก</th><th class="num">จากค่าเงินบาท</th></tr></thead>`;
    const body = [["1d", "1 วัน"], ...WINS].map(([k, t]) => {
      const x = T.dec[k]; if (!x) return "";
      return `<tr><td>${t}</td><td class="num"><b class="${dirOf(x.baht)}">${sg(x.baht, 0)}</b></td><td class="num">${pp(x.total, 2)}</td>
        <td class="num"><span class="${dirOf(x.gold)}">${pp(x.gold, 2)}</span></td><td class="num"><span class="${dirOf(x.thb)}">${pp(x.thb, 2)}</span></td></tr>`;
    }).join("");
    document.getElementById("t-thai").innerHTML = head + `<tbody>${body}</tbody>`;
    lineChart("ch-thai", T.dates, [{ name: "ทองคำแท่งไทย (คำนวณ)", v: T.v }], {
      W: 560, H: 240, compact: true, noLegend: true, yFmt: t => t.toLocaleString("en-US"), vFmt: (x, s) => s ? baht(x) : `${baht(x)} บาท`, dateFmt: thDate,
      label: "ราคาทองคำแท่งไทยคำนวณ 3 ปี" });
  }

  async function init() {
    try { D = await getJSON("data/commodity.json"); }
    catch (e) {
      document.getElementById("asof").textContent = "โหลดข้อมูลไม่สำเร็จ";
      document.querySelector(".wrap").insertAdjacentHTML("afterbegin", `<p class="card">โหลดข้อมูลไม่สำเร็จ: ${esc(e.message)}</p>`);
      return;
    }
    byId = Object.fromEntries(D.rows.map(r => [r.id, r]));
    retSort = load("ret", v => WINS.some(w => w[0] === v), "1m");
    rrgGroup = load("rrg", v => v === "all" || D.groups.some(g => g.id === v), "all");
    curvePick = load("curve", v => byId[v] && byId[v].curve, "WTI");
    cotPick = load("cot", v => byId[v] && byId[v].cot, "XAUUSD");

    document.getElementById("asof").innerHTML = `ราคา ณ <b>${thDate(D.asOf)}</b> · COT ณ ${thDate(D.cotDate)}`;
    document.getElementById("today-src").textContent = "TradingView · กราฟย่อ 3 เดือนล่าสุด";
    const links = D.sources.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>`).join(", ");
    const fetched = new Date(D.generated).toLocaleString("th-TH-u-ca-gregory", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
    const src = `ที่มา: ${links} · ราคา ณ ${thDate(D.asOf)} · ประมวลผลเมื่อ ${fetched} น.`;
    document.getElementById("cmd-source").innerHTML = src;
    document.getElementById("foot").innerHTML = `${src} · ข้อมูลเพื่อการวิเคราะห์ ไม่ใช่คำแนะนำการลงทุน`;

    document.getElementById("rrg-group").innerHTML = segHTML([["all", "ทั้งหมด"], ...D.groups.map(g => [g.id, g.th])], rrgGroup, "g");
    bindSeg("rrg-group", "g", v => { rrgGroup = v; save("rrg", v); renderRRG(); });

    renderToday(); renderBoard(); renderReturns(); renderRRG(); renderCurve(); renderRatios(); renderCOT(); renderGold(); renderSeason(); renderThai();
  }
  init();
})();
