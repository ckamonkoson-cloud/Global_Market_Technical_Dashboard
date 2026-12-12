"""Asset universe and parameters for the dashboard."""

N_BARS = 1000
RETRIES = 4

# kind: "equity" -> in Performance, Rotation, RRG; quadrant drives AVOID
#       "other"  -> in Performance and Rotation (unless perf=False); DOWNTREND drives AVOID
ASSETS = [
    # id,      name,                 group,            symbol,   exchange, kind,     perf,  color
    ("SPX",    "S&P 500",            "หุ้นสหรัฐฯ",      "SPX",    "SP",     "equity", True,  "#1f4e9c"),
    ("IXIC",   "Nasdaq Composite",   "หุ้นสหรัฐฯ",      "IXIC",   "NASDAQ", "equity", True,  "#3a7bd5"),
    ("NDX",    "Nasdaq 100",         "หุ้นสหรัฐฯ",      "NDX",    "NASDAQ", "equity", True,  "#5b4bc4"),
    ("RUT",    "Russell 2000",       "หุ้นสหรัฐฯ",      "RUT",    "TVC",    "equity", True,  "#0f3460"),
    ("SXXP",   "STOXX 600",          "หุ้นยุโรป",       "SXXP",   "TVC",    "equity", True,  "#8e44ad"),
    ("NI225",  "Nikkei 225",         "หุ้นญี่ปุ่น",      "NI225",  "TVC",    "equity", True,  "#00897b"),
    ("TOPIX",  "TOPIX",              "หุ้นญี่ปุ่น",      "TOPIX",  "TSE",    "equity", True,  "#26a69a"),
    ("CSI300", "CSI 300",            "หุ้นจีน",         "000300", "SSE",    "equity", True,  "#c0392b"),
    ("SSEC",   "SSE Composite",      "หุ้นจีน",         "000001", "SSE",    "equity", True,  "#e74c3c"),
    ("HSI",    "Hang Seng Index",    "หุ้นฮ่องกง",       "HSI",    "TVC",    "equity", True,  "#a93226"),
    ("HSTECH", "Hang Seng Tech",     "หุ้นฮ่องกง",       "HSTECH", "HSI",    "equity", True,  "#d35400"),
    ("HSCEI",  "HSCEI",              "หุ้นจีนในฮ่องกง",   "HSCEI",  "HSI",    "equity", True,  "#b9770e"),
    ("SENSEX", "Sensex",             "หุ้นอินเดีย",      "SENSEX", "BSE",    "equity", True,  "#f39c12"),
    ("KOSPI",  "KOSPI",              "หุ้นเกาหลีใต้",     "KOSPI",  "KRX",    "equity", True,  "#d63384"),
    ("SET",    "SET Index",          "หุ้นไทย",         "SET",    "SET",    "equity", True,  "#6a1b9a"),
    ("US10Y",  "US 10-Year Yield",   "พันธบัตรสหรัฐฯ",   "US10Y",  "TVC",    "other",  False, "#546e7a"),
    ("US02Y",  "US 2-Year Yield",    "พันธบัตรสหรัฐฯ",   "US02Y",  "TVC",    "other",  False, "#90a4ae"),
    ("XAUUSD", "Gold Spot",          "สินค้าโภคภัณฑ์",    "XAUUSD", "OANDA",  "other",  True,  "#b8860b"),
    ("BRENT",  "Brent Oil",          "พลังงาน",         "UKOIL",  "TVC",    "other",  True,  "#3e2723"),
    ("USDTHB", "USD/THB",            "อัตราแลกเปลี่ยน",   "USDTHB", "FX_IDC", "other",  True,  "#2e7d32"),
    ("DXY",    "US Dollar Index",    "อัตราแลกเปลี่ยน",   "DXY",    "TVC",    "other",  True,  "#00695c"),
    ("VIX",    "VIX",                "ความผันผวน",       "VIX",    "TVC",    "other",  False, "#c62828"),
]

# How the front end formats levels/changes: yields show "%" levels and bp changes.
YIELD_IDS = {"US10Y", "US02Y"}
# A trend/Strategy flag on a fear index would read backwards (a VIX "BREAKOUT" is not a buy).
NO_STRATEGY = {"VIX", "US10Y", "US02Y"}  # not price charts: a fear gauge and two yields

# When each asset's daily bar is final: exchange time zone and local close time
# (a few minutes after the official close, to cover closing auctions).
# A bar is "intraday" if it was fetched before this time on the bar's own date.
# 24-hour markets (yields, gold, FX, DXY) roll their daily bar at 17:00 New York.
SESSION_CLOSE = {
    "SPX": ("America/New_York", "16:05"), "IXIC": ("America/New_York", "16:05"),
    "NDX": ("America/New_York", "16:05"), "RUT": ("America/New_York", "16:05"),
    "SXXP": ("Europe/Berlin", "17:40"),
    "NI225": ("Asia/Tokyo", "15:35"), "TOPIX": ("Asia/Tokyo", "15:35"),
    "CSI300": ("Asia/Shanghai", "15:05"), "SSEC": ("Asia/Shanghai", "15:05"),
    "HSI": ("Asia/Hong_Kong", "16:15"), "HSTECH": ("Asia/Hong_Kong", "16:15"), "HSCEI": ("Asia/Hong_Kong", "16:15"),
    "SENSEX": ("Asia/Kolkata", "15:35"), "KOSPI": ("Asia/Seoul", "15:35"), "SET": ("Asia/Bangkok", "16:45"),
    "US10Y": ("America/New_York", "17:00"), "US02Y": ("America/New_York", "17:00"),
    "XAUUSD": ("America/New_York", "17:00"), "BRENT": ("Europe/London", "23:00"),
    "USDTHB": ("America/New_York", "17:00"), "DXY": ("America/New_York", "17:00"),
    "VIX": ("America/New_York", "16:20"),
}

# Currency pairs for the FX page (fx.html): market quotes from TradingView for the technical scan
# and the chart page; the FX page's tables use ECB reference rates (scripts/build_fx.py).
# Not shown on the main dashboard. USDTHB is already an asset above and is reused.
# id, name, symbol, exchange, base, quote
FX_PAIRS = [
    ("EURUSD", "EUR/USD", "EURUSD", "FX_IDC", "EUR", "USD"),
    ("USDJPY", "USD/JPY", "USDJPY", "FX_IDC", "USD", "JPY"),
    ("GBPUSD", "GBP/USD", "GBPUSD", "FX_IDC", "GBP", "USD"),
    ("USDCHF", "USD/CHF", "USDCHF", "FX_IDC", "USD", "CHF"),
    ("USDCAD", "USD/CAD", "USDCAD", "FX_IDC", "USD", "CAD"),
    ("AUDUSD", "AUD/USD", "AUDUSD", "FX_IDC", "AUD", "USD"),
    ("NZDUSD", "NZD/USD", "NZDUSD", "FX_IDC", "NZD", "USD"),
    ("USDSEK", "USD/SEK", "USDSEK", "FX_IDC", "USD", "SEK"),
    ("USDNOK", "USD/NOK", "USDNOK", "FX_IDC", "USD", "NOK"),
    ("USDCNY", "USD/CNY", "USDCNY", "FX_IDC", "USD", "CNY"),
    ("USDHKD", "USD/HKD", "USDHKD", "FX_IDC", "USD", "HKD"),
    ("USDKRW", "USD/KRW", "USDKRW", "FX_IDC", "USD", "KRW"),
    ("USDINR", "USD/INR", "USDINR", "FX_IDC", "USD", "INR"),
    ("USDSGD", "USD/SGD", "USDSGD", "FX_IDC", "USD", "SGD"),
    ("USDMYR", "USD/MYR", "USDMYR", "FX_IDC", "USD", "MYR"),
    ("USDIDR", "USD/IDR", "USDIDR", "FX_IDC", "USD", "IDR"),
    ("USDPHP", "USD/PHP", "USDPHP", "FX_IDC", "USD", "PHP"),
    ("USDTHB", "USD/THB", "USDTHB", "FX_IDC", "USD", "THB"),
    ("USDMXN", "USD/MXN", "USDMXN", "FX_IDC", "USD", "MXN"),
    ("USDBRL", "USD/BRL", "USDBRL", "FX_IDC", "USD", "BRL"),
]
FX_GROUP = "อัตราแลกเปลี่ยน"
for _p in FX_PAIRS:   # FX daily bars roll at 17:00 New York
    SESSION_CLOSE.setdefault(_p[0], ("America/New_York", "17:00"))

# Inputs used only by the Risk-On / Risk-Off gauge (not shown as rows).
# id, name, symbol, exchange
AUX = [
    ("HYG",    "iShares High Yield Corporate Bond ETF", "HYG",  "AMEX"),
    ("IEF",    "iShares 7-10 Year Treasury Bond ETF",   "IEF",  "NASDAQ"),
    ("COPPER", "Copper Futures (continuous)",           "HG1!", "COMEX"),
]
RISK_WINDOW = 252      # rolling percentile window (trading days)
RISK_ROC = 20          # rate-of-change lookback for ratio components (trading days)
RISK_HISTORY = 252     # days of gauge history written to summary.json

# Benchmark for RRG only (ETF tracking MSCI ACWI; the index itself is not on TradingView)
BENCHMARK = ("ACWI", "MSCI ACWI (ETF)", "ACWI", "NASDAQ")

EMA_FAST, EMA_SLOW, RSI_LEN, ATR_LEN = 50, 200, 14, 14
RRG_PERIOD, RRG_TAIL = 10, 8
ROTATION_MONTHS = 6
