export const $ = (q) => document.querySelector(q),
  $$ = (q) => Array.from(document.querySelectorAll(q));
export const lang = (en, zh) =>
  document.documentElement.lang === "zh-CN" ? zh : en;
export const reduced = () =>
  matchMedia("(prefers-reduced-motion:reduce)").matches;
