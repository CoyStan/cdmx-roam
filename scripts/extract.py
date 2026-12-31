"""Stage 1. Cuts the core corridor out of the local city archives.

Optional import for new source archives. Normal bakes use the map/ layers.
"""
import json, os, re
from map_inputs import export_layers
from pathlib import Path
import numpy as np, shapely as s
try:
    import osmium
except ImportError:
    osmium = None  # Reusing the extract for a bake needs no PBF reader.
from shapely import from_wkb

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache"; CACHE.mkdir(exist_ok=True)
REG = json.loads((ROOT / "scripts/region.json").read_text())
SRC = Path(os.environ.get("CDMX_SOURCES", ROOT / ".sources"))
W, S, E, N = REG["bbox"]
LON0, LAT0 = REG["origin"]
KX, KZ = REG["metres_per_degree"]
RING = REG["skyline_ring_m"]
SOUTH = REG["south_corridor"]
JOIN = LAT0 - SOUTH["from_row"] * REG["chunk_m"] / KZ
SW, SE = (LON0 + SOUTH[k] * REG["chunk_m"] / KX for k in ("first_column", "end_column"))


def in_corridor(x, y, margin=0):
    return y > JOIN - margin / KZ or SW - margin / KX < x < SE + margin / KX


def local(geom):
    """Degrees to metres. x grows east, y (three.js z) grows south."""
    return s.transform(geom, lambda c: np.column_stack(((c[:, 0] - LON0) * KX, (LAT0 - c[:, 1]) * KZ)))


def buildings(name, margin, keep):
    first = re.compile(r'"coordinates":\[\[\[(-?[\d.]+),([\d.]+)')
    w, so, e, n = W - margin / KX, S - margin / KZ, E + margin / KX, N + margin / KZ
    out = []
    with (SRC / "raw/v3_buildings" / name).open() as f:
        for line in f:
            m = first.search(line)
            if not m: continue
            x, y = float(m[1]), float(m[2])
            if w < x < e and so < y < n and in_corridor(x, y, margin):
                d = json.loads(line); r = keep(d, x, y)
                if r: out.append(r)
    return out


class Osm(osmium.SimpleHandler if osmium else object):
    def __init__(self):
        if osmium is None: raise ImportError("Install osmium to refresh the OSM extract")
        super().__init__(); self.roads = []; self.areas = []; self.nodes = []
        self.wkb = osmium.geom.WKBFactory(); m = 0.004
        self.box = (W - m, S - m, E + m, N + m)
    def inside(self, x, y):
        a, b, c, d = self.box
        return a < x < c and b < y < d
    def node(self, n):
        t = n.tags
        if not len(t) or not n.location.valid() or not self.inside(n.location.lon, n.location.lat): return
        k = {k: t[k] for k in ("highway", "crossing", "natural", "amenity", "shop", "barrier", "name", "tourism") if k in t}
        if k: self.nodes.append((n.location.lon, n.location.lat, k))
    def way(self, w):
        if "highway" not in w.tags: return
        try:
            pts = [(n.ref, n.lon, n.lat) for n in w.nodes if n.location.valid()]
        except Exception: return
        if len(pts) < 2 or not any(self.inside(x, y) for _, x, y in pts): return
        self.roads.append((w.id, dict(w.tags), pts))
    def area(self, a):
        t = a.tags
        kind = next((f"{k}={t[k]}" for k in ("natural", "leisure", "landuse", "place", "area:highway", "amenity", "highway", "landcover", "sport", "parking", "garden:type", "surface") if k in t), None)
        if not kind: return
        try: g = from_wkb(bytes.fromhex(self.wkb.create_multipolygon(a)))
        except Exception: return
        b = g.bounds; q = self.box
        if b[2] < q[0] or b[0] > q[2] or b[3] < q[1] or b[1] > q[3]: return
        self.areas.append((kind, dict(t), g))


if __name__ == "__main__":
    o = Osm(); o.apply_file(str(SRC / "data_sim/raw/osm/cdmx_rim.osm.pbf"), locations=True)
    print("osm", len(o.roads), "ways", len(o.areas), "areas", len(o.nodes), "nodes", flush=True)
    core = buildings("detail.jsonl", 260, lambda d, x, y: (d["id"], d["properties"]["h"] / 10, d["properties"].get("era"), d["properties"].get("uso", 0), d["geometry"]))
    print("buildings", len(core), flush=True)
    def outside(d, x, y):
        if W < x < E and S < y < N and in_corridor(x, y): return None
        return (d["properties"]["h"] / 10, d["geometry"])
    ring = buildings("mid.jsonl", RING, outside)
    print("skyline ring", len(ring), flush=True)
    export_layers(CACHE / "new-map", o, core, ring)
