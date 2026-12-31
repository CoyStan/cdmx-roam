// Read each copy immediately before updating it. If two tabs overlap between
// getItem and setItem, a stale write to one copy still leaves the other intact.
export function localBest(key: string, decode: (value: string) => number) {
  const keys = [key, key + "-backup"];
  let memory = 0, stored = 0;
  function read(k: string) {
    try { return decode(localStorage.getItem(k) ?? ""); }
    catch { return 0; }
  }
  function best() {
    stored = Math.max(read(keys[0]), read(keys[1]));
    return memory = Math.max(memory, stored);
  }
  function save(points: number) {
    let previous = best(), attempted = false, written = 0;
    memory = Math.max(previous, points);
    for (const k of keys) {
      const value = read(k);
      previous = Math.max(previous, value);
      memory = Math.max(memory, previous);
      if (value === memory) continue;
      attempted = true;
      try { localStorage.setItem(k, String(memory)); written = memory; }
      catch { /* A readable copy or the in-memory record can still survive. */ }
    }
    return { record: points > previous, persisted: !attempted || written === memory };
  }
  return { best, save, sessionOnly: () => memory > stored };
}
