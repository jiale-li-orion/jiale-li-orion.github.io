// A worker per current, created only for a playing figure. Keep at most
// two future slices in flight per side. Missing a deadline is harmless:
// the synchronous sampler evaluates the exact same tick on demand.
export function createForecast() {
  const streams = new Map();
  function start(side) {
    const worker = new Worker(new URL("./field-worker.js", import.meta.url), {
      type: "module",
    });
    const stream = { worker, ready: new Map(), pending: new Set(), pool: [] };
    streams.set(side, stream);
    worker.onmessage = ({ data: { key, tick, buffer } }) => {
      stream.pending.delete(key + "@" + tick);
      if (
        key === stream.key &&
        tick > stream.tick + 1 &&
        tick <= stream.tick + 3
      )
        stream.ready.set(tick, buffer);
      else recycle(stream, buffer);
    };
    worker.onerror = dispose;
    return stream;
  }
  let stopped = false,
    hits = 0,
    misses = 0;
  function recycle(stream, buffer) {
    if (stream.pool.length < 2 && buffer.length === stream.length)
      stream.pool.push(buffer);
  }
  function dispose() {
    stopped = true;
    for (const stream of streams.values()) stream.worker.terminate();
    streams.clear();
  }
  return {
    dispose,
    get hits() {
      return hits;
    },
    get misses() {
      return misses;
    },
    take(side, key, tick, old) {
      const stream = streams.get(side);
      const data = stream?.key === key ? stream.ready.get(tick) : null;
      if (!data) {
        misses++;
        return;
      }
      hits++;
      stream.ready.delete(tick);
      recycle(stream, old);
      return data;
    },
    plan(side, key, tick, offset, rate, v, length) {
      if (stopped) return;
      try {
        const s = streams.get(side) ?? start(side);
        if (
          s.key === key &&
          s.tick === tick &&
          s.pending.size + s.ready.size >= 2
        )
          return;
        s.length = length;
        s.tick = tick;
        if (s.key !== key) {
          s.key = key;
          s.pool.length = 0;
          s.ready.clear();
        }
        for (const [i, data] of s.ready) {
          if (i <= tick + 1 || i > tick + 3) {
            s.ready.delete(i);
            recycle(s, data);
          }
        }
        for (let i = tick + 2; i <= tick + 3 && s.pending.size < 2; i++) {
          const id = key + "@" + i;
          if (s.ready.has(i) || s.pending.has(id)) continue;
          const buffer = s.pool.pop() ?? new Float32Array(length);
          const values = s.sent === key ? undefined : v;
          s.worker.postMessage(
            { side, key, tick: i, t: (i - offset) / rate, values, buffer },
            [buffer.buffer],
          );
          s.sent = key;
          s.pending.add(id);
        }
      } catch {
        // Workers can be unavailable on restricted hosts.
        dispose();
      }
    },
  };
}
