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

  // Interactive galaxy behind the topic cards (canvas). Thousands of stars sit on spiral arms that turn
  // slowly (inner stars faster). The pointer pushes nearby stars aside and drags them along its path; each
  // star springs back to its place in the arm. Near and far stars shift by different amounts (parallax).
  // Pauses when the tab is hidden or the section is off screen; a single still frame under reduced motion.
  function galaxy() {
    const sec = document.getElementById("topics"), grid = document.getElementById("lp-grid");
    if (!sec || sec.querySelector(".lp-galaxy")) return;
    sec.classList.add("lp-sky");
    sec.insertAdjacentHTML("afterbegin", `<canvas class="lp-galaxy" aria-hidden="true"></canvas><span class="lp-shoot"></span><span class="lp-shoot s2"></span>`);
    const cv = sec.querySelector(".lp-galaxy"), ctx = cv.getContext("2d");
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += rnd(); return u / 2 - 1; };   // ~N(0, .58), range -1..1
    // palette: core warm white -> blue -> teal / violet in the arms
    const COLORS = ["255,236,200", "190,215,255", "120,170,255", "110,235,210", "175,140,255"];
    let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, R = 0, stars = [], field = [];
    const mouse = { x: -1e4, y: -1e4, vx: 0, vy: 0, px: null, py: null, inside: false };
    const ARMS = 4, TILT = 0.5, ROT = -0.32;            // ellipse squash and tilt of the disc
    // The whole disc turns as one piece (about 3.5 min a turn). Inner stars must NOT turn faster than outer ones:
    // that winds the arms tighter every turn and after a few minutes the spiral smears into a solid disc.
    const SPIN = 0.03;
    const cosR = Math.cos(ROT), sinR = Math.sin(ROT);

    function build() {
      const r = cv.getBoundingClientRect();
      W = r.width; H = r.height; dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = grid.getBoundingClientRect();
      cx = g.left - r.left + g.width / 2; cy = g.top - r.top + g.height / 2;
      R = Math.min(W * 0.46, 760);
      seed = 11;
      const n = W < 700 ? 900 : W < 1180 ? 1800 : 3200;
      stars = [];
      for (let i = 0; i < n; i++) {
        const core = rnd() < 0.18;
        const d = core ? Math.abs(gauss()) * 0.22 : Math.pow(rnd(), 0.75);        // 0 centre .. 1 edge
        const arm = Math.floor(rnd() * ARMS);
        const th = arm * Math.PI * 2 / ARMS + d * 5.2 + gauss() * (0.35 + d * 0.25);
        const z = 0.35 + rnd() * 0.65;                                           // depth: 1 = near
        const ci = d < 0.12 ? 0 : d < 0.3 ? (rnd() < .6 ? 1 : 0) : [1, 2, 2, 3, 4][Math.floor(rnd() * 5)];
        stars.push({ d, th, z, ci, s: (core ? 1.5 : 1.0) + rnd() * 1.8 * z, a: 0.55 + rnd() * 0.45, glow: rnd() < 0.07, ph: rnd() * 6.28, tw: 0.6 + rnd() * 2,
          dx: 0, dy: 0, vx: 0, vy: 0, x: 0, y: 0 });
      }
      // a sparse field of background stars across the whole sky
      stars.sort((p, q) => p.ci - q.ci);
      field = [];
      for (let i = 0; i < (W < 700 ? 90 : 220); i++)
        field.push({ x: rnd() * W, y: rnd() * H, z: 0.2 + rnd() * 0.5, s: 0.5 + rnd() * 1.1, a: 0.2 + rnd() * 0.6, ph: rnd() * 6.28, tw: 0.5 + rnd() * 1.5, dx: 0, dy: 0, vx: 0, vy: 0 });
    }

    let t = 0, last = 0, raf = 0, visible = true;
    // eased pointer state: parallax offset and pointer influence glide in and out instead of jumping
    // when the cursor enters or leaves the galaxy
    const par = { x: 0, y: 0 }; let inf = 0;
    const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function step(s, hx, hy, k) {
      // pointer: push away inside a radius, plus drag along the pointer's motion
      const ex = hx + s.dx - mouse.x, ey = hy + s.dy - mouse.y, d2 = ex * ex + ey * ey, RAD = 120;
      if (d2 < RAD * RAD) {
        const d = Math.sqrt(d2) || 1, f = (1 - d / RAD);
        s.vx += ((ex / d) * f * f * 1.6 * k + mouse.vx * f * 0.02) * inf;
        s.vy += ((ey / d) * f * f * 1.6 * k + mouse.vy * f * 0.02) * inf;
      }
      s.vx += -s.dx * 0.06; s.vy += -s.dy * 0.06;           // spring home (stiff: stars settle back quickly)
      s.vx *= 0.8; s.vy *= 0.8;
      s.dx += s.vx; s.dy += s.vy;
    }
    function frame(ts) {
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
      if (!still()) t += dt;
      mouse.vx *= 0.7; mouse.vy *= 0.7;
      ctx.clearRect(0, 0, W, H);
      // soft core glow
      const ease = 1 - Math.exp(-dt * 2.2);                                  // ~0.5 s glide
      par.x += ((mouse.inside ? mouse.x - cx : 0) - par.x) * ease;
      par.y += ((mouse.inside ? mouse.y - cy : 0) - par.y) * ease;
      inf += ((mouse.inside ? 1 : 0) - inf) * (1 - Math.exp(-dt * 3));
      const pxm = par.x, pym = par.y;
      const gx = cx - pxm * 0.012, gy = cy - pym * 0.012;
      let grd = ctx.createRadialGradient(gx, gy, 0, gx, gy, R * 0.55);
      grd.addColorStop(0, "rgba(255,225,180,.42)"); grd.addColorStop(0.18, "rgba(150,170,255,.22)"); grd.addColorStop(0.5, "rgba(90,120,255,.08)"); grd.addColorStop(1, "rgba(40,60,140,0)");
      ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(gx, gy, R * 0.55, R * 0.55 * TILT * 1.3, ROT, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = "lighter";
      // faint dust lanes along the arms
      for (let k = 0; k < ARMS; k++) {
        ctx.beginPath();
        for (let d = 0.08; d <= 1; d += 0.02) {
          const ang = k * Math.PI * 2 / ARMS + d * 5.2 + t * SPIN;
          const ex = Math.cos(ang) * d * R, ey = Math.sin(ang) * d * R * TILT;
          const x = cx + ex * cosR - ey * sinR - pxm * 0.03, y = cy + ex * sinR + ey * cosR - pym * 0.03;
          d === 0.08 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "rgba(120,160,255,.05)"; ctx.lineWidth = 46; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
        ctx.strokeStyle = "rgba(150,190,255,.05)"; ctx.lineWidth = 16; ctx.stroke();
      }
      for (const s of field) {
        const hx = s.x - pxm * 0.02 * s.z, hy = s.y - pym * 0.02 * s.z;
        step(s, hx, hy, 0.6);
        ctx.globalAlpha = s.a * (0.55 + 0.45 * Math.sin(t * s.tw + s.ph));
        ctx.fillStyle = "rgb(220,235,255)";
        ctx.fillRect(hx + s.dx, hy + s.dy, s.s, s.s);
      }
      let cur = -1;
      {
        for (const s of stars) {
          if (s.ci !== cur) { cur = s.ci; ctx.fillStyle = `rgb(${COLORS[cur]})`; }
          const ang = s.th + t * SPIN + 0.04 * Math.sin(t * s.tw * 0.25 + s.ph);   // rigid turn + a small bounded sway
          const r = s.d * R, ex = Math.cos(ang) * r, ey = Math.sin(ang) * r * TILT;
          const hx = cx + ex * cosR - ey * sinR - pxm * 0.035 * s.z, hy = cy + ex * sinR + ey * cosR - pym * 0.035 * s.z;
          step(s, hx, hy, 1);
          const sp = Math.min(1, Math.hypot(s.vx, s.vy) / 6);                // stars that move glow brighter
          ctx.globalAlpha = Math.min(1, s.a * (0.6 + 0.4 * Math.sin(t * s.tw + s.ph)) + sp * 0.5);
          const z = s.s + sp * 1.2;
          ctx.fillRect(hx + s.dx - z / 2, hy + s.dy - z / 2, z, z);
          if (s.glow) { ctx.globalAlpha *= 0.18; ctx.beginPath(); ctx.arc(hx + s.dx, hy + s.dy, z * 3.2, 0, 6.283); ctx.fill(); }
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      raf = (visible && !document.hidden && !still()) ? requestAnimationFrame(frame) : 0;
    }
    const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };

    let lastCX = null, lastCY = null;
    // scrolling moves the galaxy under a resting cursor: refresh the position without adding velocity
    window.addEventListener("scroll", () => {
      if (lastCX == null) return;
      const r = cv.getBoundingClientRect(), x = lastCX - r.left, y = lastCY - r.top;
      mouse.inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      mouse.x = mouse.px = x; mouse.y = mouse.py = y;
    }, { passive: true });
    window.addEventListener("pointermove", ev => {
      lastCX = ev.clientX; lastCY = ev.clientY;
      const r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      mouse.inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      const cl = v => Math.max(-30, Math.min(30, v));                       // a fast first move cannot fling the stars
      if (mouse.px != null) { mouse.vx = mouse.vx * 0.5 + cl(x - mouse.px) * 0.5; mouse.vy = mouse.vy * 0.5 + cl(y - mouse.py) * 0.5; }
      mouse.px = x; mouse.py = y; mouse.x = x; mouse.y = y;
      if (still() && mouse.inside) start();
    }, { passive: true });
    document.addEventListener("pointerleave", () => { mouse.inside = false; mouse.px = null; mouse.vx = mouse.vy = 0; });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
    if ("IntersectionObserver" in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); }).observe(cv);
    let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { build(); start(); }, 150); });
    build(); start();
    // the cards move the grid's centre when the layout changes: re-centre the galaxy
    galaxy.recentre = () => { build(); start(); };
  }

  // Solar system (wide screens only): Technical is the sun in the middle, the other six topic cards orbit it on
  // an ellipse, one turn in 4 minutes. Nearer planets (lower on screen) are larger and fully opaque. Cards are moved
  // with transform only. Hovering a card eases the orbit to a stop (and eases it back) so a planet is easy to click.
  function orbit(grid) {
    const wide = () => window.matchMedia("(min-width: 1180px)").matches;
    const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ps = [...grid.querySelectorAll(".lp-card:not(.feature)")];
    let size = [], W = 0, H = 0, angle = -Math.PI / 2, speed = 1, hover = null, last = 0, raf = 0;
    const measure = () => { W = grid.clientWidth; H = grid.clientHeight; size = ps.map(c => [c.offsetWidth, c.offsetHeight]); ps.forEach(c => c._k = 1); };
    function place() {
      const cx = W / 2, cy = H / 2, rx = Math.min(W / 2 - 150, 520), ry = H / 2 - 120;
      ps.forEach((c, i) => {
        const t = angle + i * Math.PI * 2 / ps.length, x = cx + rx * Math.cos(t), y = cy + ry * Math.sin(t);
        const depth = (Math.sin(t) + 1) / 2;                                   // 0 = far (top), 1 = near (bottom)
        c._k += ((c === hover ? 1.08 : 1) - c._k) * 0.18;                       // hover grow, eased
        const k = (0.86 + depth * 0.2) * c._k, [w, h] = size[i];
        c.style.transform = `translate3d(${(x - w / 2).toFixed(2)}px, ${(y - h / 2).toFixed(2)}px, 0) scale(${k.toFixed(4)})`;
        c.style.opacity = c === hover ? "1" : (0.8 + depth * 0.2).toFixed(3);
        const z = c === hover ? "30" : String(2 + Math.round(depth * 10));
        if (c.style.zIndex !== z) c.style.zIndex = z;
      });
    }
    function frame(ts) {
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
      speed += ((hover ? 0 : 1) - speed) * Math.min(1, dt * 4);               // ease to a stop / back to speed
      angle += dt * speed * Math.PI * 2 / 240;
      place();
      raf = document.hidden ? 0 : requestAnimationFrame(frame);
    }
    function reset() {
      cancelAnimationFrame(raf); raf = 0; last = 0;
      if (!wide()) { ps.forEach(c => { c.style.transform = c.style.opacity = c.style.zIndex = ""; }); return; }
      measure(); place();
      if (!still()) raf = requestAnimationFrame(frame);
    }
    grid.addEventListener("pointerover", ev => { hover = ev.target.closest(".lp-card:not(.feature)"); });
    grid.addEventListener("pointerleave", () => { hover = null; });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !raf && wide() && !still()) { last = 0; raf = requestAnimationFrame(frame); } });
    let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { reset(); if (galaxy.recentre) galaxy.recentre(); }, 150); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (wide()) measure(); });
    reset();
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
    grid.classList.add("orbit");
    grid.innerHTML = cards.map(card).join("");
    galaxy();
    orbit(grid);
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
