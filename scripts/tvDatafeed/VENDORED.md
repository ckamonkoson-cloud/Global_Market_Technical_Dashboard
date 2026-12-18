# Vendored: tvdatafeed 2.1.0

Unmodified copy of `tvDatafeed` from rongardF/tvdatafeed at commit
`e6f6aaa7de439ac6e454d9b26d2760ded8dc4923` (MIT License, Copyright (c) 2021 Anoop Jangra / StreamAlpha, see `LICENSE`).

Why it is in the repo: the upstream GitHub repository was removed (December 2026), so
`pip install git+https://github.com/rongardF/tvdatafeed.git@...` started failing in GitHub Actions.
The scripts run as `python scripts/<name>.py`, so `scripts/` is on the import path and
`from tvDatafeed import TvDatafeed, Interval` loads this copy. Dependencies (pandas, requests,
websocket-client, python-dateutil via pandas) are in `requirements.txt`.
