export function earliest(period, first, second, third) {
  return Math.max(0, first, second - period, third - 2 * period);
}
/** @param {Record<string,number>} values */
export function experiment({ period, a1, a2, a3, b1, b2, b3 }) {
  const a = earliest(period, a1, a2, a3);
  const b = (value) => earliest(period, b1, b2, value);
  const min = Math.min(b3, 2 * period),
    max = Math.max(2 * period, b3) + 40;
  const scale = Math.max(1, a, b(max));
  return {
    min,
    max,
    a,
    b,
    initial: b3,
    width: (ms) => (100 * ms) / scale + "%",
  };
}
export function difference(ms, t) {
  if (!ms) return t("Both start together.", "同时起播。");
  return t(
    "B starts " + Math.abs(ms) + " ms " + (ms > 0 ? "later." : "earlier."),
    "B " + (ms > 0 ? "晚" : "早") + Math.abs(ms) + " 毫秒起播。",
  );
}
