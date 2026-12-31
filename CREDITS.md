# Créditos y licencias / Credits and licenses

El código y las aportaciones originales de CDMX Roam se comparten bajo [MIT](LICENSE). Puedes modificarlos, distribuirlos y usarlos comercialmente. Conserva el aviso de copyright y la licencia. Los datos y recursos de terceros conservan sus propios términos. Si distribuyes una versión del juego, conserva también los créditos del mapa, las tipografías y los demás recursos que uses.

The [MIT license](LICENSE) covers the code and original contributions to the extent the contributors hold those rights. Keep the copyright and license notice with copies or substantial portions. Data and third-party materials retain their own terms. The notices below apply to both source files and their packed versions.

## Ciudad / City

**[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)** · [Open Data Commons Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) (ODbL).

Las bases derivadas de OpenStreetMap se distribuyen bajo ODbL. Conserva una atribución visible en el juego y revisa las obligaciones de compartir la base derivada si la distribuyes o generas obras públicas a partir de ella.

The OSM-derived databases are available under ODbL 1.0. These include the [clipped street and building layers](map), map-derived location records, the [streamed city](public/world), the [original hill tiles](art/base/world) and the [pickup](public/fierro-viejo/puntos-v1.bin) and [building](server/fierro-viejo/data/edificios-v1.bin) databases for Fierro viejo. The [tools and input formats](map/README.md) describe how the game uses these layers. Preserve visible attribution in your map and game credits. Review ODbL sections 4.3–4.6 for public use of adaptations and produced works.

| Fuente / Source | Uso y tratamiento / Use and changes |
| --- | --- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Street paths, signs, names, intersections, public spaces, landmarks and street furniture. Clipped ways, selected tags, local coordinates, triangulation and routing. |
| [Overture Maps Foundation](https://docs.overturemaps.org/attribution/), 2026-12-16.0 | Building footprints, clipped and simplified for geometry and the distant skyline. The buildings theme is under ODbL. Source credits include © OpenStreetMap contributors and Microsoft Global ML Building Footprints (ODbL), Google Open Buildings and Esri Community Maps contributors ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) where present. |
| [Google Open Buildings 2.5D Temporal Dataset](https://sites.research.google/gr/open-buildings/temporal/), 2023 | Sampled building-height estimates, used under the ODbL option. Height and land-use estimates in the game are illustrative. |
| Gobierno de la Ciudad de México, [Portal de Datos Abiertos](https://datos.cdmx.gob.mx/), [SGIRPC Atlas de Riesgos](https://serviciosatlas.sgirpc.cdmx.gob.mx/arcgis/rest/services/AtlasCapasPublicas), SEDUVI and SEMOVI | Neighborhood boundaries and names, land-use and building information, trees and transit. Metrobús shapes from the SEMOVI GTFS feed via [Mobility Database](https://mobilitydatabase.org/feeds/gtfs/mdb-1830). Selected features and properties, simplified geometry and game coordinates. |
| [INEGI](https://www.inegi.org.mx/inegi/terminos.html), Relieve continental, 2016 · [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Relief, statistics and mountain horizon. The Terrarium tiles in [map/terrain](map/terrain) include elevation sources credited by [Mapzen](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), including INEGI for Mexico and SRTM data from NASA, NGA and USGS. |
| [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) | Additional relief reference. Copernicus DEM © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA. |

### Arbolado / Tree canopy

Meta and World Resources Institute (WRI), 2026. [Version 2 High Resolution Canopy Height Maps (CHMv2)](https://registry.opendata.aws/dataforgood-fb-forestsv2/). Source imagery for CHM © 2016 Vantor. Accessed 26 December 2026 (UTC). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We cropped the height rasters, resampled the overview and filtered heights against streets and buildings to place and size trees. The [height data](map/canopy) contains no satellite photographs.

## Arte y audio / Art and sound

- [MakeHuman Community](https://www.makehumancommunity.org/) system assets and [Mesh2Motion](https://mesh2motion.org/) motion clips are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Includes character bodies, garments, hair and texture sources in [art/humans](art/humans). See the [character credits](public/people/LICENSES.txt) for the project's additional work.
- 3D models created with [Meshy AI](https://www.meshy.ai/) for CDMX Roam. The six [source vehicles](art/vehicles) are the sports car, Metrobús, police car, pesero, pink taxi and classic Vocho. We adjusted the meshes in Blender, prepared textures and anchors and packed the [fleet](public/vehicles). Preserve the Meshy credit and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) notice for any inputs covered by [Meshy's attribution terms](https://help.meshy.ai/en/articles/10137554-what-is-the-ownership-of-the-generated-models).
- The team made the landmark details, building kits, materials, shopfronts, street art, parks, vendor stalls, the Fierro viejo truck and its cargo for this project. Street plates use OSM names and directions. The mural in Parque México, the mosaic, Ahorita and Foto Roma are original game art.
- The Primer turno covers, portrait of Luz and fonda sign were made with ImageGen. Sound was used for short effects including ignition, the comal and the camera shutter.
- See the [original sound-bank notes](public/ui/LICENCE-roam.txt), [radio and ambience](src/v2/audio), [city synthesizer](scripts/synthesize-city.py) and [audio packer](scripts/ui-audio.mjs). The latter two are the local versions of the tools referenced in the bank notes.
- Fierro viejo uses an original script and a synthetic voice. [Voice credits and reproduction steps](src/v2/fierro/PREGON.md) cover Piper, the es_MX-ald-medium voice, Ald Mexican Spanish speech dataset (Unlicense) and the CC0 base model. The speech engine and model weights are external tools.

## Tipografía y software / Fonts and software

- Barlow Condensed by Jeremy Tribby, including italics from [Fontsource](https://www.npmjs.com/package/@fontsource/barlow-condensed), [SIL Open Font License 1.1](public/ui/barlow-OFL.txt).
- Archivo by Omnibus-Type, [SIL Open Font License 1.1](public/ui/archivo-OFL.txt).
- Three.js, Earcut and meshoptimizer, [MIT notices](public/ui/software-notices.txt). Other development tools and dependencies retain their own licenses.

Proyecto independiente. Las marcas y nombres pertenecen a sus titulares. Ninguna institución, empresa o fuente de datos mencionada patrocina este juego.

CDMX Roam is independent. Names and trademarks belong to their owners. References to places, brands and agencies imply no endorsement.
