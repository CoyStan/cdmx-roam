import { asset } from "../../core/asset";
import { isFinishPrint } from "../meta/save";
import { credit, signature } from "../pie/save";
import { prints, readBook, readPrint, type PrintId } from "./book";
import type { Pick } from "./copy";
import { readWallet, walletTemporary } from "./wallet";

// An artist's proof belongs to one exposure. Retaking a portfolio page
// changes neither the photograph on Luz's copy nor the name in the margin.
export type Signature = { id: PrintId; pick: Pick; revision: string; name: string; image?: string };
const key = "cdmx-fotoroma-luz-v1", limit = 72000;
let cached: Signature | undefined, pending = false;

function unpack(raw: string | null): Signature | undefined {
  if (!raw || raw.length > limit + 256) return;
  try {
    const { id, pick, revision, name, image } = JSON.parse(raw);
    if (!prints.includes(id) || (pick !== 0 && pick !== 1) ||
      typeof revision !== "string" || !/^[a-zA-Z0-9_-]{1,48}$/.test(revision) ||
      typeof name !== "string" || !/[\p{L}\p{N}]/u.test(name) || signature(name) !== name) return;
    return { id, pick, revision, name, image: isFinishPrint(image) && image.length <= limit ? image : undefined };
  } catch { return; }
}

function reduce(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  try {
    const w = image.naturalWidth, h = image.naturalHeight;
    if (!w || !h) return;
    for (const edge of [600, 384]) {
      const k = Math.min(1, edge / Math.max(w, h));
      canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
      const c = canvas.getContext("2d");
      if (!c) return;
      c.drawImage(image, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL("image/jpeg", edge === 600 ? .8 : .66);
      if (isFinishPrint(jpeg) && jpeg.length <= limit) return jpeg;
    }
  } catch { /* The artist's name and choice still fit. */ }
  finally { canvas.width = canvas.height = 0; }
}

function store(proof: Signature) {
  pending = true;
  // Never write a proof ahead of the payment, even on a full origin.
  if (walletTemporary()) return;
  try {
    // Another tab may have paid while this one had session-only keys.
    // Only fill a missing thumbnail on our own committed exposure.
    const other = unpack(localStorage.getItem(key));
    if (other && (other.revision !== proof.revision || other.id !== proof.id ||
      other.pick !== proof.pick || other.name !== proof.name || other.image)) {
      cached = other;
      pending = false;
      return;
    }
  } catch { return; }
  const { image, ...label } = proof;
  if (image && image.length <= limit) {
    try { localStorage.setItem(key, JSON.stringify(proof)); pending = false; return; }
    catch { /* Save the tiny caption independently of the negative. */ }
  }
  try { localStorage.setItem(key, JSON.stringify(label)); pending = !!image; }
  catch { /* Use the copy in this tab. */ }
}

// Called only on buy()'s successful edge, with the page and image the player saw.
export function signForLuz(id: PrintId, page: { pick: Pick; revision: string },
  jpeg?: string, preview?: HTMLImageElement | null): Signature {
  const proof: Signature = { id, pick: page.pick, revision: page.revision,
    name: credit()?.name ?? "Lente de la Roma", image: isFinishPrint(jpeg) ? jpeg : undefined };
  cached = proof;
  if (proof.image && proof.image.length > limit && preview?.complete && preview.src === proof.image) {
    proof.image = reduce(preview) ?? proof.image;
  }
  store(proof);
  // A fast tap can arrive before the browser has decoded the selected tile.
  if (cached === proof && proof.image && proof.image.length > limit && typeof Image !== "undefined") {
    const image = new Image();
    image.src = asset(proof.image);
    void image.decode().then(() => {
      if (cached !== proof || !readWallet().owned) return;
      const small = reduce(image);
      if (small) { proof.image = small; store(proof); }
    }).catch(() => {});
  }
  return cached;
}

export function signedPrint(): Signature | undefined {
  if (!readWallet().owned) return;
  if (pending && cached) store(cached);
  else {
    try { cached = unpack(localStorage.getItem(key)); }
    catch { /* Keep the last known receipt if storage has been revoked. */ }
  }
  if (!cached || cached.image) return cached;
  // The original may still be in the album when only the small caption fit.
  const book = readBook(), page = book.pages[cached.id];
  if (page?.revision === cached.revision && page.pick === cached.pick)
    return { ...cached, image: readPrint(cached.id, book) };
  return cached;
}

export function signatureTemporary() { return pending; }
