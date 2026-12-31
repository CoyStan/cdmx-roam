# Contribuir a CDMX Roam

[English](#english) · [Jugar](https://radar-normativo.com.mx/cdmx-roam/) · [Reportar un problema o proponer algo](https://github.com/CoyStan/cdmx-roam/issues/new/choose)

¿Los tacos de la esquina tienen la cortina de otro color? ¿Tu teléfono se traba al llegar al Zócalo? También se vale contribuir sin escribir código. En un reporte de la ciudad, incluye colonia, cruce, qué se ve y qué esperabas encontrar. Usa capturas del juego o referencias propias y públicas. Evita compartir domicilios particulares, caras, placas y datos personales.

## Tu primer cambio

1. [Haz un fork](https://github.com/CoyStan/cdmx-roam/fork) y clónalo. Cambia `TU_USUARIO` por tu nombre de GitHub.
2. Usa Node.js 22.15 o posterior con npm. La primera instalación incluye las herramientas de desarrollo.
3. Abre [el juego local](http://127.0.0.1:5199/cdmx-roam/) en un navegador con WebGL 2.

```sh
git clone https://github.com/TU_USUARIO/cdmx-roam.git
cd cdmx-roam
git switch -c mi-cambio
npm ci
npm run dev
```

Prueba algo pequeño. En [neveria.ts](src/drive/neveria.ts) cambia uno de los tres colores en `flavours`, toca el claxon en Coahuila junto a Orizaba y revisa tanto el color como la respuesta de los Vochos. Prueba el encuentro con `node scripts/test-segunda-neveria.mjs`. Si solo querías aprender, deshaz tu cambio en el editor.

Si te gusta lo que hiciste, detén Vite y corre `npm run check`. Revisa `git diff`, agrega solo los archivos de tu cambio, haz un commit y usa `git push -u origin mi-cambio`. En GitHub abre un pull request hacia `CoyStan/cdmx-roam` en `main`. Cuenta qué cambió, dónde lo podemos probar y en qué equipo lo probaste. Si falta alguna prueba, dilo. Puedes escribir en español o inglés.

## Dónde empezar

| Quieres cambiar | Archivo | Prueba rápida |
| --- | --- | --- |
| Diálogo de la primera entrega | [copy.ts](src/turno/copy.ts) | `node scripts/test-primer-chapter.mjs` |
| Aceleración, curvas o frenado | [catalog.ts](src/drive/catalog.ts) | `node scripts/test-segunda-handling.mjs` |
| Carrera contra Luz | [course.ts](src/atajo/course.ts) | `node scripts/test-atajo-course.mjs` |
| Colores y letreros de comercios | [bake-facades.mjs](scripts/bake-facades.mjs) | [Hornear solo los locales](art/README.md) |
| Edificios de la Roma | [roma_condesa.ts](src/v2/landmarks/roma_condesa.ts) | [Datos y pruebas](map/README.md) |
| Un detalle de tu colonia | [Editor de calle](scripts/street.mjs) | [Mover un puesto medio metro](map/README.md) |

Conserva los guardados de jugadores anteriores. Si agregas texto, escribe las dos versiones o pide ayuda para traducir. Para cambios visuales, ayuda una captura desde la misma esquina antes y después. Explica si usaste un celular, emulación o solo teclado. Para cambios de mapa o material externo incluye la fuente, el permiso de redistribución y el crédito en [CREDITS.md](CREDITS.md).

## English

Anyone can [report a bug or suggest a place](https://github.com/CoyStan/cdmx-roam/issues/new/choose). Give the neighborhood, cross streets, the direction you were looking and what you expected to see. Your own in-game screenshot is useful. Omit personal addresses, faces and license plates.

1. [Fork the game](https://github.com/CoyStan/cdmx-roam/fork). Use the commands above with your own GitHub name in place of `TU_USUARIO`. Use Node.js 22.15 or later with npm.
2. Open [the local game](http://127.0.0.1:5199/cdmx-roam/). Try editing a paint color in [neveria.ts](src/drive/neveria.ts), then honk at the three parked Beetles near Coahuila and Orizaba. Run `node scripts/test-segunda-neveria.mjs` as a quick check.
3. Stop Vite and run `npm run check` before submitting. Inspect the diff, commit the files you intended to change, then push your branch with `git push -u origin mi-cambio`. Open a pull request to `CoyStan/cdmx-roam` on `main`. Describe the change, where to try it, what you tested and any gaps. We review patches before merging.
4. Keep saves compatible. For player-facing text include both English and Mexican Spanish, or ask for translation help. For visuals share before and after shots when possible. Label device emulation. Check [art](art/README.md) and [map](map/README.md) before regenerating binaries.

## Revisar un cambio / Reviewing a change

Puedes empezar por los [PR abiertos](https://github.com/CoyStan/cdmx-roam/pulls). Elige uno, revisa el cambio y deja un comentario con lo que probaste. Para un cambio de calle, por ejemplo, cuenta desde qué cruce llegaste, en qué dirección y si se puede pasar a pie y en coche. Para proponer un cambio desde tu fork o dejar comentarios no necesitas permisos de escritura.

You can contribute a review on any [open PR](https://github.com/CoyStan/cdmx-roam/pulls). Describe what you tested and anything you could reproduce. For a race, mention the route, vehicle and controls. You can comment or submit a patch from a fork without write access. Maintainers handle merging.

## Pruebas / Testing

Corre `npm run check` antes de enviar tu PR. Incluye una verificación de que estén todas las piezas del mapa y los modelos de edificios registrados. Para probar Fierro viejo sin conectarte a ningún servidor, usa `npm run test:fierro`. El [tablero de puntos](server/fierro-viejo/README.md) es opcional.

- `npm test` runs the driving, race, first delivery and score-service checks sequentially. `npm run check` also checks types, builds the game and verifies that every tile and landmark listed in the city indexes is included in the build.
- `npm run test:fierro` also checks 30 daily routes. Other focused tests live under [scripts](scripts). Most browser checks use the production preview or a local dev server. See the [keyboard and touch checks](docs/guia.md#pruebas-de-primer-turno).
- `npm run build` uses `/cdmx-roam/`. For a site served at the origin root, set `VITE_BASE=/` in the environment before building. The [online score service](server/fierro-viejo/README.md) is optional. Never commit credentials or local scores.

## Derechos y convivencia / Rights and conduct

Comparte solo trabajo que puedas licenciar. El trabajo original que aportes se suma bajo [MIT](LICENSE). Las bases de datos y los recursos de terceros mantienen los términos en [CREDITS.md](CREDITS.md). Usa referencias propias o con permiso. Revisa el [código de conducta](CODE_OF_CONDUCT.md) y el [canal privado de seguridad](SECURITY.md).

Submit only work you have the right to license. Original contributions are under [MIT](LICENSE). Third-party material and databases keep their own terms in [CREDITS.md](CREDITS.md). Include the source and license of new assets. See our [code of conduct](CODE_OF_CONDUCT.md) and [private security reporting instructions](SECURITY.md).
