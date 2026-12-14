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

  // ---------- Financial centres and hubs. Links: the main market corridors, plus each hub to its two nearest
  // neighbours, which gives the fine web of lines across land and sea.
  const CITIES = {
    NY: ["New York", 40.71, -74.01], TOR: ["Toronto", 43.65, -79.38], CHI: ["Chicago", 41.88, -87.63], LAX: ["Los Angeles", 34.05, -118.24],
    YVR: ["Vancouver", 49.28, -123.12], MEX: ["Mexico City", 19.43, -99.13], BOG: ["Bogotá", 4.71, -74.07], LIM: ["Lima", -12.05, -77.04],
    SAO: ["São Paulo", -23.55, -46.63], BUE: ["Buenos Aires", -34.6, -58.38], SCL: ["Santiago", -33.45, -70.67],
    LON: ["London", 51.51, -0.13], PAR: ["Paris", 48.86, 2.35], FRA: ["Frankfurt", 50.11, 8.68], ZRH: ["Zurich", 47.38, 8.54],
    MAD: ["Madrid", 40.42, -3.7], STO: ["Stockholm", 59.33, 18.07], IST: ["Istanbul", 41.01, 28.98], MOW: ["Moscow", 55.76, 37.62],
    CAI: ["Cairo", 30.04, 31.24], LOS: ["Lagos", 6.52, 3.38], NBO: ["Nairobi", -1.29, 36.82], JNB: ["Johannesburg", -26.2, 28.05],
    RUH: ["Riyadh", 24.71, 46.68], DXB: ["Dubai", 25.2, 55.27], KHI: ["Karachi", 24.86, 67.0], BOM: ["Mumbai", 19.08, 72.88],
    DEL: ["Delhi", 28.61, 77.21], BKK: ["Bangkok", 13.76, 100.5], KUL: ["Kuala Lumpur", 3.14, 101.69], SIN: ["Singapore", 1.35, 103.82],
    JKT: ["Jakarta", -6.21, 106.85], MNL: ["Manila", 14.6, 120.98], HKG: ["Hong Kong", 22.32, 114.17], SHA: ["Shanghai", 31.23, 121.47],
    BJS: ["Beijing", 39.9, 116.4], SEL: ["Seoul", 37.57, 126.98], TYO: ["Tokyo", 35.68, 139.69], SYD: ["Sydney", -33.87, 151.21],
    PER: ["Perth", -31.95, 115.86], AKL: ["Auckland", -36.85, 174.76], HNL: ["Honolulu", 21.31, -157.86],
  };
  const CORRIDORS = [["NY", "LON"], ["NY", "FRA"], ["NY", "TYO"], ["NY", "SAO"], ["LAX", "TYO"], ["LAX", "HNL"], ["HNL", "SYD"], ["LON", "DXB"],
    ["LON", "JNB"], ["LON", "SIN"], ["LON", "MOW"], ["SAO", "JNB"], ["SAO", "LOS"], ["DXB", "BOM"], ["DXB", "SIN"], ["BOM", "SIN"],
    ["BKK", "SIN"], ["BKK", "HKG"], ["SIN", "HKG"], ["HKG", "SHA"], ["SHA", "TYO"], ["HKG", "TYO"], ["SIN", "SYD"], ["TYO", "SYD"],
    ["SYD", "AKL"], ["NY", "CHI"], ["CHI", "LAX"], ["MEX", "BOG"], ["BOG", "SAO"], ["SAO", "BUE"], ["NBO", "DXB"], ["CAI", "IST"]];
  const LABELS = new Set(["NY", "LON", "FRA", "DXB", "BOM", "BKK", "SIN", "HKG", "SHA", "TYO", "SYD", "SAO"]);

  // ---------- The globe: Natural Earth land (1:50m, public domain) filled with glowing coastlines, the hubs joined
  // by thin arcs with soft lights travelling along them, and a night shadow from the real sun position.
  // Smoothness: the moving canvas covers only the globe (stars are a separate canvas drawn once); land points have
  // their sin/cos precomputed so projecting ~14,000 of them is only multiplications; each light sits exactly on its
  // great circle every frame.
  // The canvases ignore the pointer, so every card stays clickable. Pauses when hidden / off screen; one still
  // frame under reduced motion.
  async function globe() {
    const sec = document.getElementById("topics"), grid = document.getElementById("lp-grid");
    if (!sec || sec.querySelector(".lp-globe")) return;
    let L, D;
    try { [L, D] = await Promise.all([getJSON("data/globe-land.json"), getJSON("data/globe-dots.json")]); } catch (e) { return; }
    sec.classList.add("lp-sky");
    sec.insertAdjacentHTML("afterbegin", `<canvas class="lp-stars" aria-hidden="true"></canvas><canvas class="lp-globe" aria-hidden="true"></canvas>`);
    const band = document.createElement("div"); band.className = "lp-globe-band"; grid.before(band);
    const sv = sec.querySelector(".lp-stars"), cv = sec.querySelector(".lp-globe"), ctx = cv.getContext("2d");
    const RAD = Math.PI / 180;
    // land rings (delta-encoded): sin/cos of every point computed once, so a frame is only multiplications
    const ringEnd = []; let np = 0;
    L.r.forEach(f => { np += f.length / 2; ringEnd.push(np); });
    const PSA = new Float32Array(np), PCA = new Float32Array(np), PSO = new Float32Array(np), PCO = new Float32Array(np);
    { let j = 0; for (const f of L.r) { let x = 0, y = 0; for (let i = 0; i < f.length; i += 2, j++) {
        x += f[i]; y += f[i + 1]; const lo = x / L.q * RAD, la = y / L.q * RAD;
        PSA[j] = Math.sin(la); PCA[j] = Math.cos(la); PSO[j] = Math.sin(lo); PCO[j] = Math.cos(lo); } } }
    const PX = new Float32Array(np), PY = new Float32Array(np), PZ = new Float32Array(np);
    // faint texture of dots inside the land
    const d = D.d, N = d.length / 2;
    const SLA = new Float32Array(N), CLA = new Float32Array(N), SLO = new Float32Array(N), CLO = new Float32Array(N);
    for (let i = 0; i < N; i++) { const lo = d[2 * i] / 10 * RAD, la = d[2 * i + 1] / 10 * RAD; SLA[i] = Math.sin(la); CLA[i] = Math.cos(la); SLO[i] = Math.sin(lo); CLO[i] = Math.cos(lo); }
    const vec = (lat, lon) => [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
    const city = Object.fromEntries(Object.entries(CITIES).map(([k, [name, la, lo]]) => [k, { k, name, v: vec(la * RAD, lo * RAD), ph: (la + lo) * 0.1 }]));
    const ang = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    const seen = new Set(), pairs = [];
    const addPair = (a, b) => { const key = a < b ? a + b : b + a; if (a !== b && !seen.has(key)) { seen.add(key); pairs.push([a, b]); } };
    CORRIDORS.forEach(([a, b]) => addPair(a, b));
    for (const a of Object.keys(city)) Object.keys(city).filter(b => b !== a).sort((p, q) => ang(city[a].v, city[p].v) - ang(city[a].v, city[q].v)).slice(0, 2).forEach(b => addPair(a, b));
    const arcs = pairs.map(([a, b], i) => {
      const va = city[a].v, vb = city[b].v, om = ang(va, vb);
      return { va, vb, om, so: Math.sin(om), lift: 0.015 + om * 0.05, speed: 0.25 / Math.max(0.5, om), ph: (i * 0.618) % 1, main: i < CORRIDORS.length };
    });
    const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dpr = 1, R = 0, S = 0, cx = 0, cy = 0, lonC = 60, sun = sunVec(), atm = null, ocean = null, landFill = null;
    const latC = 18 * RAD, sC = Math.sin(latC), cC = Math.cos(latC), SPIN = 7;       // degrees per second (~50 s a turn)

    function sunVec() {           // subsolar point: declination from the day of year, longitude from UTC time
      const t = new Date(), doy = (Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - Date.UTC(t.getUTCFullYear(), 0, 0)) / 864e5;
      const dec = -23.44 * Math.cos(2 * Math.PI / 365 * (doy + 10)) * RAD;
      return vec(dec, -((t.getUTCHours() + t.getUTCMinutes() / 60) - 12) * 15 * RAD);
    }
    function build() {
      // the moving canvas is a square just big enough for the globe, its glow and the raised arcs
      const wide = getComputedStyle(band).display === "none";
      const host = wide ? grid : band, sr = sec.getBoundingClientRect(), g = host.getBoundingClientRect();
      const gx = g.left - sr.left + g.width / 2, gy = g.top - sr.top + g.height / 2;
      R = wide ? Math.min(235, g.width * 0.185, g.height * 0.255) : Math.min(g.width * 0.42, g.height * 0.42, 190);
      S = Math.ceil(R * 2.8); cx = cy = S / 2;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      CITY.forEach(c => { c.w = null; });         // label widths re-measured once fonts settle
      Object.assign(cv.style, { left: `${gx - S / 2}px`, top: `${gy - S / 2}px`, width: `${S}px`, height: `${S}px` });
      cv.width = cv.height = Math.round(S * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      atm = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.36);
      atm.addColorStop(0, "rgba(60,150,255,.42)"); atm.addColorStop(0.3, "rgba(40,110,230,.14)"); atm.addColorStop(1, "rgba(20,60,160,0)");
      ocean = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.05, cx, cy, R);
      ocean.addColorStop(0, "#0b2a5c"); ocean.addColorStop(0.65, "#071a3c"); ocean.addColorStop(1, "#040f26");
      landFill = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.05, cx, cy, R);
      landFill.addColorStop(0, "rgba(95,185,255,.85)"); landFill.addColorStop(0.7, "rgba(45,130,235,.72)"); landFill.addColorStop(1, "rgba(30,95,200,.62)");
      // static stars, drawn once: over the whole section on wide screens, over the band on narrow ones
      const top = wide ? -40 : band.offsetTop - 20, hgt = wide ? sec.offsetHeight + 80 : band.offsetHeight + 40;
      Object.assign(sv.style, { top: `${top}px`, height: `${hgt}px` });
      const vw = sv.getBoundingClientRect().width, sdpr = Math.min(window.devicePixelRatio || 1, 1.5);
      sv.width = Math.round(vw * sdpr); sv.height = Math.round(hgt * sdpr);
      const s2 = sv.getContext("2d"); s2.setTransform(sdpr, 0, 0, sdpr, 0, 0); s2.clearRect(0, 0, vw, hgt);
      let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      s2.fillStyle = "#dbe9ff";
      for (let i = 0, n = Math.round(vw * hgt / 8000); i < n; i++) { s2.globalAlpha = 0.12 + rnd() * 0.5; const z = 0.5 + rnd() * 1.1; s2.fillRect(rnd() * vw, rnd() * hgt, z, z); }
    }
    // glow sprite for the hubs and the travelling lights
    const glow = document.createElement("canvas"); glow.width = glow.height = 64;
    { const g = glow.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(225,245,255,1)"); gr.addColorStop(0.22, "rgba(110,200,255,.6)"); gr.addColorStop(1, "rgba(50,140,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }

    // projection of a unit vector (earth frame) with lift h; returns [x, y, z, visible] (same view as d3's)
    let sinC = 0, cosC = 1;
    // writes into one shared buffer P (no new arrays per call: garbage-collection pauses show up as stutter)
    const P = new Float64Array(4), V = new Float64Array(3);
    function projV(v, h = 0) {
      const cl = Math.hypot(v[0], v[1]), sl = v[2], sl0 = cl ? v[1] / cl : 0, cl0 = cl ? v[0] / cl : 1;
      const sd = sl0 * cosC - cl0 * sinC, cd = cl0 * cosC + sl0 * sinC, k = R * (1 + h);
      const x = cx + k * cl * sd, y = cy - k * (cC * sl - sC * cl * cd), z = sC * sl + cC * cl * cd;
      P[0] = x; P[1] = y; P[2] = z; P[3] = z > 0 || (x - cx) * (x - cx) + (y - cy) * (y - cy) > R * R ? 1 : 0;
      return P;
    }
    function arcPoint(a, f) {
      const s1 = Math.sin((1 - f) * a.om) / a.so, s2 = Math.sin(f * a.om) / a.so;
      V[0] = a.va[0] * s1 + a.vb[0] * s2; V[1] = a.va[1] * s1 + a.vb[1] * s2; V[2] = a.va[2] * s1 + a.vb[2] * s2;
      return projV(V, Math.sin(f * Math.PI) * a.lift);
    }
    const CITY = Object.values(city), boxes = new Float64Array(CITY.length * 4);
    let t = 0, last = 0, raf = 0, visible = true;
    function frame(ts) {
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
      if (!still()) { t += dt; lonC -= dt * SPIN; }
      sinC = Math.sin(lonC * RAD); cosC = Math.cos(lonC * RAD);
      ctx.clearRect(0, 0, S, S);
      ctx.fillStyle = atm; ctx.beginPath(); ctx.arc(cx, cy, R * 1.36, 0, 6.2832); ctx.fill();
      ctx.fillStyle = ocean; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
      // land: project every point; points on the far side are pushed out onto the rim so each continent still
      // closes along the edge of the globe. The coastline is stroked only where both ends are on the near side.
      const fillP = new Path2D(), coast = new Path2D();
      for (let i = 0; i < np; i++) {
        const sd = PSO[i] * cosC - PCO[i] * sinC, cd = PCO[i] * cosC + PSO[i] * sinC;
        let x = R * PCA[i] * sd, y = -R * (cC * PSA[i] - sC * PCA[i] * cd); const z = sC * PSA[i] + cC * PCA[i] * cd;
        if (z < 0) { const k = R / (Math.hypot(x, y) || 1); x *= k; y *= k; }
        PX[i] = cx + x; PY[i] = cy + y; PZ[i] = z;
      }
      for (let r = 0, a = 0; r < ringEnd.length; a = ringEnd[r++]) {
        const b = ringEnd[r];
        let any = false; for (let i = a; i < b; i++) if (PZ[i] > 0) { any = true; break; }
        if (!any) continue;
        fillP.moveTo(PX[a], PY[a]);
        for (let i = a + 1; i < b; i++) fillP.lineTo(PX[i], PY[i]);
        fillP.closePath();
        for (let i = a; i < b; i++) {
          const j = i + 1 < b ? i + 1 : a;
          if (PZ[i] > 0 && PZ[j] > 0) { coast.moveTo(PX[i], PY[i]); coast.lineTo(PX[j], PY[j]); }
        }
      }
      ctx.fillStyle = landFill; ctx.fill(fillP);
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(90,200,255,.22)"; ctx.lineWidth = 5; ctx.stroke(coast);
      ctx.strokeStyle = "rgba(120,215,255,.35)"; ctx.lineWidth = 2; ctx.stroke(coast);
      ctx.strokeStyle = "rgba(200,245,255,.95)"; ctx.lineWidth = 0.9; ctx.stroke(coast);
      // texture: faint dots on the near side
      const tex = new Path2D(), ds = Math.max(1, R / 170);
      for (let i = 0; i < N; i++) {
        const sd = SLO[i] * cosC - CLO[i] * sinC, cd = CLO[i] * cosC + SLO[i] * sinC, z = sC * SLA[i] + cC * CLA[i] * cd;
        if (z <= 0.1) continue;
        tex.rect(cx + R * CLA[i] * sd - ds / 2, cy - R * (cC * SLA[i] - sC * CLA[i] * cd) - ds / 2, ds, ds);
      }
      ctx.globalAlpha = 0.3; ctx.fillStyle = "#dff4ff"; ctx.fill(tex); ctx.globalAlpha = 1;
      // night: a soft shadow over the side facing away from the sun (terminator from the real sun position)
      const sv0 = projV(sun), vx = sv0[0] - cx, vy = sv0[1] - cy, sd = Math.hypot(vx, vy) / R;
      if (sd > 1e-3) {
        const ux = vx / (sd * R), uy = vy / (sd * R), u0 = -sv0[2];               // terminator at u0 along the sun axis
        const gr = ctx.createLinearGradient(cx - ux * R, cy - uy * R, cx + ux * R, cy + uy * R), p = (u0 + 1) / 2;
        gr.addColorStop(0, "rgba(2,8,22,.6)"); gr.addColorStop(Math.max(0, Math.min(1, p - 0.06)), "rgba(2,8,22,.5)");
        gr.addColorStop(Math.max(0, Math.min(1, p + 0.08)), "rgba(2,8,22,0)"); gr.addColorStop(1, "rgba(2,8,22,0)");
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
      }
      // rim light
      ctx.strokeStyle = "rgba(140,210,255,.45)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.stroke();
      // the web of links: one path for the thin lines, one for the main corridors
      const thin = new Path2D(), main = new Path2D();
      for (const a of arcs) {
        let px = 0, py = 0, pv = 0;
        const path = a.main ? main : thin;
        for (let k = 0, n = a.om > 1 ? 40 : 20; k <= n; k++) {
          const p = arcPoint(a, k / n);
          if (k && p[3] && pv) { path.moveTo(px, py); path.lineTo(p[0], p[1]); }
          px = p[0]; py = p[1]; pv = p[3];
        }
      }
      ctx.lineWidth = 0.7; ctx.strokeStyle = "rgba(130,200,255,.28)"; ctx.stroke(thin);
      ctx.lineWidth = 1; ctx.strokeStyle = "rgba(150,215,255,.42)"; ctx.stroke(main);
      // travelling lights: exact position every frame, short fading tail, fade in and out at the ends
      for (const a of arcs) {
        const f = (t * a.speed + a.ph) % 1, fade = Math.sin(f * Math.PI);
        for (let k = 4; k >= 0; k--) {
          const ff = f - k * 0.016; if (ff < 0) continue;
          const p = arcPoint(a, ff); if (!p[3]) continue;
          const s = k ? 6 - k : (a.main ? 12 : 9);
          ctx.globalAlpha = (k ? 0.45 - k * 0.09 : 1) * fade;
          ctx.drawImage(glow, p[0] - s / 2, p[1] - s / 2, s, s);
        }
      }
      // hubs and labels
      ctx.font = "600 11.5px Sarabun, system-ui, sans-serif"; ctx.textBaseline = "middle";
      let nb = 0;
      for (const c of CITY) {
        const p = projV(c.v), x = p[0], y = p[1], z = p[2];
        if (z <= 0.05) continue;
        const s = (LABELS.has(c.k) ? 15 : 10) + 3 * Math.sin(t * 2 + c.ph);
        ctx.globalAlpha = Math.min(1, z * 1.6); ctx.drawImage(glow, x - s / 2, y - s / 2, s, s);
        ctx.fillStyle = "#f0fbff"; ctx.beginPath(); ctx.arc(x, y, LABELS.has(c.k) ? 2 : 1.4, 0, 6.2832); ctx.fill();
        if (R > 140 && LABELS.has(c.k) && z > 0.25) {
          if (c.w == null) c.w = ctx.measureText(c.name).width;
          const x0 = x + 7, y0 = y - 14, x1 = x + 9 + c.w, y1 = y;
          let hit = false;
          for (let j = 0; j < nb && !hit; j += 4) hit = x0 < boxes[j + 2] && boxes[j] < x1 && y0 < boxes[j + 3] && boxes[j + 1] < y1;
          if (!hit) {
            boxes[nb] = x0; boxes[nb + 1] = y0; boxes[nb + 2] = x1; boxes[nb + 3] = y1; nb += 4;
            ctx.globalAlpha = Math.min(0.9, (z - 0.25) * 2.5); ctx.fillStyle = "#e6f6ff"; ctx.fillText(c.name, x + 7, y - 7);
          }
        }
      }
      ctx.globalAlpha = 1;
      raf = (visible && !document.hidden && !still()) ? requestAnimationFrame(frame) : 0;
    }
    const start = () => { if (!raf && !still()) { last = 0; raf = requestAnimationFrame(frame); } };
    document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
    if ("IntersectionObserver" in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); }).observe(cv);
    // follow the real size of the section (a scrollbar or the 1180px switch changes it without a resize event)
    let rt; const rebuild = () => { clearTimeout(rt); rt = setTimeout(() => { build(); if (raf) return; frame(performance.now()); }, 100); };
    if ("ResizeObserver" in window) new ResizeObserver(rebuild).observe(sec); else window.addEventListener("resize", rebuild);
    setInterval(() => { sun = sunVec(); }, 60000);
    build(); frame(performance.now());
    globe.rebuild = rebuild;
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
        c._k += ((c === hover ? 1.05 : 1) - c._k) * 0.18;                       // hover grow, eased
        if (Math.abs(c._k - 1) < 1e-3 && c !== hover) c._k = 1;                // exactly 1 at rest: no scale, crisp text
        const k = c._k, [w, h] = size[i];
        c.style.transform = `translate3d(${(x - w / 2).toFixed(2)}px, ${(y - h / 2).toFixed(2)}px, 0) scale(${k.toFixed(4)})`;
        c.style.opacity = c === hover ? "1" : (0.86 + depth * 0.14).toFixed(3);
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
