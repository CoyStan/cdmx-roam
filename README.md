# CDMX Roam

[**Jugar en el navegador**](https://radar-normativo.com.mx/cdmx-roam/) · [Guía de juego](docs/guia.md) · [Contribuir / Contribute](CONTRIBUTING.md) · [English](README.en.md)

[![El Ángel de la Independencia entre jacarandas, visto desde Paseo de la Reforma en CDMX Roam](public/og-card.jpg)](https://radar-normativo.com.mx/cdmx-roam/)

*Reforma al atardecer. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [Créditos](CREDITS.md)*

Dale a **Jugar** y sal a la calle en la Roma Norte. Presiona **E** o toca **Subir** para manejar el deportivo. Sigue a un pesero por la avenida o busca los tres Vochos de colores que se juntan en Nieves La Curva. A ver qué pasa si tocas el claxon.

Si le quitas el coche a alguien o chocas fuerte con dos vehículos en pocos segundos, puede que te siga una patrulla. Mantén **X** o deja el dedo sobre el ojo de la cámara para mirar atrás. Piérdela entre las calles o detente tres segundos para salir con una advertencia.

## Por dónde empezar

- Elige **Primer turno** en el menú de pausa para aceptar el reparto. Te prestaron una moto, traes unos chilaquiles y tu clienta se acaba de ir en un Vocho naranja. El GPS te marca las vueltas. Tú aceleras, frenas y manejas. Para ir directo al pedido, abre el juego con `?turno=1`.
- **¿Te sabes un atajo?** Presiona **J** o elige **Corre contra Luz en Roma** en el menú de pausa. En Córdoba, ella dobla a la derecha. Sigue por la avenida y ve quién llega primero. Con **R** puedes pedir la revancha y probar el otro camino.

El juego está en español e inglés y guarda la partida en tu navegador. La ciudad cubre 86.34 km² entre Polanco, el Centro y Ciudad Universitaria. El Pasaporte tiene 250 lugares por descubrir.

## Corre el juego en tu compu

Necesitas Git, Node.js 22.15 o posterior, npm y un navegador con WebGL 2. Si quieres mandar cambios, primero [haz un fork](https://github.com/CoyStan/cdmx-roam/fork) y clona tu copia.

```sh
git clone --depth 1 https://github.com/CoyStan/cdmx-roam.git
cd cdmx-roam
npm ci
npm run dev
```

Abre [el juego local](http://127.0.0.1:5199/cdmx-roam/) o prueba [la calidad baja](http://127.0.0.1:5199/cdmx-roam/?q=low) si tu equipo va lento. El mapa, los personajes y los sonidos ya vienen listos. No necesitas claves, una cuenta de jugador, Python ni un servidor de puntos.

| Comando | Para qué sirve |
| --- | --- |
| `npm run check` | Revisa los tipos, corre las pruebas, compila y comprueba los archivos del juego. |
| `npm run build` | Crea el sitio estático en `dist/`. La ruta por defecto es `/cdmx-roam/`. |
| `npm run preview` | Abre la compilación local en [el puerto 4173](http://127.0.0.1:4173/cdmx-roam/). |

## ¿Qué le falta a tu colonia?

Si conoces una esquina que no se parece, [cuéntanos dónde está](https://github.com/CoyStan/cdmx-roam/issues/new/choose). Una calle, el cruce y una captura del juego ayudan. También puedes traer una historia, arreglar una traducción o modelar un puesto.

- [Cómo mandar tu primer cambio](CONTRIBUTING.md) tiene ejemplos de archivos y pruebas.
- [Arte, personajes y vehículos](art/README.md) explica cómo modificar modelos y texturas.
- [Datos y generación del mapa](map/README.md) explica cómo reconstruir una cuadra o toda la ciudad.
- [De aquí al lunes](PRIMER_TURNO_STORY.md) sigue el hilo de las misiones y contiene spoilers.

## Licencia

El código y el contenido original del proyecto se comparten bajo [MIT](LICENSE). Los mapas, las fuentes y los recursos de terceros conservan sus licencias. Consulta [créditos y condiciones de uso](CREDITS.md), incluida la ODbL para los datos derivados de OpenStreetMap.
