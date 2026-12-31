"""Read the clipped, non-executable map inputs that ship with the repository."""
import gzip
import json
import os
from pathlib import Path

from shapely.geometry import mapping, shape

ROOT = Path(__file__).resolve().parents[1]
MAP = Path(os.environ.get("CDMX_MAP", ROOT / "map"))
LANDMARKS = MAP / "landmarks"


def read_layer(layer):
    with gzip.open(MAP / (layer + ".jsonl.gz"), "rt", encoding="utf8") as stream:
        for line in stream:
            row = json.loads(line)
            if layer == "areas":
                yield None, row[0], shape(row[1])
            else:
                yield row


def load_map(*names):
    return {name: list(read_layer(name)) for name in names}


def features(layer):
    with gzip.open(MAP / (layer + ".geojson.gz"), "rt", encoding="utf8") as stream:
        return json.load(stream)["features"]


def read_registry():
    with gzip.open(LANDMARKS / "landmark_manifest.json.gz", "rb") as stream:
        return stream.read()


# Publish only map inputs that are needed for geometry and rendering.
ROAD_FIELDS = "highway tunnel indoor layer area footway name service access oneway junction lanes".split()
AREA_FIELDS = ("landuse natural leisure amenity surface indoor location layer building area sport "
               "parking landcover garden:type area:highway highway place name").split()


def subset(tags, keys):
    return {k: tags[k] for k in keys if k in tags}


def export_layers(folder, osm, core, ring):
    """Convert a new local extract to the same format, for review in staging."""
    folder.mkdir(parents=True, exist_ok=True)
    layers = {
        "roads": ((way, subset(t, ROAD_FIELDS), path) for way, t, path in osm.roads),
        "areas": ((subset(t, AREA_FIELDS), mapping(g)) for _, t, g in osm.areas),
        "nodes": ((x, y, subset(t, ("highway", "natural", "amenity"))) for x, y, t in osm.nodes
                  if t.get("natural") == "tree" or t.get("highway") == "traffic_signals" or t.get("amenity") == "bench"),
        "core": core,
        "ring": ring,
    }
    for name, records in layers.items():
        with (folder / (name + ".jsonl.gz")).open("wb") as raw:
            with gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0, compresslevel=6) as stream:
                for row in records:
                    stream.write((json.dumps(row, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode())
