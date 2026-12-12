// Funding page: US overnight money markets, from data/funding.json (scripts/build_funding.py).
(function () {
  let D;
  const pref = (k, d, ok) => { try { const v = localStorage.getItem("gmtd-fund-" + k); return ok.includes(v) ? v : d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem("gmtd-fund-" + k, v); } catch (e) {} };
  let rateWin = pref("rates", "1", ["1", "5"]), stressWin = pref("stress", "3", ["1", "3", "all"]);
  const pct = (v, nd = 2) => v == null ? "–" : `${v.toFixed(nd)}%`;
  const sbp = v => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(Math.round(v))}`;
  const cls = v => v == null || Math.round(v) === 0 ? "flat" : v > 0 ? "up" : "down";
  const bn = v => v == null ? "–" : Math.abs(v) >= 1000 ? `$${(v / 1000).toFixed(2)}tn` : `$${v.toFixed(v < 10 ? 3 : 1)}bn`;
  const sbn = v => { if (v == null) return "–"; const a = Math.abs(v), t = a >= 1000 ? `$${(a / 1000).toFixed(2)}tn` : `$${a.toFixed(a < 1 ? 3 : 1)}bn`; return `${v > 0 ? "+" : v < 0 ? "−" : "±"}${t}`; };
  const shortDate = iso => thDate(iso).replace(/\s*\d{4}$/, "");
  const arrow = d => d === "up" ? "▲" : d === "down" ? "▼" : "■";
  const lastIdx = (dates, months) => { const t = new Date(dates[dates.length - 1]); t.setMonth(t.getMonth() - months); const iso = t.toISOString().slice(0, 10); let i = dates.length - 1; while (i > 0 && dates[i - 1] >= iso) i--; return i; };
  const seg = (id, opts, cur, onPick) => {
    const el = document.getElementById(id);
    el.innerHTML = opts.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${t}</button>`).join("");
    el.onclick = e => { const b = e.target.closest("button"); if (!b) return; el.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); onPick(b.dataset.v); };
  };

  function tile(k, sub, v, unit, chg, sparkVals) {
    const d = cls(chg.raw);
    return `<div class="ctile"><div class="k">${k} <span class="muted">${sub}</span></div>
      <div class="v">${v}<small>${unit}</small></div>
      <div class="d"><span class="${d}">${arrow(d)} ${chg.txt}</span> <span class="muted">${chg.when}</span></div>
      ${sparkSVG(sparkVals, d)}</div>`;
  }

  function renderToday() {
    const H = D.hist, S = D.stress, B = D.balances, F = D.facilities, r = D.ref;
    const h3 = lastIdx(H.dates, 3), s3 = lastIdx(S.dates, 3), f3 = lastIdx(F.dates, 3), b1 = lastIdx(D.balDates, 12);
    const sN = S.bp.length, s1m = lastIdx(S.dates, 1), f1m = lastIdx(F.dates, 1);
    document.getElementById("tiles").innerHTML = [
      tile("SOFR", "repo", r.SOFR.rate.toFixed(2), "%", { raw: r.SOFR.chg["1d"], txt: `${sbp(r.SOFR.chg["1d"])} bp`, when: "1 วัน" }, H.sofr.slice(h3)),
      tile("EFFR", "fed funds", r.EFFR.rate.toFixed(2), "%", { raw: r.EFFR.chg["1d"], txt: `${sbp(r.EFFR.chg["1d"])} bp`, when: "1 วัน" }, H.effr.slice(h3)),
      tile("SOFR − IORB", "ความตึง", sbp(S.bp[sN - 1]), "bp", { raw: S.bp[sN - 1] - S.bp[s1m], txt: `${sbp(S.bp[sN - 1] - S.bp[s1m])} bp`, when: "1 เดือน" }, S.bp.slice(s3)),
      tile("ON RRP", "เงินพักที่ Fed", bn(F.rrpLast.bn).replace("$", ""), "", { raw: F.rrp[F.rrp.length - 1] - F.rrp[f1m], txt: sbn(F.rrp[F.rrp.length - 1] - F.rrp[f1m]), when: "1 เดือน" }, F.rrp.slice(f3)),
      tile("เงินสำรองธนาคาร", "reserves", (B.reserves.last / 1000).toFixed(2), "tn", { raw: B.reserves.chg1m, txt: sbn(B.reserves.chg1m), when: "1 เดือน" }, B.reserves.v.slice(b1)),
      tile("Net liquidity", "Fed − TGA − RRP", (B.net.last / 1000).toFixed(2), "tn", { raw: B.net.chg1m, txt: sbn(B.net.chg1m), when: "1 เดือน" }, B.net.v.slice(b1)),
    ].join("");
    const L = D.ladder, st = D.stressStats;
    const pos = k => Math.round((r[k].rate - L.floor.rate) * 100);
    document.getElementById("lead").innerHTML =
      `กรอบ Fed funds <b>${L.floor.rate.toFixed(2)}–${L.top.rate.toFixed(2)}%</b> · SOFR อยู่เหนือพื้น ${pos("SOFR")} bp, EFFR ${pos("EFFR")} bp (กรอบกว้าง ${Math.round((L.top.rate - L.floor.rate) * 100)} bp) · ` +
      `SOFR ${st.last > 0 ? `<b>สูงกว่า</b> IORB ${st.last} bp` : st.last < 0 ? `ต่ำกว่า IORB ${-st.last} bp` : "เท่ากับ IORB"}; ในรอบปี SOFR สูงกว่า IORB ${st.daysAbove1y} จาก ${st.days1y} วัน สูงสุด +${st.max1y} bp (${thDate(st.max1yDate)}) · ` +
      `เงินสำรองธนาคาร ${bn(B.reserves.last)} (${sbn(B.reserves.chg1m)} ใน 1 เดือน) · TGA ${bn(B.tga.last)} (${sbn(B.tga.chg1m)})`;
  }

  function renderLadder() {
    const L = D.ladder, r = D.ref, f = L.floor.rate;
    const rows = [
      ["Standing repo facility", "เพดาน: Fed ให้กู้ repo", L.srf, "adm"], ["Discount window", "primary credit", L.dw, "adm"],
      ["IORB", "ดอกเบี้ยเงินสำรองที่ Fed จ่าย", L.iorb, "adm"],
      ["SOFR", "repo ทุกประเภท", r.SOFR, "mkt"], ["EFFR", "fed funds", r.EFFR, "mkt"], ["TGCR", "tri-party repo", r.TGCR, "mkt"],
      ["BGCR", "broad GC repo", r.BGCR, "mkt"], ["OBFR", "fed funds + Eurodollar", r.OBFR, "mkt"],
      ["ON RRP rate", "พื้น: Fed รับฝากผ่าน reverse repo", L.rrp, "adm"],
    ].sort((a, b) => b[2].rate - a[2].rate);
    document.getElementById("t-ladder").innerHTML = `<thead><tr><th>อัตรา</th><th class="num">%</th><th class="num">เหนือพื้น (bp)</th><th>ข้อมูล ณ</th></tr></thead><tbody>` +
      rows.map(([n, d, v, k]) => `<tr class="${k}"><td class="nm"><b>${n}</b> <span class="muted">${d}</span></td><td class="num"><b>${v.rate.toFixed(2)}</b></td>
        <td class="num">${Math.round((v.rate - f) * 100)}</td><td class="muted">${shortDate(v.date)}</td></tr>`).join("") + "</tbody>";
  }

  function renderRates() {
    const H = D.hist, from = rateWin === "1" ? lastIdx(H.dates, 12) : 0;
    const s = a => a.slice(from);
    lineChart("ch-rates", s(H.dates), [
      { name: "SOFR", v: s(H.sofr) }, { name: "EFFR", v: s(H.effr) },
      { name: "เพดานกรอบ Fed", v: s(H.top), cls: "ref" }, { name: "พื้นกรอบ Fed", v: s(H.floor), cls: "ref" },
    ], { W: 760, H: 280, compact: true, yFmt: t => `${t}%`, vFmt: (v, short) => short ? v.toFixed(2) : `${v.toFixed(2)}%`, dateFmt: thDate, label: "SOFR และ EFFR เทียบกรอบ Fed funds" });
  }

  function renderRef() {
    const lo = Math.min(...D.refInfo.map(x => D.ref[x.key].p1)), hi = Math.max(...D.refInfo.map(x => D.ref[x.key].p99));
    const X = v => ((v - lo) / (hi - lo || 1) * 100).toFixed(1);
    const c = v => `<td class="num"><span class="${cls(v)}">${sbp(v)}</span></td>`;
    document.getElementById("t-ref").innerHTML = `<thead><tr><th>อัตรา</th><th class="num">%</th><th class="num">1 วัน</th><th class="num">1 สัปดาห์</th><th class="num">1 เดือน</th>
      <th>การกระจายของรายการ (1st–99th percentile)</th><th class="num">ปริมาณ</th></tr></thead><tbody>` +
      D.refInfo.map(({ key, desc }) => { const x = D.ref[key];
        return `<tr><td class="nm"><b>${key}</b> <span class="muted">${esc(desc)}</span></td><td class="num"><b>${x.rate.toFixed(2)}</b></td>${c(x.chg["1d"])}${c(x.chg["1w"])}${c(x.chg["1m"])}
          <td><div class="prange" title="${x.p1.toFixed(2)}–${x.p99.toFixed(2)}%"><span class="pr" style="left:${X(x.p1)}%;width:${(X(x.p99) - X(x.p1)).toFixed(1)}%"></span><span class="pd" style="left:${X(x.rate)}%"></span></div>
          <span class="muted pr-t">${x.p1.toFixed(2)}–${x.p99.toFixed(2)}</span></td>
          <td class="num">${bn(x.volume)}</td></tr>`; }).join("") + "</tbody>";
    const a = D.sofrAvg;
    document.getElementById("sofr-avg").innerHTML = a.d30 ? `ค่าเฉลี่ย SOFR (ทบต้น) ณ ${thDate(a.date)}: 30 วัน <b>${a.d30.toFixed(4)}%</b> · 90 วัน <b>${a.d90.toFixed(4)}%</b> · 180 วัน <b>${a.d180.toFixed(4)}%</b> · การเปลี่ยนแปลงหน่วย bp` : "";
  }

  function renderStress() {
    const S = D.stress, from = stressWin === "all" ? 0 : lastIdx(S.dates, Number(stressWin) * 12);
    const shift = m => ({ ...m, i: m.i - from });
    const marks = [...S.mEnd.filter(i => i >= from).map(i => shift({ i, cls: "m", r: 2 })), ...S.qEnd.filter(i => i >= from).map(i => shift({ i, cls: "q", r: 3.5 }))];
    lineChart("ch-stress", S.dates.slice(from), [{ name: "SOFR − IORB", v: S.bp.slice(from) }], {
      W: 1000, H: 250, compact: true, noLegend: true, zero: true, marks, yearEvery: stressWin === "all" ? 1 : 0,
      yFmt: t => `${t > 0 ? "+" : ""}${t}`, vFmt: (v, short) => `${v > 0 ? "+" : ""}${v.toFixed(short ? 0 : 1)}${short ? "" : " bp"}`, dateFmt: thDate, label: "SOFR ลบ IORB (bp)" });
    const st = D.stressStats;
    document.getElementById("stress-stats").innerHTML =
      `<div><span class="muted">ล่าสุด (${thDate(st.date)})</span><b>${sbp(st.last)} bp</b></div>
       <div><span class="muted">สูงสุดใน 1 ปี</span><b>+${st.max1y} bp</b><span class="muted">${thDate(st.max1yDate)}</span></div>
       <div><span class="muted">วันที่ SOFR > IORB ใน 1 ปี</span><b>${st.daysAbove1y} / ${st.days1y}</b><span class="muted">${Math.round(100 * st.daysAbove1y / st.days1y)}% ของวันทำการ</span></div>`;
  }

  function renderFacilities() {
    const F = D.facilities;
    lineChart("ch-fac", F.dates, [{ name: "ON RRP (เงินที่ฝากไว้กับ Fed)", v: F.rrp }, { name: "Standing repo (กู้จาก Fed)", v: F.srf }], {
      W: 760, H: 250, compact: true, zero: true, yFmt: t => `${t >= 1000 ? (t / 1000) + "tn" : t}`, vFmt: (v, short) => short ? (v >= 100 ? v.toFixed(0) : v.toFixed(1)) : bn(v), dateFmt: thDate, label: "การใช้ facility ของ Fed ($bn)" });
    document.getElementById("fac-now").innerHTML = `ล่าสุด ${thDate(F.rrpLast.date)}: ON RRP <b>${bn(F.rrpLast.bn)}</b> · Standing repo <b>${bn(F.srfLast.bn)}</b>`;
  }

  function renderBalances() {
    const B = D.balances, xs = D.balDates;
    const rows = [["reserves", "เงินสำรองของธนาคาร", "reserves (เฉลี่ยรายสัปดาห์)"], ["tga", "บัญชีกระทรวงการคลัง", "TGA (วันพุธ)"],
      ["assets", "สินทรัพย์รวมของ Fed", "WALCL (วันพุธ)"], ["net", "Net liquidity", "สินทรัพย์ Fed − TGA − ON RRP"]];
    const c = v => `<td class="num"><span class="${cls(v)}">${sbn(v)}</span></td>`;
    document.getElementById("t-bal").innerHTML = `<thead><tr><th>ยอด</th><th class="num">ล่าสุด</th><th class="num">1 เดือน</th><th class="num">1 ปี</th></tr></thead><tbody>` +
      rows.map(([k, n, d]) => `<tr${k === "net" ? ' class="tot"' : ""}><td class="nm"><b>${n}</b> <span class="muted">${d}</span></td><td class="num"><b>${bn(B[k].last)}</b></td>${c(B[k].chg1m)}${c(B[k].chg1y)}</tr>`).join("") +
      `</tbody>`;
    document.getElementById("bal-date").textContent = `ข้อมูลสัปดาห์ ${thDate(B.reserves.date)}`;
    const tn = v => v == null ? null : v / 1000;
    const o = { W: 640, H: 240, compact: true, yearEvery: 1, yFmt: t => `${t}`, vFmt: (v, short) => short ? v.toFixed(2) : `$${v.toFixed(2)}tn`, dateFmt: thDate };
    lineChart("ch-res", xs, [{ name: "เงินสำรองธนาคาร", v: B.reserves.v.map(tn) }, { name: "TGA", v: B.tga.v.map(tn) }], { ...o, zero: true, label: "เงินสำรองธนาคารและ TGA ($tn)" });
    lineChart("ch-net", xs, [{ name: "Net liquidity", v: B.net.v.map(tn) }], { ...o, label: "Net liquidity ($tn)" });
  }

  function renderCP() {
    const T = ["07", "30", "90"];
    document.getElementById("t-cp").innerHTML = `<thead><tr><th>ผู้ออก</th>${T.map(t => `<th class="num">${Number(t)} วัน</th>`).join("")}</tr></thead><tbody>` +
      D.cp.map(r => `<tr><td class="nm"><b>${esc(r.name)}</b></td>` +
        T.map(t => { const x = r.cells[t]; if (!x) return `<td class="num muted">–</td>`;
          return `<td class="num" title="ข้อมูล ณ ${thDate(x.date)}"><b>${x.rate.toFixed(2)}%</b><span class="cpd"><span class="${cls(x.chg1m)}">${sbp(x.chg1m)} bp</span>${x.date < D.asOf ? ` · ${shortDate(x.date)}` : ""}</span></td>`; }).join("") + "</tr>").join("") + "</tbody>";
  }

  async function init() {
    try { D = await getJSON("data/funding.json"); }
    catch (e) {
      document.getElementById("asof").textContent = "โหลดข้อมูลไม่สำเร็จ";
      document.querySelector(".wrap").insertAdjacentHTML("afterbegin", `<p class="card">โหลดข้อมูลไม่สำเร็จ: ${esc(e.message)}</p>`);
      return;
    }
    const fetched = new Date(D.fetchedAt).toLocaleString("th-TH-u-ca-gregory", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
    document.getElementById("asof").innerHTML = `ข้อมูล ณ <b>${thDate(D.asOf)}</b> · ดึงเมื่อ ${fetched} น.`;
    document.getElementById("today-src").textContent = `NY Fed และ FRED · อัตราประกาศย้อนหลัง 1 วันทำการ · กราฟย่อ 3 เดือน (ยอดเงิน 1 ปี)`;
    const src = `ที่มา: ${D.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join(", ")} · ดึงข้อมูลเมื่อ ${fetched} น.`;
    document.getElementById("fund-source").innerHTML = src;
    document.getElementById("foot").innerHTML = `${src} · ข้อมูลเพื่อการวิเคราะห์ ไม่ใช่คำแนะนำการลงทุน`;
    seg("rate-win", [["1", "1 ปี"], ["5", "5 ปี"]], rateWin, v => { rateWin = v; save("rates", v); renderRates(); });
    seg("stress-win", [["1", "1 ปี"], ["3", "3 ปี"], ["all", "ตั้งแต่ 2018"]], stressWin, v => { stressWin = v; save("stress", v); renderStress(); });
    renderToday(); renderLadder(); renderRates(); renderRef(); renderStress(); renderFacilities(); renderBalances(); renderCP();
  }
  init();
})();
