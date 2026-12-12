// Credit page: US corporate spreads and yields (ICE BofA via FRED) and bank lending standards
// (Fed SLOOS via FRED), from data/credit.json written by scripts/build_credit.py.
(function () {
  const RATINGS = [   // [key, name, note]
    ["ig", "Investment grade", "หุ้นกู้ทุกตัวเรตติ้ง BBB ขึ้นไป"],
    ["aaa", "AAA", ""], ["aa", "AA", ""], ["a", "A", ""],
    ["bbb", "BBB", "ขั้นต่ำสุดของ investment grade"],
    ["hy", "High yield", "หุ้นกู้ทุกตัวเรตติ้ง BB ลงไป"],
    ["bb", "BB", ""], ["b", "B", ""],
    ["ccc", "CCC and below", "ใกล้ผิดนัดชำระที่สุด"],
  ];
  const MATS = [["1-3", "1–3 ปี"], ["3-5", "3–5 ปี"], ["5-7", "5–7 ปี"], ["7-10", "7–10 ปี"], ["10-15", "10–15 ปี"], ["15+", "15 ปีขึ้นไป"]];
  const YIELDS = [["ig", "Investment grade"], ["bbb", "BBB"], ["hy", "High yield"], ["ccc", "CCC and below"]];
  const CHARTS = [   // spread charts: at most two lines each, so the y-scale fits both
    { host: "ch-ig", lines: [["oas.ig", "Investment grade"], ["oas.bbb", "BBB"]] },
    { host: "ch-hy", lines: [["oas.hy", "High yield"], ["oas.bb", "BB"]] },
    { host: "ch-ccc", lines: [["oas.ccc", "CCC and below"]] },
  ];
  const RANGES = [["1y", "1 ปี", 1], ["3y", "3 ปี (ทั้งหมด)", 3]];
  let D, range = "3y";
  try { const r = localStorage.getItem("gmtd-credit-range"); if (RANGES.some(x => x[0] === r)) range = r; } catch (e) {}

  // ------------------------------------------------------------------ helpers
  let dates, last;                    // daily dates (ISO strings) and the last index
  const S = k => D.daily.series[k];
  const valAt = (k, i) => { const s = S(k); for (let j = i; j >= 0; j--) if (s[j] != null) return s[j]; return null; };
  // index of the last date on or before `iso`
  const idxOn = iso => { let lo = 0, hi = last; if (dates[0] > iso) return -1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (dates[m] <= iso) lo = m; else hi = m - 1; } return lo; };
  const back = (months, days = 0) => {
    const d = new Date(dates[last] + "T00:00:00Z");
    d.setUTCMonth(d.getUTCMonth() - months); d.setUTCDate(d.getUTCDate() - days);
    return idxOn(d.toISOString().slice(0, 10));
  };
  const LB = () => ({ "1d": last - 1, "1w": back(0, 7), "1m": back(1), "3m": back(3), "1y": back(12) });
  const bp = v => Math.round(v * 100);
  // change in bp (inputs in percent), signed, plain ink: wider spreads are not "good" or "bad" by colour
  const chg = (k, i) => {
    if (i < 0) return `<span class="muted">–</span>`;
    const a = valAt(k, last), b = valAt(k, i); if (a == null || b == null) return `<span class="muted">–</span>`;
    const d = Math.round((a - b) * 100);
    return `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d).toLocaleString("en-US")}`;
  };
  const stats = k => {   // 3-year range and where today sits in it
    const v = S(k).filter(x => x != null), now = valAt(k, last);
    const lo = Math.min(...v), hi = Math.max(...v);
    const below = v.filter(x => x < now).length;
    return { lo, hi, now, pct: Math.round(100 * below / v.length) };
  };
  const rangeBar = (s, fmt, W = 130) => {
    const p = s.hi > s.lo ? (s.now - s.lo) / (s.hi - s.lo) : 0.5, x = 5 + p * (W - 10);
    return `<svg class="rbar" viewBox="0 0 ${W} 16" width="${W}" height="16" aria-label="ปัจจุบัน ${fmt(s.now)} ในกรอบ ${fmt(s.lo)} ถึง ${fmt(s.hi)}">
      <line class="trk" x1="5" x2="${W - 5}" y1="8" y2="8"/><circle class="now" cx="${x.toFixed(1)}" cy="8" r="5"/></svg>`;
  };
  // where today sits among the 3 years of daily values
  const pctTxt = s => s.now >= s.hi ? "สูงสุดในรอบ 3 ปี" : s.now <= s.lo ? "ต่ำสุดในรอบ 3 ปี" : `สูงกว่า ${s.pct}% ของวันใน 3 ปี`;
  const fmtBp = v => `${bp(v).toLocaleString("en-US")}`;
  const fmtPctV = v => v.toFixed(2);

  // ------------------------------------------------------------------ tiles
  const SPARK_DAYS = 3;   // sparkline window, months
  function spark(k, scale, dir) {
    const from = Math.max(0, back(SPARK_DAYS) + 1), v = S(k).slice(from).map(x => x == null ? null : x * scale);
    const W = 160, H = 34, ok = v.filter(x => x != null), lo = Math.min(...ok), hi = Math.max(...ok);
    const x = d3.scaleLinear([0, v.length - 1], [1, W - 3]), y = d3.scaleLinear([lo, hi], [H - 2, 3]);
    const line = d3.line().defined(d => d != null).x((d, i) => x(i)).y(d => y(d));
    const area = d3.area().defined(d => d != null).x((d, i) => x(i)).y0(H).y1(d => y(d));
    let li = v.length - 1; while (li > 0 && v[li] == null) li--;
    return `<svg class="spark ${dir}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <path class="sa" d="${area(v)}"/><path class="sl" d="${line(v)}"/><circle cx="${x(li)}" cy="${y(v[li])}" r="2.5"/></svg>`;
  }
  function renderTiles() {
    const lb = LB()["1w"];
    const T = [
      ["oas.ig", "Investment grade", "spread"], ["oas.bbb", "BBB", "spread"], ["oas.hy", "High yield", "spread"],
      ["oas.ccc", "CCC and below", "spread"], ["yld.ig", "Investment grade", "yield"], ["yld.hy", "High yield", "yield"],
    ];
    document.getElementById("tiles").innerHTML = T.map(([k, name, kind]) => {
      const isY = kind === "yield", v = valAt(k, last), s = stats(k);
      // colour follows the sign of the 1-week change (up = green, down = red), as on the source page
      const d = lb < 0 ? 0 : Math.round((v - valAt(k, lb)) * 100), dir = d > 0 ? "up" : d < 0 ? "down" : "flat";
      const c = `<span class="${dir}">${d > 0 ? "▲" : d < 0 ? "▼" : "■"} ${chg(k, lb)} bp</span>`;
      return `<div class="ctile"><div class="k">${name} <span class="muted">${kind}</span></div>
        <div class="v">${isY ? v.toFixed(2) + "<small>%</small>" : fmtBp(v) + "<small>bp</small>"}</div>
        <div class="d">${c} ใน 1 สัปดาห์</div>
        ${spark(k, isY ? 1 : 100, dir)}
        <div class="d muted">${pctTxt(s)}</div></div>`;
    }).join("");
  }

  // ------------------------------------------------------------------ line charts (one y-axis each)
  function lineChart(hostId, xs, lines, opt) {
    const host = document.getElementById(hostId);
    const W = opt.W || 1000, H = opt.H || 260, M = { l: opt.compact ? 46 : 58, r: opt.compact ? 58 : 120, t: 12, b: 28 };
    const n = xs.length, x = d3.scaleLinear([0, n - 1], [M.l, W - M.r]);
    const vals = lines.flatMap(L => L.v.filter(v => v != null));
    let lo = d3.min(vals), hi = d3.max(vals);
    if (opt.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    const pad = (hi - lo) * 0.08 || 1;
    const y = d3.scaleLinear([opt.zero && lo >= 0 ? 0 : lo - pad, hi + pad], [H - M.b, M.t]).nice(5);
    const g = [];
    for (const t of y.ticks(5)) {
      g.push(`<line class="grid${t === 0 && opt.zero ? " zero" : ""}" x1="${M.l}" x2="${W - M.r}" y1="${y(t)}" y2="${y(t)}"/>`);
      g.push(`<text class="ax" x="${M.l - 8}" y="${y(t) + 4}" text-anchor="end">${opt.yFmt(t)}</text>`);
    }
    // x ticks: each new year (3 years of daily data), each new quarter (1 year), every 5 years (quarterly)
    const tickKey = iso => {
      const yr = iso.slice(0, 4), mo = Number(iso.slice(5, 7));
      if (opt.quarterly) return mo === 1 && Number(yr) % 5 === 0 ? [yr, yr] : null;
      if (n > 400) return [yr, yr];
      return [`${yr}-${Math.floor((mo - 1) / 3)}`, `${TH_MONTHS[mo - 1]} ${yr.slice(2)}`];
    };
    let prev = tickKey(xs[0]);
    xs.forEach((iso, i) => {
      const k = tickKey(iso);
      if (k && (!prev || k[0] !== prev[0]) && i > 0)
        g.push(`<line class="tick" x1="${x(i)}" x2="${x(i)}" y1="${H - M.b}" y2="${H - M.b + 4}"/><text class="ax" x="${x(i)}" y="${H - M.b + 18}" text-anchor="middle">${k[1]}</text>`);
      if (k || !opt.quarterly) prev = k;
    });
    lines.forEach((L, li) => {
      const line = d3.line().defined(v => v != null).x((v, i) => x(i)).y(v => y(v));
      g.push(`<path class="ln s${li + 1}${L.dash ? " dash" : ""}" d="${line(L.v)}"/>`);
    });
    // direct labels at the right end, nudged apart
    const ends = lines.map((L, li) => { let i = n - 1; while (i > 0 && L.v[i] == null) i--; return { li, L, y: y(L.v[i]), v: L.v[i] }; })
      .sort((a, b) => a.y - b.y);
    const gap = opt.compact ? 17 : 34;
    for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < gap) ends[k].y = ends[k - 1].y + gap;
    for (const e of ends) g.push(opt.compact
      ? `<text class="end s${e.li + 1}" x="${W - M.r + 6}" y="${e.y + 4}">${opt.vFmt(e.v, true)}</text>`
      : `<text class="end s${e.li + 1}" x="${W - M.r + 8}" y="${e.y - 2}">${esc(e.L.name)}</text><text class="endv" x="${W - M.r + 8}" y="${e.y + 13}">${opt.vFmt(e.v)}</text>`);
    g.push(`<g class="hover" style="display:none"><line class="xh" y1="${M.t}" y2="${H - M.b}"/>${lines.map((L, li) => `<circle class="s${li + 1}" r="4"/>`).join("")}</g>`);
    g.push(`<rect class="hit" x="${M.l}" y="${M.t}" width="${W - M.l - M.r}" height="${H - M.t - M.b}"/>`);
    const legend = opt.compact ? `<div class="clegend">${lines.map((L, li) => `<span><i class="key s${li + 1}"></i>${esc(L.name)}</span>`).join("")}</div>` : "";
    host.innerHTML = legend + `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label)}">${g.join("")}</svg>`;

    const svg = host.querySelector("svg"), hv = svg.querySelector(".hover"), dots = hv.querySelectorAll("circle"), xh = hv.querySelector("line");
    const hit = svg.querySelector(".hit");
    const move = ev => {
      const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      const i = Math.max(0, Math.min(n - 1, Math.round(x.invert(p.x))));
      hv.style.display = ""; xh.setAttribute("x1", x(i)); xh.setAttribute("x2", x(i));
      lines.forEach((L, li) => { const v = L.v[i]; dots[li].style.display = v == null ? "none" : ""; if (v != null) { dots[li].setAttribute("cx", x(i)); dots[li].setAttribute("cy", y(v)); } });
      Tip.show(`<div class="tt-h">${opt.dateFmt(xs[i])}</div>` + lines.map((L, li) =>
        `<div><i class="key s${li + 1}"></i>${esc(L.name)}: <b>${L.v[i] == null ? "–" : opt.vFmt(L.v[i])}</b></div>`).join(""), ev);
    };
    hit.addEventListener("mousemove", move);
    hit.addEventListener("mouseleave", () => { hv.style.display = "none"; Tip.hide(); });
  }

  function renderSpreadCharts() {
    const yrs = RANGES.find(r => r[0] === range)[2];
    const from = yrs >= 3 ? 0 : Math.max(0, back(12 * yrs) + 1);
    const xs = dates.slice(from);
    for (const C of CHARTS) {
      lineChart(C.host, xs, C.lines.map(([k, name]) => ({ name, v: S(k).slice(from).map(v => v == null ? null : v * 100) })), {
        W: 440, H: 230, compact: true, yFmt: t => t.toLocaleString("en-US"),
        vFmt: (v, short) => `${Math.round(v).toLocaleString("en-US")}${short ? "" : " bp"}`,
        dateFmt: thDate, label: `กราฟ spread ${C.lines.map(l => l[1]).join(" และ ")} หน่วย bp`,
      });
    }
    document.querySelectorAll("#range button").forEach(b => b.setAttribute("aria-pressed", b.dataset.r === range));
  }

  // ------------------------------------------------------------------ tables
  function renderRatings() {
    const lb = LB();
    const head = `<thead><tr><th>เรตติ้ง</th><th class="num">bp</th><th class="num">1 วัน</th><th class="num">1 สัปดาห์</th><th class="num">1 เดือน</th><th class="num">1 ปี</th>
      <th class="num">ต่ำสุด–สูงสุด 3 ปี</th><th>ตำแหน่งในกรอบ 3 ปี</th></tr></thead>`;
    const body = RATINGS.map(([r, name, note]) => {
      const k = "oas." + r, s = stats(k), agg = r === "ig" || r === "hy";
      return `<tr class="${agg ? "agg" : "sub"}"><td class="nm">${agg ? "<b>" + name + "</b>" : name}${note ? ` <span class="muted">${note}</span>` : ""}</td>
        <td class="num"><b>${fmtBp(s.now)}</b></td>
        ${["1d", "1w", "1m", "1y"].map(p => `<td class="num">${chg(k, lb[p])}</td>`).join("")}
        <td class="num muted">${fmtBp(s.lo)}–${fmtBp(s.hi)}</td>
        <td class="rb">${rangeBar(s, fmtBp)} <span class="muted">${pctTxt(s)}</span></td></tr>`;
    }).join("");
    document.getElementById("t-ratings").innerHTML = head + `<tbody>${body}</tbody>`;
  }

  function renderMaturity() {
    const lb = LB();
    const head = `<thead><tr><th>อายุคงเหลือ</th><th class="num">bp</th><th class="num">1 เดือน</th><th class="num">3 เดือน</th><th class="num">1 ปี</th></tr></thead>`;
    const body = MATS.map(([m, name]) => {
      const k = "mat." + m;
      return `<tr><td class="nm">${name}</td><td class="num"><b>${fmtBp(valAt(k, last))}</b></td>${["1m", "3m", "1y"].map(p => `<td class="num">${chg(k, lb[p])}</td>`).join("")}</tr>`;
    }).join("");
    document.getElementById("t-mat").innerHTML = head + `<tbody>${body}</tbody>`;

    // spread curve: today vs 1 year ago
    const host = document.getElementById("ch-mat"), W = 560, H = 210, M = { l: 46, r: 16, t: 18, b: 30 };
    const iy = lb["1y"];
    const now = MATS.map(([m]) => valAt("mat." + m, last) * 100), ago = iy >= 0 ? MATS.map(([m]) => valAt("mat." + m, iy) * 100) : null;
    const all = now.concat(ago || []);
    const x = d3.scalePoint(MATS.map(m => m[1]), [M.l, W - M.r]).padding(0.3);
    const y = d3.scaleLinear([0, d3.max(all) * 1.12], [H - M.b, M.t]).nice(5);
    const g = [];
    for (const t of y.ticks(5)) g.push(`<line class="grid" x1="${M.l}" x2="${W - M.r}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${M.l - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`);
    MATS.forEach(([, n]) => g.push(`<text class="ax" x="${x(n)}" y="${H - M.b + 18}" text-anchor="middle">${n}</text>`));
    const line = arr => d3.line().x((v, i) => x(MATS[i][1])).y(v => y(v))(arr);
    if (ago) g.push(`<path class="ln ago" d="${line(ago)}"/>`);
    g.push(`<path class="ln s1" d="${line(now)}"/>`);
    const pts = [];
    MATS.forEach(([, n], i) => {
      if (ago) pts.push(`<circle class="pt ago" cx="${x(n)}" cy="${y(ago[i])}" r="4" data-i="${i}"/>`);
      pts.push(`<circle class="pt s1" cx="${x(n)}" cy="${y(now[i])}" r="5" data-i="${i}"/>`);
    });
    g.push(pts.join(""));
    g.push(`<text class="end s1" x="${x(MATS[5][1])}" y="${y(now[5]) - 12}" text-anchor="middle">วันนี้</text>`);
    if (ago) g.push(`<text class="end ago" x="${x(MATS[5][1])}" y="${y(ago[5]) + 22}" text-anchor="middle">1 ปีก่อน</text>`);
    g.push(MATS.map(([, n], i) => `<rect class="hit" data-i="${i}" x="${x(n) - x.step() / 2}" y="${M.t}" width="${x.step()}" height="${H - M.t - M.b}"/>`).join(""));
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="spread ของ investment grade ตามอายุคงเหลือ วันนี้เทียบ 1 ปีก่อน">${g.join("")}</svg>`;
    host.querySelectorAll(".hit").forEach(el => {
      const i = +el.dataset.i;
      el.addEventListener("mousemove", ev => Tip.show(`<div class="tt-h">${MATS[i][1]}</div><div><i class="key s1"></i>วันนี้: <b>${Math.round(now[i])} bp</b></div>`
        + (ago ? `<div><i class="key ago"></i>1 ปีก่อน (${thDate(dates[iy])}): <b>${Math.round(ago[i])} bp</b></div>` : ""), ev));
      el.addEventListener("mouseleave", () => Tip.hide());
    });
  }

  function renderYields() {
    const lb = LB();
    const head = `<thead><tr><th>ดัชนี</th><th class="num">%</th><th class="num">1 เดือน (bp)</th><th class="num">1 ปี (bp)</th><th class="num">ต่ำสุด–สูงสุด 3 ปี</th><th>ในกรอบ 3 ปี</th></tr></thead>`;
    const body = YIELDS.map(([r, name]) => {
      const k = "yld." + r, s = stats(k);
      return `<tr><td class="nm">${name}</td><td class="num"><b>${s.now.toFixed(2)}</b></td>${["1m", "1y"].map(p => `<td class="num">${chg(k, lb[p])}</td>`).join("")}
        <td class="num muted">${s.lo.toFixed(2)}–${s.hi.toFixed(2)}</td><td class="rb" title="${pctTxt(s)}">${rangeBar(s, fmtPctV, 90)} <span class="muted">${s.now >= s.hi ? "สูงสุด" : s.now <= s.lo ? "ต่ำสุด" : s.pct + "%"}</span></td></tr>`;
    }).join("");
    document.getElementById("t-yld").innerHTML = head + `<tbody>${body}</tbody>`;
    lineChart("ch-yld", dates, [{ name: "Investment grade", v: S("yld.ig") }, { name: "High yield", v: S("yld.hy") }], {
      W: 560, H: 200, compact: true, yFmt: t => `${t}%`, vFmt: v => `${v.toFixed(2)}%`, dateFmt: thDate,
      label: "กราฟผลตอบแทนรวมของ investment grade และ high yield 3 ปี" });
  }

  // ------------------------------------------------------------------ SLOOS
  const qLabel = iso => { const m = Number(iso.slice(5, 7)); return `รอบ ${TH_MONTHS[m - 1]} ${iso.slice(0, 4)}`; };
  function renderSloos() {
    const Q = D.quarterly, qs = Q.dates;
    lineChart("ch-sloos", qs, [
      { name: "บริษัทใหญ่/กลาง", v: Q.series["sloos.tight_large"] },
      { name: "บริษัทเล็ก", v: Q.series["sloos.tight_small"] },
    ], { W: 640, H: 300, compact: true, zero: true, quarterly: true, yFmt: t => `${t}%`, vFmt: v => `${v.toFixed(1)}%`, dateFmt: qLabel,
         label: "สัดส่วนสุทธิของธนาคารที่เข้มงวดเกณฑ์ปล่อยกู้ธุรกิจขึ้น ตั้งแต่ปี 1990" });
    const sign = v => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`;
    const rows = [];
    for (let i = qs.length - 1; i >= Math.max(0, qs.length - 8); i--) {
      rows.push(`<tr><td class="nm">${qLabel(qs[i])}</td><td class="num">${sign(Q.series["sloos.tight_large"][i])}</td>
        <td class="num">${sign(Q.series["sloos.tight_small"][i])}</td><td class="num">${sign(Q.series["sloos.demand_large"][i])}</td></tr>`);
    }
    document.getElementById("t-sloos").innerHTML = `<thead><tr><th>ผลสำรวจ</th><th class="num">เข้มงวดขึ้น<br>บริษัทใหญ่/กลาง</th><th class="num">เข้มงวดขึ้น<br>บริษัทเล็ก</th><th class="num">ความต้องการกู้<br>บริษัทใหญ่/กลาง</th></tr></thead><tbody>${rows.join("")}</tbody>`;
  }

  // ------------------------------------------------------------------ summary sentence
  function renderLead() {
    const hy = stats("oas.hy"), ig = stats("oas.ig"), ccc = stats("oas.ccc");
    const t = D.quarterly.series["sloos.tight_large"], qs = D.quarterly.dates, lt = t[t.length - 1];
    const word = p => p >= 80 ? "กว้างกว่าปกติมาก" : p >= 60 ? "กว้างกว่าปกติ" : p > 40 ? "ใกล้ค่ากลาง" : p > 20 ? "แคบกว่าปกติ" : "แคบกว่าปกติมาก";
    document.getElementById("lead").innerHTML =
      `Spread ของ high yield อยู่ที่ <b>${fmtBp(hy.now)} bp</b> สูงกว่า ${hy.pct}% ของวันใน 3 ปี (${word(hy.pct)}) · investment grade <b>${fmtBp(ig.now)} bp</b> (${ig.pct}%) · CCC <b>${fmtBp(ccc.now)} bp</b> (${ccc.pct}%)`
      + ` · ผลสำรวจ SLOOS ${qLabel(qs[qs.length - 1])}: ธนาคารสุทธิ <b>${lt > 0 ? "+" : ""}${lt.toFixed(1)}%</b> ${lt > 0 ? "เข้มงวดเกณฑ์ปล่อยกู้บริษัทใหญ่/กลางขึ้น" : lt < 0 ? "ผ่อนเกณฑ์ปล่อยกู้บริษัทใหญ่/กลางลง" : "ไม่เปลี่ยนเกณฑ์"}`;
  }

  async function init() {
    try { D = await getJSON("data/credit.json"); }
    catch (e) {
      document.getElementById("asof").textContent = "โหลดข้อมูลไม่สำเร็จ";
      document.querySelector(".wrap").insertAdjacentHTML("afterbegin", `<p class="card">โหลดข้อมูลไม่สำเร็จ: ${esc(e.message)}</p>`);
      return;
    }
    dates = D.daily.dates; last = dates.length - 1;
    document.getElementById("asof").innerHTML = `ข้อมูล ณ <b>${thDate(D.asOf)}</b> (เวลาสหรัฐฯ)`;
    document.getElementById("today-src").textContent = `ICE BofA ผ่าน FRED · ข้อมูล ณ ${thDate(D.asOf)} · กราฟย่อ ${SPARK_DAYS} เดือนล่าสุด`;
    const links = D.sources.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>`).join(", ");
    const fetched = new Date(D.fetchedAt).toLocaleString("th-TH-u-ca-gregory", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
    const src = `ที่มา: ${links} ผ่าน ${esc(D.source)} · spread/yield ณ ${thDate(D.asOf)} · SLOOS ${qLabel(D.sloosAsOf)} · ดึงข้อมูลเมื่อ ${fetched} น.`;
    document.getElementById("credit-source").innerHTML = src
      + `<br>FRED series: ${Object.entries(D.ids).map(([, id]) => `<a href="https://fred.stlouisfed.org/series/${esc(id)}" target="_blank" rel="noopener">${esc(id)}</a>`).join(" · ")}`;
    document.getElementById("foot").innerHTML = `${src} · ข้อมูลเพื่อการวิเคราะห์ ไม่ใช่คำแนะนำการลงทุน`;
    const seg = document.getElementById("range");
    seg.innerHTML = RANGES.map(([k, t]) => `<button type="button" data-r="${k}" aria-pressed="${k === range}">${t}</button>`).join("");
    seg.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      range = b.dataset.r;
      try { localStorage.setItem("gmtd-credit-range", range); } catch (err) {}
      renderSpreadCharts();
    };
    renderLead(); renderTiles(); renderSpreadCharts(); renderRatings(); renderMaturity(); renderYields(); renderSloos();
  }
  init();
})();
