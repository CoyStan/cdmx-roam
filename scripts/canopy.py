"""Offline CHMv2 tree pass. No raster data goes into game assets.

For a read-only pilot, run:
    python3 scripts/canopy.py --dry-run
Standalone Canopy excludes the entire castle hill via both the legacy field
and the manifest. Adding exclusions cannot restore its slope trees.

For production, run from the repo root with the existing extract:
    python3 scripts/bake_city.py --out-dir=.cache/full_world
Once graph.bin and all neighbouring geometry exist, plant() uses BakedCanopy
to restore courtyard holes and replace the broad trunk masks with the registry
masks, including only the buffered castle summit on that hill. Buildings keep
the full exclusion. Marked chunks already include slope trees and must skip
the runtime synthetic pass.

A one-byte chm array identifies the pass even on treeless chunks.
pk/pp/pr/ps still cost 7 bytes per tree, with ps in hundredths (1..255).
The low rotation bit selects the jacaranda mesh in marked chunks only.

Source: Meta/WRI CHMv2 DINOv3 ML3, CC BY 4.0, imagery © 2016 Vantor.
Resampled, filtered and combined with local map geometry. Species are styling
choices, not satellite observations. Refresh landmark_manifest.json and
lots.json with landmark changes. By default, all baked masks and reserved lots
are excluded along with any available V2 manifest footprints.
"""
import argparse
from collections import Counter
from dataclasses import dataclass
from functools import lru_cache
import gzip
import json
import math
from pathlib import Path
import os
from map_inputs import LANDMARKS, MAP, read_layer, read_registry
import struct

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.features import shapes
from rasterio.windows import Window
from scipy import ndimage
from scipy.spatial import cKDTree
import shapely as sh
from shapely.affinity import rotate
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
SAT = Path(os.environ.get("CDMX_CANOPY", MAP / "canopy"))
REG = json.loads((ROOT / "scripts/region.json").read_text())
LON, LAT = REG["origin"]
KX, KZ = REG["metres_per_degree"]
W, S, E, N = REG["bbox"]
SIZE, Q = REG["chunk_m"], 50
COR = REG["south_corridor"]
JOIN, WEST, EAST = (COR[k] * SIZE for k in ("from_row", "first_column", "end_column"))
X0, X1, Z0, Z1 = (W-LON)*KX, (E-LON)*KX, (LAT-N)*KZ, (LAT-S)*KZ
GAP, CLEAR, SHIFT = 2.5, 0.5, 9.0
# A trunk can move 9 m, then compete with a nearby trunk. Split crowns
# need their whole neighbourhood even across the half-open tile boundary.
HALO, PAD = 32, 48
PILOT = [(-8, -3), (-8, -4), (-5, 20), (-4, 20)]
TO_MERCATOR = Transformer.from_crs(4326, 3857, always_xy=True)


def unpack(path):
    data = gzip.decompress(path.read_bytes())
    start = 4 + struct.unpack_from("<I", data)[0]
    header = json.loads(data[4:start])
    return header["meta"], {k: np.frombuffer(data, dtype, count, start + offset)
                            for k, (dtype, offset, count) in header["arrays"].items()}


def inside(x, z):
    return ((X0 <= x) & (x < X1) & (Z0 <= z) & (z < Z1)
            & ((z < JOIN) | ((WEST <= x) & (x < EAST))))


def quantize(xz):
    return np.rint(xz * Q) / Q


class HeightWindow:
    """Use the prototype crop's grid, including its fractional pixel spacing."""
    def __init__(self, key, sat, native=True):
        x, z = np.array(key) * SIZE
        with rasterio.open(sat / "bbox_chmv2.tif") as clip:
            if clip.crs.to_epsg() != 4326 or not np.allclose(clip.bounds, REG["bbox"], rtol=0, atol=1e-9):
                raise ValueError("Canopy crop and region.json disagree")
            dx, dz = clip.transform.a * KX, -clip.transform.e * KZ
            i, j = math.floor((x-X0-PAD)/dx), math.floor((z-Z0-PAD)/dz)
            w, h = math.ceil((SIZE+2*PAD)/dx)+1, math.ceil((SIZE+2*PAD)/dz)+1
            self.x = X0 + (i + np.arange(w) + 0.5) * dx
            self.z = Z0 + (j + np.arange(h) + 0.5) * dz
            self.crop = clip.read(1, window=Window(i, j, w, h), boundless=True, masked=True).filled(255)
        self.data = self.crop
        if native:
            # Invert region.ts in WGS84 first. Web Mercator metres aren't game metres.
            mx, _ = TO_MERCATOR.transform(LON + self.x/KX, np.full(w, LAT))
            _, my = TO_MERCATOR.transform(np.full(h, LON), LAT - self.z/KZ)
            self.data = np.full((h, w), 255, np.uint8)
            paths = sorted(sat.glob("0*.tif"))
            if not paths:
                raise FileNotFoundError("No native CHMv2 tiles. Use --crop for the WGS84 clip.")
            for path in paths:
                with rasterio.open(path) as tile:
                    if tile.crs.to_epsg() != 3857:
                        raise ValueError(f"Expected Web Mercator source: {path}")
                    tr = tile.transform
                    col = np.floor((mx-tr.c)/tr.a).astype(int)
                    row = np.floor((my-tr.f)/tr.e).astype(int)
                    a = (col >= 0) & (col < tile.width)
                    b = (row >= 0) & (row < tile.height)
                    if not a.any() or not b.any():
                        continue
                    c, r = col[a], row[b]
                    win = Window(c.min(), r.min(), np.ptp(c)+1, np.ptp(r)+1)
                    raw = tile.read(1, window=win, masked=True).filled(255)
                    self.data[np.ix_(b, a)] = raw[np.ix_(r-r.min(), c-c.min())]
            # The clip can also carry an explicit quality/no-data mask.
            self.data[self.crop == 255] = 255

    def sample(self, points):
        i = np.rint((points[:, 0]-self.x[0]) / (self.x[1]-self.x[0])).astype(int)
        j = np.rint((points[:, 1]-self.z[0]) / (self.z[1]-self.z[0])).astype(int)
        return self.data[j, i]

    def peaks(self, key):
        # Keep overhangs during extraction. Exclusions apply to trunks only.
        valid = (self.data >= 3) & (self.data < 255)
        heights = np.where(valid, self.data, 0)
        smooth = ndimage.gaussian_filter(heights, 1, output=np.float32)
        peak = valid & (smooth == ndimage.maximum_filter(smooth, 7))
        # Local tie break stays stable even for plateaus spanning chunk seams.
        order = np.arange(peak.size, dtype=np.int32).reshape(peak.shape)
        peak &= order == ndimage.minimum_filter(np.where(peak, order, peak.size), 7)
        support = ndimage.convolve(valid.astype(np.uint8), np.ones((5, 5), np.uint8))
        j, i = np.nonzero(peak & (support >= 4))
        xy = np.column_stack((self.x[i], self.z[j]))
        lo = np.array(key)*SIZE
        keep = ((xy >= lo-HALO) & (xy < lo+SIZE+HALO)).all(axis=1)
        return xy[keep], ndimage.maximum_filter(heights, 5)[j[keep], i[keep]]

    def nearby(self, points, crop=False):
        """Maximum within a true 3 m disk of pixel centres."""
        h = self.crop if crop else self.data
        i = np.searchsorted(self.x, points[:, 0])[:, None] + np.arange(-4, 4)
        j = np.searchsorted(self.z, points[:, 1])[:, None] + np.arange(-4, 4)
        d2 = (self.x[i]-points[:, 0, None])[:, None, :]**2 + (self.z[j]-points[:, 1, None])[:, :, None]**2
        samples = h[j[:, :, None], i[:, None, :]]
        return np.where((d2 <= 9) & (samples != 255), samples, 0).max(axis=(1, 2))


def landmarks(sat):
    masks = np.frombuffer(gzip.decompress((LANDMARKS / "masks.bin.gz").read_bytes()), np.uint8)
    for hero in json.loads((LANDMARKS / "catalogue.json").read_text()):
        f = hero["field"]
        m = masks[f["at"]:f["at"]+f["w"]*f["h"]].reshape(f["h"], f["w"])
        # V2 replay only. BakedCanopy replaces this index before placement.
        transform = rasterio.Affine.translation(f["x"], f["z"])
        for polygon, _ in shapes((m > 0).astype(np.uint8), mask=m > 0, transform=transform):
            yield shape(polygon)
    for landmark in json.loads(read_registry())["landmarks"]:
        yield shape(landmark["exclusion_footprint"])
    for lot in json.loads((LANDMARKS / "lots.json").read_text()):
        x, z, spec = lot["x"], lot["z"], lot["spec"]
        w, d, u, v = (spec["footprint"] + [0, 0])[:4]
        rect = sh.box(x+u-w/2, z+v-d/2, x+u+w/2, z+v+d/2)
        yield rotate(rect, -spec.get("heading", 0), origin=(x, z), use_radians=True)


def streets(world):
    meta, ar = unpack(world / "graph.bin")
    lengths = np.diff(ar["off"])
    axes = sh.linestrings(ar["pts"].reshape(-1, 2), indices=np.repeat(np.arange(len(lengths)), lengths))
    names = [meta["names"][i].casefold() for i in ar["name"]]
    special = np.array([1 if "paseo de la reforma" in n else 2 if "msterdam" in n else 0 for n in names])
    keep = ar["cls"] <= 5
    return sh.STRtree(axes[keep]), ar["hw"][keep]/20, special[keep]


def bollard_rows(axes, width):
    # furniture-place.ts samples Centro bollards every 2.7 m at half + .42
    # on both sides. Reserve all possible stations, even when a lamp wins.
    ids = axes.query(sh.box(2700, -1750, 4300, 700))
    for i in ids:
        line = axes.geometries[i]
        x, z = line.coords[0]
        if not (2700 < x < 4300 and -1750 < z < 700):
            continue
        stations = np.arange(6, line.length-6, 2.7)
        if not len(stations):
            continue
        p = sh.get_coordinates(sh.line_interpolate_point(line, stations))
        tangent = p - sh.get_coordinates(sh.line_interpolate_point(line, stations-.001))
        normal = tangent[:, ::-1]*[-1, 1] / np.linalg.norm(tangent, axis=1)[:, None]
        for side in (-1, 1):
            yield from sh.buffer(sh.points(p + side*(width[i]+.42)*normal), .82)



def geometry(key, ar):
    """Use packed ground triangles and building rings including crossing walls."""
    centre = (np.array(key)+0.5)*SIZE
    faces = ar["gi"].reshape(-1, 3)
    mat = ar["gm"][faces[:, 0]]
    vertices = ar["gp"].reshape(-1, 2)/Q + centre
    result = {}
    for name, ids in (("road", [0, 12, 13]), ("water", [5]), ("strip", [1, 2, 3, 15, 16])):
        result[name] = sh.polygons(vertices[faces[np.isin(mat, ids)]])
    # Reserve street furniture including the bins placed next to lamps.
    ids = ar["pk"] > 4
    kinds = ar["pk"][ids]
    pts = ar["pp"].reshape(-1, 2)[ids]/Q + centre
    lights = np.isin(kinds, [20, 26])
    angles = ar["pr"][ids][lights]* (math.tau/256)
    bins = pts[lights] + 1.3*np.column_stack((np.cos(angles), -np.sin(angles)))
    radius = np.select([np.isin(kinds, [23, 24, 27]), kinds == 22], [2.2, 1.5], .95)
    result["furniture"] = np.concatenate((sh.buffer(sh.points(pts), radius), sh.buffer(sh.points(bins), .85)))
    n = ar["bn"]
    result["building"] = np.empty(0, object)
    if len(n):
        rings = sh.linearrings(ar["bv"].reshape(-1, 2)/Q + centre, indices=np.repeat(np.arange(len(n)), n))
        buildings = sh.polygons(rings)
        invalid = ~sh.is_valid(buildings)
        buildings[invalid] = sh.buffer(buildings[invalid], 0)
        result["building"] = buildings
    return result


def hits(index, xy, distance=CLEAR):
    mask = np.zeros(len(xy), bool)
    mask[index.query(sh.points(xy), predicate="dwithin", distance=distance)[0]] = True
    return mask


@dataclass(frozen=True)
class Tree:
    x: float
    z: float
    height: float
    source: str
    corridor: int = 0
    origin: tuple[float, float] | None = None

    def move(self, point):
        return Tree(*point, self.height, self.source, self.corridor, (self.x, self.z))

    def radius(self):
        kind, _, _, _, scale = self.record(model_tops())
        return (8, 8, 10.5, 8.5, 3.6)[kind]*scale/100

    def record(self, tops):
        # Stable appearance independent of emission order or worker count.
        x, z = self.origin or (self.x, self.z)
        seed = (round(x*Q)*73856093 ^ round(z*Q)*19349663) & 0xffffffff
        turn = (seed >> 16) & 255
        roll = seed % 100
        if self.height >= 22:
            kind = 2
        elif self.corridor == 1 and roll < 9:
            kind = 4
        elif self.height >= 15 or roll < 24:
            kind = 3
        else:
            kind = 0 if roll < (78 if self.corridor else 55) else 1
        model = (turn & 1) if kind == 0 else kind + 1
        scale = min(255, max(1, round(100*self.height/tops[model])))
        return kind, self.x, self.z, turn, scale


@lru_cache(maxsize=1)
def model_tops():
    meta, _ = unpack(ROOT / "public/flora/trees.bin")
    return [m["top"] for m in meta["models"]]


def replace_trees(key, ar, trees):
    """Return fresh prop arrays without mutating the input or touching disk."""
    keep = ar["pk"] > 4
    records = np.array([t.record(model_tops()) for t in trees]).reshape(-1, 5)
    centre = (np.array(key)+0.5)*SIZE
    pp = np.rint((records[:, 1:3]-centre)*Q).astype(np.int16)
    out = dict(ar, chm=np.array([2], np.uint8))
    out["pp"] = np.vstack((ar["pp"].reshape(-1, 2)[keep], pp))
    for name, col in (("pk", 0), ("pr", 3), ("ps", 4)):
        out[name] = np.concatenate((ar[name][keep], records[:, col].astype(np.uint8)))
    return out


def suppress(key, candidates):
    """Bounded local suppression, then half-open ownership on the packed grid.

    A lower priority neighbour loses even when the winner itself loses another
    comparison. Unlike greedy chains, this needs exactly one spacing halo.
    """
    priority = {"osm": 0, "peak": 1, "relocated": 1, "avenue": 2, "grove": 3}
    ordered = sorted(candidates, key=lambda t: (priority[t.source], -t.height, t.x, t.z, t.source, t.corridor))
    if not ordered:
        return []
    grid = np.rint(np.array([(t.x, t.z) for t in ordered])*Q).astype(np.int64)
    a, b = cKDTree(grid).query_pairs(14*Q, output_type="ndarray").T
    # Retain measured maxima. Split only outside the core of another
    # crown, with greater separation for larger trees and for park fills.
    spacing = np.array([6.25 if t.source == "avenue" else 9 if t.source == "grove" else GAP for t in ordered])
    radius = np.array([min(14, t.radius()) for t in ordered])
    gap = np.where(spacing[b] > GAP, np.maximum(spacing[b], radius[a] * np.where(spacing[b] < 9, .84, 1.08)), GAP)
    close = np.linalg.norm(grid[a]-grid[b], axis=1) < gap*Q - 1e-6
    keep = (grid // (Q*SIZE) == key).all(axis=1)
    keep[b[close]] = False
    return [t for t, ok in zip(ordered, keep) if ok]


class Canopy:
    def __init__(self, world=ROOT/"public/world", sat=SAT, nodes=None, native=True, extra_exclusions=()):
        self.world, self.sat, self.native = Path(world), Path(sat), native
        if nodes is None:
            nodes = read_layer("nodes")
        self.osm = quantize(np.array([((lon-LON)*KX, (LAT-lat)*KZ)
                                     for lon, lat, tags in nodes if tags.get("natural") == "tree"
                                     and math.isfinite(lon) and math.isfinite(lat)]).reshape(-1, 2))
        self.landmarks = sh.STRtree([*landmarks(self.sat), *extra_exclusions])
        self.axes, self.width, self.special = streets(self.world)
        self.reserved = sh.STRtree(list(bollard_rows(self.axes, self.width)))
        self.load = lru_cache(maxsize=30)(self._load)

    def _load(self, key):
        path = self.world / f"c_{key[0]}_{key[1]}.bin"
        _, ar = unpack(path)
        return geometry(key, ar), ar

    def context(self, key):
        lo = np.array(key)*SIZE
        area = sh.box(*(lo-PAD), *(lo+SIZE+PAD))
        layers = {k: [] for k in ("road", "building", "water", "strip", "furniture")}
        for i in range(key[0]-1, key[0]+2):
            for j in range(key[1]-1, key[1]+2):
                if ((i+1)*SIZE <= X0 or i*SIZE >= X1 or (j+1)*SIZE <= Z0 or j*SIZE >= Z1
                        or (j*SIZE >= JOIN and not WEST <= i*SIZE < EAST)):
                    continue
                geo, _ = self.load((i, j))
                for name, polys in geo.items():
                    layers[name].append(polys if (i, j) == key else polys[sh.intersects(polys, area)])
        indexes = {k: sh.STRtree(np.concatenate(v)) for k, v in layers.items()}
        indexes["landmark"] = self.landmarks
        indexes["reserved"] = self.reserved
        return indexes

    @staticmethod
    def clear(indexes, xy):
        good = inside(*xy.T)
        # Check the final 2 cm grid. Reserve a continuous doorway apron on
        # every facade, including procedural doors without an OSM entrance.
        for name, gap in (("road", .82), ("building", 1.35), ("water", CLEAR),
                          ("landmark", CLEAR), ("reserved", 0), ("furniture", 0)):
            active = np.flatnonzero(good)
            good[active] &= ~hits(indexes[name], xy[active], gap + 1e-9)
        active = np.flatnonzero(good)
        good[active] &= hits(indexes["strip"], xy[active], 0)
        return good

    def place(self, xy, heights, indexes, window):
        # Preserve the height and scale class of the original peak even if
        # the trunk moves. The search cannot exceed its own crown radius.
        points = quantize(xy)
        ok = self.clear(indexes, points)
        moved = ~ok
        route = np.zeros(len(xy), int)
        owners, edges = self.axes.query(sh.points(xy), predicate="dwithin", distance=17)
        np.maximum.at(route, owners, self.special[edges])
        trees = [Tree(*p, int(h), "relocated" if bad else "peak", int(r))
                 for p, h, bad, r in zip(points, heights, moved, route)]
        limit = np.minimum(SHIFT, [t.radius() for t in trees])
        # Search near to far. Check the quantized position and also demand
        # observed foliage within 3 m of the *trunk*, even for big crowns.
        for radius in np.arange(.75, SHIFT+.01, .75):
            bad = np.flatnonzero(~ok & (limit >= radius))
            if not len(bad):
                break
            angles = np.arange(16)*(math.tau/16) + (radius % 1.5)*.24
            trial = quantize(xy[bad, None] + radius*np.column_stack((np.cos(angles), np.sin(angles))))
            valid = self.clear(indexes, trial.reshape(-1, 2)).reshape(len(bad), -1)
            valid &= np.linalg.norm(trial-xy[bad, None], axis=2) <= limit[bad, None]
            valid[valid] = window.nearby(trial[valid]) >= 3
            points[bad] = trial[np.arange(len(bad)), valid.argmax(axis=1)]
            ok[bad] = valid.any(axis=1)
        for i in np.flatnonzero(ok):
            yield trees[i].move(points[i]) if moved[i] else trees[i]

    def splits(self, key, window, indexes):
        # Stations are measured from each graph edge's own start, never
        # restarted at a chunk boundary. Sample both pavements and medians.
        lo = np.array(key)*SIZE
        area = sh.box(*(lo-HALO), *(lo+SIZE+HALO))
        ids = np.sort(self.axes.query(area.buffer(20)))
        axes = self.axes.geometries[ids]
        length = sh.length(axes)
        pitch = 8.5
        n = (length / pitch).astype(int)
        row = np.repeat(np.arange(len(ids)), n)
        index = np.arange(len(row)) - np.repeat(n.cumsum()-n, n)
        d = length[row]/2 + (index - (n[row]-1)/2)*pitch
        a = sh.get_coordinates(sh.line_interpolate_point(axes[row], d-.25))
        b = sh.get_coordinates(sh.line_interpolate_point(axes[row], d+.25))
        normal = (b-a)[:, ::-1]*[-1, 1]
        normal /= np.maximum(.01, np.linalg.norm(normal, axis=1))[:, None]
        width = self.width[ids[row]] + 1.35
        for side in (-1, 1):
            points = quantize((a+b)/2 + normal*(side*width[:, None]))
            local = ((points >= lo-HALO) & (points < lo+SIZE+HALO)).all(axis=1)
            yield from self.supported(points[local], self.special[ids[row[local]]], "avenue", window, indexes)

        # Broad, smooth crowns in parks can have only one local maximum.
        # Use the height-weighted centre of each dense patch to avoid a lattice.
        grid = [np.arange(math.ceil((x-HALO)/11)*11, x+SIZE+HALO, 11) for x in lo]
        points = np.stack(np.meshgrid(*grid), axis=-1).reshape(-1, 2).astype(float)
        yield from self.supported(points, np.zeros(len(points), int), "grove", window, indexes)

    def supported(self, points, route, source, window, indexes):
        # A split requires a continuous patch, not just an adjacent pixel
        # or an OSM tree on bare ground. Use its own measured local height.
        i = np.searchsorted(window.x, points[:, 0])[:, None] + np.arange(-4, 4)
        j = np.searchsorted(window.z, points[:, 1])[:, None] + np.arange(-4, 4)
        h = window.data[j[:, :, None], i[:, None, :]]
        valid = (h > 3) & (h < 255)
        dense = valid.sum(axis=(1, 2)) >= (23 if source == "avenue" else 36)
        if source == "grove":
            weights = np.where(valid, h.astype(float)**2, 0)
            mass = weights.sum(axis=(1, 2))
            x = (window.x[i]*weights.sum(axis=1)).sum(axis=1)
            z = (window.z[j]*weights.sum(axis=2)).sum(axis=1)
            points[dense] = quantize(np.column_stack((x, z))[dense] / mass[dense, None])
        dense[dense] &= self.clear(indexes, points[dense])
        for p, r, height in zip(points[dense], route[dense], window.nearby(points[dense])):
            if height >= 6:
                yield Tree(*p, int(height), source, int(r))

    def chunk(self, key):
        window = HeightWindow(key, self.sat, self.native)
        indexes = self.context(key)
        lo = np.array(key)*SIZE
        osm = self.osm[((self.osm >= lo-HALO) & (self.osm < lo+SIZE+HALO)).all(axis=1)]
        osm = osm[self.clear(indexes, osm)]
        candidates = [Tree(*p, int(h), "osm") for p, h in zip(osm, window.nearby(osm)) if h >= 3]
        candidates.extend(self.place(*window.peaks(key), indexes, window))
        candidates.extend(self.splits(key, window, indexes))
        return suppress(key, candidates)


def dry_run(baker, keys):
    """Check the packed representation, not the pre-quantization candidates."""
    all_xy, measured, rendered = [], [], []
    counts, sources = Counter(), Counter()
    tops = np.asarray(model_tops())
    for key in keys:
        trees = baker.chunk(key)
        _, ar = baker.load(key)
        packed = replace_trees(key, ar, trees)
        sel = packed["pk"] <= 4
        xy = packed["pp"][sel]/Q + (np.array(key)+0.5)*SIZE
        if not np.all(np.floor(xy/SIZE) == key):
            raise ValueError(f"Wrong chunk owner {key}")
        kinds = packed["pk"][sel]
        model = np.where(kinds == 0, packed["pr"][sel] & 1, kinds + 1)
        height = tops[model] * packed["ps"][sel]/100
        all_xy.append(xy)
        measured.extend(t.height for t in trees)
        rendered.extend(height)
        sources.update(t.source for t in trees)
        indexes = baker.context(key)
        for name in ("road", "building", "water", "landmark"):
            counts[name] += int(hits(indexes[name], xy).sum())
        win = HeightWindow(key, baker.sat, baker.native)
        counts["raster_mismatch"] += int(np.count_nonzero(win.crop != win.data))
        near = win.nearby(xy, crop=True) >= 3
        counts["unsupported_chm"] += int((~near).sum())
        counts["supported"] += int(near.sum())
        print(f"{key} trees={len(trees)} supported_3m={near.sum()} osm={sum(t.source == 'osm' for t in trees)} "
              f"avenue={sum(t.source == 'avenue' for t in trees)}")
    grid = np.rint(np.vstack(all_xy)*Q).astype(np.int64)
    counts["close_pairs"] = len(cKDTree(grid).query_pairs(GAP*Q - 1e-6))
    print("trees", len(grid), "sources", dict(sources), "checks", dict(counts))
    if len(grid):
        print("height_m [min,p50,p95,max]", np.percentile(measured, [0, 50, 95, 100]),
              "packed", np.round(np.percentile(rendered, [0, 50, 95, 100]), 2),
              "mean_abs_error_m", round(float(np.mean(np.abs(np.subtract(rendered, measured)))), 3))
        print(f"CHM >= 3m within 3m: {counts['supported']}/{len(grid)} ({counts['supported']/len(grid):.2%})")
    if any(n for k, n in counts.items() if k != "supported"):
        raise SystemExit("Canopy verification failed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Read-only CHMv2 placement and verification")
    parser.add_argument("--dry-run", action="store_true", help="Default and only mode. Writes no packs.")
    parser.add_argument("--sat", type=Path, default=SAT)
    parser.add_argument("--crop", action="store_true", help="Use the aligned clip instead of native tiles")
    parser.add_argument("--chunk", type=int, nargs=2, action="append", metavar=("CX", "CZ"),
                        help="Repeat for adjacent chunks. Default: both Polanco and both UNAM chunks.")
    args = parser.parse_args()
    dry_run(Canopy(sat=args.sat, native=not args.crop), [tuple(k) for k in args.chunk] if args.chunk else PILOT)
