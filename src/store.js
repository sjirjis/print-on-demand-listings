// Swappable storage: get, set, delete and withLock. This version lives in memory and is lost on restart.
export function memoryStore({ max = 500 } = {}) {
  const data = new Map(), locks = new Map();
  return {
    async get(key) {
      const v = data.get(key);
      return v === undefined ? null : structuredClone(v);
    },
    async set(key, value) {
      data.delete(key);
      data.set(key, structuredClone(value));
      for (const k of data.keys()) {
        if (data.size <= max) break;
        if (k.startsWith('visitor:')) data.delete(k); // oldest visitor first; the Printify record is kept
      }
    },
    async delete(key) { data.delete(key); },
    // Runs one job at a time per key, so two quick button presses can't both create the same thing.
    async withLock(key, fn) {
      const run = (locks.get(key) || Promise.resolve()).then(fn, fn);
      const tail = run.catch(() => {});
      locks.set(key, tail);
      tail.then(() => { if (locks.get(key) === tail) locks.delete(key); });
      return run;
    },
  };
}
