"""Build site/data/commodity.json for the commodity page (commodity.html).

Sources
- Market bars from TradingView (tvdatafeed): front-month continuous futures (spot for gold, silver,
  platinum) for prices and technicals, and the 1st and 2nd continuous contracts for the term
  structure. Also writes chart files site/data/assets/<ID>.json (last N_BARS bars) for chart.html.
  Run with TZ=Asia/Bangkok, like build_data.py, so bar dates are the trading dates.
- CFTC Commitments of Traders, disaggregated futures-only report (public Socrata API, no key).
- FRED: 10-year TIPS real yield (DFII10) and the broad dollar index (DTWEXBGS), no key.
- USD/THB and gold spot chart files written by build_data.py (run it first) for the Thai gold price.

Continuous futures from TradingView are not back-adjusted: on a roll day the front series jumps to
the next contract. Returns, RRG and seasonality use a roll-adjusted series (the roll-day return is
measured against yesterday's 2nd contract, which is today's front contract). Price levels and
technicals use the raw front month, as TradingView shows it.

A symbol that cannot be fetched falls back to its previous chart file; sections that need long
history keep their previous values. If nothing can be built the previous commodity.json is kept
and the script exits non-zero (the workflow step is allowed to fail).
"""
import io
import json
import logging
import math
import sys
import time
from datetime import date, datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C  # noqa: E402
from build_data import (bar_status, ema, normalize, quadrant_of, rrg, rsi, trend_of,  # noqa: E402
                        write_asset, write_bars_only)

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "site" / "data"
ASSETS = DATA / "assets"
OUT = DATA / "commodity.json"
FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id={}"
COT_API = "https://publicreporting.cftc.gov/resource/72hh-3qpy.json"
OWNED_ELSEWHERE = {a[0] for a in C.ASSETS}          # chart files written by build_data.py
GRAM_PER_BAHT, PURITY, GRAM_PER_OZ = 15.244, 0.965, 31.1034768
THAI_GOLD_K = GRAM_PER_BAHT * PURITY / GRAM_PER_OZ  # baht-weight of 96.5% gold, in troy oz of fine gold

log = logging.getLogger("commodity")


def rnd(v, nd=4):
    if v is None:
        return None
    v = float(v)
    return None if math.isnan(v) or math.isinf(v) else round(v, nd)


def sig(v, n=5):
    """Round to about n significant digits (prices range from 0.5 to 4000)."""
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    v = float(v)
    if v == 0:
        return 0.0
    return round(v, max(0, n - 1 - int(math.floor(math.log10(abs(v))))))


def ds(idx):
    return [d.strftime("%Y-%m-%d") for d in idx]


def load_file(aid):
    f = ASSETS / f"{aid}.json"
    if not f.exists():
        return None
    b = json.loads(f.read_text(encoding="utf-8"))["bars"]
    c = b["c"]   # closes-only files (2nd contracts) use the close for every field
    return pd.DataFrame({"open": b.get("o", c), "high": b.get("h", c), "low": b.get("l", c), "close": c},
                        index=pd.to_datetime(b["t"])).astype(float)


def write_closes(aid, name, source, close):
    """Closes-only file for a contract used only in calculations (keeps the fallback working)."""
    (ASSETS / f"{aid}.json").write_text(json.dumps({
        "id": aid, "name": name, "source": source,
        "bars": {"t": ds(close.index), "c": [rnd(v, 4) for v in close]},
    }, separators=(",", ":")), encoding="utf-8")


# ------------------------------------------------------------------ fetching
def clip_future(df):
    """Drop bars dated after today (run time zone): over a weekend TradingView can return a
    placeholder bar for the next session (seen on ICE Brent on a Sunday)."""
    return df[df.index <= pd.Timestamp(date.today())]


def get_bars(tv, sym, ex, n, fallback_id):
    """Fresh bars from TradingView, else the previous file. Returns (df, fresh?)."""
    from tvDatafeed import Interval
    df = None
    for attempt in range(1, C.RETRIES + 1):
        try:
            df = tv.get_hist(symbol=sym, exchange=ex, interval=Interval.in_daily, n_bars=n)
        except Exception as e:  # noqa: BLE001
            log.warning("%s:%s attempt %d raised %s", ex, sym, attempt, e)
            df = None
        if df is not None and len(df):
            break
        time.sleep(2 * attempt)
    time.sleep(0.5)   # polite pause between symbols
    if df is not None and len(df):
        out = clip_future(normalize(df))
        log.info("OK   %-8s %s:%s %d bars, last %s", fallback_id, ex, sym, len(out), out.index[-1].date())
        return out, True
    prev = load_file(fallback_id) if fallback_id else None
    if prev is not None:
        log.warning("KEEP %-8s %s:%s using previous file (last %s)", fallback_id, ex, sym, prev.index[-1].date())
    else:
        log.error("FAIL %-8s %s:%s", fallback_id, ex, sym)
    return prev, False


def get_backadjusted(tv, sym, ex, n):
    """Back-adjusted continuous future (TradingView's own chart option), or None.

    tvdatafeed has no switch for it, so this sends the same chart-session messages as its get_hist
    with "backadjustment" added to the symbol request (tvdatafeed is pinned in requirements.txt)."""
    send = tv._TvDatafeed__send_message
    for attempt in range(1, C.RETRIES + 1):
        try:
            tv._TvDatafeed__create_connection()
            send("set_auth_token", [tv.token])
            send("chart_create_session", [tv.chart_session, ""])
            send("resolve_symbol", [tv.chart_session, "symbol_1", "=" + json.dumps(
                {"symbol": f"{ex}:{sym}", "adjustment": "splits", "backadjustment": "default", "session": "regular"})])
            send("create_series", [tv.chart_session, "s1", "s1", "symbol_1", "1D", n])
            raw = ""
            while True:
                msg = tv.ws.recv()
                raw += msg + "\n"
                if "series_completed" in msg or "symbol_error" in msg:
                    break
            df = tv._TvDatafeed__create_df(raw, f"{ex}:{sym}")
            if df is not None and len(df):
                time.sleep(0.5)
                return clip_future(normalize(df))["close"]
        except Exception as e:  # noqa: BLE001
            log.warning("%s:%s back-adjusted attempt %d raised %s", ex, sym, attempt, e)
        time.sleep(2 * attempt)
    log.warning("%s:%s back-adjusted series unavailable", ex, sym)
    return None


def fred(series_id):
    r = requests.get(FRED.format(series_id), timeout=120)
    r.raise_for_status()
    s = pd.read_csv(io.StringIO(r.text), index_col=0, parse_dates=True).iloc[:, 0]
    return pd.to_numeric(s, errors="coerce").dropna()


def cot(codes, since):
    where = " OR ".join(f"cftc_contract_market_code='{c}'" for c in codes)
    params = {
        "$select": "cftc_contract_market_code,report_date_as_yyyy_mm_dd,open_interest_all,"
                   "m_money_positions_long_all,m_money_positions_short_all,"
                   "prod_merc_positions_long,prod_merc_positions_short",
        "$where": f"report_date_as_yyyy_mm_dd >= '{since}T00:00:00' AND ({where})",
        "$order": "report_date_as_yyyy_mm_dd", "$limit": 20000,
    }
    r = requests.get(COT_API, params=params, timeout=120)
    r.raise_for_status()
    df = pd.DataFrame(r.json())
    if df.empty:
        raise ValueError("CFTC returned no rows")
    df["date"] = pd.to_datetime(df["report_date_as_yyyy_mm_dd"]).dt.normalize()
    for c in ("open_interest_all", "m_money_positions_long_all", "m_money_positions_short_all",
              "prod_merc_positions_long", "prod_merc_positions_short"):
        df[c] = pd.to_numeric(df[c], errors="coerce")
    return df


# ------------------------------------------------------------------ helpers
def roll_returns(raw, back):
    """Daily returns of the front contract without roll gaps.

    `back` is TradingView's back-adjusted series. Between rolls it differs from the raw front series
    by a constant: an offset (additive adjustment) or a factor (ratio adjustment, used for some
    contracts such as RBOB); the constant changes only on roll days.
    - ratio: the adjusted series' own % changes are same-contract returns.
    - offset: on a roll day yesterday's price of the new front contract is
      raw[t-1] + (offset[t-1] - offset[t]), so each return compares the same contract."""
    df = pd.concat([raw.rename("raw"), back.rename("back")], axis=1).dropna()
    off, fac = df.back - df.raw, df.back / df.raw
    add_roll = off.diff().abs() > 2e-5 * df.raw
    mul_roll = (fac.diff().abs() / fac) > 1e-4
    if mul_roll.iloc[1:].mean() < add_roll.iloc[1:].mean():
        ret, n, mode = df.back.pct_change(), int(mul_roll.sum()), "ratio"
        ok = (df.back > 0) & (df.back.shift() > 0)
    else:
        base = df.raw.shift() + (off.shift() - off)
        ret, n, mode = df.raw / base - 1, int(add_roll.sum()), "offset"
        ok = (df.raw > 0) & (base > 0)
    # a % return is meaningless around a zero or negative price (WTI, April 2020): count it as flat
    return ret.where(ok, 0.0).iloc[1:], n, mode


def index_from(ret):
    return (1 + ret).cumprod()


def asof(s, when):
    s = s[s.index <= when].dropna()
    return float(s.iloc[-1]) if len(s) else None


def changes(idx):
    """% changes of a price or index series: 1 day, 1 week, 1/3 months, YTD, 1 year."""
    s = idx.dropna()
    d, now = s.index[-1], float(s.iloc[-1])
    f = lambda then: None if not then else now / then - 1
    return {
        "1d": f(float(s.iloc[-2])) if len(s) > 1 else None,
        "1w": f(asof(s, d - pd.DateOffset(days=7))), "1m": f(asof(s, d - pd.DateOffset(months=1))),
        "3m": f(asof(s, d - pd.DateOffset(months=3))),
        "ytd": f(asof(s, pd.Timestamp(d.year - 1, 12, 31))), "1y": f(asof(s, d - pd.DateOffset(months=12))),
    }


def pctile(hist, now):
    h = hist.dropna()
    return rnd(100 * float((h < now).mean()), 1) if len(h) > 20 else None


def weekly(s):
    return s.dropna().resample("W-FRI").last().dropna()


def seasonality(idx, years=15):
    """Average month return over the last `years` complete years (roll-adjusted), % of years up."""
    m = idx.resample("ME").last().pct_change().dropna()
    last_full = pd.Timestamp(date.today().replace(day=1)) - pd.Timedelta(days=1)
    m = m[(m.index <= last_full) & (m.index > last_full - pd.DateOffset(years=years))]
    out = []
    for k in range(1, 13):
        v = m[m.index.month == k]
        out.append({"avg": rnd(100 * v.mean(), 2) if len(v) else None,
                    "up": rnd(100 * (v > 0).mean(), 0) if len(v) else None, "n": int(len(v))})
    return {"months": out, "from": m.index[0].year if len(m) else None, "to": m.index[-1].year if len(m) else None}


# ------------------------------------------------------------------ build
def build():
    from tvDatafeed import TvDatafeed
    logging.getLogger("tvDatafeed").setLevel(logging.CRITICAL)
    tv = TvDatafeed()
    prev = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    prev_rows = {r["id"]: r for r in prev.get("rows", [])}
    now_utc = datetime.now(timezone.utc)

    price, f1, f2, adj, fresh, long_ok, rolls, status = {}, {}, {}, {}, 0, {}, {}, {}
    for cid, th, en, grp, sym, ex, fut, unit, _cot in C.COMMODITIES:
        own = cid not in OWNED_ELSEWHERE
        df, ok = get_bars(tv, sym, ex, C.COMMODITY_BARS, cid)
        if df is None:
            continue
        fresh += ok
        price[cid] = df
        # intraday = fetched before this bar's session close (same rule as build_data.py)
        status[cid] = bar_status(cid, df.index[-1], datetime.now(timezone.utc) if ok else None)
        if not own and cid in OWNED_ELSEWHERE:   # e.g. XAUUSD: build_data.py's file knows its status
            prev_file = ASSETS / f"{cid}.json"
            if prev_file.exists():
                meta = json.loads(prev_file.read_text(encoding="utf-8"))
                status[cid] = (bool(meta.get("intraday")), meta.get("asOf"))
        long_ok[cid] = ok and len(df) > 2500
        s1, s2, fex = fut
        if s1 == sym:
            f1[cid] = df["close"]
        else:
            d1, ok1 = get_bars(tv, s1, fex, C.N_BARS, f"{cid}_F1")
            if d1 is not None:
                f1[cid] = d1["close"]
                if ok1:
                    write_closes(f"{cid}_F1", f"{en} 1st future", f"{fex}:{s1}", d1["close"].iloc[-C.N_BARS:])
        d2, ok2 = get_bars(tv, s2, fex, C.N_BARS, f"{cid}_F2")
        if d2 is not None:
            f2[cid] = d2["close"]
            if ok2:
                write_closes(f"{cid}_F2", f"{en} 2nd future", f"{fex}:{s2}", d2["close"].iloc[-C.N_BARS:])
        r = None
        if s1 == sym:                    # futures-priced: remove roll gaps
            back = get_backadjusted(tv, sym, ex, C.COMMODITY_BARS) if ok else None
            if back is not None:
                r, rolls[cid], mode = roll_returns(df["close"], back)
                log.info("%s: %d roll days (%s adjustment)", cid, rolls[cid], mode)
            else:                        # returns this run include roll gaps; long sections keep previous
                long_ok[cid] = False
        if r is None:                    # spot metals have no rolls
            r = df["close"].pct_change().iloc[1:]
        adj[cid] = index_from(r)
        if own and ok:
            close = df["close"]
            tr = trend_of(float(close.iloc[-1]), float(ema(close, C.EMA_FAST).iloc[-1]), float(ema(close, C.EMA_SLOW).iloc[-1]))
            write_asset(cid, th, C.COMMODITY_GROUP, "other", f"{ex}:{sym}", df.iloc[-C.N_BARS:], tr, None, None,
                        *status[cid])
    if fresh == 0:
        raise RuntimeError("no commodity could be fetched")
    log.info("roll days detected: %s", rolls)

    bidx, bok = get_bars(tv, C.COMMODITY_INDEX[2], C.COMMODITY_INDEX[3], C.N_BARS, C.COMMODITY_INDEX[0])
    if bidx is not None and bok:
        write_bars_only(C.COMMODITY_INDEX[0], C.COMMODITY_INDEX[1], f"{C.COMMODITY_INDEX[3]}:{C.COMMODITY_INDEX[2]}", bidx)

    # ---------- COT
    cot_out, cot_hist, cot_date = {}, {}, None
    codes = {c[8]: c[0] for c in C.COMMODITIES if c[8]}
    try:
        cdf = cot(list(codes), (date.today() - pd.DateOffset(years=3, days=21)).strftime("%Y-%m-%d"))
        cot_date = cdf["date"].max()
        for code, cid in codes.items():
            g = cdf[cdf.cftc_contract_market_code == code].sort_values("date").drop_duplicates("date", keep="last")
            if len(g) < 50:
                continue
            net = 100 * (g.m_money_positions_long_all - g.m_money_positions_short_all) / g.open_interest_all
            net.index = g["date"]
            last = g.iloc[-1]
            cot_out[cid] = {
                "date": last["date"].strftime("%Y-%m-%d"), "net": rnd(net.iloc[-1], 1),
                "chg1w": rnd(net.iloc[-1] - net.iloc[-2], 1), "chg4w": rnd(net.iloc[-1] - net.iloc[-5], 1) if len(net) > 5 else None,
                "pct3y": pctile(net.iloc[-157:-1], net.iloc[-1]),
                "lo3y": rnd(net.iloc[-157:].min(), 1), "hi3y": rnd(net.iloc[-157:].max(), 1),
                "long": int(last.m_money_positions_long_all), "short": int(last.m_money_positions_short_all),
                "oi": int(last.open_interest_all),
            }
            cot_hist[cid] = net.iloc[-157:]
    except Exception as e:  # noqa: BLE001
        log.warning("COT failed (%s); keeping previous positioning", e)
        cot_out = {r["id"]: r["cot"] for r in prev.get("rows", []) if r.get("cot")}
        cot_hist = prev.get("cotHist")
        cot_date = pd.Timestamp(prev["cotDate"]) if prev.get("cotDate") else None

    # ---------- rows (technicals, returns, curve)
    rows, term_hist = [], {}
    for cid, th, en, grp, sym, ex, fut, unit, cot_code in C.COMMODITIES:
        if cid not in price:
            if cid in prev_rows:
                rows.append({**prev_rows[cid], "stale": True})
            continue
        df = price[cid]
        c = df["close"]
        e50, e200, rs = ema(c, C.EMA_FAST), ema(c, C.EMA_SLOW), rsi(c, C.RSI_LEN)
        dist = c / e200 - 1
        dz = dist.iloc[200:]
        hi52, lo52 = float(df["high"].iloc[-252:].max()), float(df["low"].iloc[-252:].min())
        vol = np.log(adj[cid]).diff().rolling(20).std() * math.sqrt(252) * 100
        vh = vol.dropna().iloc[-1000:]
        row = {
            "id": cid, "th": th, "en": en, "group": grp, "unit": unit, "source": f"{ex}:{sym}",
            "date": c.index[-1].strftime("%Y-%m-%d"), "last": sig(c.iloc[-1], 6),
            # price change of the front month, as quoted in the news; 1 day = same contract (no roll gap)
            "chg": {**{k: rnd(v, 5) for k, v in changes(c).items()}, "1d": rnd(changes(adj[cid])["1d"], 5)},
            # return of holding the front contract and rolling it (includes roll yield)
            "tr": {k: rnd(changes(adj[cid])[k], 5) for k in ("ytd", "1y")},
            "trend": trend_of(float(c.iloc[-1]), float(e50.iloc[-1]), float(e200.iloc[-1])),
            "ema50": sig(e50.iloc[-1], 6), "ema200": sig(e200.iloc[-1], 6), "rsi": rnd(rs.iloc[-1], 1),
            "dist200": rnd(100 * dist.iloc[-1], 2),
            "z200": rnd(dist.iloc[-1] / dz.std(), 2) if len(dz) > 100 and dz.std() > 0 else None,
            "hi52": sig(hi52, 6), "lo52": sig(lo52, 6),
            "pos52": rnd(100 * (c.iloc[-1] - lo52) / (hi52 - lo52), 1) if hi52 > lo52 else None,
            "vol20": rnd(vol.iloc[-1], 1), "volPct": pctile(vh.iloc[:-1], vh.iloc[-1]),
            "spark": [sig(v, 5) for v in c.iloc[-63:]],
            "chart": cid, "intraday": status.get(cid, (False, None))[0],
            "cot": cot_out.get(cid), "cotNote": None if cot_code else ("CFTC ไม่รายงาน" if cid != "ALI" else "ไม่มีสัญญาหลักใน CFTC"),
        }
        if cid in f1 and cid in f2:
            sp = (100 * (f1[cid] / f2[cid] - 1)).dropna()   # + = backwardation (front dearer)
            sp = sp[sp.index >= sp.index[-1] - pd.DateOffset(years=3)]
            row["curve"] = {
                "f1": sig(f1[cid].iloc[-1], 6), "f2": sig(f2[cid].iloc[-1], 6), "date": sp.index[-1].strftime("%Y-%m-%d"),
                "spread": rnd(sp.iloc[-1], 2), "pct3y": pctile(sp.iloc[:-1], sp.iloc[-1]),
                "ago1m": rnd(asof(sp, sp.index[-1] - pd.DateOffset(months=1)), 2),
                "ago1y": rnd(asof(sp, sp.index[-1] - pd.DateOffset(years=1)), 2),
                "lo3y": rnd(sp.min(), 2), "hi3y": rnd(sp.max(), 2),
                "sym": f"{fut[2]}:{fut[0]} / {fut[1]}",
            }
            term_hist[cid] = weekly(sp)
        if cid in rolls:
            row["rolls"] = rolls[cid]
        rows.append(row)

    # ---------- RRG vs an equal-weight basket of all the commodities (geometric mean)
    ids = [r["id"] for r in rows if r["id"] in adj]
    panel = pd.concat({k: adj[k] for k in ids}, axis=1)
    panel = panel[panel.index >= panel.index[-1] - pd.DateOffset(years=3)].ffill().dropna(axis=1, how="any")
    panel = panel / panel.iloc[0]
    basket = np.exp(np.log(panel).mean(axis=1))
    rrg_out = {}
    for k in panel.columns:
        pts = rrg(panel[k], basket, C.RRG_PERIOD, C.RRG_TAIL)
        if pts:
            rrg_out[k] = {"pts": pts, "quadrant": quadrant_of(pts[-1]["x"], pts[-1]["y"])}

    # ---------- ratios (raw prices, same-day closes, weekly, 10 years)
    def wk(s, years=10):
        s = weekly(s)
        return s[s.index >= s.index[-1] - pd.DateOffset(years=years)]
    P = {k: price[k]["close"] for k in price}
    j = lambda *ks: pd.concat([P[k] for k in ks], axis=1, join="inner").dropna()
    ratio_defs = []
    if {"HG", "XAUUSD"} <= P.keys():
        x = j("HG", "XAUUSD"); ratio_defs.append(("cugold", "ทองแดง / ทองคำ", "×1000", 1000 * x.iloc[:, 0] / x.iloc[:, 1], 3,
            "สูงขึ้น = ตลาดมองเศรษฐกิจดีขึ้น (ทองแดงใช้ในอุตสาหกรรม ทองคำเป็นที่หลบภัย) มักเคลื่อนตาม yield 10 ปีของสหรัฐฯ"))
    if {"XAUUSD", "XAGUSD"} <= P.keys():
        x = j("XAUUSD", "XAGUSD"); ratio_defs.append(("goldsilver", "ทองคำ / เงิน", "ออนซ์เงินต่อทอง 1 ออนซ์", x.iloc[:, 0] / x.iloc[:, 1], 1,
            "สูง = ตลาดระวังตัว ทองคำได้เปรียบ · ต่ำ = เงินซึ่งมีการใช้ในอุตสาหกรรมแข็งกว่า"))
    if {"XAUUSD", "WTI"} <= P.keys():
        x = j("XAUUSD", "WTI"); ratio_defs.append(("goldoil", "ทองคำ / น้ำมัน WTI", "บาร์เรลต่อทอง 1 ออนซ์", x.iloc[:, 0] / x.iloc[:, 1], 1,
            "สูง = น้ำมันถูกเมื่อเทียบทอง มักเกิดตอนเศรษฐกิจชะลอหรือน้ำมันล้นตลาด"))
    if {"BRN", "WTI"} <= P.keys():
        x = j("BRN", "WTI"); ratio_defs.append(("brentwti", "Brent − WTI", "$/bbl", x.iloc[:, 0] - x.iloc[:, 1], 2,
            "ส่วนต่างน้ำมันโลกกับน้ำมันสหรัฐฯ กว้าง = น้ำมันสหรัฐฯ ส่งออกได้คุ้ม หรือมีความเสี่ยงด้านอุปทานนอกสหรัฐฯ"))
    if {"RBOB", "ULSD", "WTI"} <= P.keys():
        x = j("RBOB", "ULSD", "WTI"); ratio_defs.append(("crack", "3:2:1 crack spread", "$/bbl",
            (2 * 42 * x.iloc[:, 0] + 42 * x.iloc[:, 1] - 3 * x.iloc[:, 2]) / 3, 2,
            "กำไรขั้นต้นของโรงกลั่น: น้ำมันดิบ 3 บาร์เรล → เบนซิน 2 + ดีเซล 1 · สูง = น้ำมันสำเร็จรูปตึงตัว"))
    prev_ratios = {r["id"]: r for r in prev.get("ratios", [])}
    ratios = []
    for rid, name, unit, s, dp, note in ratio_defs:
        w = wk(s)
        if len(w) < 300 and rid in prev_ratios:      # a short fallback file: keep the long history
            ratios.append(prev_ratios[rid]); continue
        last = float(s.iloc[-1])
        ratios.append({
            "id": rid, "name": name, "unit": unit, "dp": dp, "note": note,
            "last": rnd(last, dp + 2), "date": s.index[-1].strftime("%Y-%m-%d"),
            "chg1m": rnd(last - asof(s, s.index[-1] - pd.DateOffset(months=1)), dp + 2),
            "chg1y": rnd(last - asof(s, s.index[-1] - pd.DateOffset(years=1)), dp + 2),
            "avg": rnd(w.mean(), dp + 2), "pct": pctile(w.iloc[:-1], last),
            "years": rnd(len(w) / 52.18, 1),
            "dates": ds(w.index), "v": [rnd(v, dp + 2) for v in w],
        })

    # ---------- seasonality (roll-adjusted month returns, 15 years)
    prev_season = prev.get("season", {})
    season = {}
    for cid in ids:
        if long_ok.get(cid):
            season[cid] = seasonality(adj[cid])
        elif cid in prev_season:
            season[cid] = prev_season[cid]

    # ---------- gold drivers: real yield and the dollar
    gold = None
    try:
        ry, usd = fred("DFII10"), fred("DTWEXBGS")
        g = P["XAUUSD"]
        # the dollar index is published with a lag: carry the last value up to 2 weeks so the latest gold week stays
        W = pd.concat([weekly(g).rename("gold"), weekly(ry).rename("ry"), weekly(usd).rename("usd")], axis=1)
        W = W[W.gold.notna()].ffill(limit=2).dropna()
        W = W[W.index >= W.index[-1] - pd.DateOffset(years=10)]
        if len(W) < 300:
            raise ValueError(f"only {len(W)} weeks of gold drivers")
        dg, dry, du = np.log(W.gold).diff(), W.ry.diff(), np.log(W.usd).diff()
        c_ry, c_usd = dg.rolling(52).corr(dry), dg.rolling(52).corr(du)
        fit = W.iloc[-156:]
        X = np.column_stack([np.ones(len(fit)), fit.ry, np.log(fit.usd)])
        yv = np.log(fit.gold.values)
        beta, *_ = np.linalg.lstsq(X, yv, rcond=None)
        fitted = np.exp(X @ beta)
        resid = yv - np.log(fitted)
        r2 = 1 - float(np.var(resid)) / float(np.var(yv))
        # what the older relationship (the 10 years to the start of the fit window) would say today
        old = W.iloc[:-156]
        Xo = np.column_stack([np.ones(len(old)), old.ry, np.log(old.usd)])
        bo, *_ = np.linalg.lstsq(Xo, np.log(old.gold.values), rcond=None)
        old_now = float(np.exp(np.array([1, W.ry.iloc[-1], math.log(W.usd.iloc[-1])]) @ bo))
        cut = c_ry.dropna().index[0]
        gold = {
            "dates": ds(W.index), "gold": [rnd(v, 1) for v in W.gold], "ry": [rnd(v, 2) for v in W.ry],
            "usd": [rnd(v, 2) for v in W.usd],
            "corrDates": ds(c_ry.loc[cut:].index), "corrRy": [rnd(v, 2) for v in c_ry.loc[cut:]],
            "corrUsd": [rnd(v, 2) for v in c_usd.loc[cut:]],
            "fitFrom": fit.index[0].strftime("%Y-%m-%d"), "fitDates": ds(fit.index),
            "fitted": [rnd(v, 1) for v in fitted], "actual": [rnd(v, 1) for v in fit.gold],
            "bRy": rnd(100 * (math.exp(beta[1]) - 1), 1),   # % change in gold per +1 pp real yield
            "r2": rnd(r2, 2), "resid": rnd(100 * (math.exp(resid[-1]) - 1), 1),
            "oldFrom": old.index[0].strftime("%Y-%m-%d"), "oldTo": old.index[-1].strftime("%Y-%m-%d"),
            "oldBRy": rnd(100 * (math.exp(bo[1]) - 1), 1), "oldNow": rnd(old_now, 0),
            "ryLast": rnd(ry.iloc[-1], 2), "ryDate": ry.index[-1].strftime("%Y-%m-%d"),
            "ryChg1y": rnd(ry.iloc[-1] - asof(ry, ry.index[-1] - pd.DateOffset(years=1)), 2),
            "usdLast": rnd(usd.iloc[-1], 2), "usdDate": usd.index[-1].strftime("%Y-%m-%d"),
            "corrRyLast": rnd(c_ry.iloc[-1], 2), "corrUsdLast": rnd(c_usd.iloc[-1], 2),
        }
    except Exception as e:  # noqa: BLE001
        log.warning("gold drivers failed (%s); keeping previous", e)
        gold = prev.get("gold")

    # ---------- Thai gold (calculated from spot gold and USD/THB, daily)
    thai = None
    xau, thb = load_file("XAUUSD"), load_file("USDTHB")
    if xau is not None and thb is not None:
        x = pd.concat([xau["close"].rename("xau"), thb["close"].rename("thb")], axis=1, join="inner").dropna()
        tg = x.xau * x.thb * THAI_GOLD_K
        dd = x.index[-1]
        def dec(when):
            then = x[x.index <= when]
            if not len(then):
                return None
            t0 = then.iloc[-1]
            lg, lb = math.log(x.xau.iloc[-1] / t0.xau), math.log(x.thb.iloc[-1] / t0.thb)
            return {"total": rnd(100 * (math.exp(lg + lb) - 1), 2), "gold": rnd(100 * lg, 2), "thb": rnd(100 * lb, 2),
                    "baht": rnd(tg.iloc[-1] - float(t0.xau * t0.thb * THAI_GOLD_K), 0)}
        tg3 = tg[tg.index >= dd - pd.DateOffset(years=3)]
        thai = {
            "date": dd.strftime("%Y-%m-%d"), "price": rnd(tg.iloc[-1], 0), "xau": rnd(x.xau.iloc[-1], 2),
            "thb": rnd(x.thb.iloc[-1], 3), "k": rnd(THAI_GOLD_K, 5),
            "dec": {"1d": dec(x.index[-2]), "1w": dec(dd - pd.DateOffset(days=7)), "1m": dec(dd - pd.DateOffset(months=1)),
                    "ytd": dec(pd.Timestamp(dd.year - 1, 12, 31)), "1y": dec(dd - pd.DateOffset(years=1))},
            "hi3y": rnd(tg3.max(), 0), "hi3yDate": tg3.idxmax().strftime("%Y-%m-%d"),
            "dates": ds(tg3.index), "v": [rnd(v, 0) for v in tg3],
            "spark": [rnd(v, 0) for v in tg.iloc[-63:]],
        }

    # ---------- index ETF tile
    dbc = None
    if bidx is not None:
        c = bidx["close"]
        dbc = {"name": C.COMMODITY_INDEX[1], "source": f"{C.COMMODITY_INDEX[3]}:{C.COMMODITY_INDEX[2]}",
               "last": rnd(c.iloc[-1], 2), "date": c.index[-1].strftime("%Y-%m-%d"),
               "chg": {k: rnd(v, 5) for k, v in changes(c).items()}, "spark": [rnd(v, 2) for v in c.iloc[-63:]],
               "trend": trend_of(float(c.iloc[-1]), float(ema(c, C.EMA_FAST).iloc[-1]), float(ema(c, C.EMA_SLOW).iloc[-1]))}

    def shared(hist, nd):
        """{id: weekly series} -> one date axis and a value list per id (gaps = null)."""
        if not hist:
            return None
        df = pd.concat(hist, axis=1).sort_index()
        return {"dates": ds(df.index), "v": {k: [rnd(v, nd) for v in df[k]] for k in df.columns}}
    term_hist = shared(term_hist, 2)
    if isinstance(cot_hist, dict) and cot_hist and isinstance(next(iter(cot_hist.values())), pd.Series):
        cot_hist = shared(cot_hist, 1)

    if len(rows) < 10:
        raise RuntimeError(f"only {len(rows)} commodities")
    return {
        "generated": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "asOf": max(r["date"] for r in rows),
        "groups": [{"id": k, "th": t} for k, t in C.COMMODITY_GROUPS],
        "rows": rows, "index": dbc, "rrg": rrg_out, "termHist": term_hist,
        "cotDate": cot_date.strftime("%Y-%m-%d") if cot_date is not None else None, "cotHist": cot_hist,
        "ratios": ratios, "season": season, "gold": gold, "thai": thai,
        "sources": [
            {"title": "TradingView (ผ่าน tvdatafeed)", "url": "https://www.tradingview.com/"},
            {"title": "CFTC Commitments of Traders", "url": "https://publicreporting.cftc.gov/"},
            {"title": "FRED: DFII10, DTWEXBGS", "url": "https://fred.stlouisfed.org/series/DFII10"},
        ],
    }


def main():
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    try:
        out = build()
    except Exception as e:  # noqa: BLE001
        log.error("commodity build failed: %s; keeping the previous file", e)
        sys.exit(1)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    g, t = out.get("gold") or {}, out.get("thai") or {}
    log.info("Wrote %d commodities, %d ratios, COT %s, Thai gold %s baht, gold fit R2 %s, size %.0f KB",
             len(out["rows"]), len(out["ratios"]), out["cotDate"], t.get("price"), g.get("r2"),
             OUT.stat().st_size / 1024)


if __name__ == "__main__":
    main()
