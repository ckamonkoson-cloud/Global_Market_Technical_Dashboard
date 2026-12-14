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

  // ---------- Markets of the world: regular trading sessions (local time) of the main exchanges.
  // Holidays and special sessions are not known here, so the globe shows "regular hours", not a live feed.
  // Sources checked Dec 2026: TSE closes 15:30 since Nov 2024 (JPX); SET afternoon starts 14:00 since Mar 2024;
  // B3 hours shift with US/EU daylight saving, ~10:00-17:00 Brasília.
  const MARKETS = [
    ["New York", 40.71, -74.01, "America/New_York", [[570, 960]]],
    ["Toronto", 43.65, -79.38, "America/Toronto", [[570, 960]]],
    ["São Paulo", -23.55, -46.63, "America/Sao_Paulo", [[600, 1020]]],
    ["London", 51.51, -0.13, "Europe/London", [[480, 990]]],
    ["Frankfurt", 50.11, 8.68, "Europe/Berlin", [[540, 1050]]],
    ["Paris", 48.86, 2.35, "Europe/Paris", [[540, 1050]]],
    ["Zurich", 47.38, 8.54, "Europe/Zurich", [[540, 1050]]],
    ["Johannesburg", -26.2, 28.05, "Africa/Johannesburg", [[540, 1020]]],
    ["Mumbai", 19.08, 72.88, "Asia/Kolkata", [[555, 930]]],
    ["Bangkok", 13.76, 100.5, "Asia/Bangkok", [[600, 750], [840, 990]]],
    ["Singapore", 1.35, 103.82, "Asia/Singapore", [[540, 720], [780, 1020]]],
    ["Shanghai", 31.23, 121.47, "Asia/Shanghai", [[570, 690], [780, 900]]],
    ["Hong Kong", 22.32, 114.17, "Asia/Hong_Kong", [[570, 720], [780, 960]]],
    ["Seoul", 37.57, 126.98, "Asia/Seoul", [[540, 930]]],
    ["Tokyo", 35.68, 139.69, "Asia/Tokyo", [[540, 690], [750, 930]]],
    ["Sydney", -33.87, 151.21, "Australia/Sydney", [[600, 960]]],
  ].map(([name, lat, lon, tz, ses]) => ({ name, lat, lon, tz, ses }));
  // for testing: ?at=2026-12-14T15:00:00Z pretends the page is opened at that moment
  const AT = (() => { const q = new URLSearchParams(location.search).get("at"); const d = q && new Date(q); return d && !isNaN(d) ? d.getTime() - Date.now() : 0; })();
  const now = () => new Date(Date.now() + AT);
  // offset of a zone from UTC (minutes) at a given moment, via Intl (handles daylight saving)
  function tzOffset(tz, d) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(d).map(x => [x.type, x.value]));
    return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(d.getTime() / 60000) * 60000) / 60000;
  }
  function isOpen(m, t, off) {
    const l = new Date(t + off * 60000), wd = l.getUTCDay(), mins = l.getUTCHours() * 60 + l.getUTCMinutes();
    return wd >= 1 && wd <= 5 && m.ses.some(([a, b]) => mins >= a && mins < b);
  }
  function marketStatus() {
    const d = now(), t = d.getTime();
    MARKETS.forEach(m => { m.off = tzOffset(m.tz, d); m.open = isOpen(m, t, m.off); });
    const open = MARKETS.filter(m => m.open);
    let next = null;
    if (!open.length) {
      for (let k = 5; k <= 4 * 24 * 60 && !next; k += 5) { const m = MARKETS.find(m => isOpen(m, t + k * 60000, m.off)); if (m) next = { m, k }; }
    }
    return { open, next };
  }
  function statusLine(s) {
    const el = document.getElementById("lp-markets"); if (!el) return;
    const hm = k => k >= 60 ? `${Math.floor(k / 60)} ชม.${k % 60 ? ` ${k % 60} นาที` : ""}` : `${k} นาที`;
    // say "regular hours", never "open now": exchange holidays are not known here
    el.innerHTML = (s.open.length
      ? `<span class="dot on"></span><span class="nw">อยู่ในเวลาทำการปกติ <b>${s.open.length}</b> ตลาด:</span> ${s.open.map(m => esc(m.name)).join(" · ")}`
      : `<span class="dot"></span>ตลาดหุ้นหลักอยู่นอกเวลาทำการ${s.next ? ` · ${esc(s.next.m.name)} เริ่มเวลาทำการในอีก ${hm(s.next.k)}` : ""}`)
      + ` <span class="nw muted">(ไม่รวมวันหยุด)</span>`;
    el.title = "ตามเวลาทำการปกติของแต่ละตลาด ไม่รวมวันหยุดนักขัตฤกษ์";
  }

  // ---------- The globe: a dotted Earth (Natural Earth land, public domain) turning slowly behind the topic cards.
  // Day and night are real (sun position from the clock). Exchanges glow while in their regular session and the
  // open ones are joined by arcs. Drawn on a canvas that ignores the pointer, so every card stays clickable.
  // Pauses when the tab is hidden or the globe is off screen; one still frame under reduced motion.
  async function globe() {
    const sec = document.getElementById("topics"), grid = document.getElementById("lp-grid");
    if (!sec || sec.querySelector(".lp-globe")) return;
    let dots;
    try { dots = (await getJSON("data/globe-dots.json")).d; } catch (e) { return; }
    sec.classList.add("lp-sky");
    sec.insertAdjacentHTML("afterbegin", `<canvas class="lp-globe" aria-hidden="true"></canvas>`);
    const band = document.createElement("div"); band.className = "lp-globe-band"; grid.before(band);
    const cv = sec.querySelector(".lp-globe"), ctx = cv.getContext("2d");
    const RAD = Math.PI / 180, N = dots.length / 2;
    const LON = new Float32Array(N), LAT = new Float32Array(N);
    for (let i = 0; i < N; i++) { LON[i] = dots[2 * i] / 10 * RAD; LAT[i] = dots[2 * i + 1] / 10 * RAD; }
    const sinLat = LAT.map(Math.sin), cosLat = LAT.map(Math.cos);
    const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, R = 0, stars = [];
    let status = marketStatus(), sun = sunVec();
    statusLine(status);
    // start facing the open markets (or Bangkok when none is open)
    const mean = a => Math.atan2(a.reduce((s, m) => s + Math.sin(m.lon * RAD), 0), a.reduce((s, m) => s + Math.cos(m.lon * RAD), 0)) / RAD;
    let lonC = status.open.length ? mean(status.open) : 100;
    const latC = 18 * RAD, sC = Math.sin(latC), cC = Math.cos(latC), SPIN = 2;        // degrees per second (one turn in 3 min)

    function sunVec() {           // subsolar point: declination from the day of year, longitude from UTC time
      const d = now(), doy = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
      const dec = -23.44 * Math.cos(2 * Math.PI / 365 * (doy + 10)) * RAD;
      const lon = -((d.getUTCHours() + d.getUTCMinutes() / 60) - 12) * 15 * RAD;
      return [Math.cos(dec) * Math.cos(lon), Math.cos(dec) * Math.sin(lon), Math.sin(dec)];
    }
    // orthographic projection; returns [x, y, z] with z > 0 on the near side
    function proj(sl, cl, lon, h = 0) {
      const d = lon - lonC * RAD, k = R * (1 + h);
      return [cx + k * cl * Math.sin(d), cy - k * (cC * sl - sC * cl * Math.cos(d)), sC * sl + cC * cl * Math.cos(d)];
    }
    function build() {
      // narrow screens: the canvas covers only the globe band, so nothing is redrawn behind the cards below
      const wide = getComputedStyle(band).display === "none";
      cv.style.top = wide ? "" : `${band.offsetTop - 20}px`;
      cv.style.height = wide ? "" : `${band.offsetHeight + 40}px`;
      const r = cv.getBoundingClientRect();
      W = r.width; H = r.height; dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = (wide ? grid : band).getBoundingClientRect();
      cx = g.left - r.left + g.width / 2; cy = g.top - r.top + g.height / 2;
      R = wide ? Math.min(230, g.width * 0.18, g.height * 0.25) : Math.min(g.width * 0.4, g.height * 0.42, 190);
      let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      stars = Array.from({ length: Math.round(W * H / 9000) }, () => [rnd() * W, rnd() * H, 0.4 + rnd() * 1.1, 0.15 + rnd() * 0.5, rnd() * 6.28]);
    }
    // soft glow sprite for open exchanges
    const glow = document.createElement("canvas"); glow.width = glow.height = 64;
    { const g = glow.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(160,255,225,1)"); gr.addColorStop(0.25, "rgba(80,240,190,.55)"); gr.addColorStop(1, "rgba(40,200,160,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }

    let t = 0, last = 0, raf = 0, visible = true;
    function frame(ts) {
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
      if (!still()) { t += dt; lonC -= dt * SPIN; }
      ctx.clearRect(0, 0, W, H);
      // background stars
      ctx.fillStyle = "#dbe9ff";
      for (const [x, y, s, a, ph] of stars) { ctx.globalAlpha = a * (0.7 + 0.3 * Math.sin(t * 0.8 + ph)); ctx.fillRect(x, y, s, s); }
      ctx.globalAlpha = 1;
      // atmosphere and ocean
      let gr = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.35);
      gr.addColorStop(0, "rgba(70,150,255,.35)"); gr.addColorStop(0.35, "rgba(40,110,230,.12)"); gr.addColorStop(1, "rgba(20,60,160,0)");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, R * 1.35, 0, 6.2832); ctx.fill();
      gr = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      gr.addColorStop(0, "#14386e"); gr.addColorStop(0.7, "#0a1f42"); gr.addColorStop(1, "#071630");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = "rgba(140,200,255,.35)"; ctx.lineWidth = 1; ctx.stroke();
      // land dots: day side bright, night side dim; back side hidden
      const [sx, sy, sz] = sun, ds = Math.max(1.3, R / 120);
      for (let pass = 0; pass < 2; pass++) {
        ctx.fillStyle = pass ? "rgb(175,230,255)" : "rgb(90,130,210)";
        for (let i = 0; i < N; i++) {
          const [x, y, z] = proj(sinLat[i], cosLat[i], LON[i]);
          if (z <= 0) continue;
          const lit = cosLat[i] * Math.cos(LON[i]) * sx + cosLat[i] * Math.sin(LON[i]) * sy + sinLat[i] * sz;
          if ((lit > 0) !== !!pass) continue;
          ctx.globalAlpha = (0.25 + 0.75 * z) * (pass ? 0.55 + 0.45 * Math.min(1, lit * 3) : 0.55);
          ctx.fillRect(x - ds / 2, y - ds / 2, ds, ds);
        }
      }
      ctx.globalAlpha = 1;
      // arcs between open markets, west to east, with a light travelling along each
      const open = status.open.slice().sort((a, b) => a.lon - b.lon);
      ctx.lineWidth = 1.3;
      for (let j = 0; j + 1 < open.length; j++) {
        const a = open[j], b = open[j + 1];
        const va = [Math.cos(a.lat * RAD) * Math.cos(a.lon * RAD), Math.cos(a.lat * RAD) * Math.sin(a.lon * RAD), Math.sin(a.lat * RAD)];
        const vb = [Math.cos(b.lat * RAD) * Math.cos(b.lon * RAD), Math.cos(b.lat * RAD) * Math.sin(b.lon * RAD), Math.sin(b.lat * RAD)];
        const om = Math.acos(Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
        if (om < 0.02) continue;
        const pts = [];
        for (let k = 0; k <= 32; k++) {
          const f = k / 32, s1 = Math.sin((1 - f) * om) / Math.sin(om), s2 = Math.sin(f * om) / Math.sin(om);
          const v = [va[0] * s1 + vb[0] * s2, va[1] * s1 + vb[1] * s2, va[2] * s1 + vb[2] * s2];
          const sl = v[2], cl = Math.hypot(v[0], v[1]), lon = Math.atan2(v[1], v[0]), h = Math.sin(f * Math.PI) * (0.05 + om * 0.12);
          const p = proj(sl, cl, lon, h);
          p.push(p[2] > 0 || Math.hypot(p[0] - cx, p[1] - cy) > R);        // visible: near side, or lifted past the rim
          pts.push(p);
        }
        ctx.strokeStyle = "rgba(127,245,210,.45)";
        ctx.beginPath();
        for (let k = 1; k < pts.length; k++) if (pts[k][3] && pts[k - 1][3]) { ctx.moveTo(pts[k - 1][0], pts[k - 1][1]); ctx.lineTo(pts[k][0], pts[k][1]); }
        ctx.stroke();
        const q = pts[Math.floor(((t * 0.35 + j * 0.37) % 1) * 32)];
        if (q && q[3]) { ctx.drawImage(glow, q[0] - 7, q[1] - 7, 14, 14); }
      }
      // exchanges
      ctx.font = "600 11.5px Sarabun, system-ui, sans-serif"; ctx.textBaseline = "middle";
      const boxes = [];                                     // labels already placed: skip one that would overlap
      for (const m of MARKETS) {
        const [x, y, z] = proj(Math.sin(m.lat * RAD), Math.cos(m.lat * RAD), m.lon * RAD);
        if (z <= 0.05) continue;
        if (m.open) {
          const s = 16 + 6 * Math.sin(t * 2.4 + m.lon);
          ctx.globalAlpha = Math.min(1, z * 1.5); ctx.drawImage(glow, x - s / 2, y - s / 2, s, s);
          ctx.fillStyle = "#eafff7"; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 6.2832); ctx.fill();
          if (R > 140) {
            const w = ctx.measureText(m.name).width, b = [x + 7, y - 14, x + 9 + w, y];
            if (!boxes.some(o => b[0] < o[2] && o[0] < b[2] && b[1] < o[3] && o[1] < b[3])) {
              boxes.push(b); ctx.fillStyle = "rgba(220,255,240,.9)"; ctx.fillText(m.name, x + 7, y - 7);
            }
          }
        } else {
          ctx.globalAlpha = 0.6 * z; ctx.strokeStyle = "#9fb6d8"; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 6.2832); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      raf = (visible && !document.hidden && !still()) ? requestAnimationFrame(frame) : 0;
    }
    const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
    document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
    if ("IntersectionObserver" in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); }).observe(cv);
    // follow the real size of the section, not window resizes: a scrollbar appearing or the layout switching at
    // 1180px changes the size without any resize event, and a stale canvas would be stretched into an oval
    let rt; const rebuild = () => { clearTimeout(rt); rt = setTimeout(() => { build(); start(); if (!raf) frame(0); }, 100); };
    if ("ResizeObserver" in window) new ResizeObserver(rebuild).observe(sec); else window.addEventListener("resize", rebuild);
    // market status and the sun move slowly: refresh every 30 s
    setInterval(() => { status = marketStatus(); sun = sunVec(); statusLine(status); if (!raf) frame(0); }, 30000);
    build(); start();
    if (still()) frame(0);
    globe.rebuild = () => { build(); if (!raf) frame(0); };
  }

  // Orbit (wide screens only): all seven topic cards circle the globe on an ellipse, one turn in 4 minutes.
  // Nearer cards (lower on screen) are larger and fully opaque. Cards move by transform only. Hovering a card
  // eases the orbit to a stop (and eases it back) so a card is easy to click.
  function orbit(grid) {
    const wide = () => window.matchMedia("(min-width: 1180px)").matches;
    const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ps = [...grid.querySelectorAll(".lp-card")];
    let size = [], W = 0, H = 0, angle = -Math.PI / 2, speed = 1, hover = null, last = 0, raf = 0;
    const measure = () => { W = grid.clientWidth; H = grid.clientHeight; size = ps.map(c => [c.offsetWidth, c.offsetHeight]); ps.forEach(c => c._k = 1); };
    function place() {
      const cx = W / 2, cy = H / 2, rx = Math.min(W / 2 - 140, 560), ry = H / 2 - 115;
      ps.forEach((c, i) => {
        const t = angle + i * Math.PI * 2 / ps.length, x = cx + rx * Math.cos(t), y = cy + ry * Math.sin(t);
        const depth = (Math.sin(t) + 1) / 2;                                   // 0 = far (top), 1 = near (bottom)
        c._k += ((c === hover ? 1.08 : 1) - c._k) * 0.18;                       // hover grow, eased
        const k = (0.86 + depth * 0.2) * c._k, [w, h] = size[i];
        c.style.transform = `translate3d(${(x - w / 2).toFixed(2)}px, ${(y - h / 2).toFixed(2)}px, 0) scale(${k.toFixed(4)})`;
        c.style.opacity = c === hover ? "1" : (0.82 + depth * 0.18).toFixed(3);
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
    grid.addEventListener("pointerover", ev => { hover = ev.target.closest(".lp-card"); });
    grid.addEventListener("pointerleave", () => { hover = null; });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !raf && wide() && !still()) { last = 0; raf = requestAnimationFrame(frame); } });
    // re-place on any real size change of the grid (also catches the 1180px switch caused by a scrollbar)
    let rt; const again = () => { clearTimeout(rt); rt = setTimeout(reset, 100); };
    if ("ResizeObserver" in window) new ResizeObserver(again).observe(grid); else window.addEventListener("resize", again);
    window.matchMedia("(min-width: 1180px)").addEventListener("change", again);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (wide()) { measure(); place(); } if (globe.rebuild) globe.rebuild(); });
    reset();
  }

  async function init() {
    const [S, V, C, F, B, M, K] = await Promise.all(["summary.json", "valuation.json", "credit.json", "fx.json", "cb.json", "funding.json", "commodity.json"].map(load));
    if (S) {
      const t = new Date(S.generated).toLocaleString("th-TH-u-ca-gregory", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
      document.getElementById("lp-asof").innerHTML = `อัปเดตล่าสุด ${t} น.`;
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
    orbit(grid);
    globe();
    // sparklines draw themselves in (CSS animates the dash over a normalised path length)
    grid.querySelectorAll(".spark .sl").forEach(p => p.setAttribute("pathLength", "1"));
    // soft spotlight that follows the pointer on each card
    grid.addEventListener("pointermove", ev => {
      const c = ev.target.closest(".lp-card"); if (!c) return;
      const r = c.getBoundingClientRect();
      c.style.setProperty("--mx", `${ev.clientX - r.left}px`); c.style.setProperty("--my", `${ev.clientY - r.top}px`);
    });
  }
  // pause the endless CSS animations while the tab is hidden
  document.addEventListener("visibilitychange", () => document.body.classList.toggle("lp-paused", document.hidden));
  init();
})();
