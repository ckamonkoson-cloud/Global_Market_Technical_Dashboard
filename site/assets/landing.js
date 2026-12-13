// Landing page: one card per topic, each with a live headline number from that page's data file.
(function () {
  const load = f => getJSON("data/" + f).catch(() => null);
  const sgn = (v, nd = 0, unit = "") => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(nd)}${unit}`;
  const dirOfV = v => v == null || Math.abs(v) < 1e-9 ? "flat" : v > 0 ? "up" : "down";
  const ICON = {
    technical: '<path d="M4 18V8M4 13h2M9 18V5M9 9h2M14 18v-7M14 14h2M19 18V7M19 10h2"/>',
    valuation: '<path d="M4 19h16M6 16l4-5 3 3 5-7"/><circle cx="18" cy="7" r="1.6"/>',
    credit: '<path d="M4 7h16v10H4zM4 11h16M8 15h3"/>',
    fx: '<path d="M5 8h12l-3-3M19 16H7l3 3"/>',
    cb: '<path d="M4 9l8-5 8 5M6 10v7M10 10v7M14 10v7M18 10v7M4 19h16"/>',
    funding: '<path d="M12 4v16M8 8c0-2 8-2 8 1s-8 2-8 5 8 3 8 1"/>',
    commodity: '<path d="M4 18l3-8h10l3 8zM9 10l1-4h4l1 4M4 18h16"/>',
  };
  const icon = k => `<svg class="lp-ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

  // hero background: real S&P 500 path (last ~3 months) drawn as a faint area
  function heroBg(spx) {
    const svg = document.getElementById("lp-bg");
    if (!spx || !spx.spark) return;
    const v = spx.spark, W = 1200, H = 400;
    const x = d3.scaleLinear([0, v.length - 1], [0, W]), y = d3.scaleLinear(d3.extent(v), [H * 0.95, H * 0.4]);
    const line = d3.line().x((d, i) => x(i)).y(d => y(d)).curve(d3.curveMonotoneX);
    const area = d3.area().x((d, i) => x(i)).y0(H).y1(d => y(d)).curve(d3.curveMonotoneX);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><linearGradient id="lpg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2f7bff" stop-opacity=".28"/><stop offset="1" stop-color="#2f7bff" stop-opacity="0"/></linearGradient></defs>
      <path class="lp-bg-area" d="${area(v)}" fill="url(#lpg)"/><path class="lp-bg-line" pathLength="1" d="${line(v)}" fill="none" stroke="#5b9bff" stroke-opacity=".4" stroke-width="2"/>`;
  }

  function tape(S) {
    const ids = ["SPX", "NDX", "SXXP", "NI225", "HSI", "SET", "US10Y", "DXY", "USDTHB", "XAUUSD", "BRENT", "VIX"];
    const by = Object.fromEntries(S.assets.map(a => [a.id, a]));
    document.getElementById("lp-tape").innerHTML = `<div class="lp-tape-inner">${ids.filter(i => by[i]).map(i => {
      const a = by[i], d = dirOf(a);
      return `<a class="lp-tk" href="chart.html?s=${encodeURIComponent(a.id)}"><span class="n">${esc(a.name)}</span><span class="v">${levelText(a)}</span><span class="c ${d}">${chgText(a)}</span></a>`;
    }).join("")}</div>`;
  }

  // market snapshot inside the featured Technical card
  function marketList(S) {
    const ids = ["SPX", "NDX", "RUT", "SXXP", "NI225", "HSI", "CSI300", "KOSPI", "SENSEX", "SET", "US10Y", "US02Y", "DXY", "USDTHB", "XAUUSD", "BRENT", "VIX"];
    const by = Object.fromEntries(S.assets.map(a => [a.id, a]));
    return `<div class="lp-mkts"><div class="lp-mkts-h"><span>ตลาดหลักวันนี้</span><span>1 วัน</span></div>${ids.filter(i => by[i]).map(i => {
      const a = by[i], d = dirOf(a);
      return `<a class="lp-mk" href="chart.html?s=${encodeURIComponent(a.id)}"><span class="n">${esc(a.name)}</span><span class="v">${levelText(a)}</span><span class="c ${d}">${chgText(a)}</span></a>`;
    }).join("")}</div>`;
  }

  function card(o, i) {
    return `<article class="lp-card${o.feature ? " feature" : ""}" style="--acc:${o.acc}; --i:${i}">
      <a class="lp-card-link" href="${o.href}" aria-label="เปิดหน้า ${esc(o.title)}"></a>
      <div class="lp-card-head">${icon(o.key)}<div><h3>${o.title}</h3><p class="lp-tag">${o.tag}</p></div></div>
      <p class="lp-desc">${o.desc}</p>
      ${o.extra || ""}
      <div class="lp-stat">${o.stat ? `<div><div class="k">${o.stat.k}</div><div class="v">${o.stat.v}</div><div class="d ${o.stat.dir || ""}">${o.stat.d || ""}</div></div>${o.stat.spark || ""}` : `<div class="muted">ข้อมูลยังไม่พร้อม</div>`}</div>
      <div class="lp-card-foot"><span class="lp-open">เปิดหน้า →</span>${(o.subs || []).map(([h, t]) => `<a class="lp-sub" href="${h}">${t}</a>`).join("")}</div>
    </article>`;
  }

  async function init() {
    const [S, V, C, F, B, M, K] = await Promise.all(["summary.json", "valuation.json", "credit.json", "fx.json", "cb.json", "funding.json", "commodity.json"].map(load));
    if (S) {
      const t = new Date(S.generated).toLocaleString("th-TH-u-ca-gregory", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
      document.getElementById("lp-asof").innerHTML = `อัปเดตล่าสุด ${t} น.`;
      heroBg(S.assets.find(a => a.id === "SPX"));
    }
    const cards = [];

    let st = null;
    if (S && S.risk) {
      const r = S.risk, h = (r.history || []).slice(-63).map(x => x.s);
      st = { k: "Risk-On / Risk-Off Gauge", v: `${r.score.toFixed(0)} <small>${esc(r.label)}</small>`, d: `${sgn(r.chg5d)} ใน 5 วัน`, dir: dirOfV(r.chg5d), spark: sparkSVG(h, dirOfV(r.chg5d)) };
    }
    cards.push({ key: "technical", acc: "#2f7bff", href: "technical.html", title: "Technical", tag: "ดัชนีหุ้นโลก · พันธบัตร · สินค้าโภคภัณฑ์",
      desc: "เทรนด์ EMA, RSI, แนวรับแนวต้าน, Market Rotation, RRG และกราฟเทคนิคของทุกสินทรัพย์", stat: st, feature: true,
      extra: S ? marketList(S) : "",
      subs: [["pack.html", "⤓ Chart Pack (PDF)"]] });

    st = null;
    if (V) {
      const r = V.rows.find(x => x.code === "SPY");
      if (r) st = { k: "S&P 500 P/E", v: `${r.pe.toFixed(1)}<small>x</small>`, d: `เฉลี่ย 20 ปี ${r.avg["20"].toFixed(1)}x · ${esc(r.label["20"])}`, dir: r.pe > r.avg["20"] ? "down" : "up" };
    }
    cards.push({ key: "valuation", acc: "#8b5cf6", href: "valuation.html", title: "Valuation", tag: "P/E ดัชนีหลักและ 41 ประเทศ",
      desc: "ตลาดไหนแพงหรือถูกเทียบค่าเฉลี่ย 5, 10, 20 ปีของตัวเอง พร้อมแผนที่โลก", stat: st, subs: [["sectors.html", "S&P 500 Sectors"]] });

    st = null;
    if (C) {
      const s = C.daily.series["oas.hy"], n = s.length, last = s[n - 1], wk = s[n - 6];
      const ch = last != null && wk != null ? Math.round((last - wk) * 100) : null;
      st = { k: "High yield spread", v: `${Math.round(last * 100)}<small>bp</small>`, d: `${sgn(ch)} bp ใน 1 สัปดาห์`, dir: dirOfV(ch), spark: sparkSVG(s.slice(-63), dirOfV(ch)) };
    }
    cards.push({ key: "credit", acc: "#f59e0b", href: "credit.html", title: "Credit", tag: "หุ้นกู้เอกชนสหรัฐฯ",
      desc: "Spread ตามเรตติ้งและอายุ ผลตอบแทนรวม และเกณฑ์ปล่อยกู้ของธนาคาร (SLOOS)", stat: st });

    st = null;
    if (F && F.broad) {
      const b = F.broad, m = b.chg["1m"] * 100;
      st = { k: "ดอลลาร์ (broad index)", v: b.last.toFixed(2), d: `${sgn(m, 2, "%")} ใน 1 เดือน`, dir: dirOfV(m), spark: sparkSVG(b.values.slice(-63), dirOfV(m)) };
    }
    cards.push({ key: "fx", acc: "#10b981", href: "fx.html", title: "FX", tag: "ค่าเงินหลักและเอเชีย",
      desc: "ความแข็งของแต่ละสกุล, RRG ค่าเงิน, เทรนด์และความผันผวน, เงินบาทเทียบเอเชีย และ correlation", stat: st });

    st = null;
    if (K) {
      const r = K.rows.find(x => x.id === "BRN");
      if (r) st = { k: "น้ำมัน Brent", v: `${r.last.toFixed(2)}<small>$/bbl</small>`, d: `${sgn(r.chg["1m"] * 100, 1, "%")} ใน 1 เดือน`, dir: dirOfV(r.chg["1m"]), spark: sparkSVG(r.spark, dirOfV(r.chg["1m"])) };
    }
    cards.push({ key: "commodity", acc: "#eab308", href: "commodity.html", title: "Commodities", tag: "พลังงาน · โลหะ · สินค้าเกษตร",
      desc: "เทรนด์ 16 รายการ, contango/backwardation, อัตราส่วนสำคัญ, สถานะกองทุน (COT), ฤดูกาล และทองคำในราคาไทย", stat: st });

    st = null;
    if (B) {
      const fed = B.banks.find(b => b.id === "FED"), n = s => B.banks.filter(b => b.stance === s).length;
      if (fed) st = { k: "Fed funds (เพดาน)", v: `${fed.rate.toFixed(2)}<small>%</small>`, d: `ขาขึ้น ${n("hike")} · ขาลง ${n("cut")} · คงที่ ${n("hold")}${B.fedNext ? ` · FOMC ${thDate(B.fedNext)}` : ""}`, dir: "flat",
        spark: sparkSVG(fed.weekly.slice(-105), fed.stance === "hike" ? "up" : fed.stance === "cut" ? "down" : "flat") };
    }
    cards.push({ key: "cb", acc: "#ef4444", href: "cb.html", title: "Central banks", tag: "ดอกเบี้ยนโยบาย 14 ธนาคารกลาง",
      desc: "ธนาคารกลางหลักและเอเชีย รวม ธปท. ทิศทาง ส่วนต่างจาก Fed และการปรับในรอบปี", stat: st });

    st = null;
    if (M) {
      const sb = M.stressStats.last;
      st = { k: "SOFR", v: `${M.ref.SOFR.rate.toFixed(2)}<small>%</small>`, d: `SOFR − IORB ${sgn(sb)} bp`, dir: sb > 0 ? "down" : "flat", spark: sparkSVG(M.hist.sofr.slice(-63), dirOfV(M.ref.SOFR.chg["1m"])) };
    }
    cards.push({ key: "funding", acc: "#06b6d4", href: "funding.html", title: "Funding", tag: "ตลาดเงินข้ามคืนสหรัฐฯ",
      desc: "SOFR, EFFR, facility ของ Fed, มาตรวัดความตึงตัว, เงินสำรองธนาคาร และ net liquidity", stat: st });

    const grid = document.getElementById("lp-grid");
    grid.innerHTML = cards.map(card).join("");
    // sparklines draw themselves in (CSS animates the dash over a normalised path length)
    grid.querySelectorAll(".spark .sl").forEach(p => p.setAttribute("pathLength", "1"));
    // soft spotlight that follows the pointer on each card
    grid.addEventListener("pointermove", ev => {
      const c = ev.target.closest(".lp-card"); if (!c) return;
      const r = c.getBoundingClientRect();
      c.style.setProperty("--mx", `${ev.clientX - r.left}px`); c.style.setProperty("--my", `${ev.clientY - r.top}px`);
    });
  }
  init();
})();
