import type { Line, Stop, Story } from "./stories";

const say = (es: string, en: string): Line => ({ es, en });

// Keep these on through lanes, clear of the circles. A driver who misses
// the braking point has room to roll back without entering the junction.
export const fare: Story = {
  id: "taxi", area: "Chapultepec", character: "Tere Luna",
  title: say("¿Dónde me caso?", "Where’s my wedding?"),
  invitation: say("Lleva a la novia en el Taxi Rosa", "Drive the bride in the pink taxi"),
  start: { x: -1680, z: 287 },
  // Local to the car. Keep the lens below the tree canopy.
  shot: [[-3.2, 3.4, 9], [2.6, 1.35, 5], [0, 1, 0]],
  opening: say("¿Me lleva a mi boda? Se me olvidó preguntar dónde es.", "Drive me to my wedding? I forgot to ask where it is."),
  stops: [
    { name: "Torre Mayor", x: -540, z: 276,
      line: say("Nico me dejó seis postales. La primera trae la Torre Mayor.", "Nico left me six postcards. The first one shows Torre Mayor.") },
    { name: "Ángel", x: 167, z: -75,
      line: say("¡Cambio de planes! Atrás dice «donde te pedí la mano». Al Ángel.", "Change of plans! It says “where I proposed.” To the Angel!") },
    { name: "Cuauhtémoc", x: 1020, z: -501,
      line: say("¿Otra pista? «El señor de las plumas». Vamos a Cuauhtémoc.", "Another clue? “The man in feathers.” Let’s try Cuauhtémoc.") },
    { name: "El Caballito", x: 1748, z: -861,
      line: say("Un caballo amarillo. ¡Al Caballito! Ya reconocí la letra.", "A yellow horse. El Caballito! I know that handwriting.") },
    { name: "Alameda Central", x: 2420, z: -870,
      line: say("Es de mi esposo. Hoy cumplimos cincuenta años. ¡A la Alameda!", "It’s my husband’s. Fifty years together today. To the Alameda!") },
    { name: "Bellas Artes", x: 2801, z: -804,
      line: say("¡Bellas Artes! Ahí nos tomaron la única foto de la boda.", "Bellas Artes! That’s where they took our only wedding photo.") },
  ],
  ending: say("¡Ahí está con la misma corbata! Esta vez sí vamos a salir enfocados.", "Same tie and everything! This time we’ll be in focus."),
};

export const detour: Stop = {
  name: "Belisario y Allende", x: 3148, z: -1202,
  line: say("Por Belisario, dobla en Allende. Te descuento 30 s del reloj.", "Turn off Belisario at Allende. I’ll take 30 s off the clock."),
};

export const sprint: Story = {
  id: "night", area: "Zócalo", character: "Luz Tapia",
  title: say("Foto de llegada", "Photo finish"),
  invitation: say("Reta a Luz en un Vocho de noche", "Take on Luz in a Vocho at night"),
  start: { x: 3660, z: -701 },
  shot: [[3668, 4, -693], [3667, 1.7, -703], [3657, 1, -703]],
  opening: say("Soy la del Vocho naranja. Quien pierda lava los dos. ¡A mano!", "I’m in the orange Vocho. Loser washes both cars. By hand!"),
  stops: [
    { name: "Tacuba", x: 3240, z: -944,
      line: say("Por Tacuba, a la izquierda. Si rebasas cerquita sin rozar, ganas 2 s.", "Left on Tacuba. A clean, close pass earns 2 s.") },
    { name: "Reforma Norte", x: 2011, z: -1024,
      line: say("Nos vemos en Reforma. Ojo al tráfico junto a la Alameda.", "See you on Reforma. Watch for traffic by the Alameda.") },
    { name: "Reforma y París", x: 1146, z: -578,
      line: say("Nico me pidió una foto del Ángel. Le dije que saldríamos los dos.", "Nico wants a picture of the Angel. I said we’d both be in it.") },
    { name: "Torres de Reforma", x: 615, z: -314,
      line: say("Nico quiere que saludemos. ¡Traigo las dos manos en el volante!", "Nico wants a wave. I’ve got both hands on the wheel!") },
    { name: "Ángel", x: 96, z: -55,
      line: say("¡La cámara está en MI coche! Para salir en la foto, rebásame.", "The camera’s in MY car! Get ahead of me to get in the shot.") },
  ],
  ending: say("¡Qué fotaza! Bueno, ¿dónde dejé la cubeta?", "What a shot! Now where did I put that bucket?"),
};

export const chatter: Record<"taxi" | "night", Line[]> = {
  taxi: [
    say("Frene suave en cada círculo, que voy pintándome los labios.", "Easy stops inside the rings, please. I’m putting on lipstick."),
    say("Le dije que sí. Ni modo de hacerlo subir otra vez por el anillo.", "I said yes. Couldn’t make him climb back up for the ring."),
    say("Mi nieto Nico salió bueno para los acertijos. Yo, para el chisme.", "My grandson Nico’s good at riddles. Me, I’m good at gossip."),
    say("Me escribe en mayúsculas desde que perdí los lentes.", "He writes in big capitals ever since I lost my glasses."),
    say("Bajo esos árboles ensayamos el vals. Pobres zapatos.", "We practiced our waltz under those trees. Those poor shoes."),
    say("En la foto salió nítido el taxi. Nosotros, dos manchitas.", "The taxi was perfectly sharp. We were two little blurs."),
  ],
  night: [
    say("Cinco minutos para llegar. Soy la L naranja del mapa.", "Five minutes to finish. I’m the orange L on your map."),
    say("Busca el marco verde. Si pasas a 70 o más, te tomo la foto.", "Watch for the green frame. I’ll take your picture if you hit 70 or more."),
    say("La curva se cierra en la glorieta. Suelta tantito el acelerador.", "The circle gets tight. Ease off the gas a little."),
    say("¿Ves el árbol? Rodea la glorieta y enfila hacia el Ángel.", "See the tree? Round the circle and line up with the Angel."),
    say("¡Última recta! A ver si ahora sí me sale la foto.", "Home stretch! Let’s see if I get the shot this time."),
  ],
};
