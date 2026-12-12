// FX page: ECB reference rates, the Fed broad dollar index and market technicals,
// from data/fx.json written by scripts/build_fx.py.
(function () {
  let D, byCcy, strWin = "1m", rrgGroup = "all", asiaWin = "1m", corrWin = "c60", broadYears = 2;
  const load = (k, ok, def) => { try { const v = localStorage.getItem("gmtd-fx-" + k); return ok(v) ? v : def; } catch (e) { return def; } };
  const save = (k, v) => { try { localStorage.setItem("gmtd-fx-" + k, v); } catch (e) {} };

  const WINS = [["1w", "1 สัปดาห์"], ["1m", "1 เดือน"], ["3m", "3 เดือน"], ["ytd", "YTD"], ["1y", "1 ปี"]];
  const GROUPS = [["all", "ทั้งหมด"], ["g10", "G10"], ["asia", "เอเชีย"], ["em", "ละตินอเมริกา"]];
  const FLAG = { USD: "us", EUR: "eu", JPY: "jp", GBP: "gb", CHF: "ch", CAD: "ca", AUD: "au", NZD: "nz", SEK: "se", NOK: "no",
    CNY: "cn", HKD: "hk", KRW: "kr", INR: "in", SGD: "sg", MYR: "my", IDR: "id", PHP: "ph", THB: "th", MXN: "mx", BRL: "br" };
  const flag = c => FLAG[c] ? `<img class="flag" src="assets/vendor/flags/${FLAG[c]}.svg" alt="" width="20" height="15">` : "";
  const pairFlags = p => `<span class="pflags">${flag(p.base)}${flag(p.quote)}</span>`;

  // number formats
  const dpOf = v => v >= 1000 ? 2 : v >= 100 ? 2 : v >= 10 ? 3 : 4;
  const rateTxt = v => v == null ? "–" : v.toLocaleString("en-US", { minimumFractionDigits: dpOf(v), maximumFractionDigits: dpOf(v) });
  const pc = (v, dp = 2) => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(dp)}%`;
  const pp = (v, dp = 2) => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(dp)}%`;   // already in %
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
  // diverging cell background: + = green, − = red, strength by |v| / lim
  const heat = (v, lim) => {
    if (v == null) return "";
    const a = Math.min(1, Math.abs(v) / lim), k = Math.round(10 + a * 55);
    return `background: color-mix(in srgb, var(${v >= 0 ? "--up-fill" : "--down-fill"}) ${k}%, transparent)`;
  };

  // ------------------------------------------------------------------ overview
  function renderToday() {
    const B = D.broad, P = id => D.pairs.find(p => p.id === id);
    const tiles = [{
      k: "Broad dollar", sub: `ดัชนี Fed · ${thDate(B.date)}`, v: B.last.toFixed(2), c: B.chg["1w"], per: "ใน 1 สัปดาห์",
      spark: B.values.slice(-63),
    }];
    for (const id of ["EURUSD", "USDJPY", "GBPUSD", "USDCNY", "USDTHB"]) {
      const p = P(id); if (!p) continue;
      tiles.push({ k: p.name, sub: `ECB · ${thDate(p.date)}`, v: rateTxt(p.rate), c: p.chg["1d"], per: "จากวันก่อน", spark: p.spark, flags: pairFlags(p) });
    }
    document.getElementById("tiles").innerHTML = tiles.map(t => `<div class="ctile">
      <div class="k">${t.flags || ""}${t.k}</div><div class="v">${t.v}</div>
      <div class="d"><span class="${dirOf(t.c)}">${arrow(t.c)} ${pc(t.c)}</span> ${t.per}</div>
      ${sparkSVG(t.spark, dirOf(t.c))}<div class="d muted">${t.sub}</div></div>`).join("");

    const s1m = Object.entries(D.strength["1m"]).sort((a, b) => b[1] - a[1]);
    const nm = c => `${c} (${byCcy[c].th})`;
    const thbA = D.asia.thbVsAsia["1m"];
    document.getElementById("lead").innerHTML =
      `Broad dollar ${B.last.toFixed(2)} (${thDate(B.date)}) ${pc(B.chg["1w"], 1)} ใน 1 สัปดาห์ · ${pc(B.chg.ytd, 1)} ตั้งแต่ต้นปี · สูงกว่า ${B.pct2y}% ของวันใน 2 ปี`
      + ` · 1 เดือนที่ผ่านมา สกุลที่แข็งที่สุด <b>${nm(s1m[0][0])}</b> ${pp(s1m[0][1], 1)} อ่อนที่สุด <b>${nm(s1m[s1m.length - 1][0])}</b> ${pp(s1m[s1m.length - 1][1], 1)} (เทียบค่าเฉลี่ยทุกสกุล)`
      + ` · บาท${thbA >= 0 ? "แข็งกว่า" : "อ่อนกว่า"}ตะกร้าเอเชีย ${pp(Math.abs(thbA), 1).replace("+", "")} ใน 1 เดือน`;
  }

  // ------------------------------------------------------------------ rate table (ECB)
  function renderRates() {
    const groupOf = p => byCcy[p.base === "USD" ? p.quote : p.base].group;
    const head = `<thead><tr><th>คู่เงิน</th><th class="num">อัตรา (ECB)</th><th class="num">1 วัน</th><th class="num">1 สัปดาห์</th>
      <th class="num">1 เดือน</th><th class="num">ตั้งแต่ต้นปี</th><th class="num">1 ปี</th><th class="num">ดอลลาร์ 1 ปี</th></tr></thead>`;
    let body = "";
    for (const [g, t] of GROUPS.slice(1)) {
      const rows = D.pairs.filter(p => groupOf(p) === g); if (!rows.length) continue;
      body += `<tr class="grp"><td colspan="8">${t}</td></tr>`;
      body += rows.map(p => {
        const other = p.base === "USD" ? p.quote : p.base, d1 = p.dollar1y;
        return `<tr><td class="nm">${pairFlags(p)}<b>${p.name}</b> <span class="muted">${byCcy[other].th}</span></td>
          <td class="num"><b>${rateTxt(p.rate)}</b></td>${["1d", "1w", "1m", "ytd", "1y"].map(k => `<td class="num">${pc(p.chg[k])}</td>`).join("")}
          <td class="num"><span class="${dirOf(d1)}">${d1 == null ? "–" : (d1 > 0 ? "แข็ง " : "อ่อน ") + pc(Math.abs(d1), 1).replace("+", "")}</span></td></tr>`;
      }).join("");
    }
    document.getElementById("t-rates").innerHTML = head + `<tbody>${body}</tbody>`;
  }

  // ------------------------------------------------------------------ broad dollar
  function renderBroad() {
    const B = D.broad, from = Math.max(0, B.dates.length - Math.round(252 * broadYears));
    lineChart("ch-broad", B.dates.slice(from), [{ name: "Broad dollar index", v: B.values.slice(from) }], {
      W: 1000, H: 220, compact: true, yFmt: t => t, vFmt: v => v.toFixed(2), dateFmt: thDate,
      label: "ดัชนีดอลลาร์เทียบคู่ค้า (Fed broad dollar index)" });
  }

  // ------------------------------------------------------------------ (1) currency strength
  function renderStrength() {
    const S = D.strength, codes = D.ccy.map(c => c.code);
    const rows = codes.filter(c => S[strWin][c] != null).sort((a, b) => S[strWin][b] - S[strWin][a]);
    const lim = {}; for (const [k] of WINS) lim[k] = Math.max(0.5, ...codes.map(c => Math.abs(S[k][c] || 0)));
    const head = `<thead><tr><th>สกุลเงิน</th>${WINS.map(([k, t]) => `<th class="num${k === strWin ? " sel" : ""}"><button type="button" data-w="${k}">${t}${k === strWin ? " ▼" : ""}</button></th>`).join("")}</tr></thead>`;
    const body = rows.map((c, i) => `<tr${c === "THB" ? ' class="thb"' : ""}><td class="nm" title="${byCcy[c].th}"><span class="rk">${i + 1}</span>${flag(c)} <b>${c}</b> <span class="muted th">${byCcy[c].th}</span></td>
      ${WINS.map(([k]) => `<td class="num hm${k === strWin ? " sel" : ""}" style="${heat(S[k][c], lim[k])}">${pp(S[k][c])}</td>`).join("")}</tr>`).join("");
    const t = document.getElementById("t-strength");
    t.innerHTML = head + `<tbody>${body}</tbody>`;
    t.querySelectorAll("th button").forEach(b => b.onclick = () => { strWin = b.dataset.w; save("str", strWin); renderStrength(); });
  }

  // ------------------------------------------------------------------ (5) RRG
  function renderRRG() {
    const host = document.getElementById("ch-rrg");
    const codes = D.ccy.filter(c => (rrgGroup === "all" || c.group === rrgGroup) && D.rrg[c.code]).map(c => c.code);
    const pts = codes.flatMap(c => D.rrg[c].pts);
    const W = 560, H = 560, M = { l: 46, r: 30, t: 14, b: 38 };
    const ext = (k) => { const v = pts.map(p => p[k]); const d = Math.max(1.2, ...v.map(x => Math.abs(x - 100))) * 1.12; return [100 - d, 100 + d]; };
    const x = d3.scaleLinear(ext("x"), [M.l, W - M.r]), y = d3.scaleLinear(ext("y"), [H - M.b, M.t]);
    const g = [];
    const quad = [["Leading", 100, 200, 100, 200, "lead"], ["Weakening", 100, 200, 0, 100, "weak"], ["Lagging", 0, 100, 0, 100, "lag"], ["Improving", 0, 100, 100, 200, "imp"]];
    for (const [name, x0, x1, y0, y1, k] of quad) {
      const a = Math.max(x0, x.domain()[0]), b = Math.min(x1, x.domain()[1]), c = Math.max(y0, y.domain()[0]), d = Math.min(y1, y.domain()[1]);
      g.push(`<rect class="q-${k}" x="${x(a)}" y="${y(d)}" width="${x(b) - x(a)}" height="${y(c) - y(d)}"/>`);
      const lx = x0 >= 100 ? W - M.r - 8 : M.l + 8, ly = y0 >= 100 ? M.t + 16 : H - M.b - 8;
      g.push(`<text class="corner" x="${lx}" y="${ly}" text-anchor="${x0 >= 100 ? "end" : "start"}">${name}</text>`);
    }
    for (const t of x.ticks(6)) g.push(`<text class="ax" x="${x(t)}" y="${H - M.b + 16}" text-anchor="middle">${t}</text>`);
    for (const t of y.ticks(6)) g.push(`<text class="ax" x="${M.l - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`);
    g.push(`<line class="mid" x1="${x(100)}" x2="${x(100)}" y1="${M.t}" y2="${H - M.b}"/><line class="mid" y1="${y(100)}" y2="${y(100)}" x1="${M.l}" x2="${W - M.r}"/>`);
    g.push(`<text class="axt" x="${(M.l + W - M.r) / 2}" y="${H - 6}" text-anchor="middle">RS-Ratio (แข็งกว่าตะกร้า →)</text>`);
    g.push(`<text class="axt" transform="translate(12,${(M.t + H - M.b) / 2}) rotate(-90)" text-anchor="middle">RS-Momentum (กำลังเร่งขึ้น →)</text>`);
    // head labels: start right of each head, then push apart vertically when they would overlap
    const labs = codes.map(c => { const t = D.rrg[c].pts, h = t[t.length - 1]; return { c, x: x(h.x) + 7, y: y(h.y) + 4 }; })
      .sort((a, b) => a.y - b.y);
    for (let it = 0; it < 40; it++) for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) {
      const A = labs[i], B = labs[j];
      if (Math.abs(A.x - B.x) < 34 && Math.abs(A.y - B.y) < 13) { const d = (13 - Math.abs(A.y - B.y)) / 2; if (A.y <= B.y) { A.y -= d; B.y += d; } else { A.y += d; B.y -= d; } }
    }
    const labAt = Object.fromEntries(labs.map(L => [L.c, L]));
    for (const c of codes) {
      const tail = D.rrg[c].pts, hd = tail[tail.length - 1], q = D.rrg[c].quadrant;
      const path = d3.line().x(p => x(p.x)).y(p => y(p.y)).curve(d3.curveCatmullRom)(tail);
      g.push(`<g class="rs q-${q}${c === "THB" ? " thb" : ""}" data-c="${c}"><path d="${path}"/>
        ${tail.slice(0, -1).map(p => `<circle class="tp" cx="${x(p.x)}" cy="${y(p.y)}" r="2"/>`).join("")}
        <circle class="hd" cx="${x(hd.x)}" cy="${y(hd.y)}" r="5"/><text x="${labAt[c].x.toFixed(1)}" y="${labAt[c].y.toFixed(1)}">${c}</text></g>`);
    }
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="RRG ค่าเงินเทียบตะกร้าทุกสกุล">${g.join("")}</svg>`;
    host.querySelectorAll(".rs").forEach(el => {
      const c = el.dataset.c, R = D.rrg[c], hd = R.pts[R.pts.length - 1];
      tip(el, `<div class="tt-h">${flag(c)} ${c} ${byCcy[c].th}</div><div>${R.quadrant} · RS-Ratio ${hd.x.toFixed(2)} · RS-Momentum ${hd.y.toFixed(2)}</div>
        <div class="muted">รายสัปดาห์ ถึง ${thDate(hd.d)} · หาง ${R.pts.length} สัปดาห์</div>`);
      el.addEventListener("mouseenter", () => host.classList.add("hl"));
      el.addEventListener("mouseleave", () => host.classList.remove("hl"));
    });
  }

  // ------------------------------------------------------------------ (2)(3)(4) technical scan
  function renderTech() {
    const rsiTag = v => v >= 70 ? ` <span class="tag ob">ซื้อมาก</span>` : v <= 30 ? ` <span class="tag os">ขายมาก</span>` : "";
    const zTag = z => z == null ? "" : Math.abs(z) >= 2 ? ` <span class="tag hot">ยืดมาก</span>` : Math.abs(z) >= 1.5 ? ` <span class="tag warm">ยืด</span>` : "";
    const bar = (pos) => pos == null ? "" : `<svg class="rbar" viewBox="0 0 90 16" width="90" height="16"><line class="trk" x1="5" x2="85" y1="8" y2="8"/><circle class="now" cx="${(5 + pos / 100 * 80).toFixed(1)}" cy="8" r="5"/></svg>`;
    const head = `<thead><tr><th rowspan="2">คู่เงิน</th><th colspan="5" class="grp">เทรนด์ (ราคาตลาด)</th><th colspan="3" class="grp">ยืดแค่ไหน</th><th colspan="2" class="grp">ความผันผวน 20 วัน</th></tr>
      <tr><th class="num">ราคา</th><th>Trend</th><th class="num">EMA50</th><th class="num">EMA200</th><th class="num">RSI</th>
      <th class="num">ห่าง EMA200</th><th>กรอบ 52 สัปดาห์</th><th class="num">ในประวัติ ECB</th>
      <th class="num">ต่อปี</th><th class="num">เทียบ ~4 ปี</th></tr></thead>`;
    const body = D.pairs.map(p => {
      const T = p.tech;
      if (!T) return `<tr><td class="nm">${pairFlags(p)}<b>${p.name}</b></td><td colspan="10" class="muted">ไม่มีข้อมูลตลาด</td></tr>`;
      return `<tr data-id="${p.id}"><td class="nm"><a href="chart.html?s=${encodeURIComponent(p.id)}">${pairFlags(p)}<b>${p.name}</b></a></td>
        <td class="num"><b>${rateTxt(T.last)}</b></td><td>${trendChip(T.trend)}</td>
        <td class="num">${rateTxt(T.ema50)}</td><td class="num">${rateTxt(T.ema200)}</td><td class="num">${T.rsi.toFixed(0)}${rsiTag(T.rsi)}</td>
        <td class="num">${pp(T.dist200, 1)} <span class="muted">(${T.z200 == null ? "–" : (T.z200 > 0 ? "+" : "") + T.z200.toFixed(1) + "σ"})</span>${zTag(T.z200)}</td>
        <td class="rb">${bar(T.pos52)} <span class="muted">${T.pos52 == null ? "" : Math.round(T.pos52) + "%"}</span></td>
        <td class="num">${p.pctLong.toFixed(0)}% <span class="muted">ตั้งแต่ ${p.since.slice(0, 4)}</span></td>
        <td class="num">${T.vol20.toFixed(1)}%</td><td class="num"><span class="${T.volPct >= 80 ? "vhi" : T.volPct <= 20 ? "vlo" : ""}">${T.volPct.toFixed(0)}%</span></td></tr>`;
    }).join("");
    const t = document.getElementById("t-tech");
    t.innerHTML = head + `<tbody>${body}</tbody>`;
    t.querySelectorAll("tbody tr[data-id]").forEach(el => {
      const p = D.pairs.find(x => x.id === el.dataset.id), T = p.tech;
      tip(el, () => `<div class="tt-h">${pairFlags(p)} ${p.name} <span class="muted">${esc(T.source)} · ${thDate(T.date)}</span></div>
        <div>Trend ${T.trend} · ราคา ${rateTxt(T.last)} · EMA50 ${rateTxt(T.ema50)} · EMA200 ${rateTxt(T.ema200)} · RSI ${T.rsi.toFixed(1)}</div>
        <div>ห่าง EMA200 ${pp(T.dist200)} = ${T.z200 == null ? "–" : T.z200.toFixed(2) + "σ"} ของระยะห่างในอดีต (~${T.volYears} ปี)</div>
        <div>กรอบ 52 สัปดาห์ ${rateTxt(T.lo52)}–${rateTxt(T.hi52)} · อยู่ที่ ${Math.round(T.pos52)}% ของกรอบ</div>
        <div>ประวัติ ECB ตั้งแต่ ${thDate(p.since)}: ต่ำสุด ${rateTxt(p.longLo)} สูงสุด ${rateTxt(p.longHi)} · วันนี้สูงกว่า ${p.pctLong}% ของวัน</div>
        <div>ความผันผวน 20 วัน ${T.vol20.toFixed(2)}% ต่อปี (เฉลี่ย 1 ปี ${T.volAvg.toFixed(2)}%) · สูงกว่า ${T.volPct}% ของช่วง ~${T.volYears} ปี</div>
        <div class="muted">คลิกเพื่อเปิดกราฟเทคนิค (EMA, RSI, แนวรับแนวต้าน)</div>`);
    });
  }

  // ------------------------------------------------------------------ (6) Asia and the baht
  function renderAsia() {
    const A = D.asia, V = A.vsUsd[asiaWin];
    const rows = Object.keys(V).filter(c => V[c] != null).sort((a, b) => V[b] - V[a]);
    const W = 560, ROW = 30, M = { l: 150, r: 70, t: 22, b: 10 }, H = M.t + M.b + ROW * rows.length;
    const lim = Math.max(0.01, ...rows.map(c => Math.abs(V[c]))) * 1.1;
    const x = d3.scaleLinear([-lim, lim], [M.l, W - M.r]);
    const g = [`<line class="zero" x1="${x(0)}" x2="${x(0)}" y1="${M.t - 6}" y2="${H - M.b}"/>`,
      `<text class="corner" x="${M.l}" y="12">← อ่อนค่าเทียบดอลลาร์</text><text class="corner" x="${W - M.r}" y="12" text-anchor="end">แข็งค่าเทียบดอลลาร์ →</text>`];
    rows.forEach((c, i) => {
      const v = V[c], yc = M.t + ROW * i + ROW / 2, x0 = x(0), x1 = x(v);
      g.push(`<g class="abar${c === "THB" ? " thb" : ""}"><text class="nm" x="${M.l - 10}" y="${yc + 4}" text-anchor="end">${c} ${byCcy[c].th}</text>
        <rect class="${v >= 0 ? "up" : "down"}" x="${Math.min(x0, x1).toFixed(1)}" y="${yc - 9}" width="${Math.max(2, Math.abs(x1 - x0)).toFixed(1)}" height="18" rx="3"/>
        <text class="val" x="${v >= 0 ? x1 + 6 : x0 + 6}" y="${yc + 4}">${pc(v, 1)}</text></g>`);
    });
    document.getElementById("ch-asia").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="ค่าเงินเอเชียเทียบดอลลาร์">${g.join("")}</svg>`;

    const head = `<thead><tr><th>1 หน่วย</th><th class="num">= บาท</th><th class="num">1 เดือน</th><th class="num">ตั้งแต่ต้นปี</th><th class="num">1 ปี</th></tr></thead>`;
    const body = A.thb.map(r => `<tr><td class="nm">${flag(r.ccy)} ${r.unit > 1 ? r.unit.toLocaleString("en-US") + " " : ""}${r.ccy} <span class="muted">${byCcy[r.ccy].th}</span></td>
      <td class="num"><b>${r.rate.toFixed(r.rate >= 10 ? 2 : 4)}</b></td>
      ${["1m", "ytd", "1y"].map(k => `<td class="num"><span class="${dirOf(r.thb[k])}">${pc(r.thb[k], 1)}</span></td>`).join("")}</tr>`).join("");
    document.getElementById("t-thb").innerHTML = head + `<tbody>${body}</tbody>`;

    const I = A.idx;
    lineChart("ch-thb", I.dates, [{ name: "บาทเทียบตะกร้าเอเชีย", v: I.vsAsia }, { name: "บาทเทียบดอลลาร์", v: I.vsUsd }], {
      W: 1000, H: 220, compact: true, yFmt: t => t, vFmt: v => v.toFixed(1), dateFmt: thDate,
      label: "ค่าเงินบาทเทียบตะกร้าเอเชียและดอลลาร์ ตั้งต้น 100" });
    document.getElementById("thb-sum").innerHTML = WINS.map(([k, t]) => {
      const v = A.thbVsAsia[k];
      return `<span>${t}: <b class="${dirOf(v)}">${pp(v, 1)}</b></span>`;
    }).join(" · ");
  }

  // ------------------------------------------------------------------ (7) correlation
  function renderCorr() {
    const C = D.corr, cols = C.cols;
    const head = `<thead><tr><th>คู่เงิน</th>${cols.map(c => `<th class="num">${esc(c.label)}</th>`).join("")}</tr></thead>`;
    const cell = v => v == null ? `<td class="num muted">–</td>`
      : `<td class="num hm" style="background: color-mix(in srgb, var(${v >= 0 ? "--corr-pos" : "--corr-neg"}) ${Math.round(Math.abs(v) * 70)}%, transparent)">${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}</td>`;
    const byId = Object.fromEntries(D.pairs.map(p => [p.id, p]));
    const body = C.rows.map(r => `<tr><td class="nm">${pairFlags(byId[r.id])}<b>${byId[r.id].name}</b></td>${cols.map(c => cell(r[corrWin][c.id])).join("")}</tr>`).join("");
    document.getElementById("t-corr").innerHTML = head + `<tbody>${body}</tbody>`;
  }

  async function init() {
    try { D = await getJSON("data/fx.json"); }
    catch (e) {
      document.getElementById("asof").textContent = "โหลดข้อมูลไม่สำเร็จ";
      document.querySelector(".wrap").insertAdjacentHTML("afterbegin", `<p class="card">โหลดข้อมูลไม่สำเร็จ: ${esc(e.message)}</p>`);
      return;
    }
    byCcy = Object.fromEntries(D.ccy.map(c => [c.code, c]));
    strWin = load("str", v => WINS.some(w => w[0] === v), "1m");
    rrgGroup = load("rrg", v => GROUPS.some(w => w[0] === v), "all");
    asiaWin = load("asia", v => ["1m", "ytd", "1y"].includes(v), "1m");
    corrWin = load("corr", v => v === "c60" || v === "c250", "c60");
    broadYears = Number(load("broad", v => ["1", "2", "5"].includes(v), "2"));

    document.getElementById("asof").innerHTML = `อัตรา ECB ณ <b>${thDate(D.asOf)}</b> · Broad dollar ณ ${thDate(D.broad.date)}`;
    document.getElementById("today-src").textContent = `ECB reference rate ประกาศ 14:15 น. เวลาแฟรงก์เฟิร์ต · กราฟย่อ 3 เดือนล่าสุด`;
    const links = D.sources.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>`).join(", ");
    const fetched = new Date(D.fetchedAt).toLocaleString("th-TH-u-ca-gregory", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
    const src = `ที่มา: ${links} · ECB ณ ${thDate(D.asOf)} · broad dollar ณ ${thDate(D.broad.date)} · ประมวลผลเมื่อ ${fetched} น.`;
    document.getElementById("fx-source").innerHTML = src;
    document.getElementById("foot").innerHTML = `${src} · ข้อมูลเพื่อการวิเคราะห์ ไม่ใช่คำแนะนำการลงทุน`;

    document.getElementById("broad-range").innerHTML = segHTML([["1", "1 ปี"], ["2", "2 ปี"], ["5", "5 ปี"]], String(broadYears), "y");
    bindSeg("broad-range", "y", v => { broadYears = Number(v); save("broad", v); renderBroad(); });
    document.getElementById("rrg-group").innerHTML = segHTML(GROUPS, rrgGroup, "g");
    bindSeg("rrg-group", "g", v => { rrgGroup = v; save("rrg", v); renderRRG(); });
    document.getElementById("asia-win").innerHTML = segHTML([["1m", "1 เดือน"], ["ytd", "ตั้งแต่ต้นปี"], ["1y", "1 ปี"]], asiaWin, "w");
    bindSeg("asia-win", "w", v => { asiaWin = v; save("asia", v); renderAsia(); });
    document.getElementById("corr-win").innerHTML = segHTML([["c60", "60 วัน"], ["c250", "250 วัน"]], corrWin, "w");
    bindSeg("corr-win", "w", v => { corrWin = v; save("corr", v); renderCorr(); });

    renderToday(); renderRates(); renderBroad(); renderStrength(); renderRRG(); renderTech(); renderAsia(); renderCorr();
  }
  init();
})();
