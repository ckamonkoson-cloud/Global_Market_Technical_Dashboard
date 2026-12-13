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
  // hero background: the real S&P 500 daily candles of the last ~3 months build in one by one,
  // EMA50 draws along, and the last candle "trades" (a gentle flicker) with a last-price line.
  // Drawn in CSS pixels (viewBox = element size) and redrawn without animation on resize.
  let heroData = null;
  function heroCandles(A, S, animate) {
    const svg = document.getElementById("lp-bg"), hero = svg.parentElement;
    const W = hero.clientWidth, H = hero.clientHeight;
    if (!A || !W || !H) return;
    const b = A.bars, N = Math.min(66, b.t.length), s0 = b.t.length - N;
    const o = b.o.slice(s0), h = b.h.slice(s0), l = b.l.slice(s0), c = b.c.slice(s0), e = b.ema50.slice(s0);
    const wide = W > 900, x0 = wide ? W * 0.40 : 16, x1 = W - (wide ? 150 : 16);
    const lo = Math.min(...l, ...e), hi = Math.max(...h, ...e);
    const y = d3.scaleLinear([lo, hi], [H - 26, wide ? 70 : 150]);
    const step = (x1 - x0) / N, bw = Math.max(2, step * 0.62);
    const xc = i => x0 + step * (i + 0.5);
    const g = [];
    for (let i = 0; i < N; i++) {
      const up = c[i] >= o[i], top = y(Math.max(o[i], c[i])), bh = Math.max(1.5, Math.abs(y(o[i]) - y(c[i])));
      const live = i === N - 1 ? " live" : "";
      g.push(`<g class="cd ${up ? "up" : "dn"}${live}" style="--k:${i}"><line x1="${xc(i).toFixed(1)}" x2="${xc(i).toFixed(1)}" y1="${y(h[i]).toFixed(1)}" y2="${y(l[i]).toFixed(1)}"/>`
        + `<rect x="${(xc(i) - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="1"/></g>`);
    }
    const ema = d3.line().x((v, i) => xc(i)).y(v => y(v)).curve(d3.curveMonotoneX)(e);
    const last = c[N - 1], ly = y(last), a = S && S.assets.find(x => x.id === "SPX");
    const chg = a && a.chg1d != null ? `${a.chg1d >= 0 ? "▲" : "▼"} ${(Math.abs(a.chg1d) * 100).toFixed(2)}%` : "";
    const lab = wide ? `<g class="lp-lastlab ${a && a.chg1d < 0 ? "dn" : "up"}"><rect x="${x1 + 10}" y="${(ly - 21).toFixed(1)}" width="128" height="42" rx="7"/>
        <text x="${x1 + 20}" y="${(ly - 5).toFixed(1)}" class="n">S&amp;P 500</text><text x="${x1 + 20}" y="${(ly + 13).toFixed(1)}" class="v">${last.toLocaleString("en-US", { maximumFractionDigits: 2 })} <tspan>${chg}</tspan></text></g>` : "";
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", `lp-bg${animate ? " anim" : ""}`);
    svg.innerHTML = `<g class="lp-candles">${g.join("")}</g>
      <path class="lp-ema" pathLength="1" d="${ema}"/>
      <line class="lp-lastln" x1="${x0}" x2="${x1 + 8}" y1="${ly.toFixed(1)}" y2="${ly.toFixed(1)}"/>
      <circle class="lp-lastdot" cx="${xc(N - 1).toFixed(1)}" cy="${ly.toFixed(1)}" r="3.5"/>${lab}
      ${wide ? `<text class="lp-emalab" x="${x0}" y="${(y(e[0]) - 8).toFixed(1)}">EMA50</text>` : ""}`;
  }
  async function heroBg(S) {
    try { heroData = await getJSON("data/assets/SPX.json"); } catch (e) { return; }
    heroCandles(heroData, S, true);
    let t;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => heroCandles(heroData, S, false), 150); });
    // pause the endless animations while the tab is hidden
    document.addEventListener("visibilitychange", () => document.body.classList.toggle("lp-paused", document.hidden));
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
    return `<article class="lp-card k-${o.key}${o.feature ? " feature" : ""}" data-key="${o.key}" style="--acc:${o.acc}; --i:${i}">
      <a class="lp-card-link" href="${o.href}" aria-label="เปิดหน้า ${esc(o.title)}"></a>
      <div class="lp-card-head">${icon(o.key)}<div><h3>${o.title}</h3><p class="lp-tag">${o.tag}</p></div></div>
      <p class="lp-desc">${o.desc}</p>
      ${o.extra || ""}
      <div class="lp-stat">${o.stat ? `<div><div class="k">${o.stat.k}</div><div class="v">${o.stat.v}</div><div class="d ${o.stat.dir || ""}">${o.stat.d || ""}</div></div>${o.stat.spark || ""}` : `<div class="muted">ข้อมูลยังไม่พร้อม</div>`}</div>
      <div class="lp-card-foot"><span class="lp-open">เปิดหน้า →</span>${(o.subs || []).map(([h, t]) => `<a class="lp-sub" href="${h}">${t}</a>`).join("")}</div>
    </article>`;
  }

  // night sky behind the topics: twinkling stars (fixed seed so the sky looks the same every visit)
  function starField() {
    const sec = document.getElementById("topics");
    if (!sec || sec.querySelector(".lp-stars")) return;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const W = 1400, H = 1100, g = [];
    for (let i = 0; i < 170; i++) {
      const big = rnd() < .08, r = big ? 1.4 + rnd() : .4 + rnd() * .9;
      const x = (rnd() * W).toFixed(1), y = (rnd() * H).toFixed(1);
      const st = `--d:${(2.5 + rnd() * 5).toFixed(1)}s; --dl:${(-rnd() * 6).toFixed(1)}s; --o:${(.25 + rnd() * .6).toFixed(2)}`;
      g.push(`<circle class="st${big ? " big" : ""}" cx="${x}" cy="${y}" r="${r.toFixed(2)}" style="${st}"/>`);
      if (big && rnd() < .6) g.push(`<path class="spk" d="M${x - 6} ${y}h12M${x} ${y - 6}v12" style="${st}"/>`);
    }
    sec.classList.add("lp-sky");
    sec.insertAdjacentHTML("afterbegin", `<svg class="lp-stars" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${g.join("")}</svg>
      <span class="lp-shoot"></span><span class="lp-shoot s2"></span>`);
  }

  // constellation lines between the cards (only drawn when the star-map layout is active)
  const EDGES = [["valuation", "credit"], ["credit", "commodity"], ["commodity", "funding"], ["funding", "cb"], ["cb", "fx"], ["fx", "valuation"],
    ["technical", "valuation"], ["technical", "commodity"], ["technical", "cb"], ["technical", "credit"], ["technical", "fx"], ["technical", "funding"]];
  // Three layouts for the seven topics on wide screens (narrow screens always use the grid):
  //   sky    = star map: cards float as a constellation joined by lines
  //   hive   = honeycomb: hexagonal cards, Technical in the middle of a ring of six
  //   orbit  = solar system: Technical is the sun, six planets circle it slowly (pauses on hover)
  const LAYOUTS = [["sky", "Star map"], ["hive", "Honeycomb"], ["orbit", "Solar system"]];
  const wideScreen = () => window.matchMedia("(min-width: 1180px)").matches;
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function layouts(grid) {
    const svg = document.getElementById("lp-links");
    let mode = new URLSearchParams(location.search).get("layout");
    if (!LAYOUTS.some(l => l[0] === mode)) { try { mode = localStorage.getItem("gmtd-lp-layout"); } catch (e) {} }
    if (!LAYOUTS.some(l => l[0] === mode)) mode = "sky";
    let raf = 0, angle = -Math.PI / 2, paused = false, last = 0;

    const centers = () => {
      const at = {};
      grid.querySelectorAll(".lp-card").forEach(c => { at[c.dataset.key] = [c.offsetLeft + c.offsetWidth / 2, c.offsetTop + c.offsetHeight / 2]; });
      return at;
    };
    const lineTag = (a, b, A, B, i) => {
      const ln = `x1="${A[0].toFixed(0)}" y1="${A[1].toFixed(0)}" x2="${B[0].toFixed(0)}" y2="${B[1].toFixed(0)}"`;
      return `<line data-a="${a}" data-b="${b}" ${ln}/><line class="flow" pathLength="1" ${ln} style="animation-delay:${(-i * .7).toFixed(1)}s"/>`;
    };
    function drawSky() {
      const at = centers();
      svg.setAttribute("viewBox", `0 0 ${grid.clientWidth} ${grid.clientHeight}`);
      svg.innerHTML = EDGES.filter(([a, b]) => at[a] && at[b]).map(([a, b], i) => lineTag(a, b, at[a], at[b], i)).join("")
        + Object.values(at).map(([x, y]) => `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="2.5"/>`).join("");
    }
    // solar system: place planets on an ellipse; rings and sun-to-planet beams in the SVG
    const planets = () => [...grid.querySelectorAll(".lp-card:not(.feature)")];
    function placeOrbit() {
      const W = grid.clientWidth, H = grid.clientHeight, cx = W / 2, cy = H / 2;
      const rx = Math.min(W / 2 - 150, 520), ry = H / 2 - 120, ps = planets();
      const pos = {};
      ps.forEach((c, i) => {
        const t = angle + i * Math.PI * 2 / ps.length, x = cx + rx * Math.cos(t), y = cy + ry * Math.sin(t);
        const depth = (Math.sin(t) + 1) / 2;                      // 0 = far (top), 1 = near (bottom)
        c.style.left = `${(x - c.offsetWidth / 2).toFixed(1)}px`; c.style.top = `${(y - c.offsetHeight / 2).toFixed(1)}px`;
        c.style.setProperty("--depth", depth.toFixed(3));
        c.style.zIndex = String(2 + Math.round(depth * 10));
        pos[c.dataset.key] = [x, y];
      });
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.innerHTML = `<ellipse class="ring" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/><ellipse class="ring faint" cx="${cx}" cy="${cy}" rx="${rx * .62}" ry="${ry * .62}"/>
        <ellipse class="ring faint" cx="${cx}" cy="${cy}" rx="${rx * 1.16}" ry="${ry * 1.12}"/>`
        + Object.entries(pos).map(([k, P], i) => lineTag("technical", k, [cx, cy], P, i)).join("");
    }
    function tick(ts) {
      if (!paused && !reduced() && last) angle += (ts - last) / 1000 * (Math.PI * 2 / 240);   // one turn in 4 minutes
      last = ts;
      placeOrbit();
      raf = requestAnimationFrame(tick);
    }
    function clearInline() {
      grid.querySelectorAll(".lp-card").forEach(c => { c.style.left = c.style.top = c.style.zIndex = ""; c.style.removeProperty("--depth"); });
    }
    function apply() {
      cancelAnimationFrame(raf); raf = 0; last = 0;
      grid.classList.remove("sky", "hive", "orbit");
      grid.classList.add(mode);
      clearInline();
      svg.innerHTML = "";
      if (!wideScreen()) return;
      if (mode === "sky") drawSky();
      else if (mode === "orbit") raf = requestAnimationFrame(tick);
    }

    // switcher above the cards
    const sw = document.createElement("div");
    sw.className = "lp-switch";
    sw.innerHTML = `<span>รูปแบบ</span>` + LAYOUTS.map(([k, t]) => `<button type="button" data-l="${k}" aria-pressed="${k === mode}">${t}</button>`).join("");
    grid.before(sw);
    sw.onclick = e => {
      const btn = e.target.closest("button"); if (!btn) return;
      mode = btn.dataset.l;
      try { localStorage.setItem("gmtd-lp-layout", mode); } catch (err) {}
      sw.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === btn));
      apply();
    };

    apply();
    let t; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(apply, 120); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (mode === "sky" && wideScreen()) drawSky(); });
    // hover: light up a card's lines; the solar system stops turning so a planet is easy to click
    grid.addEventListener("pointerover", ev => {
      const c = ev.target.closest(".lp-card"), k = c && c.dataset.key;
      paused = !!c;
      svg.querySelectorAll("line:not(.flow)").forEach(l => l.classList.toggle("on", !!k && (l.dataset.a === k || l.dataset.b === k)));
    });
    grid.addEventListener("pointerleave", () => { paused = false; svg.querySelectorAll("line.on").forEach(l => l.classList.remove("on")); });
    document.addEventListener("visibilitychange", () => { if (mode === "orbit" && wideScreen()) { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) { last = 0; raf = requestAnimationFrame(tick); } } });
  }

  async function init() {
    const [S, V, C, F, B, M, K] = await Promise.all(["summary.json", "valuation.json", "credit.json", "fx.json", "cb.json", "funding.json", "commodity.json"].map(load));
    if (S) {
      const t = new Date(S.generated).toLocaleString("th-TH-u-ca-gregory", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
      document.getElementById("lp-asof").innerHTML = `อัปเดตล่าสุด ${t} น.`;
      heroBg(S);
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
    grid.innerHTML = `<svg class="lp-links" id="lp-links" aria-hidden="true"></svg>` + cards.map(card).join("");
    starField();
    layouts(grid);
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
