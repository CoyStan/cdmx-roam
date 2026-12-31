# Taller de arte / Art workshop

La carpeta [public](../public) contiene el arte listo para jugar. Aquí están las mallas, texturas y bases editables que usan las herramientas. Primero corre `npm ci` en la raíz. Para probar un cambio, edita el nombre o los colores de la tortillería La Milpita en [bake-facades.mjs](../scripts/bake-facades.mjs). Genera una vista previa sin tocar el juego.

```sh
node scripts/bake-facades.mjs --only street --out .cache/shops
```

Abre las imágenes `calle-*.webp` en `.cache/shops/`. Si te gustan, repite el comando sin `--out .cache/shops`. Ejecuta `npm run dev` y mira el letrero de día y de noche. En tu PR incluye los cambios del generador y los recursos de juego afectados. Consulta los [créditos](../CREDITS.md) antes de incorporar material externo.

## Source files and packers

Run these commands at the repository root after `npm ci`. The game already uses the files in [public](../public). Run only the packer for your change. Commands without an output override write into the game, so start from a clean branch. For a first contribution, change a shop in the `shops` list and use the preview command above. Drop the output flag to update the game.

| Editable source | Command | Game files |
| --- | --- | --- |
| [Shops and street lettering](../scripts/bake-facades.mjs) | `node scripts/bake-facades.mjs --only street` | [Street atlas](../public/facades) |
| [Vehicles](vehicles), including wheel and light anchors in [the manifest](vehicles/asset_manifest.json) | `node scripts/bake-vehicles.mjs` | [Fleet and paint atlases](../public/vehicles) |
| [People and material sheets](humans) | `node scripts/bake-people.mjs` | [Character packs](../public/people) |
| [Kits](models) and [street props](props) | `node scripts/bake-props.mjs` | [Street furniture](../public/props) |
| [Stone, plaster and asphalt](tex) | `node scripts/bake-ground.mjs` | [Surface atlases](../public/ground) |
| [Archival meshes](base/landmarks) | `node scripts/detail-angel.mjs`, `node scripts/detail-bellas.mjs` or `node scripts/detail-catedral.mjs` | [Detailed monuments](../public/landmarks) |
| [Castle](base/landmarks) and [the two original hill tiles](base/world) | `python3 scripts/bake-chapultepec.py` | Castle, collision fields and two world tiles. This special pass starts from the archived hill. Review overlaps with other map edits. |
| [City sounds](../scripts/synthesize-city.py) | `python3 scripts/synthesize-city.py` then `node scripts/ui-audio.mjs` | [City bank](../public/ui/audio.bin) |
| [Original ambience and cues](../src/v2/audio/synthesize.py) | `python3 src/v2/audio/synthesize.py public` | [Roam bank](../public/ui/roam.bin) |

Python tools use the [map environment](../map/README.md). To inspect vehicle output before changing the game, run `CDMX_VEHICLES_OUT=.cache/fleet node scripts/bake-vehicles.mjs` in a POSIX shell. There are similar overrides for people (`CDMX_PEOPLE_OUT`) and street furniture (`CDMX_PROPS_OUT`). Keep the fleet's +Z forward, +Y up, metre units and anchors aligned. Check the vehicle from behind, up close and at a distance. Check small textures on low quality too.

The bundled [landmark models](../public/landmarks) are GLBs that can be opened directly in Blender. The [second set of landmarks](../src/v2/landmarks) is built in TypeScript. Use the [map guide](../map/README.md) when changing footprints or ownership of a building lot. A complete import from a different model collection needs an external `CDMX_MODELS` folder containing `assets/index.json` and `web/public/models/`.

Only the optional full building-atlas pass requires Playwright Chromium (`npx playwright install chromium`), a working WebGL 2 context and local font files. Set `CDMX_FONTS` to a directory with Rubik-Bold.ttf, LinLibertine_RB_G.ttf, LinLibertine_RBI_G.ttf, GenBkBasBI.ttf and LinBiolinum_RB_G.ttf. These font sources are external. The street preview uses Sharp and works without Chromium or those files.

Please preserve [asset notices and provenance](../CREDITS.md). For a new model or texture, include the author, source, license, what you changed and an in-game screenshot.
