"""Run from repo root with NumPy, SciPy, Shapely 2 and Node.
Original procedural relief. Only inputs are the game's own 3.0.3 geometry
and canopy. No external height data. Coordinates are local east, south.
"""

import gzip
import json
import struct
import subprocess
from pathlib import Path

import numpy as np
import shapely as sh
from scipy.interpolate import CubicSpline
from scipy.spatial import Delaunay, cKDTree

BASE = Path("art/base")
catalogue = Path("public/landmarks/landmarks.json")
castle = next(h for h in json.loads(catalogue.read_text())["heroes"] if h.get("hill"))
origin = np.array([castle["x"], castle["z"]])
bridge = ["node", "scripts/chapultepec-glb.mjs"]


def original(path):
    return gzip.decompress((BASE / path.relative_to("public")).read_bytes())


def deck(tris):
    # The castle's own terrace floor among the triangles we keep. The ramp
    # must not repeat it: two floors at the same height flicker.
    level = (np.ptp(tris[:, :, 1], axis=1) < 0.02) & (abs(tris[:, :, 1].mean(axis=1) - 43) < 0.011)
    return sh.union_all([sh.Polygon(t[:, [0, 2]]) for t in tris[level]])


# Pin both ends, keeping the last few metres level inside the gate.
guide = np.array(
    [[26.6, 36.5], [29.8, 45], [39, 58], [58, 62], [93, 52], [129, 45], [154, 33], [171, 13], [182, 4]]
)
length = np.r_[0, np.cumsum(np.linalg.norm(np.diff(guide, axis=0), axis=1))]
spline = CubicSpline(length, guide, bc_type="natural")
steps = np.linspace(0, length[-1], 97)
route = spline(steps)
normal = spline(steps, 1)[:, ::-1] * [1, -1]
normal /= np.linalg.norm(normal, axis=1)[:, None]
height = np.interp(steps, [0, 3, 8, steps[-1] - 6, steps[-1]], [43, 43, 42.25, 0.97, -0.09])
path = sh.LineString(route)
rng = np.random.default_rng(72371)


def relief(source):
    # Use the foot and the masonry base as hard constraints. Vary the
    # slope in between with broad spurs and fractured bands of exposed rock.
    low = source[:400].reshape(-1, 3)
    rock = source[400:480].reshape(-1, 3)
    foot = sh.MultiPoint(low[low[:, 1] == 0][:, [0, 2]]).convex_hull
    fort = sh.MultiPoint(rock[rock[:, 1] == 26.5][:, [0, 2]]).convex_hull
    xz = np.mgrid[-125:188:3.7, -122:120:3.7].reshape(2, -1).T
    xz += rng.uniform(-1.28, 1.28, xz.shape)
    p = sh.points(xz)
    xz = xz[(sh.distance(p, foot) < 6) & (sh.distance(p, path) > 4.8) & ~sh.contains(fort.buffer(-5), p)]
    p = sh.points(xz)
    x, z = xz.T
    d = sh.distance(p, fort)
    a = sh.distance(p, foot.boundary) * sh.contains(foot, p)
    t = a / np.maximum(0.01, a + d)
    ridges = (
        np.sin(0.093 * x + 0.11 * z) + 0.68 * np.cos(0.15 * z - 0.04 * x) + 0.36 * np.sin(0.38 * x - 0.14 * z)
    )
    noise = rng.normal(0, 0.52, len(x))
    y = 30.3 * t**1.16 + (ridges * 2.6 + noise) * np.sin(np.pi * t)
    y += 0.65 * np.sin(y * 1.12) * t
    y = np.clip(y - 0.38, -0.38, 31.6)
    # Cut and fill both banks. The paved strip shares its edge vertices
    # with the surrounding land, so there is no second floor under the road.
    dist = sh.distance(p, path)
    near = np.interp(sh.line_locate_point(path, p), steps, height)
    blend = np.clip((dist - 4) / 13, 0, 1)
    y = y * blend + (near - 0.42) * (1 - blend)
    rock_mix = np.clip((t - 0.32) * 1.25 + ridges * 0.28 + noise * 0.21, 0, 1)[:, None]
    color = (1 - rock_mix) * [17, 27, 9] + rock_mix * [48, 37, 30]
    color *= np.clip(1 + noise * 0.38, 0.53, 1.32)[:, None]
    count = len(xz)
    xz = np.vstack((xz, route - 4 * normal, route + 4 * normal))
    y = np.r_[y, height, height]
    color = np.vstack((color, np.tile([44, 39, 28], (2 * len(route), 1))))
    mesh = Delaunay(xz)
    # CCW in plan faces down in Three.
    faces = mesh.simplices[:, ::-1]
    center = sh.points(xz[faces].mean(axis=1))
    use = (sh.distance(path, center) >= 3.99) & ~sh.contains(fort.buffer(-3), center)
    faces = faces[use & (y[faces].max(axis=1) > -0.15)]
    xyz = np.column_stack((xz[:, 0], y, xz[:, 1]))
    norms = np.zeros_like(xyz)
    u, v, w = xyz[faces].transpose(1, 0, 2)
    slope = np.cross(v - u, w - u)
    for j in range(3):
        np.add.at(norms, faces[:, j], slope)
    norms /= np.maximum(0.001, np.linalg.norm(norms, axis=1)[:, None])
    norms[count:] = [0, 1, 0]
    norms[np.linalg.norm(norms, axis=1) < 0.5] = [0, 1, 0]
    return fort, xyz, color.astype(int), norms, faces


def bake(lod):
    args = bridge + (["--lod"] if lod else [])
    src = np.array(json.loads(subprocess.check_output(args + ["--read"])))
    # In the pinned GLBs the hillside precedes the fort. The old giant
    # steps and pyramidal trees are the last components of each mesh.
    start, end = (320, 4110) if lod else (400, 18620)
    assert len(src) == (4576 if lod else 20316) and src[start, 0, 1] == 26.5
    pts, colors, normals, faces = [a.tolist() for a in terrain]
    panels = [0] * len(pts)
    floor = deck(src[start:end])
    # Triangles for the height field only, and those it must not see.
    ghost, hidden = [], []

    def face(v, color, panel=0, soft=None):
        n = np.cross(v[1] - v[0], v[2] - v[0])
        if np.linalg.norm(n) < 1e-6:
            return
        first = len(pts)
        # Rounded shapes pass one normal per corner; everything else is flat.
        normals.extend([(n / np.linalg.norm(n)).tolist()] * len(v) if soft is None else np.array(soft).tolist())
        pts.extend(np.array(v).tolist())
        panels.extend([panel] * len(v))
        colors.extend([color] * len(v))
        for j in range(2, len(v)):
            faces.append([first, first + j - 1, first + j])

    def strip(k, u, v, low, high, color, panel=0):
        def point(i, offset, rise):
            a, b = route[i] + offset * normal[i]
            return np.array([a, height[i] + rise, b])

        quad = [point(k, u, low), point(k + 1, u, low), point(k + 1, v, high), point(k, v, high)]
        flat = sh.Polygon([(p[0], p[2]) for p in quad])
        if u == v or not flat.intersects(floor):
            return face(quad, color, panel)
        # A floor band on the terrace: keep only what lies beyond its edge.
        ghost.extend([[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]])
        rest = flat.difference(floor)
        for part in getattr(rest, "geoms", [rest]):
            if part.area < 1e-4:
                continue
            pieces = [part] if part.convex_hull.area - part.area < 1e-6 else [
                p for p in sh.delaunay_triangles(part).geoms if part.contains(p.representative_point())
            ]
            for piece in pieces:
                ring = np.array(sh.geometry.polygon.orient(piece, -1).exterior.coords[:-1])
                run = route[k + 1] - route[k]
                where = np.clip((ring - route[k]) @ run / (run @ run), 0, 1)
                rise = height[k] + low + where * (height[k + 1] - height[k])
                out = np.c_[ring[:, 0], rise, ring[:, 1]]
                for q in quad:
                    out[np.linalg.norm(out[:, [0, 2]] - q[[0, 2]], axis=1) < 1e-6] = q
                if np.cross(out[1] - out[0], out[2] - out[0])[1] < 0:
                    out = out[::-1]
                face(out, color, panel)

    # The balustrade was continuous across the old stairhead. Clip just
    # the gate opening, preserving both ends of every long parapet segment.
    keep = []
    for i in range(start, end):
        v = src[i]

        def cross(a):
            return (a[0] - 27.3) * 0.937 - (a[2] - 38.4) * 0.348

        along = (v[:, 0] - 27.3) * 0.348 + (v[:, 2] - 38.4) * 0.937
        if (
            v[:, 1].max() <= 43
            or abs(along).max() > 1.3
            or min(map(cross, v)) > 3.75
            or max(map(cross, v)) < -3.75
        ):
            keep.append(i)
            continue
        for sign in [-1, 1]:
            clipped = []
            for a, b in zip(v, np.roll(v, -1, axis=0)):
                da, db = sign * cross(a) - 3.75, sign * cross(b) - 3.75
                if da >= 0:
                    clipped.append(a)
                if (da >= 0) != (db >= 0):
                    clipped.append(a + (b - a) * da / (da - db))
            if len(clipped) >= 3:
                face(clipped, [116, 93, 67])

    # Broken basalt ledges in groups along the steeper banks. They use
    # the ordinary stone surface, and the same hulls for both LODs.
    basalt = np.random.default_rng(1305)
    for x, y, z in terrain[0]:
        p = sh.Point(x, z)
        gap = p.distance(path)
        if not 2 < y < 29 or gap < 8 or p.distance(fort) < 5:
            continue
        band = np.sin(x * 0.18 + z * 0.13) + np.cos(z * 0.31 - x * 0.09)
        if band < 0.65 or basalt.random() > (0.31 if gap < 22 else 0.11):
            continue
        for _ in range(3):
            width = basalt.uniform(0.65, 2.3)
            angle = np.arange(6) * np.pi / 3 + basalt.uniform(-0.4, 0.4)
            disk = np.c_[np.cos(angle), np.sin(angle)] * width
            center = [x, z] + basalt.uniform(-1.25, 1.25, 2)
            low = center + disk * basalt.uniform(0.86, 1.25, (6, 1))
            cap = center + disk * basalt.uniform(0.46, 0.96, (6, 1))
            if sh.distance(sh.points(low), path).min() < 4.75:
                continue
            shade = int(basalt.uniform(19, 41))
            base = np.c_[low[:, 0], np.full(6, y - width * 1.9), low[:, 1]]
            top = np.c_[cap[:, 0], y + width * (0.53 + np.sin(angle) * 0.25), cap[:, 1]]
            for j in range(6):
                face([base[j - 1], top[j - 1], top[j], base[j]], [shade, shade - 4, shade - 7])
            face(top[::-1], [shade + 8, shade + 4, shade - 1])

    # Boulders and low scrub on the open slope beside the foot of the ramp.
    # Solid shapes inside the model: they cost a few triangles and no leaves.
    scrub = np.random.default_rng(4107)
    hidden.append(len(faces))
    for x, y, z in terrain[0]:
        p = sh.Point(x, z)
        gap = p.distance(path)
        if path.project(p) < length[-1] - 46 or not 5.6 <= gap <= 26 or not 0.25 < y < 14 or scrub.random() > 0.46:
            continue
        rocks = scrub.random() < 0.4
        for _ in range(int(scrub.integers(2, 5))):
            width = scrub.uniform(0.45, 1.15) if rocks else scrub.uniform(0.38, 0.85)
            angle = np.arange(6) * np.pi / 3 + scrub.uniform(-0.4, 0.4)
            disk = np.c_[np.cos(angle), np.sin(angle)] * width
            center = [x, z] + scrub.uniform(-1.7, 1.7, 2)
            low = center + disk * scrub.uniform(0.85, 1.2, (6, 1))
            if sh.distance(sh.points(low), path).min() < 4.9:
                continue
            base = np.c_[low[:, 0], np.full(6, y - width * 1.2), low[:, 1]]
            if rocks:
                cap = center + disk * scrub.uniform(0.45, 0.9, (6, 1))
                shade = int(scrub.uniform(24, 44))
                top = np.c_[cap[:, 0], y + width * (0.45 + np.sin(angle) * 0.22), cap[:, 1]]
                for j in range(6):
                    face([base[j - 1], top[j - 1], top[j], base[j]], [shade, shade - 4, shade - 7])
                face(top[::-1], [shade + 8, shade + 4, shade - 1])
                continue
            # A rounded bush: a wide belly, a narrower shoulder and a small crown,
            # shaded as one soft mound.
            tall = width * scrub.uniform(0.9, 1.35)
            green = np.array([13, 27, 8]) * scrub.uniform(0.8, 1.2)
            belly = center + disk * scrub.uniform(0.95, 1.2, (6, 1))
            shoulder = center + disk * scrub.uniform(0.55, 0.8, (6, 1))
            ring1 = np.c_[belly[:, 0], y + tall * scrub.uniform(0.28, 0.42, 6), belly[:, 1]]
            ring2 = np.c_[shoulder[:, 0], y + tall * scrub.uniform(0.78, 0.95, 6), shoulder[:, 1]]
            crown = np.array([center[0], y + tall * 1.05, center[1]])
            heart = np.array([center[0], y + tall * 0.2, center[1]])

            def out(*corners):
                d = np.array(corners) - heart
                return d / np.linalg.norm(d, axis=1)[:, None]

            for j in range(6):
                skirt = [base[j - 1], ring1[j - 1], ring1[j], base[j]]
                side = [ring1[j - 1], ring2[j - 1], ring2[j], ring1[j]]
                cap = [ring2[j - 1], crown, ring2[j]]
                face(skirt, (green * 0.7).astype(int).tolist(), soft=out(ring1[j - 1], ring1[j - 1], ring1[j], ring1[j]))
                face(side, green.astype(int).tolist(), soft=out(*side))
                face(cap, (green * 1.15).astype(int).tolist(), soft=out(*cap))
    hidden.append(len(faces))

    for i in range(len(route) - 1):
        # Separate warm paving, a dark gutter and a stone parapet with
        # projecting coping. The central 7 m have no collision obstacles.
        shade = int(79 + 5 * np.cos(i * 2.43))
        strip(i, -4, 4, 0, 0, [shade, shade - 16, shade - 31])
        if not lod:
            # Narrow paving bands follow the grade.
            for k in [-1.93, 1.93]:
                strip(i, k - 0.085, k + 0.085, 0.009, 0.009, [52, 44, 36])
        for side in [-1, 1]:
            a, b = sorted([side * 3.55, side * 3.96])
            strip(i, a, a, -0.22, 0.76, [57, 42, 32])
            strip(i, a, b, 0.76, 0.76, [120, 98, 71])
            strip(i, b, b, 0.76, -0.22, [53, 40, 32])
            if not lod:
                l, r = sorted([3.23 * side, 3.56 * side])
                strip(i, l, r, 0.012, 0.012, [52, 43, 33])
                strip(i, a - 0.045, b + 0.045, 0.78, 0.78, [145, 116, 80])
                strip(i, a - 0.045, a - 0.045, 0.66, 0.78, [122, 97, 68])
                strip(i, b + 0.045, b + 0.045, 0.78, 0.66, [122, 97, 68])
            if i % 8 == 3:
                strip(i, a - 0.01, a - 0.01, 0.39, 0.56, [196, 138, 69], -6)
                strip(i, b + 0.01, b + 0.01, 0.56, 0.39, [196, 138, 69], -6)
    subprocess.run(
        args,
        input=json.dumps(
            dict(keep=keep, points=pts, normals=normals, colors=colors, panels=panels, faces=faces)
        ).encode(),
        check=True,
    )
    print("LOD" if lod else "Detail", len(keep) + len(faces), "triangles")
    ground = np.array(pts)[np.array(faces[: hidden[0]] + faces[hidden[1] :])]
    return np.concatenate((ground, np.array(ghost).reshape(-1, 3, 3)))


def plant(tris):
    # Pre-stream canopy placement uses fields.bin. Seed it from the new
    # skin, never from parapets, platforms, tree crowns or roofs.
    f = castle["field"]
    file = Path("public/landmarks/fields.bin")
    data = bytearray(original(file))
    field = np.frombuffer(data, "u1", f["w"] * f["h"], f["at"]).reshape(f["h"], f["w"])
    field.fill(0)
    for t in tris:
        x, z = t[:, [0, 2]].T + (origin - [f["x"] + 0.5, f["z"] + 0.5])[:, None]
        u, v = x[1:] - x[0], z[1:] - z[0]
        det = u[0] * v[1] - u[1] * v[0]
        if det >= -1e-6 or x.min() >= f["w"] or z.min() >= f["h"] or x.max() < 0 or z.max() < 0:
            continue
        j, i = np.mgrid[
            max(0, int(z.min())) : min(f["h"], int(z.max()) + 1),
            max(0, int(x.min())) : min(f["w"], int(x.max()) + 1),
        ]
        a = ((i - x[0]) * v[1] - (j - z[0]) * u[1]) / det
        b = ((j - z[0]) * u[0] - (i - x[0]) * v[0]) / det
        mask = (a >= 0) & (b >= 0) & (a + b <= 1)
        y = np.maximum(0, np.rint(((1 - a - b) * t[0, 1] + a * t[1, 1] + b * t[2, 1]) / f["scale"]))
        field[j[mask], i[mask]] = np.maximum(field[j[mask], i[mask]], y[mask])
    file.write_bytes(gzip.compress(data, 9, mtime=0))
    # Preserve the baked canopy except on the path. Reuse game trees in
    # clusters where the old cones left bald slopes.
    for cx in (-4, -3):
        file = Path(f"public/world/c_{cx}_1.bin")
        raw = original(file)
        at = struct.unpack_from("<I", raw)[0] + 4
        header = json.loads(raw[4:at])
        arrays = {
            k: np.frombuffer(raw, dtype, n, at + off) for k, (dtype, off, n) in header["arrays"].items()
        }
        offset = np.array([(cx + 0.5) * 512, 768]) - origin
        xz = arrays["pp"].reshape(-1, 2) / 50 + offset
        remove = (arrays["pk"] < 5) & (sh.distance(sh.points(xz), path) < 6.3)
        trees = cKDTree(xz[(arrays["pk"] < 5) & ~remove])
        extra = []
        for p in rng.uniform([-118, -114], [176, 111], (1100, 2)):
            if abs(p[0] - offset[0]) >= 256 or trees.query(p)[0] < 5.6:
                continue
            i, j = (p + origin - [f["x"], f["z"]]).astype(int)
            if (
                not 2 < field[j, i] * f["scale"] < 29
                or sh.Point(p).distance(path) < 7
                or sh.Point(p).distance(fort) < 5
            ):
                continue
            if any(np.linalg.norm(p - q) < 5 for q in extra):
                continue
            extra.append(p)
        print(file, "cleared", remove.sum(), "planted", len(extra))
        for k, values in dict(
            pp=np.rint((np.array(extra).reshape(-1, 2) - offset) * 50).flatten(),
            pk=rng.choice([0, 1, 3], len(extra), p=[0.08, 0.55, 0.37]),
            pr=rng.integers(0, 256, len(extra)),
            ps=rng.integers(52, 99, len(extra)),
        ).items():
            a = arrays[k]
            arrays[k] = np.r_[a[~np.repeat(remove, 2 if k == "pp" else 1)], values].astype(a.dtype)
        body = bytearray()
        for k, a in arrays.items():
            body.extend(bytes(-len(body) % 4))
            header["arrays"][k][1:] = len(body), len(a)
            body.extend(a.tobytes())
        head = json.dumps(header, separators=(",", ":")).encode()
        head += b" " * (-len(head) % 4)
        file.write_bytes(gzip.compress(struct.pack("<I", len(head)) + head + body, 9, mtime=0))


fort, *terrain = relief(np.array(json.loads(subprocess.check_output(bridge + ["--read"]))))
plant(bake(False))
bake(True)
print("Route length", length[-1])
print(json.dumps(np.round((route + origin)[::-1], 3).tolist()))
