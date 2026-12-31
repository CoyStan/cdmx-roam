// Bakes the facade layers of the city from the modular building kits.
// node scripts/bake-facades.mjs [--only name,name] [--out dir] [--preview dir]
// Each layer is one module (w metres wide) seen straight from the front:
//   c<n>_<size>.webp  colour. Wall texels are neutral, so any stucco colour can tint them.
//   n<n>_512.webp     tangent normal xy.
//   m<n>_<size>.webp  R wall mask, G light (0.5 glass, 1 warm lamp), B roughness.
// Four layers are stacked per image. signs.webp is the atlas of signs, awnings, railings and murals.
import { chromium } from "playwright";
import { createServer } from "vite";
import sharp from "sharp";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { project as ROOT, sourceDir } from "./source-paths.mjs";
const KITS = sourceDir("CDMX_LIBRARY", "art/models");
const TEX = sourceDir("CDMX_TEXTURES", "art/tex");
const FONTS = sourceDir("CDMX_FONTS", ".sources/fonts");
const { values: args } = parseArgs({ options: {
  only: { type: "string" }, out: { type: "string" }, preview: { type: "string" },
} });
const only = args.only?.split(","), preview = args.preview;
const OUT = args.out ? resolve(args.out) + "/" : sourceDir("CDMX_FACADES_OUT", "public/facades");
const W = 1024, H = 768, STACK = 4;
const fsUrl = (path) => "/@fs" + pathToFileURL(path).pathname;

// --only street is independent of the building-kit inputs. Each 512px tile
// contains a unique shop interior (320px), two 80px signs and a border.
// Last row: stall signs, posters, postcards and the roll-up shutter.
if (!only || only.includes("street")) {
  await streetAtlas(OUT);
  if (args.only === "street") process.exit(0);
}

async function streetAtlas(dir) {
  mkdirSync(dir, { recursive: true });
  const shops = [
    ["Tortillería", "La Milpita", "Sol de Masa", "833b25", "ffdb73", "MAÍZ CRIOLLO", "Tortillas • Masa"],
    ["Florería", "Jacaranda Azul", "Flor de Patio", "195247", "ffdbd2", "RAMOS", "Flores de corte"],
    ["Lavandería", "La Espumita", "Vuelta y Vuelta", "16627f", "c8f5ef", "POR KILO", "Lavado y secado"],
    ["Dulcería", "La Cuerda Rosa", "El Confetito", "9a2847", "ffda99", "ALEGRÍAS", "Obleas • Cocadas"],
    ["Café", "Sombra de Higo", "Dos Bugambilias", "273f37", "efbd79", "CAFÉ DE OLLA", "Pan de elote"],
    ["Librería", "El Doblez", "Tinta de Barrio", "6d2a30", "fbe7b3", "LIBROS USADOS", "Compra y venta"],
    ["Taquería", "El Trompito Rojo", "Salsa de Luna", "af3021", "ffecab", "AL PASTOR", "Suadero • Cabeza"],
    ["Panadería", "La Media Nube", "El Trigalito", "254065", "ffe5be", "RECIÉN SALIDO", "Conchas • Bolillos"],
    ["Bicicletas", "Pedal de Lluvia", "Rayo de Cobre", "194452", "ffb842", "TALLER", "Ajustes • Parches"],
    ["Jugos", "Naranja al Vuelo", "Piña con Sol", "196040", "fff09d", "AGUAS FRESCAS", "Limón con chía"],
    ["Cerámica", "Barro de Luz", "Olla de Cielo", "374770", "f4dba5", "HECHO A MANO", "Vajillas • Jarras"],
    ["Fonda", "La Olla Verde", "Comal de Patio", "803728", "f6e6bd", "MENÚ DEL DÍA", "Sopa • Guisado"],
  ];
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048">';
  let seed = 109;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rect = (x, y, w, h, c, r = 0) => (svg += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#${c}"/>`);
  const oval = (x, y, w, h, c) => (svg += `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="#${c}"/>`);
  const path = (d, c, w = 0) => (svg += `<path d="${d}" ${w ? `stroke="#${c}" stroke-width="${w}" fill="none"` : `fill="#${c}"`}/>`);
  const text = (x, y, s, c, sz, wide, serif = false, italic = false) => {
    const size = Math.min(sz, wide / (s.length * (serif ? 0.74 : 0.69)));
    svg += `<text x="${x}" y="${y}" text-anchor="middle" font-family="DejaVu ${serif ? "Serif" : "Sans"}" font-weight="bold" font-style="${italic ? "italic" : "normal"}" font-size="${size}" fill="#${c}">${s}</text>`;
  };
  const group = (x, y) => (svg += `<g transform="translate(${x} ${y})">`);
  const end = () => (svg += "</g>");
  const amber = "ffcd75",
    cream = "fff0ce",
    wood = "885033",
    black = "252328",
    green = "82aa57",
    red = "de4638",
    pink = "f97995",
    ink = "19383c";
  const colors = [amber, red, "f5a63f", cream, "65b1ad", pink, green, "e8d9b1"];
  svg +=
    '<defs><linearGradient id="shade" x2="0%" y2="100%"><stop stop-color="#100e1c" stop-opacity=".68"/><stop offset=".39" stop-color="#000" stop-opacity=".03"/><stop offset=".89" stop-color="#ffce85" stop-opacity=".025"/><stop offset="1" stop-color="#120916" stop-opacity=".58"/></linearGradient><radialGradient id="beam"><stop stop-color="#fff5b6" stop-opacity=".28"/><stop offset="1" stop-color="#ffcb67" stop-opacity="0"/></radialGradient></defs>';
  const pick = () => colors[Math.floor(rand() * colors.length)];
  const bloom = (x, y, c) => {
    for (let i = 0; i < 6; i++) oval(x + Math.sin(i * 1.047) * 4.5, y + Math.cos(i * 1.047) * 4.5, 3.5, 4, c);
    oval(x, y, 2.8, 2.8, "ffba36");
  };
  const pot = (x, y, c, r) => {
    oval(x, y - r, r, r, c);
    rect(x - r * 0.52, y - r * 2, r * 1.04, r * 0.6, c);
    oval(x, y - r * 2, r * 0.62, r * 0.16, cream);
    oval(x, y - r * 2, r * 0.45, r * 0.1, black);
    rect(x - r * 0.91, y - r * 1.4, 1.82 * r, r * 0.26, cream);
    oval(x - r * 0.6, y - r * 0.74, r * 0.1, r * 0.25, "ffffff");
  };
  for (const [i, [kind, name, alt, base, accent, main, sub]] of shops.entries()) {
    group((i % 4) * 512, Math.floor(i / 4) * 512);
    rect(0, 0, 512, 512, black);
    // Receding side walls, pendant shades, deep shadow under the lintel.
    rect(
      16,
      18,
      480,
      273,
      ["9d744b", "a17858", "aac7bc", "ab7b62", "8b573b", "675047", "b27545", "754628", "5a7981", "b9a14e", "a66e41", "cca57a"][i],
    );
    path("M0 0H512L448 53H64Z", "392f2a");
    for (let j = 0; j < 5; j++) rect(51, 50 + j * 49, 410, 1, "775841");
    for (let s of [0, 1]) path(s ? "M512 2L448 53V266L512 320Z" : "M0 2L64 53V266L0 320Z", "423537");
    for (let j = 0; j < 3; j++) {
      const x = 89 + j * 164,
        y = 24 + (j % 2) * 13;
      rect(x - 1, 0, 3, y, black);
      oval(x, y + 6, 17, 6, cream);
      path(`M${x - 23} ${y + 5}l15 -13h16l15 13Z`, base);
    }
    const board = (x, y, w, h) => {
      rect(x - 4, y - 4, w + 8, h + 8, "ae7547");
      rect(x, y, w, h, ink);
      text(x + w / 2, y + 24, main, amber, 16, w - 8);
      text(x + w / 2, y + 48, sub, cream, 14, w - 8, true, true);
      if (h > 85) {
        rect(x + 12, y + 59, w - 24, 1, cream);
        text(x + w / 2, y + 79, i === 4 ? "Espresso   $32" : i === 6 ? "Orden   $65" : "Para llevar", cream, 13, w - 8);
      }
    };
    function shelf(x, y, w) {
      rect(x, y, w, 11, "3b251c");
      rect(x, y, w, 5, "bf834b");
      rect(x, y, w, 2, "efbb80");
    }
    if (i === 2) {
      for (let j = 0; j < 4; j++) {
        let x = 40 + 109 * j;
        rect(x, 125, 104, 134, "e7e4d6", 6);
        rect(x + 8, 131, 88, 18, "3b525d", 3);
        for (let a = 0; a < 4; a++) oval(x + 19 + 11 * a, 140, 3, 3, "99cbc5");
        rect(x + 62, 135, 27, 9, black);
        text(x + 75, 143, "0:" + [24, 38, 12, 17][j], green, 8, 25);
        for (let [r, c] of [
          [44, "97978b"],
          [39, "e8dbc4"],
          [35, "314552"],
          [30, "21333e"],
        ])
          oval(x + 52, 201, r, r, c);
        oval(x + 56, 213, 22, 12, pick());
        oval(x + 43, 215, 14, 11, "7aacc3");
        oval(x + 40, 187, 7, 3, cream);
      }
      for (let j = 0; j < 5; j++) for (let k = 0; k < 4; k++) rect(43 + j * 54, 112 - 9 * k, 48, 9, pick(), 4);
      shelf(30, 120, 440);
      board(316, 50, 134, 62);
    } else if (i === 1) {
      for (let j = 0; j < 10; j++) {
        let x = 40 + (j % 5) * 83 + (j < 5 ? 22 : 0),
          y = (j < 5 ? 155 : 278) - rand() * 16,
          c = [pink, amber, "eb4851", "eddfed", "a493df"][j % 5];
        for (let n = 0; n < 19; n++) {
          let a = x + rand() * 85 - 42,
            b = y - 44 - rand() * 52;
          path(`M${x} ${y - 12}L${a} ${b}`, green, 3);
          oval(a, b + 4, 8, 12, n % 2 ? "3e6536" : "70984d");
          bloom(a, b, c);
        }
        path(`M${x - 23} ${y - 39}h46l-7 39h-32Z`, j % 2 ? "a66148" : "829da1");
        rect(x - 24, y - 41, 48, 5, cream);
      }
    } else if (i === 8) {
      for (let j = 0; j < 2; j++) {
        let u = 41 + j * 240;
        group(u, 0);
        for (let x of [32, 147]) {
          oval(x, 191, 49, 49, black);
          oval(x, 191, 42, 42, "b5b7a9");
          oval(x, 191, 38, 38, "56646b");
          for (let k = 0; k < 12; k++) path(`M${x} 191l${Math.sin(k * 0.524) * 39} ${Math.cos(k * 0.524) * 39}`, "9aafa9", 1);
        }
        path("M32 191L60 126L116 126L76 191H32M76 191L55 110M148 191L109 99H129", j ? amber : red, 7);
        rect(40, 106, 32, 8, black);
        end();
      }
      board(176, 48, 150, 63);
    } else if (i === 0 || i === 6 || i === 4 || i === 11) {
      board(74, 65, 151, 94);
      if (i === 6) {
        rect(342, 36, 5, 181, cream);
        for (let j = 0; j < 25; j++) {
          let w = 96 - 1.6 * j + rand() * 14;
          rect(345 - w / 2, 75 + j * 5, w, 7, j % 2 ? "eb833e" : "912f1c", 4);
        }
        oval(345, 63, 20, 12, amber);
      } else if (i === 4) {
        rect(289, 126, 141, 70, "bcc5b7", 8);
        rect(300, 147, 119, 45, black);
        rect(300, 144, 119, 6, amber);
        for (let j = 0; j < 6; j++) rect(298 + j * 21, 114, 17, 13, cream, 4);
        for (let x of [318, 379]) {
          rect(x, 151, 8, 20, wood);
          rect(x - 7, 176, 24, 16, cream, 3);
        }
      } else if (i === 0) {
        rect(252, 99, 200, 109, "9eaba5");
        rect(270, 116, 150, 67, black);
        rect(256, 181, 192, 13, "e0d9ba");
        path("M285 66H396L372 99H305Z", "d3d7bc");
        for (let x of [288, 345, 401]) for (let j = 0; j < 9; j++) oval(x, 202 - j * 3, 21, 3, j % 2 ? "ffdf91" : "c69041");
      } else for (let j = 0; j < 3; j++) pot(264 + j * 75, 201, "b74e2c", 35);
      shelf(16, 205, 480);
      rect(10, 216, 492, 94, base);
      for (let n = 0; n < 16; n++)
        for (let j = 0; j < 3; j++) {
          let x = 19 + n * 30,
            y = 220 + j * 30;
          rect(x, y, 28, 28, n % 2 ? "eee2c3" : "d3b577");
          path(`M${x + 14} ${y + 2}l12 12 -12 12 -12 -12Z`, base);
          oval(x + 14, y + 14, 5, 5, accent);
        }
    } else {
      for (let j = 0; j < 3; j++) {
        let y = 116 + j * 71;
        rect(29, y - 63, 450, 66, j === 0 ? "503522" : "362921");
        shelf(22, y, 467);
        for (let n = 0; n < 8; n++) {
          let x = 60 + n * 55,
            c = pick();
          if (i === 3) {
            rect(x - 20, y - 46, 39, 45, "eedeba", 6);
            for (let l = 0; l < 23; l++) oval(x - 15 + rand() * 29, y - 4 - rand() * 33, 4, 4, l % 5 ? c : pick());
            rect(x - 19, y - 51, 36, 7, red, 2);
            rect(x - 14, y - 28, 28, 11, cream);
          }
          if (i === 7) {
            for (let l = 0; l < 3; l++) {
              let q = x - 15 + l * 14;
              oval(q, y - 13 - (l % 2) * 22, 15, 11, l % 2 ? "b0612e" : "dda555");
              path(`M${q - 9} ${y - 16 - (l % 2) * 22}q10 -10 19 0`, "ffe8be", 3);
            }
          }
          if (i === 5) {
            for (let l = 0; l < 5; l++) {
              let h = 31 + rand() * 30;
              rect(x - 24 + l * 11, y - h, 10, h, pick());
              rect(x - 23 + l * 11, y - h + 4, 8, 3, cream);
              rect(x - 23 + l * 11, y - 7, 8, 2, wood);
            }
          }
          if (i === 9)
            for (let l = 0; l < 12; l++) oval(x + rand() * 38 - 19, y - rand() * 35 - 10, 10, 10, [green, "ffbe39", "de7929"][j]);
          if (i === 10) pot(x, y - 2, n % 2 ? "58858a" : "c47442", 14 + rand() * 10);
        }
      }
      board(i % 2 ? 334 : 45, 181, 125, 69);
    }
    // Glazing and the contact shadows inside the reveal.
    svg += '<rect width="512" height="320" fill="url(#shade)"/>';
    for (const x of [89, 253, 417]) svg += `<ellipse cx="${x}" cy="85" rx="77" ry="92" fill="url(#beam)"/>`;
    if (![0, 6, 11].includes(i)) svg += '<path d="M12 0H144L32 315H0ZM170 0H189L77 315H58Z" fill="white" opacity=".073"/>';
    for (let j = 0; j < 15; j++)
      svg += `<rect x="${j * 2}" y="${j * 2}" width="${512 - j * 4}" height="${320 - j * 4}" fill="none" stroke="#130e13" stroke-width="5" opacity=".06"/>`;
    rect(0, 277, 512, 43, base);
    rect(0, 281, 512, 3, accent);
    text(256, 307, sub, cream, 20, 460, true, true);
    for (let j = 0; j < 2; j++) {
      group(0, 324 + j * 92);
      let bg = j ? accent : base,
        fg = j ? base : accent;
      rect(0, 0, 512, 88, bg);
      rect(7, 6, 498, 75, fg, 3);
      rect(9, 8, 494, 71, bg, 3);
      if (i % 3 === 1) for (let x of [33, 479]) bloom(x, 45, fg);
      else if (i % 3 === 2) {
        for (let x of [36, 474]) {
          oval(x, 45, 23, 23, fg);
          oval(x, 45, 18, 18, bg);
          oval(x, 45, 12, 12, fg);
        }
      } else
        for (let y of [40, 47]) {
          rect(18, y, 42, 3, fg);
          rect(452, y, 42, 3, fg);
        }
      text(256, 27, kind.toUpperCase(), fg, 18, 380);
      text(256, 67, j ? alt : name, fg, 37, 408, i % 3 !== 2, i % 2 === 1);
      end();
    }
    end();
  }
  const signs = [
    ["ÚLTIMOS GLOBOS", "¡Que no se te vaya!"],
    ["¡GRACIAS!", "Ajolote a salvo"],
    ["POSTALES", "Falta la Catedral"],
    ["POSTALES", "Colección completa"],
    ["ATOLE DE OLLA", "Guayaba • Canela"],
    ["¡YA QUEDÓ!", "Cuidado, está caliente"],
    ["TELAS POR METRO", "Descarga por aquí"],
    ["PASO LIBRE", "Gracias por tu ayuda"],
    ["TALLER DE GRABADO", "Sábado • Entrada libre"],
    ["BAILE EN LA PLAZA", "Domingo a las seis"],
    ["LIBROS USADOS", "Compra • Venta"],
    ["FLORES", "Ramos por encargo"],
  ];
  for (const [i, [a, b]] of signs.entries()) {
    group((i % 4) * 512, 1536 + Math.floor(i / 4) * 112);
    const base = ["a62443", "20596a", "8a3421", "173675", "862342", "285544"][i >> 1];
    rect(0, 0, 512, 112, base);
    rect(6, 6, 500, 100, amber, 4);
    rect(9, 9, 494, 94, base, 3);
    text(256, 52, a, cream, 39, 470, true);
    text(256, 86, b, amber, 26, 460, false, true);
    end();
  }
  group(0, 1872);
  for (let i = 0; i < 4; i++) {
    group(i * 248, 0);
    rect(0, 0, 248, 176, cream);
    rect(10, 10, 228, 128, ["dfa281", "8cc5c3", "ea9268", "77b4ce"][i]);
    oval(172, 43, 24, 24, "ffe093");
    for (let n = 0; n < 8; n++) {
      let h = 20 + rand() * 24;
      rect(10 + n * 28, 138 - h, 28, h, n % 2 ? ink : wood);
    }
    if (i === 0) {
      for (let x of [42, 80, 149, 201]) {
        rect(x, 55, 7, 63, wood);
        oval(x, 62, 27, 31, green);
      }
    }
    if (i === 1) {
      rect(31, 71, 186, 53, cream);
      for (let x of [60, 103, 146, 189]) {
        rect(x - 15, 91, 30, 28, ink);
        oval(x, 91, 15, 15, ink);
      }
    }
    if (i === 2) {
      rect(109, 18, 5, 100, ink);
      rect(114, 20, 24, 38, "16815d");
      rect(137, 20, 24, 38, cream);
      rect(161, 20, 24, 38, red);
    }
    if (i === 3) {
      for (let x of [53, 151]) {
        rect(x, 50, 30, 75, "ab6950");
        path(`M${x - 2} 50l17 -32 17 32Z`, ink);
        rect(x + 10, 59, 10, 20, black);
      }
      oval(116, 84, 29, 25, "e3b56d");
      rect(83, 83, 68, 44, cream);
    }
    for (let x of [98, 133]) {
      oval(x, 120, 13, 17, black);
      oval(x, 100, 12, 10, black);
      path(`M${x - 12} 99v-16l11 11 13 -11v16Z`, black);
      path(`M${x} 132q28 12 17 -20`, black, 5);
    }
    text(124, 162, ["La Alameda", "Los portales", "La plaza", "La Catedral"][i], ink, 16, 220, true);
    end();
  }
  for (let i = 0; i < 16; i++) {
    rect(992, i * 11, 538, 11, "939693");
    rect(992, i * 11, 538, 3, "596264");
    rect(992, i * 11 + 3, 538, 2, "ced3cb");
  }
  rect(1530, 0, 518, 176, "ffffff");
  end();
  const tex = sharp(Buffer.from(svg + "</svg>"));
  mkdirSync(dir, { recursive: true });
  await Promise.all(
    [2048, 1024].map((size) =>
      tex
        .clone()
        .resize(size)
        .webp({ quality: 94, smartSubsample: true, effort: 6 })
        .toFile(dir + "/calle-" + size + ".webp"),
    ),
  );
}

// g: ground floor top. f: upper floor. k: upper floors in the kit. top: roof line. drop: floors skipped in the texture.
// wall: raw colours that take the stucco tint, the first one is the reference. cut: window cells across the module.
// bays: the module can be split in that many equal parts. bal: balcony spans in metres, sill: slab over the floor base.
// zone: weights for Centro, Roma, Condesa, Juarez, barrios, Chapultepec/Polanco. shop: weight of its ground floor as a shop / as a home.
const B3 = [0.333, 0.667];
const LAYERS = [
  { id: "roma_brick", kit: "roma_brick_townhouse_3f", g: 4.36, f: 3.72, k: 2, top: 12.9, wall: ["8f4230"], brick: 1, cut: B3, bays: 3, bal: [[0.64, 2.88], [3.88, 6.12], [7.12, 9.36]], sill: 0.1, zone: [1, 6, 2, 3, 2, 1], shop: [3, 0], tone: "brick" },
  { id: "roma_mansion", kit: "roma_courtyard_mansion_2f", g: 4.05, f: 4.16, k: 1, top: 9.5, wall: ["82a097"], cut: B3, bays: 3, bal: [[0.5, 2.7], [3.1, 6.9], [7.3, 9.5]], sill: 0.45, zone: [2, 7, 2, 4, 1, 2], shop: [0, 4], tone: "stucco" },
  { id: "roma_eclectic", kit: "roma_eclectic_apartments_4f", g: 4.0, f: 3.59, k: 3, top: 16.26, wall: ["a55c49"], cut: B3, bays: 3, bal: [[0.71, 2.86], [3.93, 6.07], [7.14, 9.29]], sill: 0.4, zone: [2, 7, 3, 4, 1, 1], shop: [0, 5], tone: "stucco" },
  { id: "roma_modern", kit: "roma_modern_infill_5f", g: 4.07, f: 3.33, k: 4, drop: 2, top: 18.1, wall: ["7c7266"], cut: [0.38, 0.72], bays: 1, zone: [0, 4, 4, 2, 0.5, 3], shop: [3, 1], tone: "concrete" },
  { id: "roma_neoclassical", kit: "roma_neoclassical_cafe_2f", g: 4.0, f: 4.15, k: 1, top: 9.45, wall: ["c87a2a"], cut: B3, bays: 3, bal: [[0.25, 9.65]], sill: 0.4, zone: [3, 6, 3, 3, 1, 1], shop: [4, 0], tone: "stucco" },
  { id: "condesa_cafe", kit: "condesa_cafe_arcade_4f", g: 4.15, f: 3.1, k: 3, drop: 1, top: 14.33, wall: ["a0c1ab"], cut: [0.36, 0.64], bays: 1, bal: [[0.2, 3.4], [6.6, 9.8]], sill: 0.12, zone: [0.3, 3, 8, 1.5, 0.5, 2], shop: [4, 0], tone: "deco" },
  { id: "condesa_fluted", kit: "condesa_fluted_terracotta_3f", g: 4.25, f: 3.1, k: 2, top: 11.28, wall: ["b54930", "ce8256"], cut: [0.35, 0.65], bays: 1, bal: [[3.7, 6.3]], sill: 0.12, zone: [0.3, 2, 8, 1, 0.5, 2], shop: [3, 0], tone: "strong" },
  { id: "condesa_streamline", kit: "condesa_streamline_5f", g: 4.15, f: 3.1, k: 4, drop: 2, top: 17.4, wall: ["ebe6d2"], cut: [0.31, 0.58, 0.82], bays: 1, bal: [[8.1, 9.85]], sill: 0.17, zone: [0.5, 3, 8, 3, 1.5, 4], shop: [0, 5], tone: "pale" },
  { id: "centro_deco", kit: "centro_art_deco_retail_4f", g: 4.4, f: 3.7, k: 3, drop: 1, top: 17.45, fill: "c7ac81", wall: ["c7ac81", "e9d4b0", "8e7150"], stone: 1, cut: B3, bays: 3, zone: [5, 0.5, 0.5, 3, 0.5, 1], shop: [4, 0], tone: "stone" },
  { id: "centro_cantera", kit: "centro_cantera_arcade_3f", g: 5.1, f: 4.55, k: 2, top: 15.7, fill: "73695d", wall: ["b0a086", "73695d", "c0b099"], stone: 1, cut: B3, bays: 3, bal: [[0.5, 2.85], [3.8, 6.2], [7.15, 9.5]], sill: 0.55, zone: [6, 0.3, 0, 1.5, 0.3, 0], shop: [5, 1], tone: "stone" },
  { id: "centro_ochre", kit: "centro_ochre_stucco_3f", g: 4.4, f: 3.77, k: 2, top: 13.14, wall: ["d8792a", "955c37"], cut: B3, bays: 3, bal: [[0.4, 2.9], [3.75, 6.25], [7.1, 9.6]], sill: 0.8, zone: [7, 1.5, 0.5, 2, 1.5, 0], shop: [5, 0], tone: "stucco" },
  { id: "centro_tezontle", kit: "centro_tezontle_baroque_3f", g: 4.7, f: 4.29, k: 2, top: 14.5, wall: ["863a32"], stone: 1, brick: 2, cut: B3, bays: 3, bal: [[0.5, 2.8], [3.85, 6.15], [7.2, 9.5]], sill: 0.7, zone: [8, 0, 0, 0.7, 0.3, 0], shop: [5, 1], tone: "tezontle" },
  { id: "centro_porfirian", kit: "centro_porfirian_corner_4f", x: [-5, 1.2], g: 5.95, f: 3.63, k: 3, top: 17.38, wall: ["b9a284", "7b6551"], stone: 1, cut: [0.5], bays: 2, bal: [[0.47, 2.6], [3.57, 5.7]], sill: 0.8, zone: [5, 2, 0.5, 2, 0, 0], shop: [3, 1], tone: "stone" },
  { id: "tiendita", kit: "cdmx_corner_tiendita_apt", g: 4.0, f: 3.04, k: 3, top: 14.0, wall: ["e2ae64"], cut: [0.41, 0.64], bays: 1, bal: [[4.2, 9.8]], sill: 0.12, zone: [2, 2, 1, 3, 7, 2], shop: [4, 0], tone: "strong" },
  { id: "vecindad", kit: "cdmx_historic_vecindad", g: 3.95, f: 3.55, k: 1, top: 8.43, wall: ["edb23c", "c15335"], cut: B3, bays: 3, bal: [[0.5, 3.0], [3.55, 6.05], [6.6, 9.45]], sill: 0.2, zone: [4, 3, 1, 3, 7, 3], shop: [0, 6], tone: "strong" },
  { id: "narvarte", kit: "cdmx_narvarte_midcentury", g: 3.3, f: 3.06, k: 4, drop: 2, top: 16.3, wall: ["f6f1db"], cut: [0.27, 0.53, 0.78], bays: 1, zone: [1.5, 2.5, 3, 6, 4, 5], shop: [0, 5], tone: "pale" },
  { id: "red_brick", kit: "cdmx_red_brick_unidad", g: 3.1, f: 3.18, k: 4, drop: 2, top: 16.7, wall: ["98402a"], brick: 1, cut: [0.38, 0.67], bays: 1, bal: [[4.1, 6.75]], sill: 0.25, zone: [1, 1, 2, 4, 5, 3], shop: [0, 4], tone: "brick" },
  { id: "santamaria", kit: "cdmx_santamaria_eclectic", g: 3.75, f: 3.38, k: 2, top: 11.9, wall: ["ecae95", "b78866"], cut: B3, bays: 3, bal: [[0.95, 3.0], [4.0, 6.0], [7.0, 9.0]], sill: 0.4, zone: [3, 5, 2, 6, 4, 2], shop: [0, 6], tone: "stucco" },
  { id: "taller", kit: "cdmx_taller_oficio_infill", g: 3.97, f: 2.8, k: 1, top: 7.45, wall: ["35919a"], cut: [0.35, 0.67], bays: 1, zone: [2, 1, 0.5, 2, 8, 2], shop: [5, 0], tone: "strong" },
  { id: "castelar", kit: "polanco_castelar_courtyard", g: 4.75, f: 3.68, k: 2, top: 14.0, wall: ["eac8a4", "dbb28f"], cut: B3, bays: 3, bal: [[0.6, 3.15], [3.7, 6.3], [6.85, 9.4]], sill: 0.45, zone: [0, 2, 4, 2, 0.5, 7], shop: [0, 3], tone: "pale" },
  { id: "contemporary", kit: "polanco_contemporary_terrace", g: 3.85, f: 3.06, k: 5, drop: 2, top: 20.0, wall: ["c9c4b9"], cut: [0.35, 0.52, 0.68, 0.84], bays: 1, zone: [0, 3, 4, 3, 0.7, 7], shop: [0, 3], tone: "pale" },
  { id: "casa", make: "casa", w: 8, g: 2.95, f: 2.8, k: 2, top: 9.75, wall: ["cfa57e"], cut: [0.5], bays: 1, bal: [[4.35, 7.6]], sill: 0.06, zone: [1, 1, 0.5, 2, 12, 5], shop: [0, 9], tone: "strong" },
  { id: "tower_teal", make: "teal", g: 5.4, f: 3.9, k: 2, top: 15.0, wall: [], cut: [0.25, 0.5, 0.75], bays: 8, tower: 1 },
  { id: "tower_dark", make: "dark", g: 5.4, f: 3.9, k: 2, top: 15.0, wall: [], cut: [0.333, 0.667], bays: 6, tower: 1 },
  { id: "tower_ribbon", make: "ribbon", g: 4.6, f: 3.6, k: 2, top: 13.6, wall: ["c9c0b0"], cut: [0.25, 0.5, 0.75], bays: 4, tower: 1 },
  { id: "tower_fins", make: "fins", g: 5.0, f: 3.7, k: 2, top: 14.0, wall: [], cut: [0.25, 0.5, 0.75], bays: 8, tower: 1 },
  { id: "tower_resid", make: "resid", g: 4.2, f: 3.05, k: 2, top: 11.6, wall: ["dcc9a8"], cut: [0.5], bays: 2, tower: 1 },
  { id: "court", make: "court", w: 8, g: 3.0, f: 2.95, k: 2, top: 9.7, wall: ["d8cbb4"], cut: [0.5], bays: 2 },
  { id: "stucco", make: "blank", g: 0, f: 7.5, k: 1, top: 7.5, wall: ["cccccc"], pattern: 2, cut: [], bays: 1 },
  { id: "tabique", make: "blank", g: 0, f: 7.5, k: 1, top: 7.5, wall: ["cccccc"], pattern: 3, cut: [], bays: 1 },
];

const HTML = `<!doctype html><meta charset="utf-8"><body><script type="module">
import * as T from "three"; import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"; import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
const W=${W}, H=${H}, SS=3, KITS="${fsUrl(KITS)}", TEX="${fsUrl(TEX)}";
const r=new T.WebGLRenderer({antialias:false}); r.autoClear=false;
const ld=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tl=new T.TextureLoader();
const tex=async(n,srgb)=>{const t=await tl.loadAsync(TEX+n+".png"); t.wrapS=t.wrapT=T.RepeatWrapping; if(srgb)t.colorSpace=T.SRGBColorSpace; t.generateMipmaps=true; t.minFilter=T.LinearMipmapLinearFilter; t.anisotropy=8; return t;};
const [stA,stN,coA,coN,noi]=await Promise.all([tex("estuco_albedo",1),tex("estuco_normal"),tex("cantera_albedo",1),tex("cantera_normal"),tex("noise")]);
const fmt={type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true};
const G=new T.WebGLRenderTarget(W*SS,H*SS,{...fmt,count:2}), F=new T.WebGLRenderTarget(W*SS,H*SS,{...fmt,count:3,depthBuffer:false}), O=[0,1,2].map(()=>new T.WebGLRenderTarget(W,H,{type:T.UnsignedByteType,depthBuffer:false}));
const gmat=new T.ShaderMaterial({glslVersion:T.GLSL3,side:T.DoubleSide,vertexShader:\`in vec3 color; out vec3 vc; out vec3 vn; out float vz; out float vcat; void main(){ vc=color; vn=normal; vz=position.z; vcat=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }\`,
 fragmentShader:\`in vec3 vc; in vec3 vn; in float vz; in float vcat; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main(){ vec3 n=normalize(vn); a=vec4(vc,floor(vcat+.01)+1.); b=vec4(n.xy*(n.z<0.?-1.:1.),vz,1.); }\`});
const quad=new T.Mesh(new T.PlaneGeometry(2,2)), qs=new T.Scene(), qc=new T.Camera(); quad.frustumCulled=false; qs.add(quad);
const vq="out vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }";
const res=new T.ShaderMaterial({glslVersion:T.GLSL3,vertexShader:vq,uniforms:{A:{value:null},B:{value:null},stA:{value:stA},stN:{value:stN},coA:{value:coA},coN:{value:coN},noi:{value:noi},size:{value:new T.Vector2()},wall:{value:[]},nw:{value:0},stone:{value:0},brick:{value:0},pattern:{value:0},fill:{value:new T.Vector3()},back:{value:0},gh:{value:0},seed:{value:0}},
fragmentShader:\`
in vec2 v; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
uniform sampler2D A,B,stA,stN,coA,coN,noi; uniform vec2 size; uniform vec3 wall[4]; uniform vec3 fill; uniform float nw,stone,brick,pattern,back,gh,seed;
float zat(vec2 p){ p.x=fract(p.x); vec4 q=texture(B,clamp(p,vec2(0.),vec2(1.))); return q.w>.5?q.z:back; }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec4 a=texture(A,v), b=texture(B,v); vec2 m=v*size; bool sky=b.w<.5;
  if(sky){ a=vec4(fill,1.); b=vec4(0.,0.,back,1.); }
  int cat=int(a.w+.01)-1; vec3 n=vec3(b.xy,sqrt(max(0.,1.-dot(b.xy,b.xy))));
  // Ambient occlusion in the height field, stronger towards the sky.
  float occ=0.,ws=0.; float rot=h2(gl_FragCoord.xy)*.39;
  for(int i=0;i<16;i++){ float t=float(i)*.3927+rot; vec2 d=vec2(cos(t),sin(t)); float up=.55+.55*max(d.y,0.); float hz=0.;
    for(int j=0;j<7;j++){ float R=.035*pow(1.85,float(j)+h2(gl_FragCoord.yx+float(i))*.5); float dz=zat(v+d*R/size)-b.z; hz=max(hz,clamp(dz/R-.06,0.,1.6)*exp(-R*.9)); }
    occ+=min(hz,1.25)*up; ws+=up; }
  float ao=exp(-1.5*occ/ws);
  float sh=0.; for(int j=1;j<=22;j++){ float t=float(j)*.055; float dz=zat(v+vec2(t*.32,t)/size)-b.z; sh=max(sh,smoothstep(.0,.12,dz-t*.55)*(1.-t/1.6)); }
  ao*=1.-.34*sh;
  vec3 raw=a.rgb, base=raw*raw; float w=0., rel=1., lum=dot(base,vec3(.3,.5,.2));
  if(cat==0) for(int i=0;i<int(nw);i++){ vec3 q=wall[i]; if(distance(raw,q)<.036){ w=1.; vec3 q0=wall[0]*wall[0]; rel=dot(q*q,vec3(.3,.5,.2))/dot(q0,vec3(.3,.5,.2)); rel=mix(1.,rel,.8); break; } }
  // Bricks vary around the reference colour, so look at the hue too.
  if(cat==0&&brick>.5&&w<.5){ float r1=raw.r/max(dot(raw,vec3(.333)),.01), r0=wall[0].r/dot(wall[0],vec3(.333)); if(abs(r1-r0)<.17&&raw.r>.47&&raw.r<.8&&raw.b<.46){ w=1.; rel=clamp(lum/dot(wall[0]*wall[0],vec3(.3,.5,.2)),.6,1.6); } }
  vec2 g=vec2(0.); float rough=.88, light=0., k=1.;
  float big=vn(m*.7+seed*7.)*.6+vn(m*2.3+seed)*.4, streak=vn(vec2(m.x*3.1+seed*3.,m.y*.32));
  if(cat==0||cat==2&&lum>.2){
    float l1=dot(texture(stA,m*vec2(.4,.4)).rgb,vec3(.333))/.24, l2=dot(texture(coA,m*.4).rgb,vec3(.333))/.42; k=clamp(mix(l1,l2,stone),.5,1.5); k=mix(1.,k,.7);
    g=mix((texture(stN,m*.4).xy*2.-1.)*.5,(texture(coN,m*.4).xy*2.-1.)*.75,stone);
    k*=mix(.9,1.07,big)*mix(.86,1.03,smoothstep(.15,.6,streak)); rough=mix(.9,.76,stone);
    if(w>.5&&brick>.5&&brick<1.5||pattern==3.){ float bh=pattern==3.?.14:.085, bw=pattern==3.?.29:.25; float row=floor(m.y/bh); vec2 q=vec2(m.x/bw+.5*mod(row,2.),m.y/bh); vec2 fq=fract(q)-.5; vec2 e=vec2(.5)-abs(fq); float mo=min(e.x*bw,e.y*bh); float jj=smoothstep(.002,.012,mo);
      float hh=h2(floor(q)+3.); k*=mix(1.25,.72+.5*hh,jj); g*=.6; g+=(1.-smoothstep(.006,.02,mo))*vec2(sign(fq.x)*step(e.x*bw,e.y*bh),sign(fq.y)*step(e.y*bh,e.x*bw))*.5; }
    if(pattern==2.){ // Party wall: rain stains, patches and the marks of old roofs.
      float s1=vn(vec2(m.x*5.,m.y*.22)), s2=vn(vec2(m.x*1.3+9.,m.y*.3)); k*=mix(.7,1.05,smoothstep(.1,.55,s1*.5+s2*.6)); float pa=smoothstep(.62,.66,vn(m*.55+31.)); k*=mix(1.,1.16,pa); k*=mix(1.,.86,smoothstep(.7,.74,vn(m*.9+77.))); }
    if(pattern==3.) k*=mix(.75,1.1,vn(vec2(m.x*1.5,m.y*.4)+5.));
  } else if(cat==1){ rough=.07; light=.5; base=mix(base*.75,vec3(.035,.055,.07),.35); }
  else if(cat==2){ rough=.42; }
  else if(cat==3){ if(m.y>gh){ light=.5; rough=.25; base=mix(base*.32,vec3(.12,.1,.08),.4); } else { light=1.; rough=.3; base*=.6; } }
  else if(cat==4){ rough=.5; }
  else if(cat==5){ rough=.8; k=mix(.7,1.25,vn(m*22.)); }
  if(cat!=1) base*=k; vec3 c=w>.5?vec3(.62*rel*k):base; c*=mix(1.,ao,cat==3&&m.y<gh?.35:1.);
  // Splash marks where the wall meets the pavement.
  if(cat==0&&pattern<1.5) c*=mix(.72,1.,smoothstep(.0,.55,m.y+big*.4-.2));
  n=normalize(n+vec3(g*(cat==0?1.:0.),0.));
  o0=vec4(clamp(c,0.,1.),1.); o1=vec4(n.xy*.5+.5,.5,1.); o2=vec4(w,light,rough,1.);
}\`});
const down=new T.ShaderMaterial({glslVersion:T.GLSL3,vertexShader:vq,uniforms:{t:{value:null},s:{value:0}},fragmentShader:\`in vec2 v; out vec4 o; uniform sampler2D t; uniform float s; void main(){ ivec2 p=ivec2(gl_FragCoord.xy)*\${SS}; vec4 c=vec4(0.); for(int i=0;i<\${SS};i++)for(int j=0;j<\${SS};j++)c+=texelFetch(t,p+ivec2(i,j),0); c/=float(\${SS*SS}); if(s>.5)c.rgb=mix(c.rgb*12.92,1.055*pow(max(c.rgb,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c.rgb)); o=vec4(c.rgb,1.); }\`});
const pass=(m,rt)=>{ quad.material=m; r.setRenderTarget(rt); r.render(qs,qc); };
const hex=(h)=>new T.Vector3(parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255);

// Modules without a kit are assembled from boxes with the same colour and category layout.
function maker(){ const P=[],N=[],C=[],U=[]; const add=(x0,x1,y0,y1,z0,z1,h,cat=0)=>{ const g=new T.BoxGeometry(x1-x0,y1-y0,z1-z0).toNonIndexed(); g.translate((x0+x1)/2-5,(y0+y1)/2,(z0+z1)/2); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); const c=hex(h); for(let i=0;i<g.attributes.position.count;i++){ C.push(c.x,c.y,c.z); U.push(cat,0); } };
  return { add, mesh(){ const g=new T.BufferGeometry(); g.setAttribute("position",new T.Float32BufferAttribute(P,3)); g.setAttribute("normal",new T.Float32BufferAttribute(N,3)); g.setAttribute("color",new T.Float32BufferAttribute(C,3)); g.setAttribute("uv",new T.Float32BufferAttribute(U,2)); return g; } }; }
const DARK="1c262b", ALU="9aa3a6";
function windowBox(m,x0,x1,y0,y1,z,frame,glass,panes=2,curtain="cfc6b4"){ m.add(x0,x1,y0,y1,z-.16,z-.14,glass,1); const t=.05; m.add(x0,x1,y0,y0+t,z-.15,z-.05,frame,2); m.add(x0,x1,y1-t,y1,z-.15,z-.05,frame,2); for(let i=0;i<=panes;i++){ const x=x0+(x1-x0-t)*i/panes; m.add(x,x+t,y0,y1,z-.15,z-.05,frame,2); } }
const MAKE={
  // The barrio house: metal gate, barred window, aluminium windows, a small balcony with its railing.
  casa(m,L){ const w="cfa57e", trim="efe6d2", gate="51616b", bar="2b3236"; const wall=(x0,x1,y0,y1)=>m.add(x0,x1,y0,y1,-.3,0,w,0);
    wall(0,.35,0,2.95); m.add(.35,3.75,0,2.5,-.3,-.18,gate,2); for(let i=0;i<17;i++) m.add(.42+i*.196,.5+i*.196,.12,1.95,-.18,-.13,"62737d",2); m.add(.35,3.75,1.98,2.06,-.18,-.1,"3d4a52",2); m.add(.35,3.75,0,.1,-.18,-.1,"3d4a52",2); for(const x of [.35,1.95,2.05,3.67]) m.add(x,x+.08,0,2.5,-.18,-.08,"3d4a52",2); for(let i=0;i<8;i++) m.add(.5+i*.42,.53+i*.42,2.06,2.5,-.18,-.14,"3d4a52",2); wall(.35,3.75,2.5,2.95);
    wall(3.75,4.35,0,2.95); m.add(4.35,5.3,0,2.2,-.3,-.16,"7a3b26",0); m.add(4.45,5.2,.2,.95,-.16,-.12,"8c4a30",0); m.add(4.45,5.2,1.1,2.0,-.16,-.12,"8c4a30",0); m.add(5.08,5.16,1.0,1.12,-.12,-.06,"c9a24a",2); wall(4.35,5.3,2.2,2.95); m.add(4.25,5.4,2.2,2.3,-.1,.05,trim,0);
    wall(5.3,5.85,0,2.95); wall(5.85,7.6,0,.95); wall(5.85,7.6,2.2,2.95); wall(7.6,8,0,2.95); windowBox(m,5.85,7.6,.95,2.2,0,ALU,"3c5966",2); m.add(5.75,7.7,.85,.95,-.05,.08,trim,0); for(let i=0;i<13;i++) m.add(5.88+i*.14,5.905+i*.14,.95,2.2,.0,.03,bar,2); for(const y of [1.2,1.95]) m.add(5.85,7.6,y,y+.025,.0,.035,bar,2);
    m.add(0,8,0,.55,-.05,.03,"7f3f31",0); m.add(.35,3.75,0,.55,-.1,-.1,gate,2);
    for(let k=0;k<2;k++){ const y=2.95+k*2.8; m.add(0,8,y-.1,y+.08,-.1,.09,trim,0); wall(0,.7,y+.08,y+2.7); wall(.7,3.5,y+.08,y+1.0); wall(.7,3.5,y+2.2,y+2.7); windowBox(m,.7,3.5,y+1.0,y+2.2,0,ALU,k?"4a6a76":"3c5966",3); m.add(.6,3.6,y+.92,y+1.0,-.05,.09,trim,0); wall(3.5,4.6,y+.08,y+2.7); windowBox(m,4.6,7.35,y+.1,y+2.25,0,ALU,"436370",3); wall(4.6,7.35,y+2.25,y+2.7); wall(7.35,8,y+.08,y+2.7);
      m.add(4.35,7.6,y-.05,y+.1,0,.42,trim,0); for(let i=0;i<25;i++) m.add(4.38+i*.132,4.4+i*.132,y+.1,y+1.0,.38,.41,bar,2); m.add(4.35,7.6,y+.98,y+1.03,.37,.42,bar,2); m.add(4.6,4.95,y+.1,y+.36,.1,.34,"a5522f",0); m.add(4.55,5.0,y+.36,y+.72,.08,.36,"4f7a38",5); }
    m.add(0,8,8.45,8.65,-.1,.12,trim,0); m.add(0,8,8.65,9.65,-.3,0,w,0); m.add(0,8,9.65,9.75,-.3,.05,trim,0); },
  court(m){ const w="d8cbb4"; const wall=(x0,x1,y0,y1)=>m.add(x0,x1,y0,y1,-.3,0,w,0); for(let k=0;k<3;k++){ const y=k*2.95+(k?.05:0), h=k?2.95:3; wall(0,.9,y,y+h); wall(.9,3.0,y,y+.95); wall(.9,3.0,y+2.25,y+h); wall(3.0,4.7,y,y+h); wall(4.7,6.0,y,y+1.35); wall(4.7,6.0,y+2.25,y+h); wall(6.0,8,y,y+h); windowBox(m,.9,3.0,y+.95,y+2.25,0,"4a4f52","3f5d69",3); windowBox(m,4.7,6.0,y+1.35,y+2.25,0,"4a4f52","5a7884",2); m.add(.8,3.1,y+.88,y+.95,-.05,.06,"b7ac98",0); m.add(4.6,6.1,y+1.28,y+1.35,-.05,.06,"b7ac98",0); m.add(0,8,y+h-.16,y+h,-.05,.025,"c4b8a2",0); }
    m.add(7.3,7.4,0,9.7,.0,.09,"8b8a84",2); wall(0,8,8.95,9.6); m.add(0,8,9.6,9.7,-.3,.05,"b7ac98",0); },
  teal(m){ const gl=["3d7f8a","35737f","438995","397986"], sp="20535f", al="c3cdd0"; m.add(0,10,0,5.4,-1.6,-1.5,"2c4e58",1); for(let i=0;i<4;i++){ m.add(i*2.5+1.1,i*2.5+1.4,0,4.9,-.7,-.2,"b9bfc0",2); m.add(i*2.5+.03,i*2.5+.07,0,4.9,-1.5,-1.42,al,2); } m.add(0,10,2.6,2.66,-1.5,-1.44,al,2); m.add(0,10,4.7,5.4,-1.6,.06,"dfe3e2",2); m.add(3.6,6.4,2.9,3.05,-1.5,.5,"6d7476",2); m.add(3.9,6.1,0,2.8,-1.48,-1.4,"8fb5bb",1);
    for(let k=0;k<2;k++) for(let i=0;i<8;i++){ const x=i*1.25,y=5.4+k*3.9; m.add(x,x+1.25,y,y+1.05,-.12,-.05,sp,1); m.add(x,x+1.25,y+1.05,y+3.9,-.12,-.06-((i*7+k*3)%5)*.004,gl[(i*5+k*3)%4],1); } for(let k=0;k<2;k++){ const y=5.4+k*3.9; m.add(0,10,y-.05,y+.05,-.1,.06,al,2); m.add(0,10,y+1.03,y+1.07,-.1,.0,al,2); } for(let i=0;i<=8;i++) m.add(i*1.25-.03,i*1.25+.03,5.4,13.2,-.1,.07,al,2);
    m.add(0,10,13.2,15,-.5,-.4,"24454e",2); for(let i=0;i<12;i++) m.add(0,10,13.25+i*.14,13.3+i*.14,-.4,-.1,al,2); m.add(0,10,14.85,15,-.4,.08,"dfe3e2",2); for(let i=0;i<=4;i++) m.add(i*2.5-.05,i*2.5+.05,13.2,15,-.2,.05,al,2); },
  dark(m){ const gl=["1d2c38","22323f","19262f","263846"]; m.add(0,10,0,5.4,-1.2,-1.1,"27363f",1); for(let i=0;i<3;i++){ m.add(i*3.333-.35,i*3.333+.35,0,5.4,-.9,.0,"6e675d",0); m.add(i*3.333+1.6,i*3.333+1.66,0,4.7,-1.1,-1.0,"b08d55",2);} m.add(9.65,10,0,5.4,-.9,.0,"6e675d",0); m.add(0,10,4.75,5.4,-1.1,.04,"2b3034",2); m.add(3.7,6.3,2.7,2.85,-1.1,.6,"b08d55",2);
    for(let k=0;k<2;k++) for(let i=0;i<6;i++){ const x=i*1.6667,y=5.4+k*3.9; m.add(x+.012,x+1.655,y+.02,y+.95,-.1,-.02,"141d24",1); m.add(x+.012,x+1.655,y+.97,y+3.88,-.1,-.02-((i*5+k*7)%4)*.006,gl[(i*3+k*5)%4],1); } m.add(0,10,5.4,13.2,-.2,-.1,"0b0f12",2); for(let k=0;k<2;k++) m.add(0,10,5.36+k*3.9,5.44+k*3.9,-.1,.1,"77828a",2);
    m.add(0,10,13.2,15,-.2,-.03,"161f26",1); for(let i=0;i<6;i++) m.add(i*1.6667-.01,i*1.6667+.02,13.2,15,-.1,.0,"0b0f12",2); m.add(0,10,13.16,13.26,-.1,.1,"77828a",2); m.add(0,10,14.9,15,-.2,.06,"77828a",2); },
  ribbon(m){ const w="c9c0b0"; m.add(0,10,0,4.6,-1.0,-.9,"33474f",1); for(let i=0;i<4;i++){ m.add(i*2.5+1.0,i*2.5+1.5,0,4.6,-.9,.0,"b4aa99",0); m.add(i*2.5-.02,i*2.5+.02,0,3.7,-.9,-.84,ALU,2);} m.add(0,10,2.7,2.76,-.9,-.84,ALU,2); m.add(0,10,3.7,4.6,-.9,.05,w,0);
    for(let k=0;k<2;k++){ const y=4.6+k*3.6; m.add(0,10,y,y+1.35,-.5,.0,w,0); m.add(0,10,y+1.35,y+1.42,-.4,.1,"ddd5c6",0); m.add(0,10,y+3.38,y+3.6,-.5,.1,"ddd5c6",0); m.add(0,10,y+1.42,y+3.38,-.5,-.42,k?"3d5661":"486470",1); for(let i=0;i<=8;i++) m.add(i*1.25-.03,i*1.25+.03,y+1.42,y+3.38,-.44,-.34,"3a3f42",2); m.add(0,10,y+2.75,y+2.8,-.44,-.36,"3a3f42",2); for(let i=0;i<=4;i++) m.add(i*2.5-.16,i*2.5+.16,y+1.35,y+3.5,-.5,-.12,"b4aa99",0); m.add(3.0,3.55,y+1.42,y+1.85,-.4,-.05,"d9d9d3",2); for(let q=0;q<4;q++) m.add(3.05,3.5,y+1.5+q*.08,y+1.53+q*.08,-.05,-.03,"8b8f8f",2); }
    m.add(0,10,11.8,13.45,-.5,.0,w,0); m.add(0,10,13.45,13.6,-.5,.12,"ddd5c6",0); },
  fins(m){ m.add(0,10,0,5,-1.3,-1.2,"30464f",1); for(let i=0;i<=8;i++) m.add(i*1.25-.09,i*1.25+.09,0,13.4,-.5,.35,"e8e4da",0); for(let i=0;i<8;i++) m.add(i*1.25+.6,i*1.25+.65,0,4.4,-1.2,-1.12,"4b5458",2); m.add(0,10,4.4,5,-1.3,.0,"3b454a",2);
    for(let k=0;k<2;k++){ const y=5+k*3.7; m.add(0,10,y,y+.75,-.4,-.2,"4c5a60",2); m.add(0,10,y+.75,y+3.7,-.4,-.28,k?"3a5f73":"446c80",1); m.add(0,10,y+.72,y+.78,-.3,-.12,"9aa6aa",2); for(let i=0;i<8;i++) m.add(i*1.25+.6,i*1.25+.65,y+.75,y+3.7,-.3,-.2,"59666b",2); } m.add(0,10,12.4,13.7,-.5,-.1,"b9b4a8",0); m.add(0,10,13.4,14,-.5,.4,"e8e4da",0); },
  resid(m){ const w="dcc9a8", tr="f1e8d6"; const wall=(x0,x1,y0,y1)=>m.add(x0,x1,y0,y1,-.4,0,w,0); m.add(0,10,0,4.2,-1.2,-1.1,"3c5058",1); for(const x of [0,4.6,9.6]) m.add(x,x+.4,0,4.2,-1.1,.0,"8f7a60",0); m.add(5,9.6,0,3.3,-1.05,-.6,"75624c",0); for(let i=0;i<11;i++) m.add(5.1+i*.42,5.14+i*.42,0,3.3,-.6,-.55,"5d4d3b",0); m.add(1.4,3.6,0,2.6,-1.05,-.95,"7fa0a6",1); m.add(1.0,4.0,2.7,2.9,-1.1,.5,tr,0); m.add(0,10,3.6,4.2,-1.1,.05,tr,0);
    for(let k=0;k<2;k++) for(let s=0;s<2;s++){ const y=4.2+k*3.05, X=(a)=>s?10-a:a, q=(a,b,f)=>f(Math.min(X(a),X(b)),Math.max(X(a),X(b))); q(0,.5,(a,b)=>wall(a,b,y,y+3.05)); q(3.3,5,(a,b)=>{ m.add(a,b,y,y+3.05,-1.3,-1.2,"3f5964",1); m.add(a,b,y,y+.22,-1.3,.35,tr,0); m.add(a,b,y+.22,y+1.1,.24,.3,"8fb0b0",1); m.add(a,b,y+1.08,y+1.13,.22,.32,ALU,2); m.add(a,b,y+2.7,y+3.05,-1.25,-.1,w,0); for(let i=0;i<3;i++){ const x=a+i*(b-a)/2; m.add(x-.025,x+.025,y+.2,y+2.7,-1.2,-1.14,"4a4f52",2);} });
      q(.5,2.9,(a,b)=>{ wall(a,b,y,y+.85); wall(a,b,y+2.45,y+3.05); windowBox(m,a,b,y+.85,y+2.45,0,"4a4f52","436370",3); m.add(a-.06,b+.06,y+.78,y+.85,-.05,.07,tr,0); }); q(2.9,3.3,(a,b)=>wall(a,b,y,y+3.05)); }
    for(let k=0;k<2;k++) m.add(0,10,4.14+k*3.05,4.26+k*3.05,-.05,.03,tr,0); wall(0,10,10.3,11.45); m.add(0,10,11.45,11.6,-.4,.1,tr,0); },
  blank(m,L){ m.add(0,10,0,7.5,-.3,0,L.wall[0],0); },
};
window.bake=async(L)=>{
  const x0=L.x?L.x[0]:-5, w=L.x?L.x[1]-L.x[0]:L.w||10, s=new T.Scene(); let geos=[];
  if(L.make){ const m=maker(); MAKE[L.make](m,L); geos=[m.mesh()]; } else { const g=await ld.loadAsync(KITS+L.kit+".glb"); g.scene.updateMatrixWorld(true); g.scene.traverse(o=>{ if(o.isMesh){ const q=o.geometry.clone().applyMatrix4(o.matrixWorld); if(q.attributes.color.itemSize==4||!(q.attributes.color.array instanceof Float32Array)){ const c=q.attributes.color,a=new Float32Array(c.count*3); for(let i=0;i<c.count;i++){a[i*3]=c.getX(i);a[i*3+1]=c.getY(i);a[i*3+2]=c.getZ(i);} q.setAttribute("color",new T.BufferAttribute(a,3)); } geos.push(q); } }); }
  // The main wall plane is the depth where most of the front facing area lies.
  const hist=new Map(); for(const g of geos){ const P=g.attributes.position,I=g.index; const n=I?I.count:P.count; for(let i=0;i<n;i+=3){ const a=I?I.getX(i):i,b=I?I.getX(i+1):i+1,c=I?I.getX(i+2):i+2; const ar=((P.getX(b)-P.getX(a))*(P.getY(c)-P.getY(a))-(P.getY(b)-P.getY(a))*(P.getX(c)-P.getX(a)))/2; if(ar>.02){ const z=Math.round((P.getZ(a)+P.getZ(b)+P.getZ(c))/3*10)/10; hist.set(z,(hist.get(z)||0)+ar); } } s.add(new T.Mesh(g,gmat)); }
  let zmax=-99; for(const g of geos){ g.computeBoundingBox(); zmax=Math.max(zmax,g.boundingBox.max.z); } const wallZ=[...hist].filter(q=>q[0]>zmax-2.2).sort((a,b)=>b[1]-a[1])[0][0];
  const drop=(L.drop||0)*L.f, Ht=L.top-drop, y1=L.g+(L.k-(L.drop||0)-(L.drop?1:0))*L.f;
  G.scissorTest=false; G.viewport.set(0,0,W*SS,H*SS); r.setRenderTarget(G); r.setClearColor(0,0); r.clear();
  const shot=(a,b,ta,tb)=>{ const c=new T.OrthographicCamera(x0,x0+w,b,a,0.01,zmax-wallZ+13); c.position.z=zmax+.05; const va=Math.round(ta/Ht*H*SS), vb=Math.round(tb/Ht*H*SS); G.viewport.set(0,va,W*SS,vb-va); G.scissor.set(0,va,W*SS,vb-va); G.scissorTest=true; r.setRenderTarget(G); r.render(s,c); };
  if(drop){ shot(0,y1,0,y1); shot(y1+drop,L.top,y1,Ht); } else shot(0,L.top,0,L.top);
  const u=res.uniforms; u.A.value=G.textures[0]; u.B.value=G.textures[1]; u.size.value.set(w,Ht); u.wall.value=[0,1,2,3].map(i=>L.wall[i]?hex(L.wall[i]):new T.Vector3(9,9,9)); u.nw.value=L.wall.length; u.stone.value=L.stone||0; u.brick.value=L.brick||0; u.pattern.value=L.pattern||0; u.fill.value=hex(L.fill||L.wall[1]||L.wall[0]||"888888"); u.back.value=wallZ-.35; u.gh.value=L.make?0:L.g; u.seed.value=L.id.length+L.g;
  pass(res,F); const out=[]; for(let i=0;i<3;i++){ down.uniforms.t.value=F.textures[i]; down.uniforms.s.value=i==0?1:0; pass(down,O[i]); const px=new Uint8Array(W*H*4); r.readRenderTargetPixels(O[i],0,0,W,H,px); let b=""; for(let k=0;k<px.length;k+=32768) b+=String.fromCharCode.apply(null,px.subarray(k,k+32768)); out.push(btoa(b)); }
  for(const g of geos) g.dispose(); return {wallZ,Ht,out};
};
document.title="ok";
</script>`;

// Keep the original faces when available, otherwise use the game's bundled fonts.
function signFont(family, original, bundled) {
  const url = existsSync(FONTS + original) ? fsUrl(FONTS + original) : "/ui/" + bundled;
  return `@font-face{font-family:${family};src:url("${url}")}`;
}
const ATLAS = `<!doctype html><meta charset="utf-8"><style>
${signFont("Rub", "Rubik-Bold.ttf", "archivo.woff2")}
${signFont("Lib", "LinLibertine_RB_G.ttf", "barlow-SemiBold.woff2")}
${signFont("LibI", "LinLibertine_RBI_G.ttf", "barlow-BoldItalic.woff2")}
${signFont("Bas", "GenBkBasBI.ttf", "barlow-BlackItalic.woff2")}
${signFont("Bio", "LinBiolinum_RB_G.ttf", "barlow-SemiBold.woff2")}
body{margin:0;background:transparent}</style><canvas id="c" width="2048" height="2048"></canvas><script type="module">
await Promise.all(["Rub","Lib","LibI","Bas","Bio"].map(f=>document.fonts.load("bold 40px "+f)));
const c=document.getElementById("c"),x=c.getContext("2d"); const F={R:"Rub, Ubuntu",L:"Lib, 'DejaVu Serif'",I:"LibI, 'DejaVu Serif'",B:"Bas, 'DejaVu Serif'",O:"Bio, Ubuntu"};
let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const S=[["TACOS DON BETO","R","#c8232c","#ffe9b0","#ffc93c"],["FARMACIA LA SALUD","R","#0d7a4f","#ffffff","#bfe8cf"],["ABARROTES LUPITA","R","#f2b61f","#a31621","#ffffff"],["Café Jacaranda","I","#4a2f6b","#f4e3ff","#c9a2ea"],
["PANADERÍA EL TRIGAL","L","#7a3a1c","#ffe2ad","#d9963f"],["PAPELERÍA EL LÁPIZ","R","#1660a8","#fff36b","#ffffff"],["Fonda Doña Mari","B","#efe2c6","#a3262a","#2f6b4a"],["LIBRERÍA LA PÁGINA","L","#20352f","#e9d7a6","#b08a44"],
["TORTILLERÍA LA MILPA","R","#ffffff","#1d6b3a","#e0a020"],["JUGOS Y LICUADOS","R","#f0671f","#fffbe6","#ffd84a"],["FERRETERÍA EL TORNILLO","R","#22262b","#f5c518","#f5c518"],["ESTÉTICA BELLA","O","#e5668f","#ffffff","#ffd6e4"],
["Mezcalería Agave","I","#12302c","#9fe0c0","#4f8f78"],["ZAPATERÍA LEONA","L","#5c1a1b","#f3dcb6","#c79a56"],["FLORERÍA ROSITA","B","#fbe6ec","#b32558","#3b7d4a"],["ÓPTICA CLARA","O","#e9f3f6","#154b66","#36a0c4"],
["LAVANDERÍA BURBUJA","R","#3aa6c9","#ffffff","#d6f2fb"],["DULCERÍA LA PIÑATA","R","#d1257f","#ffe45c","#5fd0c5"],["CERRAJERÍA 24 HRS","R","#c9a21a","#1a1a1a","#1a1a1a"],["HELADOS NEVADITO","B","#bfe7e2","#c2374b","#ffffff"],
["ANTOJITOS MEXICANOS","R","#0f6b55","#ffd34d","#e23b3b"],["VETERINARIA HUELLITAS","O","#ffffff","#2b6cb0","#f08a24"],["CANTINA LA PALOMA","L","#2a1a12","#e8b04a","#8a2f22"],["GALERÍA NORTE","O","#101214","#f2efe8","#f2efe8"]];
const fit=(t,f,w,h)=>{ let s=h; do{ x.font="bold "+s+"px "+F[f]; s-=1; }while(x.measureText(t).width>w&&s>8); };
S.forEach(([t,f,bg,fg,ac],i)=>{ const X=i%4*512,Y=(i/4|0)*128; const g=x.createLinearGradient(0,Y,0,Y+128); x.fillStyle=bg; x.fillRect(X,Y,512,128); g.addColorStop(0,"rgba(255,255,255,.14)"); g.addColorStop(1,"rgba(0,0,0,.16)"); x.fillStyle=g; x.fillRect(X,Y,512,128); x.strokeStyle=ac; x.lineWidth=5; if(i%3!=1) x.strokeRect(X+9,Y+9,494,110); else { x.fillStyle=ac; x.fillRect(X,Y+108,512,9); } x.fillStyle=fg; x.textAlign="center"; x.textBaseline="middle"; fit(t,f,450,78); x.fillText(t,X+256,Y+(i%3==1?56:67)); });
// Square blade signs.
const Q=[["TACOS","#c8232c","#ffe9b0","taco"],["","#0d8a55","#ffffff","cross"],["CAFÉ","#3b2418","#f6e3c0","cup"],["PAN","#e8a33d","#5a2a12","bread"],["ABIERTO","#14202c","#ff7a59","open"],["FONDA","#efe2c6","#a3262a","pot"],["HOTEL","#17324f","#ffd98a","star"],["BAR","#241018","#ff5f8f","glass"]];
Q.forEach(([t,bg,fg,ic],i)=>{ const X=i*256,Y=768; x.save(); x.translate(X,Y); x.fillStyle=bg; x.fillRect(0,0,256,256); x.strokeStyle=fg; x.lineWidth=8; x.strokeRect(14,14,228,228); x.fillStyle=fg; x.translate(128,t?98:128); x.lineCap="round";
 if(ic=="cross"){ x.fillRect(-26,-78,52,156); x.fillRect(-78,-26,156,52); } if(ic=="taco"){ x.beginPath(); x.arc(0,34,62,Math.PI,0); x.fill(); x.fillStyle="#4b8a3a"; for(let k=0;k<7;k++){ x.beginPath(); x.arc(-48+k*16,-6-Math.sin((k+.5)/7*3.14)*26,11,0,7); x.fill(); } x.fillStyle="#f2c14e"; x.beginPath(); x.arc(0,40,56,Math.PI,0); x.fill(); }
 if(ic=="cup"){ x.fillRect(-42,-14,74,50); x.lineWidth=9; x.beginPath(); x.arc(36,8,16,-1.5,1.5); x.stroke(); for(const q of [-20,0,20]){ x.beginPath(); x.moveTo(q,-28); x.quadraticCurveTo(q+12,-42,q,-58); x.stroke(); } } if(ic=="bread"){ x.beginPath(); x.ellipse(0,0,66,38,0,0,7); x.fill(); x.strokeStyle=bg; x.lineWidth=7; for(const q of [-34,-8,18]){ x.beginPath(); x.moveTo(q,-22); x.lineTo(q+16,20); x.stroke(); } }
 if(ic=="open"){ x.lineWidth=7; x.beginPath(); x.ellipse(0,30,96,44,0,0,7); x.stroke(); } if(ic=="pot"){ x.fillRect(-50,-14,100,54); x.fillRect(-64,-6,128,12); x.fillRect(-40,-30,80,9); } if(ic=="star"){ x.beginPath(); for(let k=0;k<10;k++){ const a=k*.6283-1.571,q=k%2?22:54; x.lineTo(Math.cos(a)*q,Math.sin(a)*q); } x.fill(); } if(ic=="glass"){ x.beginPath(); x.moveTo(-48,-48); x.lineTo(48,-48); x.lineTo(0,8); x.fill(); x.fillRect(-5,0,10,44); x.fillRect(-28,40,56,8); }
 x.restore(); if(t){ x.fillStyle=fg; x.textAlign="center"; x.textBaseline="middle"; fit(t,"R",ic=="open"?142:200,58); x.fillText(t,X+128,Y+(ic=="open"?130:196)); } });
// Painted murals for the party walls, worn by the sun.
const M=[(w)=>{ x.fillStyle="#e2b64a"; x.fillRect(0,0,w,w); x.fillStyle="#b4342c"; x.beginPath(); x.arc(w*.5,w*.44,w*.3,0,7); x.fill(); for(let i=0;i<24;i++){ x.save(); x.translate(w*.5,w*.44); x.rotate(i*.2618); x.fillStyle=i%2?"#d8662e":"#f3ddb0"; x.beginPath(); x.moveTo(w*.31,-14); x.lineTo(w*.47,0); x.lineTo(w*.31,14); x.fill(); x.restore(); } x.fillStyle="#f6e6c2"; x.textAlign="center"; x.textBaseline="middle"; fit("REFRESCOS","R",w*.5,90); x.fillText("REFRESCOS",w*.5,w*.42); fit("SOLECITO","I",w*.44,80); x.fillText("Solecito",w*.5,w*.55); x.fillStyle="#6b2a1e"; x.fillRect(0,w*.86,w,w*.14); x.fillStyle="#f6e6c2"; fit("BIEN FRÍOS","R",w*.6,52); x.fillText("BIEN FRÍOS",w*.5,w*.93); },
(w)=>{ x.fillStyle="#1f5a7a"; x.fillRect(0,0,w,w); x.fillStyle="#f2e9d2"; x.fillRect(0,w*.1,w,w*.03); x.fillRect(0,w*.87,w,w*.03); x.textAlign="center"; x.textBaseline="middle"; fit("CHOCOLATE","L",w*.84,110); x.fillText("CHOCOLATE",w*.5,w*.28); x.fillStyle="#f0b43c"; fit("La Abuelita","B",w*.8,130); x.fillText("La Abuelita",w*.5,w*.49); x.fillStyle="#7a3d20"; x.fillRect(w*.33,w*.62,w*.3,w*.2); x.strokeStyle="#7a3d20"; x.lineWidth=16; x.beginPath(); x.arc(w*.65,w*.71,w*.055,-1.5,1.5); x.stroke(); x.strokeStyle="#f2e9d2"; x.lineWidth=7; for(const q of [.4,.48,.56]){ x.beginPath(); x.moveTo(w*q,w*.6); x.quadraticCurveTo(w*(q+.03),w*.575,w*q,w*.555); x.stroke(); } },
(w)=>{ const g=x.createLinearGradient(0,0,0,w); g.addColorStop(0,"#f39a5a"); g.addColorStop(.5,"#e2567a"); g.addColorStop(1,"#41307a"); x.fillStyle=g; x.fillRect(0,0,w,w); x.fillStyle="#fbe3a0"; x.beginPath(); x.arc(w*.68,w*.3,w*.13,0,7); x.fill(); x.fillStyle="#2c2258"; x.beginPath(); x.moveTo(0,w*.7); x.lineTo(w*.22,w*.5); x.lineTo(w*.32,w*.56); x.lineTo(w*.5,w*.38); x.lineTo(w*.62,w*.52); x.lineTo(w*.8,w*.58); x.lineTo(w,w*.66); x.lineTo(w,w); x.lineTo(0,w); x.fill(); x.fillStyle="#f4eee6"; x.beginPath(); x.moveTo(w*.42,w*.46); x.lineTo(w*.5,w*.38); x.lineTo(w*.57,w*.465); x.lineTo(w*.52,w*.45); x.lineTo(w*.48,w*.475); x.fill(); for(let i=0;i<9;i++){ const X=w*(.06+i*.11),Y=w*(.78+.05*Math.sin(i*2.1)),R=w*(.05+.02*(i%3)); x.fillStyle=["#1f8a70","#e8b23a","#d94f3a"][i%3]; for(let k=0;k<8;k++){ x.save(); x.translate(X,Y); x.rotate(k*.785); x.beginPath(); x.ellipse(R*.7,0,R*.6,R*.24,0,0,7); x.fill(); x.restore(); } x.fillStyle="#fbe3a0"; x.beginPath(); x.arc(X,Y,R*.3,0,7); x.fill(); } },
(w)=>{ x.fillStyle="#e9dfc8"; x.fillRect(0,0,w,w); x.fillStyle="#1c7a6e"; for(let i=0;i<6;i++) for(let j=0;j<6;j++){ if((i+j)%2) continue; x.beginPath(); x.moveTo(w*i/6,w*j/6); x.lineTo(w*(i+1)/6,w*j/6); x.lineTo(w*(i+.5)/6,w*(j+1)/6); x.fill(); } x.fillStyle="#d0402f"; x.beginPath(); x.arc(w*.5,w*.5,w*.3,0,7); x.fill(); x.fillStyle="#1d2740"; x.beginPath(); x.ellipse(w*.5,w*.53,w*.12,w*.17,0,0,7); x.fill(); x.fillStyle="#f0b43c"; for(let k=-3;k<=3;k++){ x.save(); x.translate(w*.5,w*.46); x.rotate(k*.32); x.beginPath(); x.ellipse(0,-w*.2,w*.028,w*.08,0,0,7); x.fill(); x.restore(); } x.fillStyle="#f4eee6"; x.beginPath(); x.arc(w*.46,w*.49,w*.022,0,7); x.arc(w*.54,w*.49,w*.022,0,7); x.fill(); x.fillStyle="#e2723a"; x.beginPath(); x.moveTo(w*.47,w*.54); x.lineTo(w*.53,w*.54); x.lineTo(w*.5,w*.6); x.fill(); }];
M.forEach((f,i)=>{ x.save(); x.beginPath(); x.rect(i*512,1024,512,512); x.clip(); x.translate(i*512,1024); f(512); x.restore(); for(let k=0;k<2600;k++){ const a=rnd(); x.fillStyle=a<.5?"rgba(232,220,196,"+(.05+rnd()*.22)+")":"rgba(70,55,45,"+rnd()*.12+")"; const w=2+rnd()*9,h=2+rnd()*(a<.2?70:10); const X=i*512+rnd()*(512-w),Y=1024+rnd()*(512-h); x.fillRect(X,Y,w,h); } });
// Railings, 128 px per metre, one metre tall, transparent behind.
const rail=(Y,f)=>{ x.save(); x.beginPath(); x.rect(0,Y,2048,128); x.clip(); x.translate(0,Y); x.strokeStyle=x.fillStyle="#22282b"; f(); x.restore(); };
rail(1536,()=>{ x.fillRect(0,2,2048,9); x.fillRect(0,18,2048,5); x.fillRect(0,116,2048,8); x.lineWidth=5; for(let i=0;i<128;i++) x.fillRect(i*16+5,4,5,120); for(let i=0;i<32;i++){ x.beginPath(); x.arc(i*64+32,72,22,0,7); x.stroke(); x.beginPath(); x.arc(i*64,100,10,0,7); x.stroke(); } });
rail(1664,()=>{ x.fillRect(0,2,2048,10); x.fillRect(0,114,2048,8); for(let i=0;i<150;i++) x.fillRect(i*13.65+4,4,5,120); });
rail(1792,()=>{ x.fillStyle="#e4d8c0"; x.fillRect(0,0,2048,22); x.fillRect(0,106,2048,22); for(let i=0;i<64;i++){ const X=i*32+16; x.beginPath(); x.moveTo(X-6,20); x.quadraticCurveTo(X-3,44,X-11,76); x.quadraticCurveTo(X-9,98,X-7,108); x.lineTo(X+7,108); x.quadraticCurveTo(X+9,98,X+11,76); x.quadraticCurveTo(X+3,44,X+6,20); x.fill(); } });
// Swatches of 128 px: awning stripes (x is along the awning), then solids.
const A=[["#c03a35","#f6ead2"],["#1f7a5c","#f6ead2"],["#e2a22e","#f6ead2"],["#24507e","#f0f0ea"],["#7c2433","#7c2433"],["#2f4a3c","#2f4a3c"],["#d9772b","#f8d9a0"],["#d15c86","#fbe8ee"]];
A.forEach(([a,b],i)=>{ x.fillStyle=a; x.fillRect(i*128,1920,128,128); x.fillStyle=b; x.fillRect(i*128+32,1920,32,128); x.fillRect(i*128+96,1920,32,128); const g=x.createLinearGradient(0,1920,0,2048); g.addColorStop(0,"rgba(0,0,0,.18)"); g.addColorStop(.25,"rgba(0,0,0,0)"); g.addColorStop(.85,"rgba(0,0,0,0)"); g.addColorStop(1,"rgba(0,0,0,.12)"); x.fillStyle=g; x.fillRect(i*128,1920,128,128); });
x.fillStyle="#fff"; x.fillRect(1024,1920,128,128); // White, for plain vertex colour.
x.fillStyle="#6f7a80"; x.fillRect(1152,1920,128,128); x.fillStyle="#58636a"; for(let i=0;i<8;i++) x.fillRect(1152,1920+i*16,128,4); // Louvres.
x.fillStyle="#7d5238"; x.fillRect(1280,1920,128,128); x.fillStyle="#5d3a26"; x.fillRect(1288,1928,112,112); x.fillStyle="#86583c"; x.fillRect(1296,1936,96,44); x.fillRect(1296,1988,96,44); // Roof door.
x.strokeStyle="#8d9698"; x.lineWidth=3; for(let i=0;i<=8;i++){ x.beginPath(); x.moveTo(1408+i*16,1920); x.lineTo(1408+i*16,2048); x.stroke(); x.beginPath(); x.moveTo(1408,1920+i*16); x.lineTo(1536,1920+i*16); x.stroke(); } x.lineWidth=8; x.strokeRect(1411,1923,122,122); // Laundry cage mesh.
["#d94f3a","#f2efe8","#2f6fa3","#e8b23a","#5fae8b","#c65a86","#f2efe8","#3d4a78"].forEach((q,i)=>{ x.fillStyle=q; x.fillRect(1538+i*16,1926,13,60+(i*37%40)); }); x.fillStyle="#555"; x.fillRect(1536,1922,128,4); // Clothes line.
x.fillStyle="#173a5e"; x.fillRect(1664,1920,128,128); x.fillStyle="#7f9ab4"; for(let i=0;i<=8;i++) x.fillRect(1664+i*16,1920,2,128); for(let i=0;i<=4;i++) x.fillRect(1664,1920+i*32,128,2); // Solar panel.
for(const [X,flower] of [[1792,1],[1920,0]]){ x.save(); x.beginPath(); x.rect(X,1920,128,128); x.clip(); for(let k=0;k<150;k++){ const a=rnd()*3.14,q=Math.pow(rnd(),.6)*58,px=X+64+Math.cos(a)*q,py=2040-Math.sin(a)*q*1.7; x.save(); x.translate(px,py); x.rotate(rnd()*6.28); x.fillStyle=["#3f6b34","#55843f","#2f5630","#6f9a4a"][k%4]; x.beginPath(); x.ellipse(0,0,9,4,0,0,7); x.fill(); x.restore(); } if(flower) for(let k=0;k<34;k++){ const a=rnd()*3.14,q=Math.pow(rnd(),.5)*56,px=X+64+Math.cos(a)*q,py=2032-Math.sin(a)*q*1.65; x.fillStyle=["#d93f86","#e8598f","#f07ab0","#c92f6f"][k%4]; for(let p=0;p<4;p++){ x.beginPath(); x.arc(px+Math.cos(p*1.57)*3.4,py+Math.sin(p*1.57)*3.4,3.6,0,7); x.fill(); } } x.restore(); } // Flower pots.
document.title="ok";</script>`;

const pages = { "/facade": HTML, "/atlas": ATLAS };
const server = await createServer({ configFile: false, root: ROOT, server: { host: "127.0.0.1", port: 5312, fs: { allow: [ROOT, KITS, TEX, FONTS] }, hmr: false }, cacheDir: ".cache/vite-bake", logLevel: "error", plugins: [{ name: "p", configureServer(s) { s.middlewares.use(async (q, a, next) => { const p = pages[q.url?.split("?")[0]]; if (!p) return next(); a.setHeader("content-type", "text/html"); a.end(await s.transformIndexHtml(q.url, p)); }); } }] });
await server.listen(); const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
const open = async (p) => {
  const page = await browser.newPage({ viewport: { width: 2048, height: 2048 } });
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") console.log(m.text().slice(0, 1500));
  });
  await Promise.race([
    new Promise((_, reject) => page.once("pageerror", reject)),
    page.goto(url + p).then(() => page.waitForFunction(() => document.title === "ok", null, { timeout: 120000 })),
  ]);
  return page;
};
mkdirSync(OUT, { recursive: true });
if (preview) mkdirSync(preview, { recursive: true });
if (!only || only.includes("atlas")) {
  const p = await open("atlas"), b = Buffer.from((await p.evaluate(() => document.getElementById("c").toDataURL("image/png"))).split(",")[1], "base64");
  await sharp(b).webp({ quality: 88, alphaQuality: 95, effort: 6 }).toFile(OUT + "signs.webp"); if (preview) writeFileSync(preview + "/atlas.png", b); await p.close();
}
if (!only || only.some((n) => n !== "atlas" && n !== "street")) {
  const p = await open("facade"), raw = [];
  for (const L of LAYERS) {
    if (only && !only.includes(L.id)) continue;
    const q = await p.evaluate((l) => window.bake(l), L); L.th = +q.Ht.toFixed(3);
    const img = await Promise.all(q.out.map((b) => sharp(Buffer.from(b, "base64"), { raw: { width: W, height: H, channels: 4 } }).removeAlpha().flip().raw().toBuffer()));
    raw.push(img); console.log(L.id, "wall z", q.wallZ, "texture height", L.th);
    if (preview) await sharp({ create: { width: W * 3, height: H, channels: 3, background: "#000" } }).composite(img.map((b, i) => ({ input: b, raw: { width: W, height: H, channels: 3 }, left: i * W, top: 0 }))).png().toFile(`${preview}/${L.id}.png`);
  }
  if (!only) {
    for (let s = 0; s * STACK < LAYERS.length; s++) for (const [i, k] of ["c", "n", "m"].entries()) {
      const part = raw.slice(s * STACK, s * STACK + STACK), full = Buffer.concat(part.map((t) => t[i])), src = () => sharp(full, { raw: { width: W, height: H * part.length, channels: 3 } });
      const half = async () => sharp(Buffer.concat(await Promise.all(part.map((t) => sharp(t[i], { raw: { width: W, height: H, channels: 3 } }).resize(W / 2, H / 2, { kernel: "cubic" }).raw().toBuffer()))), { raw: { width: W / 2, height: (H / 2) * part.length, channels: 3 } });
      const save = (im, z) => (k === "m" ? im.webp({ quality: 90, nearLossless: true, effort: 5 }) : im.webp({ quality: k === "c" ? 92 : 86, smartSubsample: true, effort: 5 })).toFile(`${OUT}${k}${s}_${z}.webp`);
      if (k !== "n") await save(src(), W); await save(await half(), W / 2);
    }
    writeFileSync(OUT + "facades.json", JSON.stringify({ width: W, height: H, stack: STACK, layers: LAYERS.map((L) => ({ id: L.id, w: L.x ? +(L.x[1] - L.x[0]).toFixed(3) : L.w ?? 10, th: L.th, g: L.g, f: L.f, k: L.k - (L.drop ?? 0), crown: +(L.top - L.g - L.k * L.f).toFixed(3), cut: L.cut, bays: L.bays, bal: L.bal, sill: L.sill, zone: L.zone, shop: L.shop, tone: L.tone, tower: L.tower })) }));
  }
}
await browser.close(); await server.close(); process.exit(0);
