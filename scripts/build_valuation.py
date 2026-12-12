"""Fetch P/E valuations from worldperatio.com and write the valuation pages' JSON files:
major stock indexes + countries -> site/data/valuation.json, S&P 500 sectors -> site/data/valuation_sectors.json.

The source page embeds its table in the HTML. Each index is represented by an ETF (e.g. SPY for
the S&P 500); the site computes the P/E, its 5/10/20-year averages and the deviation in standard
deviations (sigma). This script only reads that table. If the page cannot be fetched or parsed,
the previous file is kept and the script exits non-zero (the workflow step is allowed
to fail, so market data still updates).
"""
import html
import json
import os
import random
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

DATA = Path(__file__).resolve().parent.parent / "site" / "data"
# set name -> (output file, [(source page, group, page title on the source site), ...])
# Rows from later pages whose ETF code is already in an earlier page are merged (group added).
SOURCES = {
    "indexes": ("valuation.json", [
        ("https://worldperatio.com/major-stock-index-pe-ratios/", "major", "Major Stock Index P/E Ratios"),
        ("https://worldperatio.com/", "country", "Global P/E Ratios by Country"),
    ]),
    "sectors": ("valuation_sectors.json", [
        ("https://worldperatio.com/sp-500-sectors/", "sector", "S&P 500 Sectors P/E Ratios"),
    ]),
}
PERIODS = ("5", "10", "20")
MIN_ROWS = {"major": 10, "country": 20, "sector": 8}
# Be a light, ordinary visitor: the source updates once a day, so skip a set fetched in the last
# MIN_AGE_HOURS (the workflow runs several times a day). When something is due: wait a random
# 0..START_JITTER s, open the home page first, then the other pages in random order with a random
# pause between pages. VALUATION_NO_JITTER=1 skips the waits (local testing).
MIN_AGE_HOURS = 12
START_JITTER = 600
PAUSE = (4, 15)
HOME = "https://worldperatio.com/"
# Ordinary browser headers (the site's robots.txt allows all). If the site ever blocks us,
# stop and ask; never work around a block.
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
                  "Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


def text(s):
    return html.unescape(re.sub(r"<[^>]+>", " ", s)).split()


def num(s):
    try:
        return float(s)
    except (TypeError, ValueError):   # "-" or missing = no value
        return None


def parse(page):
    t0 = page.find("<table")
    if t0 < 0:
        raise ValueError("table not found")
    body = page[page.find("<tbody", t0):page.find("</tbody>", t0)]
    rows = []
    for tr in re.findall(r"<tr.*?</tr>", body, re.S):
        tds = re.findall(r"<td([^>]*)>(.*?)</td>", tr, re.S)
        if len(tds) < 15:
            continue
        key = [re.search(r'sorttable_customkey="([^"]*)"', a) for a, _ in tds]
        key = [k.group(1) if k else None for k in key]
        flag = re.search(r'class="flag (\w+)"', tds[0][1])
        link = re.search(r'href="([^"]+)"', tds[2][1])
        rows.append({
            "code": " ".join(text(tds[1][1])),
            "name": " ".join(text(tds[2][1])),
            "flag": flag.group(1) if flag else None,
            "url": link.group(1) if link else None,
            "pe": num(key[3]),
            "label": {p: " ".join(text(tds[4 + i][1])) for i, p in enumerate(PERIODS)},
            "avg": {p: num(key[7 + i]) for i, p in enumerate(PERIODS)},
            # no average for a period (too little history) -> no deviation either
            "dev": {p: num(key[10 + i]) if num(key[7 + i]) is not None else None for i, p in enumerate(PERIODS)},
            "trend": num(key[13]),     # % above/below the ETF's 200-day SMA
            "ts": int(key[14]) if key[14] else None,
        })
    return rows


def fetch_rows(url, group):
    r = requests.get(url, timeout=30, headers=HEADERS)
    r.raise_for_status()
    ok = [x for x in parse(r.text) if x["code"] and x["pe"] is not None and x["dev"]["5"] is not None]
    if len(ok) < MIN_ROWS[group]:
        raise ValueError(f"{url}: only {len(ok)} usable rows parsed")
    return ok


def is_due(name):
    try:
        prev = json.loads((DATA / SOURCES[name][0]).read_text(encoding="utf-8"))
        age = datetime.now(timezone.utc) - datetime.fromisoformat(prev["fetchedAt"])
    except (OSError, ValueError, KeyError):
        return True
    if age.total_seconds() < MIN_AGE_HOURS * 3600:
        print(f"{SOURCES[name][0]}: fetched {age.total_seconds() / 3600:.1f} h ago, skipped")
        return False
    return True


def write_set(name, fetched):
    """Merge the pages of one set in their listed order (earlier pages keep their names)."""
    fname, pages = SOURCES[name]
    rows, by_code = [], {}
    for url, group, _ in pages:
        for x in fetched[url]:
            x = dict(x)
            if x["code"] in by_code:
                by_code[x["code"]]["groups"].append(group)
                continue
            x["groups"] = [group]
            by_code[x["code"]] = x
            rows.append(x)
    ts = max((x["ts"] for x in rows if x["ts"]), default=None)
    out = {
        "source": "worldperatio.com",
        "sources": [{"url": u, "group": g, "title": t} for u, g, t in pages],
        "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "asOf": datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec="seconds") if ts else None,
        "rows": [{k: v for k, v in x.items() if k != "ts"} for x in rows],
    }
    (DATA / fname).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{fname}: {len(rows)} rows, as of {out['asOf']}")


def main():
    jitter = not os.environ.get("VALUATION_NO_JITTER")
    due = [n for n in SOURCES if is_due(n)]
    if not due:
        return 0
    plan = [(url, group) for n in due for url, group, _ in SOURCES[n][1]]
    first = [p for p in plan if p[0] == HOME]          # a visitor arrives at the home page
    rest = [p for p in plan if p[0] != HOME]
    random.shuffle(rest)
    if jitter:
        wait = random.uniform(0, START_JITTER)
        print(f"waiting {wait:.0f} s before fetching")
        time.sleep(wait)
    fetched, errors = {}, {}
    for n, (url, group) in enumerate(first + rest):
        if n and jitter:
            time.sleep(random.uniform(*PAUSE))
        try:
            fetched[url] = fetch_rows(url, group)
        except Exception as e:
            errors[url] = e
            print(f"{url}: {e}", file=sys.stderr)
    failed = []
    for name in due:   # a set with any page missing keeps its previous file; the others still update
        if any(url in errors for url, _, _ in SOURCES[name][1]):
            failed.append(name)
            continue
        write_set(name, fetched)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
