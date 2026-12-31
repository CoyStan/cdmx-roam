// Nicknames for the board: up to 16 characters, no insults, nothing that looks
// like contact data. A name that does not pass is not an error: the run counts
// under the neutral name.
export const ANON = "Anónimo";

// Matched anywhere in the name after folding accents, digits and repeats.
const ANYWHERE = [
  "pendej", "cabron", "chinga", "verga", "culer", "mierda", "maricon", "putit", "putot", "puton", "putas", "putos", "hijodeput", "hdp", "hdtpm", "ptm", "mamon", "huevon", "guevon",
  "estupid", "idiot", "imbecil", "panocha", "violad", "violar", "nazi", "hitler", "zorra", "prostitut", "pinche", "ojete", "pedofil", "retrasad", "joto",
  "fuck", "shit", "bitch", "nigg", "faggot", "cunt", "whore", "slut", "rapist", "asshole", "retard", "porn", "sexo", "kkk",
];
// Only as a whole name or a whole word: short words that live inside innocent ones (Maricela, Mónaco, Ágata).
const WORDS = ["puto", "puta", "culo", "pito", "pene", "caca", "cono", "teta", "pedo", "perra", "bastardo", "marica", "naco", "gata", "punal", "mongol", "cock", "dick", "pussy", "anal", "ano", "semen", "sex", "rape", "fag"];
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", "@": "a", $: "s", "!": "i", "|": "i", "+": "t" };

const plain = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const leet = (text) => plain(text).replace(/[013457@8$!|+]/g, (c) => LEET[c]);
const squeeze = (text) => text.replace(/(.)\1+/g, "$1");
function rude(flat) {
  const letters = flat.replace(/[^a-z]/g, ""), squeezed = squeeze(letters);
  for (const bad of ANYWHERE) if (letters.includes(bad) || squeezed.includes(bad)) return true;
  for (const w of [...flat.split(/[^a-z]+/).filter(Boolean), letters, squeezed]) if (WORDS.includes(w) || WORDS.includes(squeeze(w)) || WORDS.includes(w.replace(/s$/, ""))) return true;
  return false;
}

/** Returns the name to show: cleaned, or ANON when it is empty or not fit for a public board. */
export function cleanNick(input) {
  if (typeof input !== "string") return ANON;
  // Letters, digits, spaces and a few signs. No line breaks, no markup, no invisible characters.
  let name = input.normalize("NFKC").replace(/[^\p{L}\p{N} _.\-!¡?¿'’]/gu, "").replace(/\s+/g, " ").trim();
  name = [...name].slice(0, 16).join("").trim();
  if (!name) return ANON;
  if (/@|\bwww\b|https?|\.(com|mx|net|org)\b/i.test(input) || /\d{7,}/.test(input.replace(/[\s\-.]/g, ""))) return ANON; // No mail, links or phone numbers.
  // Read both ways: signs as the letters they stand for (P3ND3J0) and signs as plain punctuation (PuTo!).
  if (rude(leet(name)) || rude(plain(name))) return ANON;
  return name;
}
