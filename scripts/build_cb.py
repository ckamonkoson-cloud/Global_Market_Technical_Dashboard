"""Build site/data/cb.json for the Central banks page (cb.html).

Policy rates, daily since 2005:
- Fed: FRED DFEDTAR (target, to Dec 2008) + DFEDTARU (top of the target range)
- ECB: deposit facility rate from the ECB data API
- Bank of Canada: target for the overnight rate from the BoC Valet API
- every other bank: BIS central bank policy rates (WS_CBPOL). BIS collects them from each bank
  and lags by about a week, so each row shows its own "data as of" date.
  (The Bank of England's own database refuses scripted clients, so its rate also comes from BIS.)
Next Fed decision: the FOMC calendar page on federalreserve.gov.

No API keys. If a source fails, that bank keeps its previous values (from the old cb.json);
if every source fails the previous file is kept and the script exits non-zero.
"""
import csv
import html
import io
import json
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import pandas as pd
import requests

OUT = Path(__file__).resolve().parent.parent / "site" / "data" / "cb.json"
START = "2005-01-01"
MIN_CHANGE = 0.05   # a move smaller than this (in % points) is noise, not a decision

# id, name, Thai name, flag, region, source key, what the rate is
BANKS = [
    ("FED", "Federal Reserve", "ธนาคารกลางสหรัฐฯ", "us", "major", "fred", "Fed funds target (เพดานกรอบ)"),
    ("ECB", "European Central Bank", "ธนาคารกลางยุโรป", "eu", "major", "ecb", "Deposit facility rate"),
    ("BOE", "Bank of England", "ธนาคารกลางอังกฤษ", "gb", "major", "bis:GB", "Bank Rate"),
    ("BOJ", "Bank of Japan", "ธนาคารกลางญี่ปุ่น", "jp", "major", "bis:JP", "อัตราเป้าหมาย call rate"),
    ("BOC", "Bank of Canada", "ธนาคารกลางแคนาดา", "ca", "major", "boc", "Target overnight rate"),
    ("SNB", "Swiss National Bank", "ธนาคารกลางสวิส", "ch", "major", "bis:CH", "SNB policy rate"),
    ("RBA", "Reserve Bank of Australia", "ธนาคารกลางออสเตรเลีย", "au", "major", "bis:AU", "Cash rate target"),
    ("BOT", "Bank of Thailand", "ธนาคารแห่งประเทศไทย", "th", "asia", "bis:TH", "อัตราดอกเบี้ยนโยบาย"),
    ("PBOC", "People's Bank of China", "ธนาคารกลางจีน", "cn", "asia", "bis:CN", "อัตรานโยบายตามที่ BIS รวบรวม"),
    ("RBI", "Reserve Bank of India", "ธนาคารกลางอินเดีย", "in", "asia", "bis:IN", "Policy repo rate"),
    ("BOK", "Bank of Korea", "ธนาคารกลางเกาหลีใต้", "kr", "asia", "bis:KR", "Base rate"),
    ("BI", "Bank Indonesia", "ธนาคารกลางอินโดนีเซีย", "id", "asia", "bis:ID", "BI rate"),
    ("BNM", "Bank Negara Malaysia", "ธนาคารกลางมาเลเซีย", "my", "asia", "bis:MY", "Overnight policy rate"),
    ("BSP", "Bangko Sentral ng Pilipinas", "ธนาคารกลางฟิลิปปินส์", "ph", "asia", "bis:PH", "Policy rate"),
]
SOURCE_INFO = {
    "fred": ("Federal Reserve ผ่าน FRED (DFEDTARU)", "https://fred.stlouisfed.org/series/DFEDTARU"),
    "ecb": ("ECB Data Portal (FM.D.U2.EUR.4F.KR.DFR.LEV)", "https://data.ecb.europa.eu/data/datasets/FM/FM.D.U2.EUR.4F.KR.DFR.LEV"),
    "boc": ("Bank of Canada Valet (V39079)", "https://www.bankofcanada.ca/rates/interest-rates/canadian-interest-rates/"),
    "bis": ("BIS central bank policy rates", "https://data.bis.org/topics/CBPOL"),
}
FOMC_URL = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"


def get(url, **kw):
    r = requests.get(url, timeout=120, **kw)
    r.raise_for_status()
    return r.text


def series_from_csv(text, date_col, value_col):
    rows = list(csv.DictReader(io.StringIO(text)))
    s = pd.Series({r[date_col]: r[value_col] for r in rows})
    s.index = pd.to_datetime(s.index)
    return pd.to_numeric(s, errors="coerce").dropna().sort_index()


def fetch_fred():
    t = get("https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTAR,DFEDTARU")
    df = pd.read_csv(io.StringIO(t), index_col=0, parse_dates=True).apply(pd.to_numeric, errors="coerce")
    s = df["DFEDTARU"].combine_first(df["DFEDTAR"])   # single target until Dec 2008, then the range top
    return s.dropna()


def fetch_ecb():
    t = get("https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV"
            f"?startPeriod={START}&format=csvdata")
    return series_from_csv(t, "TIME_PERIOD", "OBS_VALUE")


def fetch_boc():
    d = json.loads(get(f"https://www.bankofcanada.ca/valet/observations/V39079/json?start_date={START}"))
    s = pd.Series({o["d"]: o["V39079"]["v"] for o in d["observations"]})
    s.index = pd.to_datetime(s.index)
    return pd.to_numeric(s, errors="coerce").dropna().sort_index()


def fetch_bis(areas):
    t = get("https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D." + "+".join(areas)
            + f"?startPeriod={START}&format=csv&detail=dataonly")
    rows = list(csv.DictReader(io.StringIO(t)))
    out = {}
    for a in areas:
        s = pd.Series({r["TIME_PERIOD"]: r["OBS_VALUE"] for r in rows if r["REF_AREA"] == a})
        if len(s):
            s.index = pd.to_datetime(s.index)
            out[a] = pd.to_numeric(s, errors="coerce").dropna().sort_index()
    return out


def fomc_decisions():
    """Decision days (the last day of each FOMC meeting) from the Fed's calendar page."""
    page = get(FOMC_URL)
    heads = [(int(m.group(1)), m.start()) for m in re.finditer(r"<h4><a id=\"\d+\">(\d{4}) FOMC Meetings</a></h4>", page)]
    heads.sort(key=lambda x: x[1])
    months = {m: i + 1 for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July",
                                               "August", "September", "October", "November", "December"])}
    out = []
    for k, (yr, pos) in enumerate(heads):
        end = heads[k + 1][1] if k + 1 < len(heads) else len(page)
        for mon, days in re.findall(r"fomc-meeting__month[^>]*><strong>([^<]+)</strong>.*?fomc-meeting__date[^>]*>([^<]+)<",
                                    page[pos:end], re.S):
            mon, days = html.unescape(mon).strip(), html.unescape(days).strip()
            if "cancel" in days.lower() or "notation" in days.lower():
                continue
            last_mon = mon.split("/")[-1].strip()
            nums = re.findall(r"\d+", days)
            if last_mon in months and nums:
                try:
                    out.append(date(yr, months[last_mon], int(nums[-1])))
                except ValueError:
                    pass
    return sorted(set(out))


# ------------------------------------------------------------------ derived figures
def changes(s):
    """Rate decisions: [(date, from, to)] where the level moved by at least MIN_CHANGE."""
    out, prev = [], None
    for d, v in s.items():
        if prev is not None and abs(v - prev) >= MIN_CHANGE - 1e-9:
            out.append((d, prev, v))
        prev = v
    return out


def main():
    prev = {}
    if OUT.exists():
        try:
            prev = {b["id"]: b for b in json.loads(OUT.read_text(encoding="utf-8"))["banks"]}
        except Exception:
            prev = {}

    series, errors = {}, []
    for key, fn in (("fred", fetch_fred), ("ecb", fetch_ecb), ("boc", fetch_boc)):
        try:
            series[key] = fn()
        except Exception as e:
            errors.append(f"{key}: {e}")
    try:
        bis = fetch_bis([b[5].split(":")[1] for b in BANKS if b[5].startswith("bis:")])
        for a, s in bis.items():
            series["bis:" + a] = s
    except Exception as e:
        errors.append(f"bis: {e}")
    try:
        decisions = fomc_decisions()
    except Exception as e:
        errors.append(f"fomc: {e}")
        decisions = []
    if not series:
        print("cb: FAILED, no source answered; keeping the previous file", file=sys.stderr)
        return 1

    today = pd.Timestamp(date.today())
    year_ago = today - pd.DateOffset(years=1)
    weekly_idx = pd.date_range(START, today, freq="W-FRI")
    banks, all_changes = [], []
    fed_rate = None
    for bid, name, th, flag, region, src, what in BANKS:
        s = series.get(src)
        if s is None or not len(s):
            if bid in prev:
                banks.append({**prev[bid], "stale": True})
            continue
        ch = changes(s)
        last = ch[-1] if ch else None
        recent = [c for c in ch if c[0] > year_ago]
        net = sum(c[2] - c[1] for c in recent)
        # direction of the latest decision in the past year (BoE cut then hiked: "hike"); none = hold
        stance = "hold" if not recent else "hike" if recent[-1][2] > recent[-1][1] else "cut"
        wk = s.reindex(s.index.union(weekly_idx)).ffill().reindex(weekly_idx)
        sk = src.split(":")[0]
        b = {
            "id": bid, "name": name, "th": th, "flag": flag, "region": region, "what": what,
            "source": SOURCE_INFO[sk][0], "url": SOURCE_INFO[sk][1],
            "rate": round(float(s.iloc[-1]), 3), "date": s.index[-1].strftime("%Y-%m-%d"),
            "last": {"date": last[0].strftime("%Y-%m-%d"), "from": round(last[1], 3), "to": round(last[2], 3)} if last else None,
            "y1": {"net": round(net, 3), "count": len(recent)}, "stance": stance,
            "weekly": [None if pd.isna(v) else round(float(v), 3) for v in wk],
        }
        if bid == "FED":
            fed_rate = b["rate"]
        banks.append(b)
        all_changes += [{"date": d.strftime("%Y-%m-%d"), "bank": bid, "from": round(f, 3), "to": round(t, 3)} for d, f, t in recent]

    if fed_rate is not None:
        for b in banks:
            b["vsFed"] = round(b["rate"] - fed_rate, 3)
    nxt = next((d for d in decisions if d >= date.today()), None)
    out = {
        "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "weeklyDates": [d.strftime("%Y-%m-%d") for d in weekly_idx],
        "banks": banks,
        "changes": sorted(all_changes, key=lambda c: (c["date"], c["bank"]), reverse=True),
        "fedNext": nxt.isoformat() if nxt else None,
        "fomcUrl": FOMC_URL,
        "errors": errors,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"cb.json: {len(banks)} banks, {len(all_changes)} changes in the past year, next FOMC {out['fedNext']}"
          + (f"; errors: {errors}" if errors else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
