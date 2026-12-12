// Pure analysis functions (no DOM). Used by chart.js; also loadable in Node for testing.
(function (root) {
  // swing window scales with the number of bars in the selected range
  function swingWindow(n) { return Math.max(2, Math.min(10, Math.round(n / 40))); }

  // indexes i (in [from, to]) where arr[i] is the strict extreme of arr[i-k .. i+k] (clipped to range)
  function swings(arr, from, to, k, isHigh) {
    const out = [];
    for (let i = from + k; i <= to - k; i++) {
      let ok = true;
      for (let j = i - k; j <= i + k && ok; j++) {
        if (j === i) continue;
        if (isHigh ? arr[j] > arr[i] || (arr[j] === arr[i] && j < i) : arr[j] < arr[i] || (arr[j] === arr[i] && j < i)) ok = false;
      }
      if (ok) out.push(i);
    }
    return out;
  }

  /**
   * Support / resistance for bars[from..to] (the chart passes ALL bars): always maxPerSide (2)
   * levels above and below the last close when the data allows, taken from the strictest rule
   * that has enough candidates, then relaxing step by step:
   *   1. "zone"   swing highs/lows (±k bars, k = 10 on full data) clustered within tol = 0.5 × ATR,
   *               touched >= 2 times; scored by touches, each weighted 0.5^(age / halfLife)
   *   2. "swing"  a single major swing high/low (±k bars) touched once
   *   3. "minor"  a single minor swing (±3 bars)
   *   4. "recent" the highest high / lowest low of the last k bars (too new to be a confirmed swing)
   *   5. "fib"    Fibonacci extension 1.272 / 1.618 of the swing into the all-time high (or low),
   *               for a price at new highs (lows) where history has no level above (below)
   * A new level must be more than tol away from those already picked. Named S1.. / R1.. nearest first.
   */
  function srZones(b, from, to, opts = {}) {
    const maxPerSide = opts.maxPerSide ?? 2, halfLife = opts.halfLife ?? 252;
    const k = swingWindow(to - from + 1), kMinor = Math.min(3, k);
    const tol = 0.5 * (b.atr[to] || 0) || b.c[to] * 0.005;
    const last = b.c[to];
    const w = i => Math.pow(0.5, (to - i) / halfLife);

    // clustered swing levels for one swing window
    function levels(kk) {
      const piv = [
        ...swings(b.h, from, to, kk, true).map(i => ({ p: b.h[i], i })),
        ...swings(b.l, from, to, kk, false).map(i => ({ p: b.l[i], i })),
      ].sort((x, y) => x.p - y.p);
      const clusters = [];
      for (const q of piv) {
        const c = clusters[clusters.length - 1];
        if (c && Math.abs(q.p - c.mean) <= tol) {
          c.pts.push(q);
          c.mean = c.pts.reduce((sum, x) => sum + x.p, 0) / c.pts.length;
        } else clusters.push({ mean: q.p, pts: [q] });
      }
      return clusters.map(c => ({
        price: c.mean,
        lo: Math.min(...c.pts.map(x => x.p)),
        hi: Math.max(...c.pts.map(x => x.p)),
        touches: c.pts.length,
        lastIdx: Math.max(...c.pts.map(x => x.i)),
        score: c.pts.reduce((sum, x) => sum + w(x.i), 0),
      }));
    }
    const major = levels(k), minor = kMinor < k ? levels(kMinor) : [];

    function recent(side) {   // last k bars are never confirmed swings
      let i0 = to;
      for (let i = Math.max(from, to - k + 1); i <= to; i++)
        if (side === "R" ? b.h[i] > b.h[i0] : b.l[i] < b.l[i0]) i0 = i;
      const p = side === "R" ? b.h[i0] : b.l[i0];
      return [{ price: p, lo: p, hi: p, touches: 1, lastIdx: i0, score: w(i0) }];
    }
    function fib(side) {      // extension of the leg into the extreme of the data
      let iX = from;
      for (let i = from; i <= to; i++) if (side === "R" ? b.h[i] > b.h[iX] : b.l[i] < b.l[iX]) iX = i;
      const X = side === "R" ? b.h[iX] : b.l[iX];
      let Y = side === "R" ? Infinity : -Infinity;
      for (let i = Math.max(from, iX - 252); i <= iX; i++) Y = side === "R" ? Math.min(Y, b.l[i]) : Math.max(Y, b.h[i]);
      const R = Math.abs(X - Y);
      return [1.272, 1.618].map(f => {
        const p = side === "R" ? Y + f * R : Y - f * R;
        return { price: p, lo: p, hi: p, touches: 0, lastIdx: iX, score: 0, fib: f };
      }).filter(x => x.price > 0);
    }

    const pick = side => {
      const onSide = x => side === "S" ? x.price < last : x.price >= last;
      const tiers = [
        ["zone", major.filter(x => x.touches >= 2)],
        ["swing", major],
        ["minor", minor],
        ["recent", recent(side)],
        ["fib", fib(side)],
      ];
      const out = [];
      for (const [kind, cands] of tiers) {
        const ok = cands.filter(onSide).sort((a, b2) => b2.score - a.score || b2.lastIdx - a.lastIdx);
        for (const x of ok) {
          if (out.length >= maxPerSide) break;
          if (out.some(y => Math.abs(y.price - x.price) <= tol)) continue;
          out.push({ ...x, kind });
        }
        if (out.length >= maxPerSide) break;
      }
      return out.sort((a, b2) => Math.abs(a.price - last) - Math.abs(b2.price - last))
        .map((x, i) => ({ ...x, side, name: side + (i + 1) }));
    };
    return { support: pick("S"), resistance: pick("R"), window: k, minorWindow: kMinor, tol, from, halfLife };
  }

  /**
   * RSI divergences inside bars[from..to].
   * Bullish: consecutive swing lows where price makes a lower low and RSI a higher low (RSI < 50 at the 2nd low).
   * Bearish: consecutive swing highs where price makes a higher high and RSI a lower high (RSI > 50 at the 2nd high).
   * Pivot pairs must be 5..60 bars apart. Returns at most `limit` most recent of each type.
   */
  function divergences(b, from, to, opts = {}) {
    const limit = opts.limit ?? 3;
    const k = Math.max(2, Math.min(5, Math.round((to - from + 1) / 50)));
    const out = [];
    const scan = (isHigh) => {
      const idx = swings(isHigh ? b.h : b.l, from, to, k, isHigh);
      const found = [];
      for (let j = 1; j < idx.length; j++) {
        const a = idx[j - 1], c = idx[j], gap = c - a;
        if (gap < 5 || gap > 60) continue;
        if (isHigh) {
          if (b.h[c] > b.h[a] && b.rsi[c] < b.rsi[a] && b.rsi[c] > 50)
            found.push({ type: "bearish", a, b: c, pa: b.h[a], pb: b.h[c], ra: b.rsi[a], rb: b.rsi[c] });
        } else if (b.l[c] < b.l[a] && b.rsi[c] > b.rsi[a] && b.rsi[c] < 50)
          found.push({ type: "bullish", a, b: c, pa: b.l[a], pb: b.l[c], ra: b.rsi[a], rb: b.rsi[c] });
      }
      out.push(...found.slice(-limit));
    };
    scan(false); scan(true);
    return out.sort((x, y) => x.b - y.b);
  }

  function rsiState(v) { return v >= 70 ? "Overbought" : v <= 30 ? "Oversold" : "Neutral"; }

  const api = { swingWindow, swings, srZones, divergences, rsiState };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TA = api;
})(this);
