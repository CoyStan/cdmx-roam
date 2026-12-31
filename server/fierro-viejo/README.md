# Fierro viejo · tablero de puntos

Servicio pequeño para el tablero del día de la misión **Fierro viejo**. Un solo
proceso de Node 22, sin framework, sin base de datos: un archivo de texto al que
solo se le agregan renglones y unos mapas en memoria.

El juego funciona sin él. Si el servicio no contesta, la vuelta se juega igual y
el récord se guarda en el teléfono, marcado como «local».

## Correr

```sh
FIERRO_SECRET="$(head -c 32 /dev/urandom | base64)" \
FIERRO_ORIGINS="https://tu-dominio.example" \
FIERRO_DATA=/var/lib/fierro-viejo \
PORT=8787 \
node --max-old-space-size=32 --max-semi-space-size=1 server.mjs
```

| Variable | Para qué | Si falta |
| --- | --- | --- |
| `PORT`, `HOST` | Dónde escucha | `8787`, `127.0.0.1` |
| `FIERRO_SECRET` | Llave con la que se firman las fichas | Una al azar por arranque |
| `FIERRO_DATA` | Carpeta de `scores-AAAA-MM.jsonl` | `./var` |
| `FIERRO_ORIGINS` | Sitios que pueden llamar (CORS), separados por coma | `*` |
| `FIERRO_TRUST_PROXY` | `1` si está detrás de un proxy propio que pone `CF-Connecting-IP` o `X-Forwarded-For` | No se confía en esas cabeceras |

Ponlo detrás de HTTPS (un proxy o un túnel) y deja `HOST` en `127.0.0.1`.
Detrás de un proxy pon `FIERRO_TRUST_PROXY=1`: si no, todos los jugadores
cuentan como un solo cliente y el límite de vueltas les pega a todos juntos.
El juego lo encuentra con la variable de compilación `VITE_FIERRO_API`, por
ejemplo `VITE_FIERRO_API=https://puntos.tu-dominio.example npm run build`.
Sin esa variable el juego ni lo intenta.

### En el mismo sitio, detrás de Caddy

Sin dominio nuevo: el servicio queda en `/cdmx-roam-api/` del mismo sitio y
Caddy le quita el prefijo, así que recibe `/v1/...` tal cual.

```
tu-dominio.example {
	handle_path /cdmx-roam-api/* {
		reverse_proxy 127.0.0.1:8787
	}
	# ...lo que ya sirve el sitio
}
```

```sh
FIERRO_ORIGINS="https://tu-dominio.example" FIERRO_TRUST_PROXY=1  # más las de arriba
VITE_FIERRO_API=/cdmx-roam-api npm run build                          # el juego, con dirección relativa
```

- La dirección relativa evita CORS, pero el navegador manda `Origin` en cada
  `POST` aunque sea al mismo sitio: `FIERRO_ORIGINS` debe traer el sitio tal
  cual (con `https://`, sin diagonal al final). Si no, contesta 403 «origen» y
  el juego guarda la marca como local.
- Con `FIERRO_TRUST_PROXY=1` el cliente se cuenta por `CF-Connecting-IP` y, si
  falta, por `X-Forwarded-For`. Si alguien puede llegar al servidor sin pasar
  por Cloudflare, puede inventar esa cabecera y brincarse el límite de vueltas
  (nada más: los puntos no dependen de ella).
- Si el servicio se cae, Caddy contesta 502 y el juego sigue: la vuelta se
  queda como marca local.
- Para verlo todo junto en esta máquina, sin tocar el sitio:
  `node scripts/fierro-preview.mjs` sirve `dist` en `/cdmx-roam/` y el
  servicio detrás de `/cdmx-roam-api/`.

Pruebas: `node --test test/*.test.mjs`.

Memoria, medida en Node 22 después de 200 vueltas seguidas: 34 MB propios del
proceso con las opciones de arriba (23 MB si se agrega `--single-threaded
--jitless`). `ps` enseña entre 70 y 90 MB porque cuenta también el ejecutable de
Node, que por sí solo ocupa unos 50 MB compartidos. Con un límite de 64 MB de
memoria propia va holgado; si el límite cuenta el ejecutable, usa las dos
opciones extra.

## Qué hace

```
POST /v1/runs                -> { id, token, day, startedAt, route }
POST /v1/runs/:id/go         { token }            -> { at }   aquí arranca el reloj
POST /v1/runs/:id/finish     { token, nick, log } -> { points, items, nick, rank, top }
GET  /v1/top?day=AAAA-MM-DD  -> { day, top }
GET  /health
```

El navegador nunca manda puntos. Manda la bitácora de la vuelta: posición,
velocidad y rumbo cinco veces por segundo, y en qué paso de la simulación
levantó cada cosa. El servicio vuelve a hacer la cuenta con las mismas reglas
del juego (`shared/`) y rechaza la vuelta si:

- la camioneta va más rápido de lo que da, acelera o frena más de lo que puede,
  o la velocidad que dice no cuadra con lo que avanzó;
- la posición brinca (teletransporte), o un «a la calle» la mueve demasiado
  lejos, en movimiento o más veces de las permitidas;
- el camino entre dos muestras cruza un edificio (rejilla de 2 m horneada con
  los mismos edificios del juego);
- levanta algo desde lejos, demasiado rápido, sin haberse detenido el tiempo
  mínimo, dos veces, o algo que no estaba en la ruta del día ni a la vista en
  ese momento;
- la vuelta dura más o menos de lo que marcó el reloj del servicio entre `go` y
  `finish` (los castigos por «a la calle» cuentan);
- la ficha no es la suya, ya se usó, o la vuelta venció;
- la bitácora trae campos de más, de menos o con forma rara.

Además: límite de 96 kB por llamada, 12 vueltas cada 10 minutos y 90 al día por
cliente, 90 llamadas por minuto, tiempo máximo por conexión, y un filtro de
groserías para el apodo (hasta 16 caracteres; si no pasa queda «Anónimo»).

## Datos

Se guarda un renglón por vuelta aceptada: fecha, día, id de la vuelta, apodo,
puntos, cosas, mejor racha, kilos, pasos y reinicios. Nada más.
No se piden correos ni cuentas. Las direcciones IP no se escriben en ningún
lado: para contar llamadas se usa en memoria una huella con una sal que se
pierde al apagar el proceso. El registro de errores solo lleva el mensaje.

## Lo que esto no puede parar

- **Un bot que maneje legal.** Un programa que mueva la camioneta dentro de las
  reglas (o que fabrique una bitácora físicamente creíble) entrega una vuelta
  válida. Las revisiones acotan lo que un tramposo puede ganar a lo que un
  conductor perfecto podría hacer; no distinguen a una persona de una máquina.
- **Estudiar la ruta.** La ruta del día es la misma para todos y se puede
  practicar las veces que uno quiera antes de la vuelta buena.
- **Ayudas de vista.** Un navegador modificado puede enseñar los objetos en el
  mundo 3D, quitar edificios de la pantalla o hacer zoom; eso no cambia la
  bitácora.
- **Detalle fino de choques.** La rejilla es gruesa (2 m, con tolerancia): no ve
  un roce contra una esquina ni revisa choques con otros coches.
- **Varias identidades.** Sin cuentas, alguien puede usar muchos apodos; los
  límites por cliente se saltan cambiando de red.
- **Reinicios.** Las vueltas empezadas viven en memoria: si el proceso se
  reinicia a media vuelta, esa vuelta ya no se puede entregar y queda como local.

Si el tablero llega a importar de verdad (premios), haría falta revisar a mano
las primeras posiciones o guardar las bitácoras para volver a verlas.
