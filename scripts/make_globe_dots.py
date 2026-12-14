"""One-off generator for the landing-page globe: a grid of dots over land.

Not part of the daily update. Run it again only to change the dot spacing:

    python scripts/make_globe_dots.py

Land shapes: Natural Earth 1:110m land (public domain, https://www.naturalearthdata.com/).
Output: site/data/globe-dots.json = {"step": deg, "d": [lon0, lat0, lon1, lat1, ...]} in tenths of a degree.
"""
import json
import math
import urllib.request
from pathlib import Path

SRC = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson"
OUT = Path(__file__).resolve().parent.parent / "site" / "data" / "globe-dots.json"
STEP = 1.9          # degrees between dots along a meridian; along a parallel the step widens by 1/cos(lat)


def rings(geojson):
    for f in geojson["features"]:
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        for poly in polys:
            for ring in poly:                     # outer ring and holes: even-odd rule handles both
                yield ring


def inside(lon, lat, rs):
    c = False
    for ring in rs:
        n = len(ring)
        for i in range(n):
            x1, y1 = ring[i][0], ring[i][1]
            x2, y2 = ring[(i + 1) % n][0], ring[(i + 1) % n][1]
            if (y1 > lat) != (y2 > lat):
                x = x1 + (lat - y1) * (x2 - x1) / (y2 - y1)
                if x > lon:
                    c = not c
    return c


def main():
    req = urllib.request.Request(SRC, headers={"User-Agent": "globe-dots-generator"})
    with urllib.request.urlopen(req, timeout=60) as r:
        land = json.load(r)
    rs = list(rings(land))
    # bounding boxes so most rings are skipped quickly
    boxed = []
    for ring in rs:
        xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
        boxed.append((min(xs), max(xs), min(ys), max(ys), ring))
    out = []
    lat = -56.0                                   # nothing of interest further south than Tierra del Fuego
    while lat <= 78:
        dlon = STEP / max(0.2, math.cos(math.radians(lat)))
        lon = -180 + (dlon / 2 if round(lat / STEP) % 2 else 0)   # stagger rows for an even look
        while lon < 180:
            cand = [r for (x0, x1, y0, y1, r) in boxed if x0 <= lon <= x1 and y0 <= lat <= y1]
            if cand and inside(lon, lat, cand):
                out += [round(lon * 10), round(lat * 10)]
            lon += dlon
        lat += STEP
    OUT.write_text(json.dumps({"step": STEP, "src": "Natural Earth 1:110m land (public domain)", "d": out}, separators=(",", ":")), encoding="utf-8")
    print(f"{len(out) // 2} dots, {OUT.stat().st_size / 1024:.1f} KB -> {OUT}")


if __name__ == "__main__":
    main()
