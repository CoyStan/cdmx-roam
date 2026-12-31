import { flushShift, readShift } from "../save";
import { commissionPay, flushCommission, readResidency } from "../monday/save";
import { booking, flushShow, showPay } from "../azul/save";
import { credit, flushIssue, issuePay } from "../pie/save";
import { flushKnot, knot, knotFee, knotTemporary } from "../mono/save";
import { flushBook, paid, readBook, sequence, type Book } from "./book";

const rides = ["atole", "film"] as const;
export type RideId = typeof rides[number];
export type Wallet = { rides: Partial<Record<RideId, { bonus: boolean }>>; owned: boolean };
export const price = 950;

export function ridePay(id: RideId, bonus: boolean): number {
  if (id === "atole") return bonus ? 90 : 65;
  if (id === "film") return bonus ? 145 : 110;
  return 0;
}

// Each outcome can only be unlocked once. Independent receipts let two
// tabs finish different jobs, or the same job at different grades, without
// either replacing the other's progress. The best grade includes the fare.
type Receipt = RideId | `${RideId}-best` | "barrido" | "barrido-best" | "jade";
const prefix = "cdmx-fotoroma-wallet-v1-";
const known = new Set<Receipt>(), pending = new Set<Receipt>();

function has(receipt: Receipt) {
  try {
    if (localStorage.getItem(prefix + receipt) === "1") {
      known.add(receipt);
      pending.delete(receipt);
    } else if (!pending.has(receipt)) known.delete(receipt);
  } catch { /* Keep this page's receipts when storage becomes unavailable. */ }
  return known.has(receipt);
}

function persist(receipt?: Receipt) {
  if (receipt) {
    known.add(receipt);
    pending.add(receipt);
  }
  // A later delivery or purchase can retry a previously blocked save.
  for (const key of pending) {
    if (key === "jade") continue;
    try { localStorage.setItem(prefix + key, "1"); pending.delete(key); }
    catch { /* The payment still counts within the current page. */ }
  }
  // Save the earnings before the expense. A failed purchase stays usable
  // in this page until the matching receipts can all be persisted.
  if (pending.has("jade") && pending.size===1 && flushBook() && flushShift() && flushCommission() && flushShow() && flushIssue() && flushKnot()) {
    // A different tab can replace a provisional fare with its own unfinished
    // trip. Never write an expense against that lost fare or revoke saved keys.
    const wallet=readWallet();
    if (!pending.has("jade")) return;
    if (funds(readBook(),{...wallet,owned:false})<price) {
      pending.delete("jade");known.delete("jade");
      return;
    }
    try { localStorage.setItem(prefix+"jade","1"); pending.delete("jade"); }
    catch { /* Keep the key in this page. */ }
  }
}

export function readWallet(): Wallet {
  const wallet: Wallet = { owned: has("jade"), rides: {} };
  for (const id of rides) {
    const bonus = has(`${id}-best`);
    if (bonus && !pending.has(`${id}-best`)) pending.delete(id);
    if (bonus || has(id)) wallet.rides[id] = { bonus };
  }
  return wallet;
}

export function walletTemporary(): boolean {
  if (knotTemporary()) flushKnot();
  if (pending.size) {
    readWallet();
    persist();
  }
  return pending.size>0 || knotTemporary();
}

// A new print can replace the one in Vera's shop. Only the difference
// between the old and new fee can change hands on a second pass.
export function sweepFee() {
  if (has("barrido-best")) {
    if (!pending.has("barrido-best")) pending.delete("barrido");
    return 125;
  }
  return has("barrido") ? 95 : 0;
}
export function sellSweep(sharp: boolean) {
  if (!readShift().runs || typeof sharp !== "boolean") return 0;
  const prior = sweepFee();
  const added = Math.max(0, (sharp ? 125 : 95) - prior);
  persist(added ? sharp ? "barrido-best" : "barrido" : undefined);
  return added;
}

export function earn(id: RideId, bonus: boolean): { added: number; wallet: Wallet } | undefined {
  if (!rides.includes(id) || typeof bonus !== "boolean") return;
  if (!readBook().pages[id === "atole" ? "vera" : "tere"]) return;
  const prior = readWallet().rides[id];
  const added = prior ? Math.max(0, ridePay(id, bonus) - ridePay(id, prior.bonus)) : ridePay(id, bonus);
  persist(added === 0 ? undefined : bonus ? `${id}-best` : id);
  return { added, wallet: readWallet() };
}

// Recompute from the original ledgers. No money or photo data is copied
// into the wallet and a new print cannot mint the same fee a second time.
function funds(book: Book, wallet: Wallet) {
  const { paid:shift, runs } = readShift();
  let total = paid(book);
  if (book.pages.lola && knot()) total += knotFee;
  if (book.pages.studio && readResidency().cover !== undefined) {
    total += commissionPay;
    if (booking().paid) total += showPay;
    if (credit() && booking().reserved) total += issuePay;
  }
  for (const id of rides) {
    const receipt = wallet.rides[id];
    if (receipt) total += ridePay(id, receipt.bonus);
  }
  if (Number.isSafeInteger(shift + total)) total += shift;
  if (runs) total += sweepFee();
  return Math.max(0, total - (wallet.owned ? price : 0));
}

export function balance(): number { return funds(readBook(), readWallet()); }

export function buy(): boolean {
  const wallet = readWallet(), book = readBook();
  if (wallet.owned) { persist(); return false; }
  if (!sequence.every(id => book.pages[id]) || funds(book, wallet) < price) return false;
  persist("jade");
  return true;
}
