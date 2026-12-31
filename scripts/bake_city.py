"""Stage 3. Turns the extract into the spatial chunks the game streams.

public/world/c_<cx>_<cz>.bin   buildings, ground mesh and street furniture
public/world/graph.bin         road graph with lanes, names and Metrobus lines
public/world/map.bin           parks, water and plazas for the minimap
public/world/far.bin           box skyline outside the corridor
public/world/horizon.bin       mountain silhouettes measured from the terrain
public/world/world.json        index, colonia grid and names

For a pilot, use requirements-map.txt and the included map/ extract:
    python scripts/bake_city.py --chunks=-8,-3,-8,-4,-5,20,-4,20,-3,1 --out-dir=.cache/pilot_world
Omit --chunks for the full world including its graph, skyline and index.
Use --trees-only --out-dir=.cache/staged-world to replant the current public/world.

Pack format: gzip( u32 header length, header JSON, padding to 4, arrays ).
"""
import argparse, gzip, hashlib, json, math, re, struct, time
from pathlib import Path
from tempfile import TemporaryDirectory
from functools import lru_cache
from collections import Counter, defaultdict
from multiprocessing import get_context, get_all_start_methods
from map_inputs import MAP, features, load_map, read_registry
import numpy as np, shapely as s, shapely.geometry, shapely.ops
import canopy
from landmark_lots import building_masks, replacements
from extract import SOUTH, E, KX, KZ, LAT0, LON0, N, REG, ROOT, S, W, local

PUBLIC = ROOT / "public/world"
SIZE = REG["chunk_m"]; Q = 50.0  # Int16 positions carry 2 cm steps.
X0, X1, Z0, Z1 = (W - LON0) * KX, (E - LON0) * KX, (LAT0 - N) * KZ, (LAT0 - S) * KZ
JOIN = SOUTH["from_row"] * SIZE
WEST, EAST = [SOUTH[k] * SIZE for k in ("first_column", "end_column")]
BOX = s.box(X0, Z0, X1, JOIN).union(s.box(WEST, JOIN, EAST, Z1))
ROAD_BOX = BOX.buffer(60)
s.prepare(ROAD_BOX)
CURB = 15  # Kerb height in cm.
ASPHALT, SIDEWALK, YARD, GRASS, PATH, WATER, PLAZA, KERB, KERBSIDE, WHITE, DASH, YELLOW, ZEBRA, BUSLANE, STOPLINE, PLANTING = range(16)
LAWN, PARKING, SPORTS, COURTYARD, CANTERA = range(16, 21)
GRID = 1 / Q
LAMP, SIGNAL, BENCH, TACOS, TAMALES, PLANTER, REFORMA_LAMP, BUSSTOP = 20, 21, 22, 23, 24, 25, 26, 27


def pack(path, meta, **arrays):
    head, blobs, at = {"meta": meta, "arrays": {}}, [], 0
    for k, a in arrays.items():
        a = np.ascontiguousarray(a); b = a.tobytes(); head["arrays"][k] = [a.dtype.name, at, int(a.size)]
        b += b"\0" * (-len(b) % 4); blobs.append(b); at += len(b)
    h = json.dumps(head, ensure_ascii=False, separators=(",", ":")).encode(); h += b" " * (-(len(h) + 4) % 4)
    path.write_bytes(gzip.compress(struct.pack("<I", len(h)) + h + b"".join(blobs), 9, mtime=0))
    return path.stat().st_size


# ---------------------------------------------------------------- roads
CLASSES = {"motorway": (0, 3), "trunk": (0, 3), "primary": (1, 3), "secondary": (2, 3), "tertiary": (3, 2), "residential": (4, 1), "unclassified": (4, 1),
           "living_street": (5, 1), "service": (6, 1), "busway": (7, 1), "motorway_link": (0, 1), "trunk_link": (0, 1), "primary_link": (1, 1), "secondary_link": (2, 1), "tertiary_link": (3, 1)}


def number(v, d):
    m = re.match(r"\d+", v or ""); return int(m[0]) if m else d


def roads(raw):
    out, walks = [], []
    for wid, t, pts in raw:
        h = t["highway"]
        if t.get("tunnel") in ("yes", "building_passage") or t.get("indoor") == "yes" or number(t.get("layer", "0").replace("-", "9"), 0) >= 9: continue
        xy = np.array([((x - LON0) * KX, (LAT0 - y) * KZ) for _, x, y in pts])
        ids = [p[0] for p in pts]
        if h in ("footway", "pedestrian", "path", "steps", "cycleway") and t.get("area") != "yes":
            walks.append((h, t.get("footway", ""), t.get("name", ""), xy)); continue
        if h not in CLASSES or t.get("area") == "yes" or t.get("service") in ("parking_aisle", "drive-through") or t.get("access") == "private" and h == "service": continue
        c, dl = CLASSES[h]; one = t.get("oneway") in ("yes", "-1", "true") or t.get("junction") == "roundabout" or h == "motorway"
        if t.get("oneway") == "-1": xy, ids = xy[::-1], ids[::-1]
        n = max(1, min(6, number(t.get("lanes"), dl if one else max(2, dl if c < 4 and dl % 2 == 0 else 2))))
        park = c in (4, 5) and n <= 2 or c == 3 and n <= 2
        lw = 3.2 if c < 3 else 3.0 if c < 6 else 2.8
        fw, bw = (n, 0) if one else (max(1, n - n // 2), max(1, n // 2))
        out.append(dict(ids=ids, xy=xy, c=c, f=fw, back=bw, lw=lw, park=park, hw=(fw + bw) * lw / 2 + (2.1 if park else 0.35), name=t.get("name", ""), ring=t.get("junction") == "roundabout"))
    return out, walks


def split(rs, bt):
    deg = Counter()
    for r in rs:
        deg.update(r["ids"]); deg[r["ids"][0]] += 1; deg[r["ids"][-1]] += 1
    nodes, edges = {}, []
    for r in rs:
        cut = [i for i, n in enumerate(r["ids"]) if deg[n] > 1 or i in (0, len(r["ids"]) - 1)]
        for a, b in zip(cut, cut[1:]):
            xy = r["xy"][a:b + 1]
            keep = np.r_[True, np.hypot(*np.diff(xy, axis=0).T) > 0.05]; xy = xy[keep]
            if len(xy) < 2: continue
            g = s.LineString(xy)
            if g.length < 1 or not ROAD_BOX.intersects(g): continue
            na, nb = (nodes.setdefault(r["ids"][k], len(nodes)) for k in (a, b))
            edges.append({**r, "a": na, "b": nb, "xy": xy, "g": g, "len": g.length})
    # The real gap between facades limits every street.
    for e in edges:
        k = max(2, int(e["len"] / 8)); p = s.line_interpolate_point(e["g"], np.linspace(0.12, 0.88, k), normalized=True)
        _, d = bt.query_nearest(p, return_distance=True, all_matches=False)
        room = np.percentile(d, 22) - 1.7
        if e["hw"] > room:
            e["hw"] = max(1.9 if e["c"] == 6 else 2.5, room)
            if e["park"] and e["hw"] < (e["f"] + e["back"]) * e["lw"] / 2 + 1.5:
                if e["back"] == 0 and e["f"] > 1 and e["hw"] >= 3.0 + 1.6: e["f"] = 1
                else: e["park"] = False
            e["lw"] = min(e["lw"], (2 * e["hw"] - (3.6 if e["park"] else 0.3)) / max(1, e["f"] + e["back"]))
    return nodes, edges


# ---------------------------------------------------------------- colonias
SMALL = {"De", "Del", "La", "Las", "Los", "El", "Y"}
FIX = {"Mexico": "México", "Cuauhtemoc": "Cuauhtémoc", "Juarez": "Juárez", "Hipodromo": "Hipódromo", "Tabacalera": "Tabacalera", "Seccion": "Sección", "Historico": "Histórico", "Transito": "Tránsito", "Escandon": "Escandón", "Algarin": "Algarín", "Anahuac": "Anáhuac", "Veronica": "Verónica", "Maria": "María", "Graficas": "Gráficas", "Rincon": "Rincón", "Obregon": "Obregón", "Delos": "de los", "Napoles": "Nápoles", "Coyoacan": "Coyoacán", "Alamos": "Álamos", "Angel": "Ángel", "Alvaro": "Álvaro"}


def nice(n):
    n = re.sub(r"\(.*?\)|\b(I|II|III|IV|V|VI|VII|VIII|IX|X)\b", "", n); n = re.sub(r"\s+", " ", n.split(",")[0]).strip(" -").title()
    w = [FIX.get(q, q) for q in n.split()]
    return " ".join(q.lower() if i and q in SMALL else q for i, q in enumerate(w))


def zone_of(n):
    u = n.upper()
    if u.startswith("CENTRO"): return 0
    if "ROMA" in u: return 1
    if "CONDESA" in u or "HIPÓDROMO" in u or "HIPODROMO" in u: return 2
    if any(k in u for k in ("JUÁREZ", "JUAREZ", "CUAUHTÉMOC", "CUAUHTEMOC", "TABACALERA", "ANZURES", "SAN RAFAEL")): return 3
    if "CHAPULTEPEC" in u or "POLANCO" in u or "ESCANDÓN" in u: return 5
    return 4


# ---------------------------------------------------------------- workers
G = {}


def polys(g):
    return list(polygon_parts(s.make_valid(g)))


def castle_masks(landmark):
    """Split the combined hill/fortress mesh at its 43 m summit terrace.

    Use the same metre cells and height scale as World.floor. Keep a cell
    around the elevated masonry clear of trunks for bilinear interpolation.
    The terrain projection still excludes generic buildings and furniture.
    """
    f = landmark["walkable_surface_hint"]["field"]
    data = gzip.decompress((ROOT / "public/landmarks/fields.bin").read_bytes())
    h = np.frombuffer(data, np.uint8, f["w"] * f["h"], f["at"]).reshape(f["h"], f["w"])
    summit = h * f["scale"] >= 42
    if not summit.any() or summit.all():
        raise ValueError("Unexpected castle field, check the summit height")
    transform = canopy.rasterio.Affine.translation(f["x"], f["z"])
    structure = s.union_all([s.geometry.shape(g) for g, _ in
                             canopy.shapes(summit.astype(np.uint8), mask=summit, transform=transform)])
    terrain = s.geometry.shape(landmark["exclusion_footprint"]).difference(structure)
    return terrain, structure


MANIFEST_SHA = "aad54bcf80ea2494c3468764407488de4caea8f3afaa4313ff71b15c35cbf776"
MOUNT_FIELDS = ("id", "name", "kind", "spec_id", "world_pivot", "rotation_rad",
                "poi_marker", "approach_point", "walkable_surface_hint")


@lru_cache(maxsize=1)
def registry():
    raw = read_registry()
    if hashlib.sha256(raw).hexdigest() != MANIFEST_SHA:
        raise ValueError("Expected the frozen landmark registry. Revalidate before changing MANIFEST_SHA.")
    manifest = json.loads(raw)
    rows = manifest["landmarks"]
    if (manifest["region"] != REG or manifest["schema_version"] != 1
            or len(rows) != 250 or [r["id"] for r in rows] != sorted({r["id"] for r in rows})):
        raise ValueError("Landmark manifest and bake region/catalog disagree")
    arrivals = json.loads(Path(__file__).with_name("landmark_arrivals.json").read_text())
    exclusions, trunks, approaches = [], [], []
    for h in rows:
        for k, field in (("exclusion", "exclusion_area_m2"), ("wall", "wall_area_m2")):
            g = s.geometry.shape(h[k + "_footprint"])
            if (not g.is_valid or g.is_empty or g.geom_type != "MultiPolygon"
                    or abs(g.area - h[field]) > 1e-5
                    or any(not p.exterior.is_ccw or any(r.is_ccw for r in p.interiors) for p in g.geoms)):
                raise ValueError(f"Invalid {k} geometry for {h['id']}")
            if k == "exclusion": exclusions.append(g)
        if h["id"] in arrivals:
            h["approach_point"] = arrivals[h["id"]]
        point = h["approach_point"]
        approaches.append(s.Point(point["x"], point["z"]))
        if h["id"] == "castillo_chapultepec":
            hill, castle = castle_masks(h)
            print(f"castle structure {castle.area:.0f} m2, terrain {hill.area:.0f} m2", flush=True)
            trunks.append(castle.buffer(1))
        else:
            trunks.append(exclusions[-1])
    mounts = dict(schema_version=1, landmarks=[{k: h[k] for k in MOUNT_FIELDS} for h in rows])
    packed = json.dumps(mounts, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
    return s.STRtree(exclusions), s.STRtree(trunks), s.STRtree(approaches), gzip.compress(packed, 9, mtime=0)


def landmark_masks():
    """Exact mesh masks for buildings and terrain-aware masks for trees."""
    return registry()[:2]


def polygon_parts(g):
    if g.is_empty: return
    if g.geom_type == "Polygon":
        yield g
    elif hasattr(g, "geoms"):
        for part in g.geoms:
            yield from polygon_parts(part)


def building_parts(g):
    """Only split for the uint8 count or the int16 coordinate limit.

    Holes are native prefix-indexed rings. Splitting a hole into triangle
    buildings would generate walls, towers and rooftop details on every cut.
    """
    for p in polygon_parts(g):
        x0, z0, x1, z1 = p.bounds
        if len(p.exterior.coords) <= 256 and max(x1-x0, z1-z0) < 397:
            yield p
            continue
        if x1-x0 >= z1-z0:
            mid = round((x0+x1)*Q/2)/Q
            halves = [s.box(x0,z0,mid,z1), s.box(mid,z0,x1,z1)]
        else:
            mid = round((z0+z1)*Q/2)/Q
            halves = [s.box(x0,z0,x1,mid), s.box(x0,mid,x1,z1)]
        for half in halves:
            yield from building_parts(s.intersection(p, half, grid_size=GRID))


def building_geometry(core, exclusions, approaches, rows):
    # A generic stand-in depicts the whole landmark, even if its outline
    # differs from the detailed model. Only clip genuine neighbours.
    geo = local(s.from_geojson([json.dumps(c[4]) for c in core]))
    lots = replacements(core, rows, exclusions, SIZE, geo)
    exclusions = building_masks(rows, exclusions)
    skip = lots["owners"]
    grounds = s.STRtree([s.make_valid(g) for c, g in zip(core, geo) if c[0] in skip])
    print("landmark buildings", len(skip), "explicit", lots["explicit"], flush=True)
    eligible = (s.area(geo) >= 9) & np.array([c[1] >= 2.2 and c[0] not in skip for c in core])
    source = np.flatnonzero(eligible)
    geo = geo[source]
    invalid = ~s.is_valid(geo)
    for i in np.flatnonzero(invalid):
        # make_valid may nest a MultiPolygon alongside collapsed linework.
        geo[i] = s.MultiPolygon(list(polygon_parts(s.make_valid(geo[i]))))
    geo, idx = s.get_parts(geo, return_index=True)
    source = source[idx]
    geo = s.simplify(geo, .22)
    ok = (s.get_type_id(geo) == 3) & (s.area(geo) >= 9)
    source = source[ok]
    geo = s.set_precision(geo[ok], GRID)
    # Overlay on the actual packed grid, including approach clearance.
    hits = defaultdict(list)
    cuts = s.STRtree([*s.buffer(exclusions.geometries, GRID, join_style="mitre"),
                      *s.buffer(approaches.geometries, 1.03)])
    a, b = cuts.query(geo, predicate="intersects")
    for i, j in zip(a, b):
        hits[i].append(cuts.geometries[j])
    bounds = s.bounds(geo)
    special = ((s.get_type_id(geo) != 3) | (s.get_num_points(s.get_exterior_ring(geo)) > 256)
               | (np.max(bounds[:, 2:] - bounds[:, :2], axis=1) >= 397) | s.is_empty(geo))
    special[list(hits)] = True
    extra, origins = [], []
    for i in np.flatnonzero(special):
        p = geo[i]
        if i in hits:
            mask = s.union_all(hits[i])
            p = s.difference(p, mask, grid_size=GRID)
        for residual in polygon_parts(p):
            for part in building_parts(residual):
                extra.append(part)
                origins.append(source[i])
    bg = s.orient_polygons(np.concatenate((geo[~special], np.asarray(extra, object))))
    # Subsequent road buffers need floating precision, not fixed-grid buffers.
    bg = s.set_precision(bg, 0)
    rows = [core[i] for i in np.r_[source[~special], np.asarray(origins, int)]]
    if not s.is_valid(bg).all() or not s.is_ccw(s.get_exterior_ring(bg)).all():
        raise ValueError("Invalid packed building ring")
    i, j = exclusions.query(bg, predicate="intersects")
    if len(i) and np.any(s.area(s.intersection(bg[i], exclusions.geometries[j])) > 1e-8):
        raise ValueError("Packed buildings intrude on landmark solids")
    # Source lots include open spaces omitted by the model silhouette. Fail
    # on an interior remnant without deleting adjoining polygons at the edge.
    intruders, _ = grounds.query(s.point_on_surface(bg), predicate="within")
    if len(intruders):
        raise ValueError(f"Buildings inside landmark grounds: {sorted({rows[i][0] for i in intruders})}")
    print("input", len(geo), "intersected", len(hits), "buildings", len(bg),
          "holes", int(s.get_num_interior_rings(bg).sum()), flush=True)
    return bg, np.array([min(c[1], 230) for c in rows]), [c[0] for c in rows], [c[3] for c in rows]


def land_cover(t):
    """Specific surface tags first. District and campus outlines are fallbacks."""
    land, natural, leisure = t.get("landuse"), t.get("natural"), t.get("leisure")
    amenity, surface = t.get("amenity"), t.get("surface")
    if (t.get("indoor") == "yes" or t.get("location") == "underground"
            or t.get("layer", "").startswith("-") or t.get("building", "no") != "no"):
        return None
    if natural == "water" or leisure == "swimming_pool" or amenity == "fountain": return WATER
    if (leisure == "pitch" or (leisure == "track" and t.get("area") == "yes")
            or ("sport" in t and not leisure and t.get("area") == "yes")): return SPORTS
    if amenity in ("parking", "parking_space") or land == "parking" or "parking" in t:
        return PARKING if t.get("parking", "surface") in ("surface", "lane", "street_side", "layby") else None
    if land == "flowerbed" or natural in ("scrub", "shrubbery") or t.get("landcover") == "shrubs": return PLANTING
    if (land in ("grass", "meadow", "village_green", "recreation_ground") or leisure == "garden" or "garden:type" in t
            or surface in ("grass", "artificial_turf") or t.get("landcover") == "grass"): return LAWN
    if natural in ("wood", "grassland") or land in ("forest", "cemetery") or leisure == "park": return GRASS
    highway = t.get("area:highway", t.get("highway"))
    if highway in ("pedestrian", "footway", "steps", "path", "platform") or t.get("place") == "square":
        if surface in ("ground", "dirt", "earth", "gravel", "fine_gravel"): return PATH
        if surface in ("stone", "sett", "cobblestone", "flagstone"): return CANTERA
        return PLAZA
    if highway == "service" and t.get("area") == "yes": return PARKING
    if leisure in ("playground", "bleachers") or amenity in ("marketplace", "food_court"): return COURTYARD
    if surface in ("paving_stones", "concrete", "paved") and t.get("area") == "yes": return COURTYARD
    if amenity in ("university", "school", "college", "kindergarten") or land == "education": return "campus"
    if land in ("commercial", "retail") and "plaza" in t.get("name", "").casefold(): return "square"
    if land in ("commercial", "retail", "residential", "civic_admin", "industrial"): return "block"


def cover_index(d):
    areas = defaultdict(list)
    for _, t, geom in d["areas"]:
        mat = land_cover(t)
        if mat is None: continue
        g = local(geom)
        if not g.intersects(BOX): continue
        for p in polygon_parts(s.make_valid(g)):
            if p.area < 1 or (t.get("amenity") == "fountain" and p.area <= 12): continue
            if mat in ("block", "square", GRASS) and p.area > 3e6: continue
            areas[mat].append(p)
    # Parking aisles and private drives are omitted from the traffic graph.
    for _, t, pts in d["roads"]:
        if (t.get("highway") == "service" and t.get("service") in ("parking_aisle", "driveway")
                and t.get("tunnel") != "yes" and not t.get("layer", "").startswith("-")):
            line = s.LineString([((x-LON0)*KX, (LAT0-y)*KZ) for _, x, y in pts])
            areas["drive"].append(line.buffer(2.4, quad_segs=2))
    print("cover", {k: len(v) for k, v in areas.items()}, flush=True)
    return areas, {k: s.STRtree(v) for k, v in areas.items()}


def partition(box, layers):
    """Node shared boundaries once on the packed grid, then label the faces.

    Independent per-material simplification can create cracks and coplanar
    overlaps. Include the box itself so even a newly cleared lot has a floor.
    """
    layers = [(m, p, uv) for m, p, uv in layers if not p.is_empty]
    lines = s.union_all([box.boundary] + [p.boundary for _, p, _ in layers], grid_size=GRID)
    faces = s.get_parts(s.polygonize(s.get_parts(lines)))
    points = s.point_on_surface(faces)
    unclaimed = s.contains(box, points)
    result = []
    for mat, p, uv in layers:
        s.prepare(p)
        keep = unclaimed & s.contains(p, points)
        if keep.any():
            result.append((mat, s.coverage_union_all(faces[keep]), uv))
            unclaimed[keep] = False
    if unclaimed.any():
        result.append((YARD, s.coverage_union_all(faces[unclaimed]), None))
    # Simplify shared internal edges together. Retain every seam vertex.
    # A common layer for non-UV faces also avoids duplicate joins in the pack.
    regular = defaultdict(list)
    courts = []
    for mat, p, uv in result:
        if uv is None: regular[mat].append(p)
        else: courts.append((mat, p, uv))
    result = [(m, s.coverage_union_all(parts), None) for m, parts in regular.items()] + courts
    geoms = s.coverage_simplify([p for _, p, _ in result], .28, simplify_boundary=False)
    result = [(m, g, uv) for (m, _, uv), g in zip(result, geoms)]
    if abs(sum(p.area for _, p, _ in result) - box.area) > .001:
        raise ValueError(f"Incomplete ground at {box.bounds}")
    return result


def court_axes(p):
    # Derive the court coordinates before clipping it into adjacent chunks.
    rect = p.minimum_rotated_rectangle
    if p.area < .85 * rect.area: return None
    c = np.asarray(rect.exterior.coords)
    axes = np.diff(c[:3], axis=0)
    lens = np.linalg.norm(axes, axis=1)
    return c[0], (axes / lens[:, None]**2)[np.argsort(-lens)].T


class Ground:
    def __init__(self, ox, oz):
        self.o = np.array([ox, oz]); self.v = []; self.i = []; self.n = 0
    def add(self, xy, mat, y, u=0, v=0, n=(0, 0), idx=None):
        k = len(xy); a = np.zeros((k, 8), np.int32)
        a[:, :2] = np.clip(np.rint((np.asarray(xy) - self.o) * Q), -32767, 32767); a[:, 2] = y; a[:, 3] = mat
        a[:, 4] = np.clip(np.rint(np.asarray(u) * Q), 0, 65535); a[:, 5] = v; a[:, 6], a[:, 7] = (np.rint(np.asarray(n).T * 127) if np.ndim(n) == 2 else n)
        self.v.append(a); self.i.append(np.asarray(idx) + self.n); self.n += k
    def area(self, g, mat, y, uv=None):
        for p in polygon_parts(g):
            t = s.get_parts(s.constrained_delaunay_triangles(p))
            if not len(t): continue
            c = s.get_coordinates(t).reshape(-1, 4, 2)[:, :3]
            e1, e2 = c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]; flip = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0] > 0
            c[flip] = c[flip][:, ::-1]  # Counter clockwise seen from above with z to the south.
            q, inv = np.unique(np.rint(c.reshape(-1, 2) * Q).astype(int), axis=0, return_inverse=True)
            u = v = 0
            if uv is not None:
                u, v = np.clip((q / Q - uv[0]) @ uv[1], 0, 1).T
                v = np.rint(v * 255)
            self.add(q / Q, mat, y, u, v, idx=inv.ravel())
    def strip(self, line, width, mat, y=2, u0=0.0):
        c = np.asarray(line)
        if len(c) < 2: return
        d = np.diff(c, axis=0); l = np.hypot(*d.T); d /= l[:, None]
        t = np.vstack((d[:1], (d[1:] + d[:-1]) / 2, d[-1:])); t /= np.maximum(0.35, np.hypot(*t.T))[:, None]
        n = np.column_stack((-t[:, 1], t[:, 0])) * width / 2; u = np.r_[0, np.cumsum(l)] + u0; k = len(c)
        i = np.arange(k - 1)
        self.add(np.vstack((c + n, c - n)), mat, y, np.r_[u, u], np.r_[np.zeros(k), np.full(k, 255)], idx=np.column_stack((i, i + 1, i + k, i + 1, i + k + 1, i + k)).ravel())
    def kerb(self, ring, box):
        c = np.asarray(ring); a, b = c[:-1], c[1:]; m = (a + b) / 2; x0, z0, x1, z1 = box.bounds
        ok = (np.minimum(abs(m[:, 0] - x0), abs(m[:, 0] - x1)) > 0.01) & (np.minimum(abs(m[:, 1] - z0), abs(m[:, 1] - z1)) > 0.01)
        a, b = a[ok], b[ok]; k = len(a)
        if not k: return
        d = b - a; l = np.hypot(*d.T); d /= np.maximum(l, 1e-6)[:, None]; n = np.column_stack((-d[:, 1], d[:, 0]))
        xy = np.vstack((a, b, a, b)); y = np.r_[np.zeros(2 * k), np.full(2 * k, CURB)]; i = np.arange(k)
        self.add(xy, KERBSIDE, y, np.r_[0 * l, l, 0 * l, l], 0, np.vstack((n,) * 4), np.column_stack((i, i + k, i + 2 * k, i + k, i + 3 * k, i + 2 * k)).ravel())
    def arrays(self):
        a = np.vstack(self.v); i = np.concatenate(self.i)
        return dict(gp=a[:, :2].astype(np.int16), gy=a[:, 2].astype(np.uint8), gm=a[:, 3].astype(np.uint8), gu=a[:, 4].astype(np.uint16), gv=a[:, 5].astype(np.uint8), gn=a[:, 6:8].astype(np.int8), gi=i.astype(np.uint32 if len(a) > 65535 else np.uint16))


def near(tree, geoms, box):
    i = tree.query(box); return [geoms[k] for k in i]


def chunk_box(key):
    x, z = np.array(key) * SIZE
    return s.set_precision(s.box(x, z, x + SIZE, z + SIZE).intersection(BOX), GRID)


def canopy_beds(key):
    """Infer planted beds in unmapped yards from contiguous CHMv2 cover.

    Smooth on the globally aligned crop with its pixel halo. An isolated
    overhanging crown is insufficient evidence for a planted ground patch.
    """
    window = canopy.HeightWindow(key, canopy.SAT, native=False)
    filled = (window.crop >= 3) & (window.crop < 255)
    dense = canopy.ndimage.uniform_filter(filled.astype(np.float32), size=7) >= .55
    dx, dz = window.x[1]-window.x[0], window.z[1]-window.z[0]
    transform = canopy.rasterio.Affine(dx, 0, window.x[0]-.5*dx, 0, dz, window.z[0]-.5*dz)
    beds = []
    for geom, _ in canopy.shapes(dense.astype(np.uint8), mask=dense, transform=transform):
        p = s.geometry.shape(geom)
        if p.area >= 40: beds.append(s.make_valid(p).simplify(1.6))
    return s.union_all(beds)


def surfaces(key):
    box = chunk_box(key)
    wide = s.set_precision(box, 0).buffer(12, join_style="mitre")
    ed = [G["edges"][k] for k in G["et"].query(wide.buffer(30))]
    bi = G["bt"].query(wide); solid = s.union_all(s.buffer(s.simplify(G["bg"][bi], 0.3), 1.5, join_style="mitre", quad_segs=1)) if len(bi) else s.Polygon()
    solid0 = s.union_all(G["bg"][bi]).buffer(0.0) if len(bi) else s.Polygon()
    major = s.union_all([e["g"].buffer(e["hw"], quad_segs=5) for e in ed if e["c"] <= 3] or [s.Polygon()])
    minor = s.union_all([e["g"].buffer(e["hw"], quad_segs=4, cap_style="round") for e in ed if e["c"] > 3] or [s.Polygon()])
    # Rounded corners come from closing and opening the union.
    road = s.union_all([major, minor.difference(solid)]).difference(solid0.buffer(0.7, quad_segs=1)).intersection(wide)
    road = road.buffer(2.2, quad_segs=4).buffer(-2.2, quad_segs=4).union(road) if not road.is_empty else road
    road = road.difference(solid0.buffer(0.5, quad_segs=1)).buffer(-0.6, quad_segs=2).buffer(0.6, quad_segs=3).simplify(0.06)
    layers = []
    def add(mat, geom, uv=None):
        if geom.is_empty: return
        # Discard any zero-width touches before extracting polygon boundaries.
        clipped = geom.intersection(box)
        parts = list(polygon_parts(clipped))
        if parts: layers.append((mat, s.MultiPolygon(parts), uv))
    def areas(k):
        tree = G["cover"].get(k)
        return [] if tree is None else tree.geometries[np.sort(tree.query(wide))]
    def mapped(k):
        return s.union_all(areas(k)).simplify(.04)
    # The landing is a fallback for unpaved ground, never a raised road island.
    points = G["approaches"].geometries[G["approaches"].query(wide)]
    landing = s.union_all(s.buffer(points, 1.05)) if len(points) else s.Polygon()
    add(ASPHALT, road)
    add(KERB, road.buffer(.2, join_style="mitre"))
    add(WATER, mapped(WATER))
    for p in areas(SPORTS): add(SPORTS, p.difference(landing), court_axes(p))
    for mat in (CANTERA, PLAZA, PATH):
        add(mat, mapped(mat))
    add(SIDEWALK, landing)
    for mat in (PARKING, COURTYARD):
        add(mat, mapped(mat))
    add(PARKING, mapped("drive"))
    trails, paving, stone = [], [], []
    for kind, footway, _, xy in near(G["wt"], G["walks"], wide):
        if footway == "crossing": continue
        line = s.LineString(xy)
        if kind == "pedestrian": stone.append(line.buffer(4.2, cap_style="flat"))
        elif kind == "path": trails.append(line.buffer(1.5, quad_segs=3))
        else: paving.append(line.buffer(1.2 if kind == "cycleway" else 1.5, quad_segs=3))
    add(PLAZA, s.union_all(stone))
    add(SIDEWALK, s.union_all(paving))
    add(PATH, s.union_all(trails))
    for mat in (PLANTING, LAWN, GRASS): add(mat, mapped(mat))
    add(SIDEWALK, road.buffer(5.5, quad_segs=2))
    # The continuous floor extends under buildings. Clip out no foundations:
    # a footprint shift or courtyard cut must never expose a hole.
    add(PLANTING, canopy_beds(key))
    # Large podiums have paved aprons. Keep the treatment local and leave
    # the remaining unmapped yard intact, even inside a broad land-use polygon.
    podiums = G["bg"][bi]
    podiums = podiums[s.area(podiums) >= 500]
    if len(podiums):
        add(COURTYARD, s.union_all(s.buffer(podiums, 3, join_style="mitre")))
    plaza = mapped("square")
    campus = mapped("campus")
    blocks = mapped("block")
    walks = s.union_all(stone + paving)
    if not plaza.is_empty:
        add(PLAZA, plaza.intersection(walks.buffer(5, quad_segs=2)))
    if not campus.is_empty:
        add(COURTYARD, campus.intersection(solid0.buffer(3, quad_segs=2)))
        add(LAWN, campus.intersection(mapped(LAWN).union(mapped(GRASS)).buffer(12, quad_segs=2)))
    if not blocks.is_empty or not plaza.is_empty:
        add(COURTYARD, blocks.union(plaza).intersection(solid0.buffer(5, quad_segs=2)))
    return partition(box, layers)


def chunk(key):
    cx, cz = key; ox, oz = (cx + 0.5) * SIZE, (cz + 0.5) * SIZE
    box = chunk_box(key)
    ed = [G["edges"][k] for k in G["et"].query(box.buffer(42, join_style="mitre"))]
    g = Ground(ox, oz)
    road = water = s.Polygon()
    for mat, geom, uv in surfaces(key):
        if mat == ASPHALT: road = geom
        if mat == WATER: water = geom
        g.area(geom, mat, 0 if mat == ASPHALT else 8 if mat == WATER else CURB, uv)
    for p in polys(road):
        p = s.geometry.polygon.orient(p, 1)
        for r in (p.exterior, *p.interiors): g.kerb(r.coords, box)
    # Lane paint. The strip belongs to the chunk that holds its middle.
    trim = G["trim"]
    for e in ed:
        if e["c"] >= 6 or e["ring"]: continue
        a, b = trim[e["a"]] + 1.0, e["len"] - trim[e["b"]] - 1.0
        if b - a < 6: continue
        base = s.ops.substring(e["g"], a, b); half = (e["f"] + e["back"]) * e["lw"] / 2
        def line(off, width, mat):
            q = base.offset_curve(off) if abs(off) > 0.01 else base  # Positive offsets fall to the right of travel.
            for q in s.get_parts(q):
                c = np.asarray(q.coords)
                if len(c) < 2: continue
                m = q.interpolate(0.5, normalized=True)
                if cx * SIZE <= m.x < (cx + 1) * SIZE and cz * SIZE <= m.y < (cz + 1) * SIZE: g.strip(c, width, mat)
        if e["back"]:
            mid = half - e["f"] * e["lw"]; line(mid, 0.42, YELLOW)
            for k in range(1, e["f"]): line(mid + k * e["lw"], 0.14, DASH)
            for k in range(1, e["back"]): line(mid - k * e["lw"], 0.14, DASH)
        else:
            for k in range(1, e["f"]): line(-half + k * e["lw"], 0.15, DASH)
        if e["c"] <= 2 and e["hw"] - half > 0.2: line(half, 0.14, WHITE); line(-half, 0.14, YELLOW if not e["back"] else WHITE)
        if e["park"] and e["c"] <= 4: line(half, 0.1, WHITE); line(-half, 0.1, WHITE)
    inner = road.buffer(-0.25)
    for w in near(G["wt"], G["walks"], box):
        if w[1] != "crossing": continue
        q = s.LineString(w[3])
        m = q.interpolate(0.5, normalized=True)
        if not (cx * SIZE <= m.x < (cx + 1) * SIZE and cz * SIZE <= m.y < (cz + 1) * SIZE): continue
        for q in s.get_parts(q.intersection(inner)):
            if q.geom_type == "LineString" and q.length > 3: g.strip(s.simplify(q, 0.5).coords, 3.4, ZEBRA)
    # Buildings.
    own = [k for k in G["bt"].query(box) if cx * SIZE <= G["bc"][k].x < (cx + 1) * SIZE and cz * SIZE <= G["bc"][k].y < (cz + 1) * SIZE]
    bv, bn, bh, bz, bs, bf, be, bb = [], [], [], [], [], [], [], []
    bho, bhi, bhv = [0], [0], []
    for k in own:
        r, base, kind = G["ring"][k]
        for hole in G["bg"][k].interiors:
            coords = np.asarray(hole.coords)[:-1]
            bhv.append(np.rint((coords - (ox, oz)) * Q))
            bhi.append(bhi[-1] + len(coords))
        bho.append(len(bhv))
        bv.append(np.rint((r - (ox, oz)) * Q)); bn.append(len(r)); bh.append(round(G["bh"][k] * 10)); bz.append(G["bz"][k]); bs.append(G["seed"][k]); bf.append(G["flag"][k]); be.append(kind); bb.append(base)
    cat = lambda q, t: np.concatenate(q).astype(t) if q else np.zeros(0, t)
    if any(np.abs(v).max() > 32767 for v in bv + bhv) or any(n < 3 or n > 255 for n in bn):
        raise ValueError(f"Building outside packed range at {key}")
    ar = g.arrays()
    ar |= dict(bv=cat(bv, np.int16), bn=np.array(bn, np.uint8), bh=np.array(bh, np.uint16), bz=np.array(bz, np.uint8), bs=np.array(bs, np.uint16), bf=np.array(bf, np.uint8), be=cat(be, np.uint8), bb=cat(bb, np.uint16))
    if bhv:
        ar.update(bho=np.array(bho, np.uint32), bhi=np.array(bhi, np.uint32), bhv=cat(bhv, np.int16))
    pr = list(G["props"].get(key, []))
    # Furniture may not stand on the asphalt or inside a wall.
    if pr:
        xy = s.points([(p[1], p[2]) for p in pr]); hit = s.STRtree(xy)
        bad = set(G["bt"].query(xy, predicate="dwithin", distance=.5)[0])
        wet = set(hit.query(s.union_all([road.buffer(-0.1), water]), predicate="intersects"))
        pr = [p for i, p in enumerate(pr) if i not in bad and i not in wet]
    cars = [c for c in G["cars"].get(key, [])]
    if cars:
        xy = s.STRtree(s.points([(c[0], c[1]) for c in cars])); ok = set(xy.query(road.buffer(-0.7), predicate="intersects")); cars = [c for i, c in enumerate(cars) if i in ok]
    ar |= dict(pk=np.array([p[0] for p in pr], np.uint8), pp=np.rint((np.array([(p[1], p[2]) for p in pr] or np.zeros((0, 2))) - (ox, oz)) * Q).astype(np.int16), pr=np.array([p[3] % 256 for p in pr], np.uint8), ps=np.array([p[4] for p in pr], np.uint8),
               cp=np.rint((np.array([c[:2] for c in cars] or np.zeros((0, 2))) - (ox, oz)) * Q).astype(np.int16), cr=np.array([round(c[2] / math.tau * 65536) % 65536 for c in cars], np.uint16), cs=np.array([c[3] for c in cars], np.uint8))
    size = pack(G["out"] / f"c_{cx}_{cz}.bin", dict(cx=cx, cz=cz), **ar)
    return [cx, cz, len(own), int(ar["gi"].size // 3), len(ar["pk"]), len(cars), size, 0]


# ---------------------------------------------------------------- horizon
def horizon(OUT):
    import rasterio
    z = 8; n = 2**z; tiles = {}
    def elev(lon, lat):
        fx = (lon + 180) / 360 * n; r = math.radians(lat); fy = (1 - math.asinh(math.tan(r)) / math.pi) / 2 * n
        k = (int(fx), int(fy))
        if k not in tiles:
            f = MAP / f"terrain/{k[0]}/{k[1]}.png"; tiles[k] = rasterio.open(f).read().astype(float) if f.exists() else None
        t = tiles[k]
        if t is None: return 2240.0
        px, py = (fx - k[0]) * 256 - 0.5, (fy - k[1]) * 256 - 0.5; x, y = int(max(0, min(254, px))), int(max(0, min(254, py))); a, b = min(1, max(0, px - x)), min(1, max(0, py - y))
        q = lambda X, Y: t[0, Y, X] * 256 + t[1, Y, X] + t[2, Y, X] / 256 - 32768
        return (q(x, y) * (1 - a) + q(x + 1, y) * a) * (1 - b) + (q(x, y + 1) * (1 - a) + q(x + 1, y + 1) * a) * b
    bands = [(7e3, 16e3), (16e3, 28e3), (28e3, 46e3), (46e3, 82e3)]; A = 1440
    ang = np.zeros((len(bands), A), np.float32); top = np.zeros((len(bands), A), np.float32)
    for i in range(A):
        t = i / A * math.tau; dx, dz = math.sin(t), -math.cos(t)  # Bearing clockwise from north.
        for b, (r0, r1) in enumerate(bands):
            for r in np.arange(r0, r1, 350):
                h = elev(LON0 + dx * r / KX, LAT0 - dz * r / KZ); v = (h - 2245 - r * r / 1.48e7) / r
                if v > ang[b, i]: ang[b, i] = v; top[b, i] = h
    return pack(OUT / "horizon.bin", dict(bands=bands, samples=A), ang=ang.ravel(), top=top.ravel())


def planting_reserves(walks, bollards):
    """Non-asphalt travel corridors and points with fixed gameplay roles."""
    _, _, approaches, packed = registry()
    masks = [*bollards, *s.buffer(approaches.geometries, 3.5)]
    for kind, footway, _, xy in walks:
        if kind == "cycleway" or footway == "crossing" or kind == "steps":
            masks.append(s.LineString(xy).buffer(2.1 if footway == "crossing" else 1.7))
    # Sight corridor from the scenic fast-travel point to the fortress.
    for row in json.loads(gzip.decompress(packed))["landmarks"]:
        if row["id"] == "castillo_chapultepec":
            a, b = row["approach_point"], row["poi_marker"]
            masks.append(s.LineString([(a["x"], a["z"]), (b["x"], b["z"])]).buffer(9))

    # These data live in TS, outside both the OSM extract and the registry.
    src = ROOT / "src"
    config = (src / "core/config.ts").read_text()
    missions = src / "v2/missions"
    pins = re.findall(r"x:\s*(-?[\d.]+),\s*z:\s*(-?[\d.]+)", config +
                      (missions / "rides.ts").read_text() + (missions / "stories.ts").read_text())
    pins += re.findall(r"facing\((-?[\d.]+),\s*(-?[\d.]+)", config)
    pins += re.findall(r"\[(-?\d+),\s*(-?\d+)", (missions / "course.ts").read_text())
    masks.extend(s.buffer(s.points(np.asarray(pins, float)), 3.5))
    extras = (src / "world/furniture-place.ts").read_text().split("const EXTRA:")[1].split("];")[0]
    for x, z in re.findall(r'\["[^"]+",\s*(-?[\d.]+),\s*(-?[\d.]+)', extras):
        masks.append(s.Point(float(x), float(z)).buffer(3))
    for prop in json.loads((ROOT / "public/landmarks/landmarks.json").read_text())["props"]:
        radius = {"ecobici_dock": 6, "metrobus_estacion": 18, "acceso_metro": 5}.get(prop["id"], 3)
        for x, z, _, scale in prop["places"]:
            masks.append(s.Point(x, z).buffer(radius*scale + .6))
    return s.STRtree(masks)


class BakedCanopy(canopy.Canopy):
    """Read the final ring and triangle arrays, including courtyard holes."""
    def __init__(self, world, nodes, trunk_masks, walks):
        super().__init__(world=world, nodes=nodes, native=True)
        # Replace the standalone V2 masks, including both versions of the hill.
        self.landmarks = trunk_masks
        self.reserved = planting_reserves(walks, self.reserved.geometries)

    def _load(self, key):
        geo, ar = super()._load(key)
        if "bho" in ar:
            vertices = ar["bhv"].reshape(-1, 2)/Q + (np.array(key)+.5)*SIZE
            for i in np.flatnonzero(np.diff(ar["bho"])):
                holes = [vertices[ar["bhi"][h]:ar["bhi"][h+1]] for h in range(ar["bho"][i], ar["bho"][i+1])]
                geo["building"][i] = s.Polygon(geo["building"][i].exterior, holes)
        return geo, ar


def plant(geometry, out, rows, nodes, trunk_masks, walks):
    baker = BakedCanopy(geometry, nodes, trunk_masks, walks)
    for row in rows:
        key = cx, cz = tuple(row[:2])
        path = out / f"c_{cx}_{cz}.bin"
        meta, ar = canopy.unpack(geometry / path.name)
        trees = baker.chunk(key)
        updated = canopy.replace_trees(key, ar, trees)
        row[4] = len(updated["pk"])
        row[6] = pack(path, meta, **updated)
        row[7] = len(trees)


def replant(out):
    """Stage only tree edits against the current packed production surfaces."""
    index = (PUBLIC / "world.json").read_bytes()
    info = json.loads(index)
    if (not info.get("landmarkSubtraction") or set(map(tuple, info["chunks"])) != WORLD_KEYS
            or registry()[3] != (PUBLIC / "landmark_manifest.json.gz").read_bytes()):
        raise ValueError("Production world and planting registry disagree")
    data = load_map("roads", "nodes")
    walks = roads(data["roads"])[1]
    # Chapultepec's sculpted slope has its own canopy and path clearance.
    # Preserve the two final hill tiles. Their separate pass happens after
    # world.json counts city-wide plantings, so use the pre-hill totals here.
    hill = ROOT / "art/base/world"
    rows, hill_trees = [], 0
    for x, z in info["chunks"]:
        name = f"c_{x}_{z}.bin"
        if (hill / name).is_file():
            hill_trees += int(np.count_nonzero(canopy.unpack(hill / name)[1]["pk"] < 5))
            (out / name).write_bytes((PUBLIC / name).read_bytes())
        else:
            rows.append([x, z, 0, 0, 0, 0, 0, 0])
    plant(PUBLIC, out, rows, data["nodes"], registry()[1], walks)
    for name in ("graph.bin", "map.bin", "far.bin", "horizon.bin", "landmark_manifest.json.gz"):
        (out / name).write_bytes((PUBLIC / name).read_bytes())
    old = f'"trees":{info["stats"]["trees"]}'.encode()
    new = f'"trees":{hill_trees + sum(row[7] for row in rows)}'.encode()
    if index.count(old) != 1:
        raise ValueError("Expected a single tree total in the world index")
    (out / "world.json").write_bytes(index.replace(old, new))


def walk_flags(edges, bt):
    """Batch the same 6 m sidewalk clearance probes used by the graph."""
    # A sample is blocked iff the nearest final footprint is within 45 cm.
    lines = np.array([e["g"] for e in edges])
    widths = np.array([e["hw"] + 1.7 for e in edges])
    counts = np.maximum(0, np.ceil((s.length(lines) - 3.6) / 6).astype(int))
    owner = np.repeat(np.arange(len(edges)), counts)
    t = 2 + 6 * (np.arange(len(owner)) - np.repeat(np.cumsum(counts) - counts, counts))
    p = s.get_coordinates(s.line_interpolate_point(lines[owner], t))
    d = s.get_coordinates(s.line_interpolate_point(lines[owner], t + .5)) - p
    norm = np.linalg.norm(d, axis=1)
    normal = np.column_stack((-d[:, 1], d[:, 0])) * (widths[owner] / np.where(norm, norm, 1))[:, None]
    flags = np.zeros(len(edges), np.uint8)
    for bit, side in ((1, 1), (2, -1)):
        blocked = np.unique(bt.query(s.points(p + side * normal), predicate="dwithin", distance=.45)[0])
        blocked_counts = np.bincount(owner[blocked], minlength=len(edges))
        flags[(counts == 0) | (10 * blocked_counts < counts)] |= bit
    return flags


def bake(OUT, keys, full, start):
    def elapsed(phase):
        print(f"{phase}: {time.perf_counter()-start:.2f}s elapsed", flush=True)
    d = load_map("core", "roads", "areas", "nodes")
    exclusions, trunk_masks, approaches, mounts = registry()
    (OUT / "landmark_manifest.json.gz").write_bytes(mounts)
    rows = json.loads(gzip.decompress(mounts))["landmarks"]
    bg, bh, bid, use = building_geometry(d["core"], exclusions, approaches, rows)
    bt = s.STRtree(bg)
    elapsed("buildings")
    # Roads.
    rs, walks = roads(d["roads"]); nodes, edges = split(rs, bt); print("edges", len(edges), "nodes", len(nodes), flush=True)
    trim = defaultdict(float); count = Counter()
    for e in edges: count[e["a"]] += 1; count[e["b"]] += 1
    for e in edges:
        for n in (e["a"], e["b"]):
            if count[n] > 2: trim[n] = max(trim[n], e["hw"])
    et = s.STRtree([e["g"] for e in edges])
    areas, cover_trees = cover_index(d)
    elapsed("roads and cover")
    # Colonias.
    cols = [(nice(f["properties"]["nombre"]), local(s.from_geojson(json.dumps(f["geometry"])))) for f in features("colonias_cdmx")]
    cols = [(n, s.make_valid(g)) for n, g in cols if g.intersects(BOX.buffer(300))]; ct = s.STRtree([g for _, g in cols])
    def colonia(pts):
        out = np.full(len(pts), -1, int); a, b = ct.query(pts, predicate="intersects"); out[a] = b
        miss = np.nonzero(out == -1)[0]
        if len(miss): out[miss] = ct.query_nearest(pts[miss], all_matches=False)[1]
        return out
    names = [n for n, _ in cols]; cell = 32; gw, gh = math.ceil((X1 - X0) / cell), math.ceil((Z1 - Z0) / cell)
    gx, gz = np.meshgrid(X0 + (np.arange(gw) + 0.5) * cell, Z0 + (np.arange(gh) + 0.5) * cell); grid = colonia(s.points(gx.ravel(), gz.ravel()))
    grid[((gz >= JOIN) & ((gx < WEST) | (gx >= EAST))).ravel()] = len(names)
    names.append("")
    elapsed("colonias")
    # Facades. Each wall learns what stands in front of it.
    bc = s.point_on_surface(bg); zone = np.array([zone_of(names[i]) for i in colonia(bc)])
    reforma = s.union_all([e["g"] for e in edges if "Reforma" in e["name"] and e["c"] < 4] or [s.Point(0, 0)]).buffer(95); insurg = s.union_all([e["g"] for e in edges if "Insurgentes" in e["name"]] or [s.Point(0, 0)]).buffer(45)
    corp = s.intersects(reforma, bc) * 1 + s.intersects(insurg, bc) * 2
    rings, mids, outs, owner = [], [], [], []
    needed = neighbours(keys)
    focus = None
    if not full:
        focus = s.union_all([s.box(x*SIZE, z*SIZE, (x+1)*SIZE, (z+1)*SIZE) for x, z in needed]).buffer(60)
        s.prepare(focus)
    selected = np.arange(len(bg)) if full else np.flatnonzero(s.intersects(focus, bc))
    for k in selected:
        p = bg[k]
        c = np.asarray(p.exterior.coords)[:-1]
        n = np.roll(c, -1, 0); t = n - c; l = np.maximum(np.hypot(*t.T), 1e-6)[:, None]; o = np.column_stack((t[:, 1], -t[:, 0])) / l
        rings.append(c)
        for q in (0.18, 0.5, 0.82): mids.append(c + t * q + o * 0.55)
        outs.append(o); owner.append(np.full(len(c), k))
    m0, m1, m2 = (np.vstack(mids[i::3] or [np.empty((0, 2))]) for i in range(3))
    outs = np.vstack(outs or [np.empty((0, 2))])
    owner = np.concatenate(owner or [np.empty(0, int)])
    def cover(p):
        h = np.zeros(len(p)); a, b = bt.query(s.points(p), predicate="intersects"); ok = b != owner[a]; np.maximum.at(h, a[ok], bh[b[ok]]); return h
    nb = np.minimum(np.minimum(cover(m0), cover(m1)), cover(m2)); mine = bh[owner]
    axes = [e["g"] for e in edges if e["c"] != 7] + [s.LineString(w[3]) for w in walks if w[0] == "pedestrian" and len(w[3]) > 1]; half = np.array([e["hw"] for e in edges if e["c"] != 7] + [3.0] * (len(axes) - sum(e["c"] != 7 for e in edges)))
    axt = s.STRtree(axes); p = s.points(m1); pair, dist = axt.query_nearest(p, return_distance=True, all_matches=False, max_distance=45)
    street = np.zeros(len(m1), bool); ln = np.array(axes)[pair[1]]; foot = s.get_coordinates(s.line_interpolate_point(ln, s.line_locate_point(ln, p[pair[0]]))); v = foot - m1[pair[0]]; v /= np.maximum(np.hypot(*v.T), 1e-6)[:, None]
    street[pair[0]] = ((v * outs[pair[0]]).sum(1) > 0.45) & (dist - half[pair[1]] < 13)
    ray = s.linestrings(np.stack((m1 + outs * 0.2, m1 + outs * 5), 1)); a, b = bt.query(ray, predicate="intersects"); a = a[(b != owner[a]) & (bh[b] > mine[a] * 0.55)]; street[a] = False
    kind = np.where(nb >= mine - 0.4, 0, np.where(street, 2, np.where(mine > 24, 3, 1))); base = np.where(nb >= 2, nb, 0)
    # Courtyards and light wells get plain windows when they have air in front.
    air = np.ones(len(m1), bool); air[a] = False; kind = np.where((kind == 1) & air & (nb < 2), 3, kind); kind = np.where((kind == 2) & (nb >= 2) & (nb > mine * 0.5) & (mine < 24), 3, kind)
    # Suppress both sides of exactly shared edges from an oversized source,
    # including short cuts that the normal 55 cm party-wall probes can miss.
    duplicates = {i for i, n in Counter(bid).items() if n > 1}
    seams = {}
    at = 0; ring = {}
    for k, c in zip(selected, rings):
        ring[k] = (c, np.rint(base[at:at + len(c)] * 10), kind[at:at + len(c)])
        if bid[k] in duplicates:
            for j, (a, b) in enumerate(zip(c, np.roll(c, -1, 0))):
                edge = (bid[k], *sorted((tuple(a), tuple(b))))
                if edge in seams:
                    kind[[seams[edge], at+j]] = 0
                seams[edge] = at+j
        at += len(c)
    print("walls", Counter(kind.tolist()), flush=True)
    # Street furniture.
    props = defaultdict(list); cars = defaultdict(list); taken = set()
    colony = lambda x, z: names[grid[int(np.clip((z - Z0) // cell, 0, gh - 1)) * gw + int(np.clip((x - X0) // cell, 0, gw - 1))]]
    elapsed("facades")
    def put(k, x, z, rot=0.0, sc=1.0, gap=0):
        x, z = round(x * Q) / Q, round(z * Q) / Q
        if not (X0 < x < X1 and Z0 < z < Z1) or (z >= JOIN and not WEST <= x < EAST): return
        if gap:
            # Cell coordinates only identify a place at one grid spacing.
            # Otherwise a distant lamp can suppress a bench on a smaller grid.
            c = (gap, math.floor(x / gap), math.floor(z / gap))
            if c in taken: return
            taken.add(c)
        pt = s.Point(x, z)
        if (len(exclusions.query(pt, predicate="dwithin", distance=.8))
                or len(approaches.query(pt, predicate="dwithin", distance=1))): return
        props[(math.floor(x / SIZE), math.floor(z / SIZE))].append((k, x, z, round((rot % math.tau) / math.tau * 256), round(sc * 100)))
    def along(e, off, step, start):
        t = np.arange(start, e["len"] - start * .8, step)
        if not len(t): return
        points = s.get_coordinates(s.line_interpolate_point(e["g"], t))
        tangent = s.get_coordinates(s.line_interpolate_point(e["g"], t + .5)) - points
        norm = np.linalg.norm(tangent, axis=1)
        dx, dz = (tangent / np.where(norm, norm, 1)[:, None]).T
        yield from zip(points[:, 0] - dz * off, points[:, 1] + dx * off, dx, dz)
    for i, e in enumerate(edges):
        if focus is not None and not focus.intersects(e["g"]): continue
        rng = np.random.default_rng([2240, i])
        c = e["c"]; mx, mz = e["g"].interpolate(0.5, normalized=True).coords[0]; z = zone_of(colony(mx, mz)); st = trim[e["a"]] + 3.5; big = "Reforma" in e["name"] and c < 4
        if c == 7: continue
        for side in (1, -1):
            step = 24 if big else 30 if c < 4 else 36
            if c <= 5 and e["len"] > 20 and (big or c < 3 or (side > 0) == (i % 2 == 0)):
                for x, zz, dx, dz in along(e, side * (e["hw"] + 0.55), step, st + 4): put(REFORMA_LAMP if big or z == 0 else LAMP, x, zz, math.atan2(dz * side, -dx * side), 1, 11)
            if e["park"] and not e["ring"] and not big and "Constituci" not in e["name"]:
                for x, zz, dx, dz in along(e, side * (e["hw"] - 1.02), 5.7, trim[e["a"]] + 6):
                    if rng.random() < 0.66:
                        x, zz = round(x*Q)/Q, round(zz*Q)/Q
                        r = math.atan2(dx, dz) + (math.pi if side < 0 and e["back"] else 0); cars[(math.floor(x / SIZE), math.floor(zz / SIZE))].append((x, zz, r, int(rng.integers(0, 256))))
            if c <= 4 and e["len"] > 40 and rng.random() < (0.1 if z in (0, 1, 2, 3) else 0.05):
                for x, zz, dx, dz in along(e, side * (e["hw"] + 1.75), 1e9, st + 6): put(TACOS if rng.random() < 0.6 else TAMALES, x, zz, math.atan2(dz * side, -dx * side), 1, 9)
            if big:
                for x, zz, dx, dz in along(e, side * (e["hw"] + 2.4), 17, st + 6): put(BENCH if rng.random() < 0.6 else PLANTER, x, zz, math.atan2(dz * side, -dx * side), 1, 5)
    rng = np.random.default_rng(2240)
    for lon, lat, t in d["nodes"]:
        if t.get("highway") == "traffic_signals":
            x, z = (lon - LON0) * KX, (LAT0 - lat) * KZ; k = et.query_nearest(s.Point(x, z), all_matches=True)
            for e in [edges[q] for q in k][:2]:
                if e["c"] > 5 or e["g"].distance(s.Point(x, z)) > 1.5: continue
                t0 = e["g"].project(s.Point(x, z))
                if t0 < e["len"] * 0.5: continue
                p, q = e["g"].interpolate(max(0, t0 - 1)), e["g"].interpolate(t0); l = math.hypot(q.x - p.x, q.y - p.y) or 1; dx, dz = (q.x - p.x) / l, (q.y - p.y) / l; o = e["hw"] + 0.6
                put(SIGNAL, q.x - dz * o - dx * (trim[e["b"]] * 0.2), q.y + dx * o, math.atan2(-dx, -dz), 1, 8)
        elif t.get("amenity") == "bench": put(BENCH, (lon - LON0) * KX, (LAT0 - lat) * KZ, rng.uniform(0, 6.28), 1, 3)
    for i, w in enumerate(walks):
        q = s.LineString(w[3])
        if focus is not None and not focus.intersects(q): continue
        rng = np.random.default_rng([2241, i])
        if w[1] in ("", "sidewalk") and w[0] in ("footway", "pedestrian") and q.length > 24:
            for t in np.arange(8, q.length - 4, 26):
                p, r = q.interpolate(t), q.interpolate(t + 0.5); l = math.hypot(r.x - p.x, r.y - p.y) or 1; dx, dz = (r.x - p.x) / l, (r.y - p.y) / l
                put(BENCH if rng.random() < 0.55 else REFORMA_LAMP, p.x - dz * 2.1, p.y + dx * 2.1, math.atan2(dz, -dx), 1, 6)
    print("props", Counter(p[0] for v in props.values() for p in v), "cars", sum(map(len, cars.values())), flush=True)
    seed = [int.from_bytes(hashlib.blake2b(str(i).encode(), digest_size=2).digest(), "little") for i in bid]
    flag = (corp + np.array([4 if u == 3 else 0 for u in use])).astype(int)
    geometry = OUT / "geometry"
    geometry.mkdir()
    G.update(edges=edges, et=et, bt=bt, bg=bg, bh=bh, bc=bc, bz=zone, ring=ring,
             seed=seed, flag=flag, walks=walks, wt=s.STRtree([s.LineString(w[3]) for w in walks]),
             cover=cover_trees, approaches=approaches, trim={n: trim[n] for n in nodes.values()},
             props=props, cars=cars, out=geometry)
    elapsed("furniture")
    # Workers use the large spatial indexes in G by copy-on-write. On hosts
    # without fork, keep the indexes in this process instead of duplicating them.
    if "fork" in get_all_start_methods() and len(needed) > 1:
        with get_context("fork").Pool(min(3, len(needed))) as pool:
            rows = sorted(pool.imap_unordered(chunk, sorted(needed)))
    else:
        rows = sorted(map(chunk, sorted(needed)))
    elapsed(f"geometry for {len(rows)} chunks including context")
    # Graph.
    sn = sorted({e["name"] for e in edges if e["name"]}); si = {n: i + 1 for i, n in enumerate(sn)}; pos = np.zeros((len(nodes), 2), np.float32); off = [0]; pts = []; walk = []
    for e, f in zip(edges, walk_flags(edges, bt)):
        pos[e["a"]] = e["xy"][0]; pos[e["b"]] = e["xy"][-1]
        pts.append(e["xy"]); off.append(off[-1] + len(e["xy"]))
        if e["c"] > 6: f = 0
        walk.append(f | (4 if e["park"] else 0) | (8 if e["ring"] else 0))
    mb = []
    for f in features("transit_lines"):
        if f["properties"]["mode"] != "metrobus": continue
        best = max(s.get_parts(local(s.from_geojson(json.dumps(f["geometry"])))), key=lambda q: q.intersection(BOX).length)
        for q in s.get_parts(s.line_merge(best.intersection(BOX))):
            if q.length > 700: mb.append(dict(line=f["properties"]["short_name"], color=f["properties"]["color_hex"], pts=np.round(q.simplify(0.5).coords, 1).tolist()))
    col = lambda k, t: np.array([e[k] for e in edges], t)
    print("graph", pack(geometry / "graph.bin", dict(names=[""] + sn, metrobus=mb), node=pos.ravel(), a=col("a", np.uint16), b=col("b", np.uint16), cls=col("c", np.uint8), fwd=col("f", np.uint8), back=col("back", np.uint8), hw=np.array([round(e["hw"] * 20) for e in edges], np.uint8), lw=np.array([round(e["lw"] * 50) for e in edges], np.uint8), name=np.array([si.get(e["name"], 0) for e in edges], np.uint16), flag=np.array(walk, np.uint8), off=np.array(off, np.uint32), pts=np.vstack(pts).astype(np.float32).ravel()), "metrobus", [(m["line"], len(m["pts"])) for m in mb])
    elapsed("graph")
    rows = [row for row in rows if tuple(row[:2]) in keys]
    plant(geometry, OUT, rows, d["nodes"], trunk_masks, walks)
    (geometry / "graph.bin").replace(OUT / "graph.bin")
    elapsed(f"canopy and packing for {len(rows)} chunks")
    stats = dict(area_m2=round(BOX.area, 2), buildings=sum(r[2] for r in rows), trees=sum(r[7] for r in rows), roads=len(edges))
    print("counts", stats, "bytes", sum(r[6] for r in rows), flush=True)
    if not full:
        # A pilot has no bootable world index. The runtime join needs the whole
        # playable boundary, so provide separate membership and staging lists.
        index = dict(size=SIZE, bounds=[round(v, 1) for v in (X0, Z0, X1, Z1)],
                     chunks=sorted(WORLD_KEYS), stagedChunks=sorted(keys), stats=stats, landmarkSubtraction=True)
        (OUT / "pilot_index.json").write_text(json.dumps(index, separators=(",", ":")))
        return
    # Minimap.
    green = areas[GRASS] + areas[LAWN] + areas[PLANTING]
    water = areas[WATER]
    plazas = areas[PLAZA] + areas[CANTERA]
    def outline(gs, tol, least):
        o, xy = [0], []
        for g in polys(s.union_all(gs).simplify(tol)):
            if g.area < least: continue
            c = np.asarray(g.exterior.coords); xy.append(c); o.append(o[-1] + len(c))
        return np.array(o, np.uint32), (np.vstack(xy) if xy else np.zeros((0, 2))).astype(np.float32).ravel()
    go, gp = outline(green, 1.5, 250); wo, wp = outline(water, 1.0, 60); po, pp = outline(plazas, 1.0, 300); print("map", pack(OUT / "map.bin", {}, go=go, gp=gp, wo=wo, wp=wp, po=po, pp=pp))
    # Skyline.
    d.update(load_map("ring"))
    fg = local(s.from_geojson([json.dumps(r[1]) for r in d["ring"]])); fh = np.array([r[0] for r in d["ring"]]); score = np.sqrt(s.area(fg)) * fh ** 1.3; k = np.argsort(-score)[:15000]; k = k[fh[k] > 5]
    c = s.get_coordinates(s.minimum_rotated_rectangle(fg[k])).reshape(-1, 5, 2); e1, e2 = c[:, 1] - c[:, 0], c[:, 2] - c[:, 1]; mid = (c[:, 0] + c[:, 2]) / 2; w, dd = np.hypot(*e1.T), np.hypot(*e2.T)
    print("far", len(k), pack(OUT / "far.bin", {}, box=np.column_stack((mid, w, dd, np.arctan2(e1[:, 1], e1[:, 0]), fh[k])).astype(np.float32).ravel()))
    print("horizon", horizon(OUT))
    (OUT / "world.json").write_text(json.dumps(dict(size=SIZE, landmarkSubtraction=True, stats=stats, bbox=REG["bbox"], outline=np.round(BOX.exterior.coords, 2).tolist(), bounds=[round(v, 1) for v in (X0, Z0, X1, Z1)], chunks=sorted([r[0], r[1]] for r in rows), colonias=names, grid=dict(x=X0, z=Z0, w=gw, h=gh, cell=cell, data=rle(grid))), ensure_ascii=False, separators=(",", ":")))


WORLD_KEYS = {(x, z) for x in range(math.floor(X0 / SIZE), math.ceil(X1 / SIZE))
              for z in range(math.floor(Z0 / SIZE), math.ceil(Z1 / SIZE))
              if z < SOUTH["from_row"] or WEST <= x * SIZE < EAST}


def neighbours(keys):
    return {(x + dx, z + dz) for x, z in keys
            for dx in (-1, 0, 1) for dz in (-1, 0, 1)} & WORLD_KEYS


def parse_chunks(value):
    try:
        nums = [int(n) for n in value.split(",")]
    except ValueError:
        raise argparse.ArgumentTypeError("Expected comma-separated integer cx,cz pairs") from None
    if len(nums) % 2: raise argparse.ArgumentTypeError("Incomplete cx,cz pair")
    keys = set(zip(nums[::2], nums[1::2]))
    if keys - WORLD_KEYS: raise argparse.ArgumentTypeError(f"Outside the world: {sorted(keys - WORLD_KEYS)}")
    return keys


def main():
    start = time.perf_counter()
    parser = argparse.ArgumentParser(description="Bake the complete world or selected chunks in staging.")
    parser.add_argument("--chunks", type=parse_chunks, metavar="CX,CZ,...",
                        help="Selected pairs, e.g. --chunks=-8,-3,-8,-4. Stage in a separate --out-dir.")
    parser.add_argument("--with-halo", action="store_true", help="Also emit adjacent chunks for cross-seam QA.")
    parser.add_argument("--out-dir", type=Path, default=ROOT / ".cache/world", help="Destination, default .cache/world")
    parser.add_argument("--trees-only", action="store_true", help="Replant public/world in staging, preserving handcrafted castle tiles")
    args = parser.parse_args()
    dest = args.out_dir.resolve()
    full = args.chunks is None
    if args.trees_only and (not full or args.with_halo or dest.is_relative_to(PUBLIC.resolve())):
        parser.error("--trees-only requires a full, separate --out-dir")
    if not full and dest.is_relative_to(PUBLIC.resolve()):
        parser.error("A partial bake requires an output directory outside public/world")
    keys = WORLD_KEYS if full else neighbours(args.chunks) if args.with_halo else args.chunks
    dest.mkdir(parents=True, exist_ok=True)
    # Build all geometry and halos in isolation. Publish the index last, and
    # never touch any unrelated chunk when selecting a subset.
    with TemporaryDirectory(prefix=".bake-", dir=dest) as scratch:
        stage = Path(scratch)
        if args.trees_only:
            replant(stage)
        else:
            bake(stage, keys, full, start)
        index = "world.json" if full else "pilot_index.json"
        files = {f"c_{x}_{z}.bin" for x, z in keys} | {"graph.bin", "landmark_manifest.json.gz"}
        if full: files.update(("far.bin", "map.bin", "horizon.bin"))
        for name in sorted(files): (stage / name).replace(dest / name)
        (stage / index).replace(dest / index)
        if full and not args.trees_only:
            for f in dest.glob("c_*.bin"):
                if f.name not in files: f.unlink()
    print(f"{len(keys)} chunks in {time.perf_counter()-start:.2f}s -> {dest}", flush=True)


def rle(a):
    o = []
    for v in a.tolist():
        if o and o[-2] == v: o[-1] += 1
        else: o += [v, 1]
    return o


if __name__ == "__main__":
    main()
