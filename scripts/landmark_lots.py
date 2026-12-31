"""Identify landmark stand-ins in the source extract before mesh clipping.

Run python scripts/landmark_lots.py report.json with the bake environment
to list explicit and inferred IDs, overlap fractions and affected chunks.
"""
import gzip
import json
from pathlib import Path

import numpy as np
import shapely as s

from extract import local
from map_inputs import LANDMARKS, read_layer

# The source archive splits the cathedral complex into separate records.
# Its catalog lists the nave and Sagrario only. The atrium and side annexes
# below were verified on the packed map and in the Zócalo approach view.
EXTRA_PARTS = {
    "catedral_metropolitana": (1330744, 1330745, 1330757, 1330759, 1330760, 1330763),
    # West stand recorded separately inside the stadium source polygon.
    "estadio_olimpico_unam": (699177,),
}

# Only infer ownership where no explicit replacement list exists. At least half
# of the source polygon, excluding courtyard holes, must be inside one site.
MIN_SHARE = 0.50


def replacements(core, rows, exclusions, size, geo):
    heroes = json.loads((LANDMARKS / "catalogue.json").read_text())
    ids = {h["id"]: h["ids"] for h in heroes}
    owners = {fid: h["id"] for h in rows for fid in ids.get(h["id"], [])}
    for h in rows:
        for fid in EXTRA_PARTS.get(h["id"], ()):
            owners[fid] = h["id"]
    explicit = set(owners)
    missing = [i for i, h in enumerate(rows) if not ids.get(h["id"]) and h["id"] not in EXTRA_PARTS]
    invalid = ~s.is_valid(geo)
    geo = geo.copy()
    geo[invalid] = s.make_valid(geo[invalid])
    area = s.area(geo)
    tree = s.STRtree(geo)
    candidates = []
    for i in missing:
        site, footprint = rows[i]["id"], exclusions.geometries[i]
        for j in sorted(tree.query(footprint, predicate="intersects")):
            fid, height = core[j][:2]
            if fid in explicit or area[j] < 9 or height < 2.2:
                continue
            share = footprint.intersection(geo[j]).area / area[j]
            if share <= 0:
                continue
            candidates.append(dict(id=site, building=fid, share=share, area=area[j], height=height))
            if share >= MIN_SHARE:
                owners[fid] = site
    affected = set()
    for j, c in enumerate(core):
        if c[0] in owners:
            x0, z0, x1, z1 = np.floor(np.asarray(geo[j].bounds) / size).astype(int).tolist()
            affected.update((x, z) for x in range(x0, x1 + 1) for z in range(z0, z1 + 1))
    return dict(explicit=len(explicit), owners=owners, threshold=MIN_SHARE,
                unlisted=[rows[i]["id"] for i in missing], candidates=candidates,
                affected=sorted(affected))


if __name__ == "__main__":
    import sys
    import bake_city as b

    core = list(read_layer("core"))
    masks, _, _, packed = b.registry()
    rows = json.loads(gzip.decompress(packed))["landmarks"]
    geo = local(s.from_geojson([json.dumps(c[4]) for c in core]))
    result = replacements(core, rows, masks, b.SIZE, geo)
    keys = {tuple(k) for k in result["affected"]} & b.WORLD_KEYS
    result["chunks"] = sorted(b.neighbours(keys))
    Path(sys.argv[1]).write_text(json.dumps(result, indent=2))
    print(len(keys), "affected chunks plus halo", len(result["chunks"]))


def building_masks(rows, exclusions):
    """Buildings stop at the edge of a closed court or authored low platform.

    The 30 cm solid cutoff in the walkable model omits surfaces such as
    Camino Real's 24 cm arrival court. The floor file holds projections of
    horizontal solid faces 2–30 cm above the local origin that met buildings
    in this registry. Keep the original holes for walking and planting.
    """
    floors = json.loads(Path(__file__).with_name("landmark_floors.json").read_text())
    result = []
    for row, mask in zip(rows, exclusions.geometries):
        shells = [s.Polygon(part.exterior) for part in mask.geoms]
        if row["id"] in floors:
            shells.append(s.geometry.shape(floors[row["id"]]))
        result.append(s.union_all(shells))
    return s.STRtree(result)
