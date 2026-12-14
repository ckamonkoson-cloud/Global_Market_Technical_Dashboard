"""One-off generator for the landing-page globe: simplified land outlines.

Not part of the daily update. Run it again only to change the level of detail:

    python scripts/make_globe_land.py

Land shapes: Natural Earth 1:50m land (public domain, https://www.naturalearthdata.com/).
Output: site/data/globe-land.json = {"q": 100, "r": [[x0, y0, dx1, dy1, ...], ...]}: one entry per ring,
lon/lat in hundredths of a degree, first point absolute then deltas. Ring winding is left as in the source;
the page fixes it for d3 (an exterior ring must enclose less than half the sphere).
"""
import json
import math
import urllib.request
from pathlib import Path

SRC = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson"
OUT = Path(__file__).resolve().parent.parent / "site" / "data" / "globe-land.json"
TOL = 0.06          # Douglas-Peucker tolerance in degrees
MIN_AREA = 0.15     # drop rings smaller than this (square degrees, planar), i.e. the tiniest islets
Q = 100             # store hundredths of a degree


def dp(pts, tol):
    """Douglas-Peucker on an open polyline (iterative)."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]; bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy)
        best, idx = 0.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            d = abs(dy * (px - ax) - dx * (py - ay)) / L if L else math.hypot(px - ax, py - ay)
            if d > best:
                best, idx = d, i
        if best > tol:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]


def area(r):
    return abs(sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r)))) / 2


def main():
    req = urllib.request.Request(SRC, headers={"User-Agent": "globe-land-generator"})
    with urllib.request.urlopen(req, timeout=120) as r:
        land = json.load(r)
    rings_out, npts = [], 0
    for f in land["features"]:
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        for poly in polys:
            for ring in poly[:1]:                     # outer rings only: holes (big lakes) are not drawn
                ring = [(p[0], p[1]) for p in ring]
                if area(ring) < MIN_AREA:
                    continue
                s = dp(ring[:-1], TOL) if len(ring) > 4 else ring[:-1]
                if len(s) < 4:
                    continue
                q = [(round(x * Q), round(y * Q)) for x, y in s]
                flat = [q[0][0], q[0][1]]
                for (x0, y0), (x1, y1) in zip(q, q[1:]):
                    flat += [x1 - x0, y1 - y0]
                rings_out.append(flat)
                npts += len(q)
    OUT.write_text(json.dumps({"q": Q, "src": "Natural Earth 1:50m land (public domain)", "r": rings_out}, separators=(",", ":")), encoding="utf-8")
    print(f"{len(rings_out)} rings, {npts} points, {OUT.stat().st_size / 1024:.1f} KB -> {OUT}")


if __name__ == "__main__":
    main()
