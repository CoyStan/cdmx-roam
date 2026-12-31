// Display copy only. The route, map letters and score service use the original names.
const items = new Map([
  ["Microondas", "Microwave"], ["Tambo", "Drum"], ["Colchón", "Mattress"],
  ["Base de cama", "Bed frame"], ["Estufa", "Stove"], ["Lavadora", "Washer"], ["Refri", "Fridge"],
]);
export const itemName = (name: string) => items.get(name) ?? name;

// Keep the original Spanish message as the key. It stays the same across a
// language switch, even if the run finishes while the Pause menu is open.
export const notices = {
  expired: "Tu ficha se venció. Esta vuelta solo cuenta en este dispositivo.",
  refused: "El tablero no aceptó tu ficha. Esta vuelta solo cuenta en este dispositivo.",
  unconfirmed: "El tablero no pudo confirmar tu marca. Queda en este dispositivo.",
  busy: "Termina primero lo que traes entre manos.",
  warming: "Calentando el motor…",
  routeError: "No se pudo armar la ruta. Inténtalo otra vez en un momento.",
  locked: "En la vuelta no hay atajos.",
  tooLate: "Ya no alcanza el tiempo para regresar.",
  go: "¡Fierro!",
  void: "¡Anulada!",
  time: "¡Tiempo!",
  local: "Marca local: se queda en este dispositivo.",
  offline: "El tablero no contestó. Tu marca queda guardada aquí, como local.",
  sending: "Mandando tu vuelta al tablero…",
  reset: (seconds: number) => "De vuelta a la calle: −" + seconds + " segundos.",
  rejected: (reason: string) => "El tablero no aceptó la vuelta (" + reason + "). Queda como marca local.",
  rank: (place: number | string, points: string, today: boolean) => "En el tablero" + (today ? " de hoy" : "") + ": lugar " + place + " con " + points + " puntos.",
};

// Only game-authored lines pass through here. Never translate names or board rows.
const lines = new Map([
  [notices.expired, "Your ticket expired. This run counts only on this device."],
  [notices.refused, "The board declined your ticket. This run counts only on this device."],
  [notices.unconfirmed, "The board couldn't confirm this score. It stays on this device."],
  [notices.busy, "Finish your current activity first."],
  [notices.warming, "Warming up the engine…"],
  [notices.routeError, "Couldn’t load the route. Try again in a moment."],
  [notices.locked, "No shortcuts during a run."],
  [notices.tooLate, "No time left to reset."],
  [notices.go, "Go!"], [notices.void, "Void!"], [notices.time, "Time!"],
  [notices.local, "Score saved on this device only."],
  [notices.offline, "Leaderboard unavailable. Your score stays on this device."],
  [notices.sending, "Sending your run to the leaderboard…"],

  ["¡Acá, joven, acá!", "Over here!"],
  ["¡Fierro viejo, espéreme!", "Scrap truck! Wait up!"],
  ["¡Aquí, aquí, no se me vaya!", "Here! Don’t go yet!"],
  ["¡Joven, acá tengo algo!", "I’ve got something for you!"],
  ["¡Párele, párele!", "Stop right here!"],
  ["Calienta el plato, pero no la comida.", "It heats the plate, but the food stays cold."],
  ["Ya nomás daba vueltas y hacía luz.", "All it did was spin and light up."],
  ["Fue bote, fue asador, fue de todo.", "A bin, a grill… it’s been everything."],
  ["Era del agua, de cuando no caía.", "We kept water in it for dry spells."],
  ["Veinte años de siestas, cuídemelo.", "Twenty years of naps. Take care of it."],
  ["Trae más resortes sueltos que un pesero.", "More loose springs than a city bus."],
  ["Rechina aunque nadie se le suba.", "It squeaks even when it’s empty."],
  ["Aguantó tres mudanzas y un temblor.", "It survived three moves and a quake."],
  ["Ahí salieron los mejores frijoles.", "That stove made the best beans."],
  ["Le falta una perilla… y el horno.", "It’s missing a knob… and the oven."],
  ["Camina sola por todo el patio.", "It walks all over the yard by itself."],
  ["Ya nomás centrifugaba corajes.", "That spin cycle drove me nuts."],
  ["Ya nomás enfriaba los recuerdos.", "All it kept cold was memories."],
  ["Se va con todo e imanes.", "You can keep the magnets, too."],
  ["Hacía más ruido que mi compadre.", "It was louder than my buddy."],
  ["¡Dios se lo pague, joven!", "Bless you!"],
  ["Lléveselo antes de que me arrepienta.", "Take it before I change my mind."],
  ["Con cuidado, que pesa.", "Careful, it’s heavy."],
  ["¡Por fin! Ya estorbaba un montón.", "Finally! It was in the way."],
  ["Ahí le encargo, ¿eh?", "Take good care of it, okay?"],
]);

// These are the reasons returned by the shared validator and the score service.
const reasons = new Map([
  ["la camioneta apareció en otro lado", "the truck jumped to another location"],
  ["te bajaste de la camioneta", "you left the truck"],
  ["registro incompleto", "incomplete run log"],
  ["formato", "invalid format"], ["versión", "wrong version"], ["muestras", "invalid run samples"],
  ["eventos", "invalid events"], ["muestra inválida", "invalid sample"],
  ["reinicio inválido", "invalid reset"], ["recogida inválida", "invalid pickup"],
  ["recogidas demasiado seguidas", "pickups too close together"], ["duración", "run too long"],
  ["salida", "wrong starting position"], ["salida en movimiento", "truck moving at the start"],
  ["reinicio demasiado lejos", "reset too far away"], ["reinicio en movimiento", "truck moving after reset"],
  ["velocidad imposible", "impossible speed"], ["más rápido que la camioneta", "truck speed exceeded"],
  ["salto de posición", "sudden change in position"], ["aceleración imposible", "impossible acceleration"],
  ["atravesó un edificio", "truck went through a building"], ["recogida repetida", "duplicate pickup"],
  ["fuera de la ruta", "pickup off route"], ["recogida desde lejos", "too far from pickup"],
  ["recogida demasiado rápida", "too fast at pickup"], ["reloj", "clock error"],
  ["terminó antes de tiempo", "run ended too early"], ["terminó demasiado tarde", "run ended too late"],
  ["demasiadas llamadas", "too many requests"], ["día", "invalid date"], ["no existe", "not found"],
  ["demasiadas vueltas, espera un poco", "too many runs, try again later"],
  ["tablero lleno, intenta en un momento", "leaderboard busy, try again later"],
  ["campo desconocido o faltante", "unknown or missing field"], ["esa vuelta ya se entregó", "run already submitted"],
  ["vuelta desconocida o vencida", "unknown or expired run"], ["ficha inválida", "invalid ticket"],
  ["vuelta vencida", "run expired"], ["la vuelta no arrancó", "run never started"],
  ["apodo", "invalid nickname"], ["origen", "invalid origin"], ["método", "invalid method"],
  ["tipo", "invalid content type"], ["demasiado grande", "request too large"],
  ["json", "invalid JSON"], ["error", "server error"], ["sin motivo", "no reason given"],
]);
export function reasonEn(reason: string) {
  if (reason.startsWith("campo desconocido: ")) return "unknown field";
  return reasons.get(reason) ?? "unknown error";
}

export const resetEn = (seconds: number) => `Back on the road · −${seconds} s`;
export const rejectedEn = (reason: string) => `Leaderboard rejected this run (${reasonEn(reason)}). Your score stays on this device.`;
export function rankEn(rank: string, points: string) {
  const place = rank === "0" ? "Outside today’s top 100" : rank === "?" ? "Today’s leaderboard" : `#${rank} today`;
  return `${place} · ${points} ${points === "1" ? "point" : "points"}.`;
}

// Preserve the confirmed score and whether the result belongs to today.
export function lineEn(text: string) {
  const reset = /^De vuelta a la calle: −(\d+) segundos\.$/.exec(text);
  if (reset) return resetEn(Number(reset[1]));
  const rank = /^En el tablero de hoy: lugar (\d+|\?) con ([\d,]+) puntos\.$/.exec(text);
  if (rank) return rankEn(rank[1], rank[2]);
  const previous = /^En el tablero: lugar (\d+|\?) con ([\d,]+) puntos\.$/.exec(text);
  if (previous) {
    const place = previous[1] === "0" ? "Outside the top 100" : previous[1] === "?" ? "Leaderboard" : "#" + previous[1];
    return place + " · " + previous[2] + (previous[2] === "1" ? " point." : " points.");
  }
  const rejected = /^El tablero no aceptó la vuelta \((.*)\)\. Queda como marca local\.$/s.exec(text);
  if (rejected) return rejectedEn(rejected[1]);
  return lines.get(text) ?? text;
}
