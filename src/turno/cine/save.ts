import type { Lang } from "../../core/types";
import type { Bill } from "./bill";
import { signature } from "../byline";

export type Programme = Omit<Bill,"lang">;
type Run = Programme & { best:boolean };
const key="cdmx-cine-v1";
let last:Run|undefined, pending:Run|undefined, previous:string|null|undefined;

// A saved choice can be printed in either language, even after a later
// visit with a different gift or after rescuing a second box of drawings.
function parse(raw:string|null):Run|undefined {
  if (!raw || raw.length>240) return;
  try {
    const v:Run=JSON.parse(raw);
    if ((v?.style==="paper" || v?.style==="colour" || v?.style==="pencil") &&
        (v.cut==="ticket" || v.cut==="camera" || v.cut==="wink") &&
        typeof v.clean==="boolean" && typeof v.gift==="boolean" && typeof v.best==="boolean") {
      const editor=typeof v.editor==="string" && v.editor===signature(v.editor) && /[\p{L}\p{N}]/u.test(v.editor)
        ? {editor:v.editor} : undefined;
      return {style:v.style,cut:v.cut,clean:v.clean,gift:v.gift,best:v.clean || v.best,...editor};
    }
  } catch { /* Leave unreadable records untouched. */ }
}

export function reel() {
  try {
    const raw=localStorage.getItem(key), take=parse(raw);
    if (pending) {
      // A fresher choice in another tab beats an old offline reprint.
      if (!take || previous===raw) {
        const bytes=JSON.stringify(pending);
        localStorage.setItem(key,bytes);
        previous=bytes;
        last=pending;
      } else {
        previous=raw;last=take;
      }
      pending=undefined;
    } else {
      previous=raw;last=take;
    }
  } catch { /* Still project and print this run. */ }
  return last;
}

export function reprint(lang:Lang):Bill|undefined {
  const row=reel();
  if (!row) return;
  const {best:_,...print}=row;
  return {...print,lang};
}

export function hang(b:Programme) {
  const {style,cut,clean,gift,editor}=b;
  const run=parse(JSON.stringify({style,cut,clean,gift,editor,best:!!reel()?.best}));
  if (!run) return false;
  last=pending=run;
  reel();
  return !pending;
}
export const unsaved=()=>!!pending;
