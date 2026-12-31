// One lane per game. Dialogue owns the lane while it is playing. Timed
// messages resume afterwards. Hints only fill otherwise idle time.
type Copy = string | (() => string);
type Notice = { kind: string; copy: Copy; seconds: number };
const lanes = new WeakMap<HTMLElement, ReturnType<typeof createLane>>();

export function hudMessages(root: HTMLElement) {
  let lane = lanes.get(root);
  if (!lane) { lane = createLane(); lanes.set(root, lane); }
  return lane;
}

function createLane() {
  const queue: Notice[] = [];
  let output: HTMLElement | undefined, goal: HTMLElement | undefined;
  let lastKind: string | undefined;
  let hint = "", dialogue = "", objective = "", last = "", action = false;
  function render() {
    if (!output) return;
    const item = queue[0];
    let text = dialogue;
    if (!text && !action) {
      if (item) text = typeof item.copy === "string" ? item.copy : item.copy();
      else if (!objective) text = hint;
    }
    const kind = dialogue ? "dialogue" : item?.kind ?? "hint";
    if (last === text && lastKind === kind) return;
    if (lastKind !== kind) {
      lastKind = kind;
      output.dataset.kind = kind;
    }
    last = text;
    output.textContent = text;
  }
  function enqueue(kind: string, copy: Copy, seconds = 3) {
    // Only the latest station, weather or activity status is useful.
    const prior = queue.find(item => item.kind === kind);
    if (prior && kind !== "reward" && kind !== "discovery") Object.assign(prior, { copy, seconds });
    else {
      // Dense districts can trigger several sites in a few seconds. Always
      // log each stamp, but keep at most one pending discovery behind the active one.
      if (kind === "discovery") {
        const pending = queue.findIndex((item, i) => i > 0 && item.kind === kind);
        if (pending > 0) queue.splice(pending, 1);
      }
      if (kind === "pedals") queue.unshift({ kind, copy, seconds });
      else queue.push({ kind, copy, seconds });
    }
    render();
  }
  return {
    mount(status: HTMLElement, target: HTMLElement) {
      if (output !== status) lastKind = undefined;
      output = status; goal = target;
      goal.textContent = objective;
      render();
    },
    objective(text: string) {
      if (text === objective) return;
      objective = text;
      if (goal) goal.textContent = text;
      render();
    },
    subtitle(speaker: string, words: string) {
      dialogue = words && speaker ? speaker + " · " + words : words;
      render();
    },
    reward(text: string, seconds = 3) { if (text) enqueue("reward", text, seconds); },
    enqueue,
    dismiss(kind: string) {
      const index = queue.findIndex(item => item.kind === kind);
      if (index < 0) return;
      queue.splice(index, 1);
      render();
    },
    clearTravel() {
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].kind !== "reward") queue.splice(i, 1);
      render();
    },
    tick(dt: number, guide: string, acting: boolean) {
      action = acting;
      hint = guide;
      if (!action && !dialogue && queue.length && (queue[0].seconds -= dt) <= 0) queue.shift();
      render();
    },
    refresh: render,
  };
}

// Existing radio, weather and activity packs publish DOM statuses. Observe
// only their containers, never the animated radar or our own live region.
export function relayNotices(hud: HTMLElement, badge: HTMLElement, lane: ReturnType<typeof hudMessages>) {
  const watch = (node: HTMLElement, kind: string) => {
    const publish = () => {
      const text = node.lastChild?.textContent?.trim();
      if (text) lane.enqueue(kind, text, 2.5);
    };
    node.hidden = true;
    new MutationObserver(publish).observe(node, { childList: true, subtree: true });
    publish();
  };
  const attach = (parent: HTMLElement, kind: string) => {
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof HTMLElement && node.getAttribute("role") === "status") {
          watch(node, kind || (node.querySelector("kbd") ? "weather" : "radio"));
        }
      }
    }).observe(parent, { childList: true });
  };
  attach(hud, "");
  attach(badge, "activity");
}
