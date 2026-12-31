# Una cuadra a la vez / Editing the city

Para jugar o cambiar las misiones basta con `npm ci` y `npm run dev`. El juego carga las 362 piezas de [public/world](../public/world). Los archivos de esta carpeta sirven para editar o regenerar el mapa. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) · [Fuentes y atribuciones](../CREDITS.md).

## Mover un puesto / Move a taco stand

Prueba el editor de calle desde la raíz del proyecto. La primera orden muestra los objetos del sector 1,1. La segunda mueve el puesto 62 medio metro al este y guarda una copia en `.cache/street/c_1_1.bin`. El juego queda intacto. Los últimos dos números son los desplazamientos en metros hacia el este y el sur. Usa números negativos para el oeste y el norte.

```sh
node scripts/street.mjs list 1 1
node scripts/street.mjs move 1 1 62 0.5 0
```

To try a local change in the game, start with a clean copy of that tile. Copy your staged file into `public/world/` and restart Vite so the asset hashes refresh. Walk past the object from both directions. Check for walls, driveways, collisions and pavement height. Include the command and a view of the corner in your pull request.

The [street tool](../scripts/street.mjs) takes a tile pair, object index and signed east/south offsets in metres. It reads the current game tile each time, quantizes to 2 cm and refuses a move across the boundary. Run `list` again after a map update because indices may change. Run `node --test scripts/test-street.mjs` to check the editor. This is a local position change. For a rule that affects many blocks or must survive a full regeneration, edit the corresponding generator or input layer.

## Regenerar / Regenerate

El mapa jugable tiene ajustes locales de distintas fechas. Una regeneración completa puede cambiar la triangulación, las banquetas y el arbolado. Revisa las diferencias antes de sustituir archivos. Para mover un solo objeto usa el editor de arriba.

For an offline regeneration, use Python 3.12 and a virtual environment. Run from the root with the checked-in input layers. On Linux or macOS use the following commands.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-map.txt
python scripts/bake_city.py --chunks=1,1 --out-dir=.cache/block
```

| Goal | Command |
| --- | --- |
| Inspect neighboring tiles on both sides of a seam | `python scripts/bake_city.py --chunks=-8,-3,-8,-4 --with-halo --out-dir=.cache/seam` |
| Regenerate trees on the shipped geometry | `python scripts/bake_city.py --trees-only --out-dir=.cache/trees` |
| Stage the entire city, graph, skyline, horizon and minimap | `npm run bake` or `python scripts/bake_city.py --out-dir=.cache/world` |

Use a dedicated output directory per job. The full generator replaces its own tile set there and removes stale tiles. It uses at most three geometry workers. Even a single tile needs the city-wide road and building indexes. The standard game build always uses the files in [public/world](../public/world).

The V4.1 city was built in several passes. The initial full regeneration reproduced the road graph, distant skyline, minimap, mountain horizon, landmark manifest and 180,358 building count. Triangulation and other local geometry can differ. The regenerated base canopy had 155,716 trees versus 155,711 in the shipped index. The separate [Chapultepec pass](../scripts/bake-chapultepec.py) adds a net 158 trees around the ramp after the count in the index. Tree-only runs preserve both sculpted hill tiles. Use the [base tiles](../art/base/world) and the hill script for those two.

## Inputs and formats

[region.json](../scripts/region.json) defines the outline, geographic origin and projection. Local X increases east and Z increases south. A tile spans 512 m. Divide each local coordinate by 512 and round toward negative infinity to find its tile. Within a tile, packed positions are relative to its center. See [the TypeScript layouts](../src/core/types.ts), [reader](../src/core/pack.ts) and [Python generator](../scripts/bake_city.py).

The compressed JSON Lines files contain one array per line, with geographic coordinates in longitude, latitude order. [map_inputs.py](../scripts/map_inputs.py) reads them without a local database.

| Input | Row or contents |
| --- | --- |
| `core.jsonl.gz` | Local building ID, height in metres, era, use and GeoJSON geometry |
| `ring.jsonl.gz` | Height and geometry for the outer skyline |
| `roads.jsonl.gz` | OSM way ID, selected tags and an ordered list of node ID, longitude and latitude triples |
| `areas.jsonl.gz` | Selected tags and area geometry |
| `nodes.jsonl.gz` | Longitude, latitude and tags for signals, benches or trees |
| `colonias_cdmx.geojson.gz`, `transit_lines.geojson.gz` | Named neighborhoods and Metrobús routes |
| [canopy](canopy), [terrain](terrain) | Clipped CHMv2 height GeoTIFFs and Terrarium elevation tiles at zoom 8 |
| [landmarks](landmarks) | Model catalogue, lot reservations, masks and versioned geometry registry |

Set `CDMX_MAP` to test a different complete layer directory or `CDMX_CANOPY` to replace only the raster directory. To refresh the five JSON Lines layers from external archives, install `osmium` in the same environment. Set `CDMX_SOURCES` to a folder containing `data_sim/raw/osm/cdmx_rim.osm.pbf` and the prepared `raw/v3_buildings/detail.jsonl` and `mid.jsonl` files. Run `python scripts/extract.py` and review `.cache/new-map`. The expected upstream columns and height conversion are in [extract.py](../scripts/extract.py). The included layers already contain the inputs needed for a bake.

## Un edificio a la vez / One building at a time

Para cambiar un color o una ventana del Edificio Basurto, empieza en [roma_condesa.ts](../src/v2/landmarks/roma_condesa.ts) y prueba el resultado con `npm run dev`. Si las paredes conservan su forma y posición puedes enviar el cambio visual sin regenerar la ciudad.

Si cambias la forma del edificio a nivel de calle, revisa también por dónde puede caminar el jugador. Con el entorno de Python activo, corre estos comandos desde la raíz del repo.

```sh
node scripts/build_landmark_manifest.mjs
node scripts/landmark-walls.mjs --only edificio_basurto
```

Abre `.cache/registry/landmark_manifest_audit.md`. El primer comando analiza los edificios registrados y genera un archivo JSON con las formas propuestas. El segundo toma solo el edificio elegido y genera `.cache/registry/v2-walls.bin` con los demás contornos intactos. Ambos dejan la ciudad publicada sin cambios. Para una prueba local, copia ese archivo a `public/landmarks/`, reinicia Vite y recorre el perímetro a pie. Revisa las esquinas, las entradas y el punto de llegada.

For an existing TypeScript landmark, change its model and run the commands above to stage a collision preview. Use the registered site ID. Run `node scripts/landmark-walls.mjs` without arguments to rebuild the reviewed contours from [the checked-in registry](landmarks/landmark_manifest.json.gz). This step needs only Node. `npm run check` compares them with the in-game walls.

A full audit recalculates arrival points and can pick up unrelated model changes. Review the selected row in `.cache/registry/landmark_manifest.json` alongside the [arrival points](../scripts/landmark_arrivals.json), neighboring lots and collision fields. Keep edits scoped to the affected site. A permanent footprint change needs the reviewed registry, the matching `MANIFEST_SHA` of its uncompressed bytes in [bake_city.py](../scripts/bake_city.py) and the affected game files. New sites also need a registry entry and the corresponding map and collision updates. Include [sources and credits](../CREDITS.md) with map changes.
