// Shared SVG charts for the Credit and FX pages (d3 for scales and paths; drawn as SVG strings).

// Line chart with one y-axis, a crosshair tooltip and direct end labels.
// lines: [{name, v: [value or null per x]}] (at most two: classes s1/s2); xs: ISO dates.
// opt: W, H, compact (legend above, value-only end labels), zero (include 0, draw a zero line),
//      quarterly (5-year ticks), step (step line, for policy rates), noLegend, yearEvery (label every n years), yDomain [lo, hi], marks [{i, cls, r}] (dots on the first line),
//      yFmt(t), vFmt(v, short), dateFmt(iso), label (aria). A line may set cls (CSS class) instead of s1/s2.
function lineChart(hostId, xs, lines, opt) {
  const host = document.getElementById(hostId);
  const W = opt.W || 1000, H = opt.H || 260, M = { l: opt.compact ? 46 : 58, r: opt.compact ? 58 : 120, t: 12, b: 28 };
  const n = xs.length, x = d3.scaleLinear([0, n - 1], [M.l, W - M.r]);
  const vals = lines.flatMap(L => L.v.filter(v => v != null));
  let lo = d3.min(vals), hi = d3.max(vals);
  if (opt.yDomain) { lo = opt.yDomain[0]; hi = opt.yDomain[1]; }   // shared scale across small multiples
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
    if (n > 400 || opt.yearEvery) return opt.yearEvery && Number(yr) % opt.yearEvery ? null : [yr, yr];
    return [`${yr}-${Math.floor((mo - 1) / 3)}`, `${TH_MONTHS[mo - 1]} ${yr.slice(2)}`];
  };
  let prev = tickKey(xs[0]);
  xs.forEach((iso, i) => {
    const k = tickKey(iso);
    if (k && (!prev || k[0] !== prev[0]) && i > 0)
      g.push(`<line class="tick" x1="${x(i)}" x2="${x(i)}" y1="${H - M.b}" y2="${H - M.b + 4}"/><text class="ax" x="${x(i)}" y="${H - M.b + 18}" text-anchor="middle">${k[1]}</text>`);
    if (k || !(opt.quarterly || opt.yearEvery)) prev = k;
  });
  lines.forEach((L, li) => {
    const line = d3.line().defined(v => v != null).x((v, i) => x(i)).y(v => y(v));
    if (opt.step) line.curve(d3.curveStepAfter);
    g.push(`<path class="ln ${L.cls || "s" + (li + 1)}${L.dash ? " dash" : ""}" d="${line(L.v)}"/>`);
  });
  // direct labels at the right end, nudged apart
  const ends = lines.map((L, li) => { let i = n - 1; while (i > 0 && L.v[i] == null) i--; return { li, L, y: y(L.v[i]), v: L.v[i] }; })
    .sort((a, b) => a.y - b.y);
  for (const m of opt.marks || []) {   // event markers on the first line, e.g. quarter-ends
    const v = lines[0].v[m.i]; if (v == null) continue;
    g.push(`<circle class="mark ${m.cls || ""}" cx="${x(m.i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${m.r || 3}"/>`);
  }
  const gap = opt.compact ? 17 : 34;
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < gap) ends[k].y = ends[k - 1].y + gap;
  for (const e of ends) g.push(opt.compact
    ? `<text class="end ${e.L.cls || "s" + (e.li + 1)}" x="${W - M.r + 6}" y="${e.y + 4}">${opt.vFmt(e.v, true)}</text>`
    : `<text class="end ${e.L.cls || "s" + (e.li + 1)}" x="${W - M.r + 8}" y="${e.y - 2}">${esc(e.L.name)}</text><text class="endv" x="${W - M.r + 8}" y="${e.y + 13}">${opt.vFmt(e.v)}</text>`);
  g.push(`<g class="hover" style="display:none"><line class="xh" y1="${M.t}" y2="${H - M.b}"/>${lines.map((L, li) => `<circle class="${L.cls || "s" + (li + 1)}" r="4"/>`).join("")}</g>`);
  g.push(`<rect class="hit" x="${M.l}" y="${M.t}" width="${W - M.l - M.r}" height="${H - M.t - M.b}"/>`);
  const legend = opt.compact && !opt.noLegend ? `<div class="clegend">${lines.map((L, li) => `<span><i class="key ${L.cls || "s" + (li + 1)}"></i>${esc(L.name)}</span>`).join("")}</div>` : "";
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
      `<div><i class="key ${L.cls || "s" + (li + 1)}"></i>${esc(L.name)}: <b>${L.v[i] == null ? "–" : opt.vFmt(L.v[i])}</b></div>`).join(""), ev);
  };
  hit.addEventListener("mousemove", move);
  hit.addEventListener("mouseleave", () => { hv.style.display = "none"; Tip.hide(); });
}

// Small area sparkline; dir = "up" | "down" | "flat" picks the colour (CSS .spark.up/.down).
function sparkSVG(v, dir) {
  const W = 160, H = 34, ok = v.filter(x => x != null);
  if (ok.length < 2) return "";
  const lo = Math.min(...ok), hi = Math.max(...ok);
  const x = d3.scaleLinear([0, v.length - 1], [1, W - 3]), y = d3.scaleLinear([lo, hi === lo ? lo + 1 : hi], [H - 2, 3]);
  const line = d3.line().defined(d => d != null).x((d, i) => x(i)).y(d => y(d));
  const area = d3.area().defined(d => d != null).x((d, i) => x(i)).y0(H).y1(d => y(d));
  let li = v.length - 1; while (li > 0 && v[li] == null) li--;
  return `<svg class="spark ${dir}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <path class="sa" d="${area(v)}"/><path class="sl" d="${line(v)}"/><circle cx="${x(li)}" cy="${y(v[li])}" r="2.5"/></svg>`;
}
