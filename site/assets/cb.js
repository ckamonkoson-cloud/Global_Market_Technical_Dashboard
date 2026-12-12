// Central banks page: policy rates of 14 central banks, from data/cb.json (scripts/build_cb.py).
(function () {
  let D, years = 10;
  try { const v = Number(localStorage.getItem("gmtd-cb-years")); if ([5, 10, 20].includes(v)) years = v; } catch (e) {}
  const flag = f => `<img class="flag" src="assets/vendor/flags/${f}.svg" alt="" width="20" height="15">`;
  const pct = v => v == null ? "–" : `${v.toFixed(2)}%`;
  const bp = v => { const b = Math.round(v * 100); return `${b > 0 ? "+" : b < 0 ? "−" : "±"}${Math.abs(b)} bp`; };
  const STANCE = { hike: ["▲ ขาขึ้น", "up"], cut: ["▼ ขาลง", "down"], hold: ["■ คงที่", "flat"] };
  const stanceChip = s => `<span class="stance ${STANCE[s][1]}">${STANCE[s][0]}</span>`;
  const stanceTip = "ทิศของการปรับครั้งล่าสุดในรอบ 12 เดือน · ไม่ได้ปรับเลย = คงที่";
  const lastTxt = L => L ? `${bp(L.to - L.from)} <span class="muted">${thDate(L.date)}</span>` : `<span class="muted">ไม่มีตั้งแต่ปี 2005</span>`;
  const daysOld = iso => Math.round((Date.now() - new Date(iso + "T00:00:00Z")) / 864e5);

  function renderToday() {
    const major = D.banks.filter(b => b.region === "major");
    document.getElementById("tiles").innerHTML = major.map(b => {
      const L = b.last, dir = !L ? "flat" : L.to > L.from ? "up" : "down";
      const from = Math.max(0, D.weeklyDates.length - 105);   // ~2 years
      return `<div class="ctile"><div class="k">${flag(b.flag)}&nbsp;${esc(b.name)}</div>
        <div class="v">${b.rate.toFixed(2)}<small>%</small></div>
        <div class="d">${L ? `<span class="${dir}">${dir === "up" ? "▲" : "▼"} ${bp(L.to - L.from)}</span> ${thDate(L.date)}` : "–"}</div>
        ${sparkSVG(b.weekly.slice(from), b.stance === "hike" ? "up" : b.stance === "cut" ? "down" : "flat")}
        <div class="d muted">${esc(b.what)} · ${thDate(b.date)}</div></div>`;
    }).join("");

    const n = s => D.banks.filter(b => b.stance === s).length;
    const fed = D.banks.find(b => b.id === "FED"), bot = D.banks.find(b => b.id === "BOT");
    let txt = `ในรอบ 12 เดือน ธนาคารกลาง ${D.banks.length} แห่ง: ขาขึ้น <b>${n("hike")}</b> · ขาลง <b>${n("cut")}</b> · คงที่ <b>${n("hold")}</b> (ตามการปรับครั้งล่าสุด)`;
    if (fed) txt += ` · Fed ${pct(fed.rate)}${fed.last ? ` ปรับล่าสุด ${bp(fed.last.to - fed.last.from)} เมื่อ ${thDate(fed.last.date)}` : ""}`;
    if (D.fedNext) txt += ` · ประชุมครั้งถัดไป <b>${thDate(D.fedNext)}</b>`;
    if (bot && fed) txt += ` · ธปท. ${pct(bot.rate)} ต่ำกว่า Fed ${Math.abs(bot.vsFed).toFixed(2)}%`;
    document.getElementById("lead").innerHTML = txt;
  }

  function renderTable() {
    const head = `<thead><tr><th>ธนาคารกลาง</th><th class="num">ดอกเบี้ย</th><th>ข้อมูล ณ</th><th>ปรับครั้งล่าสุด</th>
      <th class="num">12 เดือน</th><th title="${stanceTip}">ทิศทาง</th><th class="num">ต่างจาก Fed</th></tr></thead>`;
    let body = "";
    for (const [reg, title] of [["major", "ธนาคารกลางหลัก"], ["asia", "เอเชีย"]]) {
      body += `<tr class="grp"><td colspan="7">${title}</td></tr>`;
      body += D.banks.filter(b => b.region === reg).map(b => {
        const old = daysOld(b.date);
        return `<tr class="${b.id === "BOT" ? "thb" : ""}"><td class="nm">${flag(b.flag)} <b>${esc(b.name)}</b> <span class="muted">${esc(b.th)}</span><div class="what muted">${esc(b.what)}</div></td>
          <td class="num"><b>${pct(b.rate)}</b></td>
          <td class="${old > 6 ? "warn-t" : "muted"}" title="${esc(b.source)}">${thDate(b.date)}${old > 6 ? ` <span class="tag warm">ช้า ${old} วัน</span>` : ""}</td>
          <td>${lastTxt(b.last)}</td>
          <td class="num">${b.y1.count ? `${bp(b.y1.net)} <span class="muted">(${b.y1.count} ครั้ง)</span>` : `<span class="muted">ไม่ได้ปรับ</span>`}</td>
          <td>${stanceChip(b.stance)}</td>
          <td class="num">${b.id === "FED" ? `<span class="muted">–</span>` : `${b.vsFed > 0 ? "+" : b.vsFed < 0 ? "−" : ""}${Math.abs(b.vsFed).toFixed(2)}%`}</td></tr>`;
      }).join("");
    }
    document.getElementById("t-banks").innerHTML = head + `<tbody>${body}</tbody>`;
    const next = document.getElementById("fed-next");
    next.innerHTML = D.fedNext
      ? `การประชุม FOMC (Fed) ครั้งถัดไป: <b>${thDate(D.fedNext)}</b> (วันประกาศผล) · <a href="${esc(D.fomcUrl)}" target="_blank" rel="noopener">ตารางประชุมของ Fed</a>`
      : "";
  }

  // rate gap to the Fed, sorted
  function renderGap() {
    const rows = D.banks.filter(b => b.id !== "FED" && b.vsFed != null).sort((a, b) => b.vsFed - a.vsFed);
    const W = 560, ROW = 28, M = { l: 200, r: 70, t: 24, b: 8 }, H = M.t + M.b + ROW * rows.length;
    const lim = Math.max(1, ...rows.map(b => Math.abs(b.vsFed))) * 1.1;
    const x = d3.scaleLinear([-lim, lim], [M.l, W - M.r]);
    const g = [`<line class="zero" x1="${x(0)}" x2="${x(0)}" y1="${M.t - 6}" y2="${H - M.b}"/>`,
      `<text class="corner" x="${M.l}" y="13">← ต่ำกว่า Fed</text><text class="corner" x="${W - M.r}" y="13" text-anchor="end">สูงกว่า Fed →</text>`];
    rows.forEach((b, i) => {
      const v = b.vsFed, yc = M.t + ROW * i + ROW / 2, x0 = x(0), x1 = x(v);
      g.push(`<g class="abar${b.id === "BOT" ? " thb" : ""}"><text class="nm" x="${M.l - 10}" y="${yc + 4}" text-anchor="end">${esc(b.name)}</text>
        <rect class="gap" x="${Math.min(x0, x1).toFixed(1)}" y="${yc - 8}" width="${Math.max(2, Math.abs(x1 - x0)).toFixed(1)}" height="16" rx="3"/>
        <text class="val" x="${v >= 0 ? x1 + 6 : x0 + 6}" y="${yc + 4}">${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}</text></g>`);
    });
    document.getElementById("ch-gap").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="ส่วนต่างดอกเบี้ยนโยบายเทียบ Fed">${g.join("")}</svg>`;
  }

  // small multiples: each bank (step line) with the Fed as a grey reference, same y-scale
  function renderMultiples() {
    const n = D.weeklyDates.length, from = Math.max(0, n - Math.round(52.18 * years));
    const xs = D.weeklyDates.slice(from), fed = D.banks.find(b => b.id === "FED");
    const host = document.getElementById("multiples");
    host.innerHTML = D.banks.map(b => `<div class="mini"><h3>${flag(b.flag)} ${esc(b.name)} <span class="muted">${pct(b.rate)}</span></h3><div class="cchart" id="m-${b.id}"></div></div>`).join("");
    const all = D.banks.flatMap(b => b.weekly.slice(from)).filter(v => v != null);
    const lo = Math.min(0, ...all), hi = Math.max(...all);
    for (const b of D.banks) {
      const lines = [{ name: b.name, v: b.weekly.slice(from), cls: "s1" }];
      if (fed && b.id !== "FED") lines.push({ name: "Fed", v: fed.weekly.slice(from), cls: "ref" });
      lineChart("m-" + b.id, xs, lines, {
        W: 360, H: 170, compact: true, yDomain: [lo, hi], noLegend: true, step: true, yearEvery: years > 10 ? 5 : years > 5 ? 2 : 1,
        yFmt: t => `${t}%`, vFmt: (v, short) => short ? v.toFixed(2) : `${v.toFixed(2)}%`, dateFmt: thDate,
        label: `ดอกเบี้ยนโยบาย ${b.name}` });
    }
  }

  function renderChanges() {
    const byId = Object.fromEntries(D.banks.map(b => [b.id, b]));
    const head = `<thead><tr><th>วันที่มีผล</th><th>ธนาคารกลาง</th><th class="num">จาก</th><th class="num">เป็น</th><th class="num">เปลี่ยน</th></tr></thead>`;
    const body = D.changes.map(c => {
      const b = byId[c.bank], d = c.to - c.from;
      return `<tr${c.bank === "BOT" ? ' class="thb"' : ""}><td>${thDate(c.date)}</td><td class="nm">${flag(b.flag)} ${esc(b.name)}</td>
        <td class="num">${c.from.toFixed(2)}</td><td class="num">${c.to.toFixed(2)}</td><td class="num"><span class="${d > 0 ? "up" : "down"}">${bp(d)}</span></td></tr>`;
    }).join("");
    document.getElementById("t-changes").innerHTML = head + `<tbody>${body || `<tr><td colspan="5" class="muted">ไม่มีการปรับในรอบ 12 เดือน</td></tr>`}</tbody>`;
  }

  async function init() {
    try { D = await getJSON("data/cb.json"); }
    catch (e) {
      document.getElementById("asof").textContent = "โหลดข้อมูลไม่สำเร็จ";
      document.querySelector(".wrap").insertAdjacentHTML("afterbegin", `<p class="card">โหลดข้อมูลไม่สำเร็จ: ${esc(e.message)}</p>`);
      return;
    }
    const fetched = new Date(D.fetchedAt).toLocaleString("th-TH-u-ca-gregory", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
    document.getElementById("asof").innerHTML = `ข้อมูลล่าสุดของแต่ละธนาคาร · ดึงเมื่อ <b>${fetched}</b> น.`;
    document.getElementById("today-src").textContent = "ข้อมูลของแต่ละธนาคาร (บางแห่งผ่าน BIS) · กราฟย่อ 2 ปี";
    const srcs = [...new Map(D.banks.map(b => [b.source, b.url])).entries()];
    const src = `ที่มา: ${srcs.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join(", ")}, <a href="${esc(D.fomcUrl)}" target="_blank" rel="noopener">FOMC calendar</a> · ดึงข้อมูลเมื่อ ${fetched} น.`;
    document.getElementById("cb-source").innerHTML = src + (D.errors && D.errors.length ? `<br>รอบล่าสุดบางแหล่งไม่ตอบ จึงใช้ค่าเดิม: ${D.errors.map(esc).join("; ")}` : "");
    document.getElementById("foot").innerHTML = `${src} · ข้อมูลเพื่อการวิเคราะห์ ไม่ใช่คำแนะนำการลงทุน`;
    const seg = document.getElementById("years");
    seg.innerHTML = [5, 10, 20].map(y => `<button type="button" data-y="${y}" aria-pressed="${y === years}">${y} ปี</button>`).join("");
    seg.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      years = Number(b.dataset.y);
      try { localStorage.setItem("gmtd-cb-years", years); } catch (err) {}
      seg.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
      renderMultiples();
    };
    renderToday(); renderTable(); renderGap(); renderMultiples(); renderChanges();
  }
  init();
})();
