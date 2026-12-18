# Global Market Technical Dashboard

Static dashboard (GitHub Pages) of 22 global indices / assets (plus a Risk-On/Risk-Off gauge), updated by GitHub Actions.

- `scripts/config.py` — asset list, TradingView symbols, parameters
- `scripts/tvDatafeed/` — vendored copy of tvdatafeed 2.1.0 (MIT; the upstream GitHub repo was removed), see `VENDORED.md`
- `scripts/build_data.py` — fetches 1000 daily bars per asset via tvdatafeed, computes EMA50/200, RSI(14),
  trend, strategy, performance, monthly rotation and RRG (vs ACWI ETF), writes `site/data/`
- `scripts/build_commodity.py` — commodity page data (TradingView front/2nd futures and back-adjusted series, CFTC COT, FRED); run after `build_data.py`
- `site/` — the website: `index.html` landing page; topic pages `technical.html` (market dashboard, with `chart.html?s=<ID>` technical chart and `pack.html` all-charts PDF pack; Lightweight Charts 5.2.1), `valuation.html` + `sectors.html`, `credit.html`, `fx.html`, `commodity.html`, `cb.html`, `funding.html`. `assets/common.js` adds the site bar that links the topics.
  Support/resistance zones and RSI divergences (mentioned in text only) are computed in the browser (`assets/analysis.js`)
  for the selected range; chart drawing is shared by both chart pages (`assets/techchart.js`).
  After changing any file in `site/assets/` (not `vendor/`), bump the `?v=` query in the three HTML pages.
- `.github/workflows/update.yml` — runs 04:47 (backup 06:13) Mon–Sat and 18:13 (backup 19:07) Mon–Fri Bangkok time, or on demand (Actions → Update dashboard → Run workflow)

## Run locally

```
pip install -r requirements.txt
python scripts/build_data.py
cd site && python -m http.server 8000   # open http://localhost:8000
```

If a symbol cannot be fetched, the previous data file is kept. Data is for analysis only, not investment advice.

The landing-page globe uses `site/data/globe-land.json` (coastlines, from Natural Earth 1:50m land) and `site/data/globe-dots.json` (texture, from Natural Earth 1:110m land), generated once by `scripts/make_globe_land.py` and `scripts/make_globe_dots.py`. Natural Earth is public domain. Neither file is part of the daily update.
