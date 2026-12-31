import type { JobId, Pick } from "./copy";

export const prints = ["vera","lola","tere"] as const;
export type PrintId = typeof prints[number];
export const sequence: JobId[] = [...prints, "studio"];
export const fee: Record<JobId, number> = { vera: 100, lola: 150, tere: 200, studio: 350 };
export const bonus = 25;
type Sitting = { pick: Pick; revision: string };
export type Entry = Sitting & { best: boolean };
export type Book = { pages: Partial<Record<JobId, Entry>>; lead?: PrintId; sitting?: Sitting; active?: JobId };

export const nextJob = ({ pages }: Book) => sequence.find(id => !pages[id]);
export const paid = ({ pages }: Book) => sequence.reduce((value, id) =>
  value + (pages[id] ? fee[id] + (pages[id]?.best ? bonus : 0) : 0), 0);
export function available(book: Book, id: JobId) {
  return !!book.pages[id] || nextJob(book) === id;
}

// The shop can replace its enlargement. The self-portrait and Mom's
// message describe the print that was in the window at that sitting.
export function changedSinceSitting(book: Book): boolean {
  const lead = book.lead && book.pages[book.lead];
  return !!(book.pages.studio && lead && book.sitting && lead.revision !== book.sitting.revision);
}

function snapshot(value: unknown): Sitting | undefined {
  if (!value || typeof value !== "object") return;
  const { pick, revision } = value as Partial<Sitting>;
  if ((pick !== 0 && pick !== 1) || typeof revision !== "string" || !/^[a-zA-Z0-9_-]{1,48}$/.test(revision)) return;
  return { pick, revision };
}

const key = "cdmx-fotoroma-v1";
const photoKey = (id: JobId) => key + "-" + id;
let pending: Book | undefined;
let previous: string | null = null;
const volatile = new Map<JobId, { revision: string; jpeg: string }>();
let serial = 0;
const valid = (jpeg: unknown): jpeg is string => typeof jpeg === "string" && jpeg.length <= 900000 &&
  jpeg.length >= 31 && jpeg.startsWith("data:image/jpeg;base64,/9j/");

// All money, unlocks and choices fit in a few hundred bytes. Photo data is
// read only on demand. A missing print never blocks progression or replay.
export function readBook(): Book {
  const book: Book = { pages: {} };
  try {
    let raw: string | null;
    try { raw = localStorage.getItem(key); }
    catch { raw = previous; } // The browser revoked storage after this tab loaded.
    if (pending && (!raw || raw === previous)) return pending;
    previous = raw;
    const saved = JSON.parse(raw || "null");
    for (const id of sequence) {
      const page = snapshot(saved?.pages?.[id]);
      if (!page) break;
      book.pages[id] = { ...page, best: id !== "studio" && saved.pages[id].best === true };
    }
    if (book.pages.studio) {
      const lead: PrintId = prints.includes(saved.lead) ? saved.lead : "vera";
      book.lead = lead;
      const current = book.pages[lead]!;
      const sitting = saved.lead === lead ? snapshot(saved.sitting) : undefined;
      // Older rolls have no snapshot. Infer it before a retake can replace
      // the page. One revision cannot have two different captions.
      book.sitting = sitting && sitting.revision !== current.revision ? sitting : snapshot(current);
    }
    if (sequence.includes(saved?.active) && available(book, saved.active)) book.active = saved.active;
  } catch { return pending ?? book; }
  // A second tab may have finished work while this one could not save.
  // Prefer its committed negatives, keeping bonuses and any extra frames.
  if (pending) {
    for (const id of sequence) {
      const page = pending.pages[id];
      if (page && !book.pages[id]) book.pages[id] = page;
      else if (page?.best && book.pages[id]) book.pages[id]!.best = true;
    }
    if (!book.lead && pending.lead) {
      book.lead = pending.lead;
      book.sitting = pending.sitting;
    }
    pending = book;
  }
  return book;
}

function persist(book: Book) {
  const text = JSON.stringify(book);
  try { localStorage.setItem(key, text); previous = text; pending = undefined; }
  catch { pending = book; }
}

/** Flush a recoverable metadata write before spending a photo fee. */
export function flushBook() {
  if (pending) persist(readBook());
  return !pending;
}

export function assign(id?: JobId) {
  const book = readBook();
  if (id && !available(book, id)) return false;
  persist({ ...book, active: id });
  return true;
}

export function readPrint(id: JobId, book = readBook()): string | undefined {
  const page = book.pages[id];
  if (!page) return;
  const cached = volatile.get(id);
  if (cached?.revision === page.revision) return cached.jpeg;
  try {
    const text = localStorage.getItem(photoKey(id));
    if (!text || text.length > 900100) return;
    const prefix = page.revision + "|";
    if (!text.startsWith(prefix)) return;
    const jpeg = text.slice(prefix.length);
    if (valid(jpeg)) return jpeg;
  } catch { /* the story and its payment still exist */ }
}

export function temporary(id: JobId) {
  const page = readBook().pages[id];
  return !!page && (!!pending || volatile.get(id)?.revision === page.revision);
}

/** Accept a picture explicitly. Reprints replace one negative. The fee and
 * first timing bonus can each be paid only once, even after a reload. */
export function submit(id: JobId, pick: Pick, perfect: boolean, jpeg?: string, lead?: PrintId) {
  const old = readBook();
  if (!available(old, id) || (id === "studio" && (!lead || !prints.includes(lead)))) return;
  const printable = valid(jpeg);
  if (old.pages[id] && !printable) {
    // A failed retake can exit the editor without destroying a good print.
    const book = old.active === id ? { ...old, active: undefined } : old;
    if (book !== old) persist(book);
    return { book, added: 0 };
  }
  const revision = Date.now().toString(36) + "-" + (++serial).toString(36) + "-" + Math.random().toString(36).slice(2,8);
  const entry: Entry = { pick, best: id !== "studio" && (!!old.pages[id]?.best || (perfect && printable)), revision };
  const updated: Book = { pages: { ...old.pages, [id]: entry }, lead: old.lead, sitting: old.sitting };
  if (id === "studio" && lead) {
    updated.lead = lead;
    // Another tab may have replaced the lead during the camera countdown.
    const shown = preview?.id === lead ? preview.sitting : undefined;
    updated.sitting = shown ?? snapshot(old.pages[lead]);
  }
  persist(updated);
  if (printable) {
    try {
      // Preserve the previous persisted picture if metadata was blocked.
      if (!pending) localStorage.setItem(photoKey(id), revision + "|" + jpeg);
      if (pending) volatile.set(id, { revision, jpeg });
      else volatile.delete(id);
    } catch { volatile.set(id, { revision, jpeg }); }
  } else volatile.delete(id);
  return { book: updated, added: paid(updated) - paid(old) };
}

// Preview the selected window print during the self-timer. Cancel reverts
// the window. Older shots from Luz remain accessible in the delivery log.
let preview: { id: PrintId; sitting?: Sitting } | undefined, version = 0;
export function windowPrint() {
  const book = readBook(), id = preview?.id ?? book.lead;
  if (preview) preview.sitting = snapshot(book.pages[preview.id]);
  return id && readPrint(id, book);
}
export const printVersion = () => version;
export function exhibit(id?: PrintId) { preview = id ? { id } : undefined; ++version; }
