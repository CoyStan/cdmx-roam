export type JobId = "vera" | "lola" | "tere" | "studio";
export type Pick = 0 | 1;
export type Line = { es: string; en: string };

export function line(es: string, en: string): Line { return { es, en }; }

export const mom = "Mamá";
export const title = line("¿Y tú dónde sales?", "Where are you in the picture?");
export const commission = line("Foto Roma paga $800 por tres fotos del barrio y un autorretrato.",
  "Foto Roma pays $800 for three neighborhood shots and a self-portrait.");

export function invitation(hasPhoto: boolean): Line {
  return hasPhoto
    ? line("Qué bonito el Vocho. Mándame una donde salgas tú.", "Love the Beetle. Send me one with you in it.")
    : line("¿Me mandas una foto de allá? Una en la que salgas tú.",
      "Send me a picture of the city? One with you in it.");
}

type Job = {
  title: Line;
  area: string;
  contact: string;
  brief: Line;
  onSite: Line;
  direction: [Line, Line];
  choices: [Line, Line];
  replies: [Line, Line];
  follow: Line;
};

export const jobs: Record<JobId, Job> = {
  vera: {
    title: line("Antes de abrir", "Before we open"),
    area: "Roma Norte",
    contact: "Vera Solís",
    brief: line("¿Quién madruga en la Roma? Pásale a la fonda de Orizaba.",
      "Want to meet Roma’s early birds? Try the fonda on Orizaba."),
    onSite: line("Mi primer atole es para don Beto. Él me aparta un bolillo.",
      "Beto gets my first cup of atole. He saves me a fresh roll."),
    direction: [
      line("Cuando salga el vapor.", "Catch the steam rising."),
      line("Cuando salude don Beto.", "Catch Beto waving."),
    ],
    choices: [line("El vapor", "The steam"), line("Don Beto", "Beto")],
    replies: [
      line("Dice don Beto que hasta en la foto quema. Ya le sopló.",
        "Beto says it’s hot even in the photo. He blew on it."),
      line("Y eso que juraba que nunca salía bien en las fotos.",
        "And he swore he never looked good in photos."),
    ],
    follow: line("El de guayaba es para Lola, la de los globos del Ángel.",
      "The guava one’s for Lola. She sells balloons by the Angel."),
  },
  lola: {
    title: line("Alas prestadas", "Borrowed wings"),
    area: "Reforma",
    contact: "Lola Ríos",
    brief: line("Quiero una copia para mi puesto. ¿Le das alas a mi ajolote?",
      "I want a print for my stand. Can you give my axolotl wings?"),
    onSite: line("Ya le peiné las branquias a Pétalo. ¡Que no sople el viento!",
      "I combed Petal’s gills. Let’s hope the wind holds off!"),
    direction: [
      line("Cuando Pétalo llegue a las alas.", "When Petal reaches the wings."),
      line("En cuanto me dé un beso.", "When he kisses my cheek."),
    ],
    choices: [line("Pétalo y el Ángel", "Petal and the Angel"), line("Lola y Pétalo", "Lola and Petal")],
    replies: [
      line("¡Ya le hizo competencia al Ángel! Me va a pedir aumento.",
        "Giving the Angel a run for her money! He’s going to want a raise."),
      line("Siempre le toman fotos a Pétalo. Nunca me habían incluido.",
        "Everyone takes pictures of Petal. Nobody ever got me in one."),
    ],
    follow: line("Doña Tere me enseñó a hacer ese nudo. Anda en Bellas Artes.",
      "Tere taught me that knot. You’ll find her at Bellas Artes."),
  },
  tere: {
    title: line("Dos manchitas", "Two little blurs"),
    area: "Bellas Artes",
    contact: "Tere Luna",
    brief: line("En mi foto favorita salí borrosa. El taxi, nítido.",
      "I’m a blur in my favorite photo. The taxi’s in perfect focus."),
    onSite: line("Aquí mismo fue. Hasta conseguí un taxi rosa para la ocasión.",
      "It was right here. I even found a pink cab for the occasion."),
    direction: [
      line("Cuando levante la barbilla.", "When I lift my chin."),
      line("A ver si me haces reír.", "Bet you can’t make me laugh."),
    ],
    choices: [line("La pose de antes", "The old pose"), line("La carcajada", "The big laugh")],
    replies: [
      line("¿Me das dos copias? Una para mi nieto Nico y otra para mí.",
        "Two prints, please. One for my grandson Nico and one for me."),
      line("¡Mira nomás! Me río igualito que mi mamá.",
        "Look at that. I laugh just like my mother."),
    ],
    follow: line("Van tres. ¿Y tú dónde sales? En Foto Roma prestan tripiés.",
      "That’s three. Where’s yours? Foto Roma lends out tripods."),
  },
  studio: {
    title: line("La cuarta foto", "The fourth shot"),
    area: "Foto Roma",
    contact: "Luz Tapia",
    brief: line("Ya están las tres en Foto Roma. Escoge cuál va en grande.",
      "All three prints are at Foto Roma. Pick one to enlarge."),
    onSite: line("Te puse el tripié frente a la vitrina. Ésta es para tu mamá.",
      "I set up the tripod by the window. This one’s for your mom."),
    direction: [
      line("Salúdale a tu mamá.", "Give your mom a wave."),
      line("Ahora una sin posar.", "Now one for yourself."),
    ],
    choices: [line("Saludar", "Wave"), line("Sin posar", "Relax")],
    replies: [
      line("¡Te saludé de vuelta! Se me olvidó que estaba atrás.",
        "I waved back! Forgot I was behind the camera."),
      line("Así te conocí, pero con una bolsa de chilaquiles.",
        "Just like when we met, minus the bag of chilaquiles."),
    ],
    follow: line("El lunes, cuando vengas a la sesión, ¿me firmas una copia?",
      "Will you sign a print for me at Monday’s shoot?"),
  },
};

/** No reveal from an unfinished postcard. Each encounter also works on its own. */
export function hello(job: JobId, completed: ReadonlySet<string>, bow?: "mirror"|"print"): Line {
  if (job === "vera" && completed.has("roma"))
    return line("Ya abrí el café. A don Beto le sigo llevando el primer atole.",
      "The café’s open. I still bring Beto the first cup of atole.");
  if (job === "lola" && completed.has("reforma"))
    return line("Esta vez le hice doble nudo a Pétalo. Por si las moscas.",
      "I double-knotted Petal’s ribbon this time. Just in case.");
  if (job === "tere") {
    if (bow==="print")
      return line("¿Salimos las dos? Acércate tantito. Ahí está Lola en la foto.",
        "Can you get us both in? Come closer. There’s Lola in the print.");
    if (bow==="mirror")
      return line("Que salga el moñito. Si no, ¿cómo va a saber Lola que es mi taxi?",
        "Get the ribbon in, will you? How else will Lola know it’s my cab?");
    if (completed.has("taxi"))
      return line("Aquí fue la de mi boda. ¡Cincuenta años y el mismo peinado!",
        "My wedding photo was taken here. Fifty years, same hairdo!");
    if (completed.has("centro"))
      return line("Nico dice que sonría como cuando veo a Miga.",
        "Nico says to smile like I do when I see Crumb.");
  }
  if (job === "studio" && completed.has("night"))
    return line("Esta vez no tienes que rebasarme para salir en la foto.",
      "This time you don’t have to pass me to get in the shot.");
  return jobs[job].onSite;
}

// Mom sees the self-portrait and the lead print. Picking a different pose
// changes Luz’s reaction, picking a different print changes Mom’s reply.
type PrintId = Exclude<JobId, "studio">;
const messages: Record<PrintId, [Line, Line]> = {
  vera: [
    line("¡Ahí estás! Hasta acá llegó el olor de esa olla.",
      "There you are! I can almost smell what’s cooking."),
    line("¡Ya te vi! Dile a don Beto que me aparte un bolillo también.",
      "There you are! Tell Beto to save me a roll, too."),
  ],
  lola: [
    line("¡Ya te vi! Mándame también al ajolote. Va para el refri.",
      "There you are! Send the axolotl too. He’s going on the fridge."),
    line("¡Ahí estás! Me cae bien Lola. ¿Me guardan un globo?",
      "There you are! I like Lola. Save me a balloon?"),
  ],
  tere: [
    line("¡Ya te vi! Quiero la tuya en grande, como la de doña Tere.",
      "There you are! I want a big print of you, like Tere’s."),
    line("¡Ahí estás! Cuando vengas nos tomamos una riéndonos así.",
      "There you are! Next time you visit, one of us laughing like that."),
  ],
};

export function monday(job: PrintId, pick: Pick): Line { return messages[job][pick]; }
