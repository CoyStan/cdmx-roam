# El pregón de Fierro viejo

Archivo: `public/audio/fierro-viejo/pregon.mp3` (13.3 s, mono, 44.1 kHz).
Es **un solo archivo reemplazable**: si se graba una voz en persona, basta con
guardar la grabación limpia (sin eco ni efecto de bocina) con ese mismo nombre.
El juego le pone la bocina barata, el eco entre edificios y la distancia, y le
da un `?v=` nuevo al compilar. Si el archivo falta, suena un timbre sintetizado.

## Texto

Escrito para este juego (`pregon.txt`):

> ¡Fierro viejo! Ya llegó su servidor.
> Me llevo el refri que ya no enfría, la estufa de la abuela, y ese colchón que
> ya dio lo que tenía que dar.
> ¡Sáquelo, jefa, que yo lo cargo!

No usa, cita, imita ni muestrea la grabación famosa de los compradores de
fierro viejo, ni clona esa voz. Las palabras, la melodía y el timbre son otros:
aquí habla un hombre adulto, cansado y orgulloso.

## Voz

| Qué | Cuál | Licencia |
| --- | --- | --- |
| Motor | Piper 1.9.2 (`piper-tts`), corre en local · https://github.com/OHF-Voice/piper1-gpl | GPL-3.0-or-later. Solo se usó para generar el audio; no se distribuye con el juego. |
| Voz | `es_MX-ald-medium` · https://huggingface.co/rhasspy/piper-voices/tree/main/es/es_MX/ald/medium | Sin restricciones propias; hereda las de sus datos. |
| Datos de la voz | Ald Mexican Spanish speech dataset · https://huggingface.co/datasets/rmcpantoja/Ald_Mexican_Spanish_speech_dataset | Unlicense (dominio público), donados por su locutor. |
| Modelo base | `rdh` (nl_BE, un locutor) | CC0 |

SHA-256 del modelo usado: `6ca4b9bc22b3fa19792c212822186fa0f34cb73c1bdced6be83e4038aa946e10`.
SHA-256 del mp3: `3740758703e3b73de584985475de20302fbfdd4fc20062be8bbd89082fc4e699`.

## Cómo se hizo

Ver `scripts/make-fierro-pregon.py`: Piper con `--length-scale 1.03
--noise-scale 0.62 --noise-w-scale 0.55 --sentence-silence 0.34`; después se
recorta el silencio, se baja 4 % el tono y la velocidad, filtro pasa altos a
70 Hz, compresión suave y pico a −1.5 dBFS.

## En el juego

- Suena desde la bocina del techo de la camioneta, con dos ecos que dependen de
  qué tan cerca están las fachadas a cada lado.
- Descansa entre 24 y 38 segundos después de cada pregón: nunca en bucle.
- Botón «Bocina» (tecla B): fuerte, bajito o apagada. Se recuerda. También
  obedece al volumen y al silencio general del juego.
