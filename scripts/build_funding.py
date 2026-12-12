"""Build site/data/funding.json for the Funding page (funding.html): US overnight money markets.

Sources (official open data, no API keys):
- NY Fed Markets API: reference rates SOFR, EFFR, OBFR, TGCR, BGCR with 1st-99th percentiles and
  volumes, and the SOFR averages (published about 8 a.m. New York for the previous business day)
- FRED: Fed administered rates (DFEDTARU/L, IORB with IOER before Jul 2021, DPCREDIT, RRPONTSYAWARD),
  facility use (RRPONTSYD reverse repo, RPONTSYD standing repo), H.4.1 balances (WRESBAL reserves,
  WTREGEN Treasury General Account, WALCL Fed total assets), commercial paper rates (RIFSPP...),
  and long SOFR/EFFR history.

If a download fails the previous funding.json is kept and the script exits non-zero
(the workflow step is allowed to fail, so market data still updates).
"""
import io
import json
import sys
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import requests

OUT = Path(__file__).resolve().parent.parent / "site" / "data" / "funding.json"
NYFED = "https://markets.newyorkfed.org/api/rates/all/search.json?startDate={}&endDate={}"
FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id="
MAX_PER_REQUEST = 12
REF = [("SOFR", "SOFR", "Secured overnight financing rate (repo ทุกประเภท)"),
       ("TGCR", "TGCR", "Tri-party general collateral rate"),
       ("BGCR", "BGCR", "Broad general collateral rate"),
       ("EFFR", "EFFR", "Effective federal funds rate (ธนาคารกู้ยืมกันเอง)"),
       ("OBFR", "OBFR", "Overnight bank funding rate (fed funds + Eurodollar)")]
CP = [("AA nonfinancial", "RIFSPPNAAD{}NB"), ("AA financial", "RIFSPPFAAD{}NB"), ("A2/P2 nonfinancial", "RIFSPPNA2P2D{}NB")]
CP_TENORS = ("07", "30", "90")


def fred(ids):
    """Several FRED series -> DataFrame (date index), joined on the date; FRED allows 12 per request."""
    frames = []
    for k in range(0, len(ids), MAX_PER_REQUEST):
        chunk = ids[k:k + MAX_PER_REQUEST]
        r = requests.get(FRED + ",".join(chunk), timeout=120)
        r.raise_for_status()
        if r.content[:2] == b"PK":   # series of different frequencies come back as a zip of one CSV per frequency
            with zipfile.ZipFile(io.BytesIO(r.content)) as z:
                parts = [pd.read_csv(z.open(n), index_col=0, parse_dates=True) for n in z.namelist() if n.lower().endswith(".csv")]
            df = pd.concat(parts, axis=1, sort=True)
        else:
            df = pd.read_csv(io.StringIO(r.text), index_col=0, parse_dates=True)
        df = df[[c for c in chunk if c in df.columns]]
        if list(df.columns) != chunk:
            raise ValueError(f"unexpected FRED columns {list(df.columns)[:3]}")
        frames.append(df.apply(pd.to_numeric, errors="coerce"))
    return pd.concat(frames, axis=1).sort_index()


def nyfed(days=400):
    end = date.today()
    r = requests.get(NYFED.format((end - timedelta(days=days)).isoformat(), end.isoformat()), timeout=120)
    r.raise_for_status()
    return r.json()["refRates"]


def rnd(v, nd=4):
    return None if v is None or pd.isna(v) else round(float(v), nd)


def asof(s, when):
    s = s.dropna()
    s = s[s.index <= when]
    return float(s.iloc[-1]) if len(s) else None


def series_out(s, start=None):
    s = s.dropna()
    if start is not None:
        s = s[s.index >= start]
    return {"dates": [d.strftime("%Y-%m-%d") for d in s.index], "values": [rnd(v) for v in s]}


def build():
    today = pd.Timestamp(date.today())
    # ---- NY Fed reference rates (last ~13 months)
    rows = nyfed()
    ref = {}
    for key, _, _ in REF:
        rr = sorted((x for x in rows if x["type"] == key and x.get("percentRate") is not None), key=lambda x: x["effectiveDate"])
        if len(rr) < 100:
            raise ValueError(f"NY Fed {key}: only {len(rr)} rows")
        s = pd.Series({pd.Timestamp(x["effectiveDate"]): x["percentRate"] for x in rr})
        last, d = rr[-1], s.index[-1]
        ch = lambda then: None if then is None else round(100 * (s.iloc[-1] - then))
        ref[key] = {
            "rate": last["percentRate"], "date": last["effectiveDate"],
            "p1": last.get("percentPercentile1"), "p25": last.get("percentPercentile25"),
            "p75": last.get("percentPercentile75"), "p99": last.get("percentPercentile99"),
            "volume": last.get("volumeInBillions"),
            "chg": {"1d": ch(float(s.iloc[-2])), "1w": ch(asof(s, d - pd.Timedelta(days=7))),
                    "1m": ch(asof(s, d - pd.DateOffset(months=1)))},
        }
    sofrai = sorted((x for x in rows if x["type"] == "SOFRAI"), key=lambda x: x["effectiveDate"])
    avg = sofrai[-1] if sofrai else {}

    # ---- FRED
    # daily and weekly series in separate requests: FRED answers a mixed-frequency request with a zip
    ids = ["SOFR", "EFFR", "DFEDTARU", "DFEDTARL", "IORB", "IOER", "DPCREDIT", "RRPONTSYAWARD", "RRPONTSYD", "RPONTSYD"]
    ids += [p.format(t) for _, p in CP for t in CP_TENORS]
    F = fred(ids)
    F = F[F.index >= "2018-01-01"]
    W = fred(["WRESBAL", "WTREGEN", "WALCL"])
    W = W[W.index >= "2018-01-01"]
    if F["SOFR"].dropna().index[-1] < today - pd.Timedelta(days=10):
        raise ValueError("FRED SOFR is stale")
    iorb = F["IORB"].combine_first(F["IOER"])   # interest on reserves: IOER until Jul 28, 2021, then IORB

    # administered rates ladder (latest value and its date)
    def last(col):
        s = F[col].dropna()
        return {"rate": rnd(s.iloc[-1]), "date": s.index[-1].strftime("%Y-%m-%d")} if len(s) else None
    floor = last("DFEDTARL")
    ladder = {"srf": {"rate": F["DFEDTARU"].dropna().iloc[-1], "date": F["DFEDTARU"].dropna().index[-1].strftime("%Y-%m-%d")},
              "dw": last("DPCREDIT"), "iorb": {"rate": rnd(iorb.dropna().iloc[-1]), "date": iorb.dropna().index[-1].strftime("%Y-%m-%d")},
              "rrp": last("RRPONTSYAWARD"), "top": last("DFEDTARU"), "floor": floor}

    # (1) stress gauge: SOFR minus interest on reserves, daily since 2018, with month/quarter-end flags
    j = pd.concat([F["SOFR"], iorb], axis=1, keys=["sofr", "iorb"]).dropna()
    spread = (100 * (j["sofr"] - j["iorb"])).round(1)
    ends = set()
    for _, grp in spread.groupby([spread.index.year, spread.index.month]):
        ends.add(grp.index[-1])        # last business day of each month with data
    idx = list(spread.index)
    stress = {"dates": [d.strftime("%Y-%m-%d") for d in idx], "bp": [float(v) for v in spread],
              "qEnd": [i for i, d in enumerate(idx) if d in ends and d.month in (3, 6, 9, 12)],
              "mEnd": [i for i, d in enumerate(idx) if d in ends and d.month not in (3, 6, 9, 12)]}
    recent = spread[spread.index >= spread.index[-1] - pd.DateOffset(years=1)]

    # rates history for the main chart (5 years): SOFR, EFFR, range top/bottom, IORB, RRP rate
    start5 = today - pd.DateOffset(years=5)
    xs = F["SOFR"].dropna().index
    xs = xs[xs >= start5]
    hist = {"dates": [d.strftime("%Y-%m-%d") for d in xs]}
    for k, v in (("sofr", F["SOFR"]), ("effr", F["EFFR"]), ("top", F["DFEDTARU"]), ("floor", F["DFEDTARL"]), ("iorb", iorb)):
        hist[k] = [rnd(x) for x in v.ffill().reindex(xs)] if k in ("top", "floor", "iorb") else [rnd(x) for x in v.reindex(xs)]

    # facilities (billions), 2 years
    start2 = today - pd.DateOffset(years=2)
    fx = F["RRPONTSYD"].dropna().index
    fx = fx[fx >= start2]
    fac = {"dates": [d.strftime("%Y-%m-%d") for d in fx], "rrp": [rnd(x, 3) for x in F["RRPONTSYD"].reindex(fx)],
           "srf": [rnd(x, 3) for x in F["RPONTSYD"].reindex(fx)]}

    # (2) balances (H.4.1, millions -> billions): reserves, TGA, Fed assets, and net liquidity
    wk = W.dropna()
    rrp_w = F["RRPONTSYD"].reindex(F.index.union(wk.index)).ffill().reindex(wk.index)   # RRP on each Wednesday
    net = wk["WALCL"] / 1000 - wk["WTREGEN"] / 1000 - rrp_w
    bal = {}
    w5 = wk.index[wk.index >= today - pd.DateOffset(years=5)]
    balDates = [d.strftime("%Y-%m-%d") for d in w5]
    for key, s in (("reserves", wk["WRESBAL"] / 1000), ("tga", wk["WTREGEN"] / 1000), ("assets", wk["WALCL"] / 1000), ("net", net)):
        s = s.dropna(); d = s.index[-1]
        bal[key] = {"last": rnd(s.iloc[-1], 1), "date": d.strftime("%Y-%m-%d"),
                    "chg1m": rnd(s.iloc[-1] - asof(s, d - pd.DateOffset(months=1)), 1),
                    "chg1y": rnd(s.iloc[-1] - asof(s, d - pd.DateOffset(years=1)), 1),
                    "v": [rnd(x, 1) for x in s.reindex(w5)]}
    rrp_last = F["RRPONTSYD"].dropna()
    srf_last = F["RPONTSYD"].dropna()

    # commercial paper: latest value per cell with its own date, and the change over a month
    cp = []
    for name, pat in CP:
        cells = {}
        for t in CP_TENORS:
            s = F[pat.format(t)].dropna()
            if not len(s):
                cells[t] = None; continue
            d = s.index[-1]
            then = asof(s, d - pd.DateOffset(months=1))
            cells[t] = {"rate": rnd(s.iloc[-1], 2), "date": d.strftime("%Y-%m-%d"),
                        "chg1m": None if then is None else round(100 * (s.iloc[-1] - then))}
        cp.append({"name": name, "cells": cells})

    return {
        "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "asOf": ref["SOFR"]["date"],
        "sources": [
            {"title": "NY Fed reference rates (SOFR, EFFR, OBFR, TGCR, BGCR)", "url": "https://www.newyorkfed.org/markets/reference-rates"},
            {"title": "FRED: Fed administered rates, facility use, H.4.1 balances, commercial paper", "url": "https://fred.stlouisfed.org/"},
            {"title": "Fed H.4.1", "url": "https://www.federalreserve.gov/releases/h41/"},
            {"title": "Fed commercial paper rates", "url": "https://www.federalreserve.gov/releases/cp/"},
        ],
        "ref": ref, "refInfo": [{"key": k, "name": n, "desc": d} for k, n, d in REF],
        "sofrAvg": {"date": avg.get("effectiveDate"), "d30": avg.get("average30day"), "d90": avg.get("average90day"),
                    "d180": avg.get("average180day"), "index": avg.get("index")},
        "ladder": ladder, "hist": hist,
        "stress": stress,
        "stressStats": {"last": float(spread.iloc[-1]), "date": spread.index[-1].strftime("%Y-%m-%d"),
                        "max1y": float(recent.max()), "max1yDate": recent.idxmax().strftime("%Y-%m-%d"),
                        "daysAbove1y": int((recent > 0).sum()), "days1y": int(len(recent))},
        "facilities": {**fac, "rrpLast": {"bn": rnd(rrp_last.iloc[-1], 3), "date": rrp_last.index[-1].strftime("%Y-%m-%d")},
                       "srfLast": {"bn": rnd(srf_last.iloc[-1], 3), "date": srf_last.index[-1].strftime("%Y-%m-%d")}},
        "balances": bal, "balDates": balDates,
        "cp": cp,
    }


def main():
    try:
        out = build()
    except Exception as e:   # keep the previous file
        print(f"funding: FAILED ({type(e).__name__}: {e}); keeping the previous file", file=sys.stderr)
        return 1
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"funding.json: SOFR {out['ref']['SOFR']['rate']} ({out['asOf']}), SOFR-IORB {out['stressStats']['last']} bp, "
          f"reserves {out['balances']['reserves']['last']}bn, net liquidity {out['balances']['net']['last']}bn")
    return 0


if __name__ == "__main__":
    sys.exit(main())
