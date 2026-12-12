"""Build site/data/fx.json for the FX page (fx.html).

Sources
- ECB euro foreign exchange reference rates, daily since 1999 (one public zip file, no key).
  Dollar pairs and crosses are ratios of two ECB rates on the same day. Used for the rate table,
  currency strength, RRG, the long-history percentile and the Asia / baht section.
- FRED DTWEXBGS: the Fed's nominal broad dollar index (published weekly, a value for each day).
- Market bars from TradingView, already written to site/data/assets/<ID>.json by build_data.py
  (run it first): trend, EMA, RSI, stretch, volatility and correlations use market closes.

If a download fails or looks wrong, the previous fx.json is kept and the script exits non-zero
(the workflow step is allowed to fail, so market data still updates).
"""
import csv
import io
import json
import math
import sys
import zipfile
from datetime import date, datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
import config as C  # noqa: E402
from build_data import ema, rrg, quadrant_of, rsi  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "site" / "data"
OUT = DATA / "fx.json"
ECB_ZIP = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip"
FRED_CSV = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DTWEXBGS"

# currency universe: code, Thai name, group (g10 / asia / em)
CCY = [
    ("USD", "ดอลลาร์สหรัฐ", "g10"), ("EUR", "ยูโร", "g10"), ("JPY", "เยน", "g10"), ("GBP", "ปอนด์", "g10"),
    ("CHF", "ฟรังก์สวิส", "g10"), ("CAD", "ดอลลาร์แคนาดา", "g10"), ("AUD", "ดอลลาร์ออสเตรเลีย", "g10"),
    ("NZD", "ดอลลาร์นิวซีแลนด์", "g10"), ("SEK", "โครนาสวีเดน", "g10"), ("NOK", "โครนนอร์เวย์", "g10"),
    ("CNY", "หยวน", "asia"), ("HKD", "ดอลลาร์ฮ่องกง", "asia"), ("KRW", "วอน", "asia"), ("INR", "รูปี", "asia"),
    ("SGD", "ดอลลาร์สิงคโปร์", "asia"), ("MYR", "ริงกิต", "asia"), ("IDR", "รูเปียห์", "asia"),
    ("PHP", "เปโซฟิลิปปินส์", "asia"), ("THB", "บาท", "asia"),
    ("MXN", "เปโซเม็กซิโก", "em"), ("BRL", "เรียลบราซิล", "em"),
]
CODES = [c[0] for c in CCY]
ASIA = [c[0] for c in CCY if c[2] == "asia"] + ["JPY"]   # Asian currencies incl. the yen
# THB crosses: how many baht per this many units
THB_UNIT = {"USD": 1, "EUR": 1, "JPY": 100, "GBP": 1, "CNY": 1, "HKD": 1, "KRW": 1000, "INR": 1, "SGD": 1,
            "MYR": 1, "IDR": 1000, "PHP": 1, "CHF": 1, "AUD": 1}
# correlation columns: asset id -> (label, how a daily change is measured)
CORR_COLS = [("DXY", "DXY", "log"), ("US10Y", "US 10Y yield", "diff"), ("US02Y", "US 2Y yield", "diff"),
             ("XAUUSD", "ทองคำ", "log"), ("BRENT", "น้ำมัน Brent", "log"), ("SPX", "S&P 500", "log"),
             ("VIX", "VIX", "log")]
WINDOWS = {"1w": (0, 7), "1m": (1, 0), "3m": (3, 0), "1y": (12, 0)}


def rnd(v, nd=4):
    return None if v is None or (isinstance(v, float) and (math.isnan(v) or math.isinf(v))) else round(float(v), nd)


# ------------------------------------------------------------------ sources
def load_ecb():
    r = requests.get(ECB_ZIP, timeout=120)
    r.raise_for_status()
    z = zipfile.ZipFile(io.BytesIO(r.content))
    rows = list(csv.reader(io.TextIOWrapper(z.open(z.namelist()[0]), "utf-8")))
    head = [h.strip() for h in rows[0]]
    df = pd.DataFrame([row[:len(head)] for row in rows[1:]], columns=head)
    df = df.set_index(pd.to_datetime(df["Date"])).drop(columns=["Date"]).sort_index()
    df = df[[c for c in CODES if c != "EUR"]].replace({"N/A": np.nan, "": np.nan}).astype(float)
    # value of one unit of each currency in US dollars (USD per EUR divided by CCY per EUR)
    usd = pd.DataFrame(index=df.index)
    for c in CODES:
        usd[c] = 1.0 if c == "USD" else df["USD"] if c == "EUR" else df["USD"] / df[c]
    return usd.dropna(how="all")


def load_broad():
    r = requests.get(FRED_CSV, timeout=120)
    r.raise_for_status()
    s = pd.read_csv(io.StringIO(r.text), index_col=0, parse_dates=True).iloc[:, 0]
    return pd.to_numeric(s, errors="coerce").dropna()


def load_asset(aid):
    f = DATA / "assets" / f"{aid}.json"
    if not f.exists():
        return None
    d = json.loads(f.read_text(encoding="utf-8"))
    b = d["bars"]
    df = pd.DataFrame({k: b[k] for k in ("o", "h", "l", "c")}, index=pd.to_datetime(b["t"]))
    return d, df


# ------------------------------------------------------------------ helpers
def asof(s, when):
    s = s[s.index <= when].dropna()
    return float(s.iloc[-1]) if len(s) else None


def back(last, months=0, days=0):
    return last - pd.DateOffset(months=months, days=days)


def changes(s):
    """% changes over 1 day, 1 week, 1 month, year to date, 1 year (calendar lookbacks)."""
    s = s.dropna()
    last_d, now = s.index[-1], float(s.iloc[-1])
    ch = lambda then: None if not then else now / then - 1
    return {
        "1d": ch(float(s.iloc[-2])) if len(s) > 1 else None,
        "1w": ch(asof(s, back(last_d, days=7))), "1m": ch(asof(s, back(last_d, 1))),
        "ytd": ch(asof(s, pd.Timestamp(last_d.year - 1, 12, 31))), "1y": ch(asof(s, back(last_d, 12))),
    }


def pair_series(usd, base, quote):
    return (usd[base] / usd[quote]).dropna()


def strength(usd, codes, when_fn):
    """Each currency's log change against the average of all the others (in %)."""
    last_d = usd.index[-1]
    then = usd[usd.index <= when_fn(last_d)].iloc[-1]
    ret = np.log(usd.iloc[-1][codes] / then[codes])
    return {c: rnd(100 * (ret[c] - ret.drop(c).mean()), 3) for c in codes if not math.isnan(ret[c])}


# ------------------------------------------------------------------ sections
def build():
    usd = load_ecb()
    broad = load_broad()
    last_d = usd.index[-1]
    if (pd.Timestamp(date.today()) - last_d).days > 10:
        raise ValueError(f"ECB data is stale ({last_d.date()})")
    if len(usd) < 5000:
        raise ValueError(f"only {len(usd)} ECB rows")

    # rate table (ECB) + market technicals (TradingView) per pair
    pairs, closes = [], {}
    for aid, name, _sym, _ex, base, quote in C.FX_PAIRS:
        s = pair_series(usd, base, quote)
        ch = changes(s)
        usd_up = 1 if base == "USD" else -1        # does a rise in this quote mean a stronger dollar?
        lo_hist = s[s.index >= s.index[-1] - pd.DateOffset(years=30)]
        row = {
            "id": aid, "name": name, "base": base, "quote": quote, "usdUp": usd_up,
            "rate": rnd(s.iloc[-1], 5), "date": s.index[-1].strftime("%Y-%m-%d"),
            "chg": {k: rnd(v, 5) for k, v in ch.items()},
            "dollar1y": rnd(None if ch["1y"] is None else (ch["1y"] if usd_up > 0 else 1 / (1 + ch["1y"]) - 1), 5),
            "spark": [rnd(v, 5) for v in s.iloc[-63:]],
            # long history: share of ECB days since the series began with a lower rate than today
            "pctLong": rnd(100 * float((lo_hist.iloc[:-1] < s.iloc[-1]).mean()), 1),
            "since": lo_hist.index[0].strftime("%Y-%m-%d"),
            "longLo": rnd(lo_hist.min(), 5), "longHi": rnd(lo_hist.max(), 5),
        }
        a = load_asset(aid)
        if a:
            meta, df = a
            c = df["c"].astype(float)
            closes[aid] = c
            e50, e200, rs = ema(c, C.EMA_FAST), ema(c, C.EMA_SLOW), rsi(c, C.RSI_LEN)
            dist = c / e200 - 1
            dz = dist.iloc[200:]
            lr = np.log(c).diff()
            vol = lr.rolling(20).std() * math.sqrt(252) * 100
            vh = vol.dropna()
            hi52, lo52 = float(df["h"].iloc[-252:].max()), float(df["l"].iloc[-252:].min())
            row["tech"] = {
                "last": rnd(c.iloc[-1], 5), "date": c.index[-1].strftime("%Y-%m-%d"), "source": meta.get("source"),
                "trend": meta.get("trend"), "ema50": rnd(e50.iloc[-1], 5), "ema200": rnd(e200.iloc[-1], 5),
                "rsi": rnd(rs.iloc[-1], 1),
                "dist200": rnd(100 * dist.iloc[-1], 2),
                "z200": rnd(dist.iloc[-1] / dz.std(), 2) if len(dz) > 100 and dz.std() > 0 else None,
                "hi52": rnd(hi52, 5), "lo52": rnd(lo52, 5),
                "pos52": rnd(100 * (c.iloc[-1] - lo52) / (hi52 - lo52), 1) if hi52 > lo52 else None,
                "vol20": rnd(vol.iloc[-1], 2), "volPct": rnd(100 * float((vh.iloc[:-1] < vh.iloc[-1]).mean()), 1),
                "volAvg": rnd(vh.iloc[-252:].mean(), 2), "volYears": rnd(len(vh) / 252, 1),
            }
        pairs.append(row)

    # (1) currency strength vs the average of all the others
    windows = {k: (lambda d, m=m, dd=dd: back(d, m, dd)) for k, (m, dd) in WINDOWS.items()}
    windows["ytd"] = lambda d: pd.Timestamp(d.year - 1, 12, 31)
    str_out = {k: strength(usd, CODES, fn) for k, fn in windows.items()}

    # (5) RRG: each currency (in USD) against an equal-weight basket of all of them (geometric mean)
    since = usd[usd.index >= last_d - pd.DateOffset(years=3)][CODES].ffill()
    basket = np.exp(np.log(since).mean(axis=1))
    rrg_out = {}
    for c in CODES:
        pts = rrg(since[c], basket, C.RRG_PERIOD, C.RRG_TAIL)
        if pts:
            rrg_out[c] = {"pts": pts, "quadrant": quadrant_of(pts[-1]["x"], pts[-1]["y"])}

    # (6) Asia and the baht
    thb = []
    for c, unit in THB_UNIT.items():
        s = (unit * usd[c] / usd["THB"]).dropna()      # baht per `unit` of c
        ch = changes(s)
        thb.append({"ccy": c, "unit": unit, "rate": rnd(s.iloc[-1], 4),
                    # positive = the baht got stronger against c (fewer baht per unit)
                    "thb": {k: rnd(None if v is None else 1 / (1 + v) - 1, 5) for k, v in ch.items()}})
    asia_ch = {c: changes(usd[c].dropna()) for c in ASIA}   # value in USD: + = stronger vs the dollar
    asia_vs_usd = {k: {c: rnd(asia_ch[c][k], 5) for c in ASIA} for k in ("1m", "ytd", "1y")}
    win = usd[usd.index >= last_d - pd.DateOffset(years=3)].ffill()
    peers = [c for c in ASIA if c != "THB"]
    vs_basket = win["THB"] / np.exp(np.log(win[peers]).mean(axis=1))
    asia_idx = {
        "dates": [d.strftime("%Y-%m-%d") for d in win.index],
        "vsAsia": [rnd(100 * v / vs_basket.iloc[0], 3) for v in vs_basket],
        "vsUsd": [rnd(100 * v / win["THB"].iloc[0], 3) for v in win["THB"]],
    }
    thb_strength = {k: str_out[k].get("THB") for k in str_out}
    asia_basket = {}
    for k, fn in windows.items():
        sub = usd[usd.index <= fn(last_d)].iloc[-1]
        r_ = np.log(usd.iloc[-1][ASIA] / sub[ASIA])
        asia_basket[k] = rnd(100 * (r_["THB"] - r_.drop("THB").mean()), 3)

    # (7) correlations of daily changes (market closes), 60 and 250 days
    cols = {}
    for aid, _lab, how in CORR_COLS:
        a = load_asset(aid)
        if a:
            c = a[1]["c"].astype(float)
            cols[aid] = (np.log(c).diff() if how == "log" else c.diff())
    corr = []
    for aid, *_ in C.FX_PAIRS:
        if aid not in closes:
            continue
        x = np.log(closes[aid]).diff()
        row = {"id": aid, "c60": {}, "c250": {}}
        for cid, ser in cols.items():
            j = pd.concat([x, ser], axis=1, join="inner").dropna()
            for n, key in ((60, "c60"), (250, "c250")):
                t = j.iloc[-n:]
                row[key][cid] = rnd(t.iloc[:, 0].corr(t.iloc[:, 1]), 3) if len(t) >= n * 0.8 else None
        corr.append(row)

    b5 = broad[broad.index >= broad.index[-1] - pd.DateOffset(years=5)]
    bch = changes(broad)
    return {
        "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "asOf": last_d.strftime("%Y-%m-%d"),
        "sources": [
            {"title": "ECB euro foreign exchange reference rates", "url": "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html"},
            {"title": "Fed H.10 nominal broad U.S. dollar index (FRED: DTWEXBGS)", "url": "https://fred.stlouisfed.org/series/DTWEXBGS"},
            {"title": "TradingView (ผ่าน tvdatafeed) สำหรับเทรนด์ ความผันผวน และ correlation", "url": "https://www.tradingview.com/"},
        ],
        "ccy": [{"code": c, "th": th, "group": g} for c, th, g in CCY],
        "broad": {"date": broad.index[-1].strftime("%Y-%m-%d"), "last": rnd(broad.iloc[-1], 3),
                  "chg": {k: rnd(v, 5) for k, v in bch.items()},
                  "pct2y": rnd(100 * float((broad.iloc[-505:-1] < broad.iloc[-1]).mean()), 1),
                  "dates": [d.strftime("%Y-%m-%d") for d in b5.index], "values": [rnd(v, 3) for v in b5]},
        "pairs": pairs,
        "strength": str_out,
        "rrg": rrg_out,
        "asia": {"thb": thb, "vsUsd": asia_vs_usd, "idx": asia_idx, "thbVsAsia": asia_basket,
                 "thbVsAll": thb_strength, "peers": peers},
        "corr": {"cols": [{"id": a, "label": l} for a, l, _ in CORR_COLS if a in cols], "rows": corr},
    }


def main():
    try:
        out = build()
    except Exception as e:   # keep the previous file
        print(f"fx: FAILED ({type(e).__name__}: {e}); keeping the previous file", file=sys.stderr)
        return 1
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"fx.json: ECB {out['asOf']}, broad dollar {out['broad']['date']}, {len(out['pairs'])} pairs, "
          f"{sum('tech' in p for p in out['pairs'])} with market data, {len(out['corr']['rows'])} correlation rows")
    return 0


if __name__ == "__main__":
    sys.exit(main())
