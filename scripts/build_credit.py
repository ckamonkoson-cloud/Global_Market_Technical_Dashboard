"""Fetch US corporate credit data from FRED and write site/data/credit.json for the Credit page.

- ICE BofA US corporate option-adjusted spreads (OAS) and effective yields, daily. FRED carries
  only the last 3 years of these (ICE's licence) and posts each day about one business day late.
- Fed Senior Loan Officer Opinion Survey (SLOOS), quarterly, dated by the quarter's first day.

Uses FRED's public CSV download (no API key), with the plain default client headers: FRED is an
official open-data service (browser-like headers make it stall). One request for the daily series, one for SLOOS.
If a download fails or looks wrong, the previous file is kept and the script exits non-zero
(the workflow step is allowed to fail, so market data still updates).
"""
import csv
import io
import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import requests

OUT = Path(__file__).resolve().parent.parent / "site" / "data" / "credit.json"
CSV_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id="

# id -> (key used by the page, label). OAS and yields are in percent on FRED.
DAILY = {
    # option-adjusted spread by rating
    "BAMLC0A0CM": "oas.ig", "BAMLC0A1CAAA": "oas.aaa", "BAMLC0A2CAA": "oas.aa", "BAMLC0A3CA": "oas.a",
    "BAMLC0A4CBBB": "oas.bbb", "BAMLH0A0HYM2": "oas.hy", "BAMLH0A1HYBB": "oas.bb", "BAMLH0A2HYB": "oas.b",
    "BAMLH0A3HYC": "oas.ccc",
    # investment-grade OAS by maturity
    "BAMLC1A0C13Y": "mat.1-3", "BAMLC2A0C35Y": "mat.3-5", "BAMLC3A0C57Y": "mat.5-7",
    "BAMLC4A0C710Y": "mat.7-10", "BAMLC7A0C1015Y": "mat.10-15", "BAMLC8A0C15PY": "mat.15+",
    # effective yield
    "BAMLC0A0CMEY": "yld.ig", "BAMLC0A4CBBBEY": "yld.bbb", "BAMLH0A0HYM2EY": "yld.hy", "BAMLH0A3HYCEY": "yld.ccc",
}
QUARTERLY = {
    "DRTSCILM": "sloos.tight_large",   # net % of banks tightening C&I standards, large and middle-market firms
    "DRTSCIS": "sloos.tight_small",    # ... small firms
    "DRSDCILM": "sloos.demand_large",  # net % reporting stronger C&I loan demand, large and middle-market firms
}
MAX_PER_REQUEST = 12     # FRED's limit on series in one CSV download
MIN_DAILY_ROWS = 500      # about 2 years of business days
MAX_STALE_DAYS = 10       # the latest daily value must be this recent


def fetch_csv(ids):
    """One FRED CSV download -> {date: [value or None, ...]} in the order of ids."""
    r = requests.get(CSV_URL + ",".join(ids), timeout=120)
    r.raise_for_status()
    rows = list(csv.reader(io.StringIO(r.text)))
    head = [h.strip() for h in rows[0]]
    if head[1:] != list(ids):
        raise ValueError(f"unexpected CSV header: {head[:4]}…")
    return {row[0]: [float(v) if v not in ("", ".") else None for v in row[1:]] for row in rows[1:]}


def fetch(ids):
    """Several FRED series -> (dates, {id: [value or None, ...]}). FRED returns at most
    MAX_PER_REQUEST series per download, so ask in chunks and join them on the date.
    Dates where every series is blank (holidays) are dropped."""
    by_date = {}
    for k in range(0, len(ids), MAX_PER_REQUEST):
        chunk = ids[k:k + MAX_PER_REQUEST]
        for d, vals in fetch_csv(chunk).items():
            by_date.setdefault(d, {}).update(zip(chunk, vals))
    dates = [d for d in sorted(by_date) if any(v is not None for v in by_date[d].values())]
    return dates, {i: [by_date[d].get(i) for d in dates] for i in ids}


def main():
    try:
        d_dates, d_cols = fetch(list(DAILY))
        q_dates, q_cols = fetch(list(QUARTERLY))
        if len(d_dates) < MIN_DAILY_ROWS:
            raise ValueError(f"only {len(d_dates)} daily rows")
        age = (date.today() - date.fromisoformat(d_dates[-1])).days
        if age > MAX_STALE_DAYS:
            raise ValueError(f"latest daily value is {age} days old ({d_dates[-1]})")
        for i, col in d_cols.items():
            if col[-1] is None and (len(col) < 2 or col[-2] is None):
                raise ValueError(f"{i} has no recent value")
    except Exception as e:   # keep the previous file
        print(f"credit: FAILED ({e}); keeping the previous file", file=sys.stderr)
        return 1

    out = {
        "source": "FRED, Federal Reserve Bank of St. Louis",
        "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "asOf": d_dates[-1],
        "sloosAsOf": q_dates[-1],
        "sources": [
            {"title": "ICE BofA US corporate indices (ICE Data Indices, LLC)", "url": "https://fred.stlouisfed.org/categories/32348"},
            {"title": "Senior Loan Officer Opinion Survey (Federal Reserve Board)", "url": "https://www.federalreserve.gov/data/sloos.htm"},
        ],
        "ids": {k: i for i, k in {**DAILY, **QUARTERLY}.items()},   # page key -> FRED id (links)
        "daily": {"dates": d_dates, "series": {DAILY[i]: c for i, c in d_cols.items()}},
        "quarterly": {"dates": q_dates, "series": {QUARTERLY[i]: c for i, c in q_cols.items()}},
    }
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    print(f"credit.json: {len(d_dates)} daily rows to {d_dates[-1]}, {len(q_dates)} quarters to {q_dates[-1]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
