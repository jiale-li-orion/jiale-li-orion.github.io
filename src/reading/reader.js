import { appearance } from "../runtime/appearance.js";
import { $, $$, lang, reduced } from "../runtime/ui.js";
let focus = false;
const prefs = Object.assign(
  { size: appearance().reader, spacing: appearance().spacing, sans: false },
  (() => {
    try {
      return JSON.parse(localStorage.getItem("orion.study.type")) || {};
    } catch {
      return {};
    }
  })(),
);
function pinText(fn) {
  const nodes = $$(".prose > :not(.finish)");
  const anchor = nodes.find(
    (node) => node.getBoundingClientRect().bottom > innerHeight * 0.32,
  );
  const top = anchor?.getBoundingClientRect().top;
  fn();
  if (anchor && scrollY > 20)
    scrollBy(0, anchor.getBoundingClientRect().top - top);
  track();
}
function applyType(save = false) {
  const page = document.documentElement;
  page.style.setProperty("--reader", prefs.size + "px");
  page.style.setProperty("--spacing", prefs.spacing);
  document.body.classList.toggle("sans", prefs.sans);
  document.body.classList.toggle("focus", focus);
  $("#type-panel output").textContent = prefs.size;
  $("#minus").disabled = prefs.size <= 16;
  $("#plus").disabled = prefs.size >= 26;
  for (const [sel, on] of [
    ["#serif", !prefs.sans],
    ["#sans", prefs.sans],
    ["#normal", prefs.spacing < 1.9],
    ["#openLines", prefs.spacing >= 1.9],
    ["#focus", focus],
  ])
    $(sel).setAttribute("aria-pressed", String(on));
  $("#focus").title = focus
    ? lang("Exit focus (Esc)", "退出专注")
    : lang("Focus (F)", "专注阅读");
  $("#focus path").setAttribute(
    "d",
    focus
      ? "M4 9h5V4m6 0v5h5m0 6h-5v5M9 20v-5H4"
      : "M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5",
  );
  try {
    if (save) localStorage.setItem("orion.study.type", JSON.stringify(prefs));
  } catch {}
}
export function panel(show) {
  const box = $("#type-panel");
  if (!box) return;
  box.hidden = !show;
  $("#size").setAttribute("aria-expanded", String(show));
}
export function setupRead() {
  focus = false;
  if (!$("article")) return;

  $("#size").onclick = () => panel($("#type-panel").hidden);
  $("#focus").onclick = () => {
    panel(false);
    pinText(() => {
      focus = !focus;
      applyType();
    });
  };
  for (const [id, fn] of [
    ["minus", () => prefs.size--],
    ["plus", () => prefs.size++],
    ["serif", () => (prefs.sans = false)],
    ["sans", () => (prefs.sans = true)],
    ["normal", () => (prefs.spacing = 1.78)],
    ["openLines", () => (prefs.spacing = 2.04)],
  ]) {
    $("#" + id).onclick = () =>
      pinText(() => {
        fn();
        applyType(true);
      });
  }
  $$(".toc button").forEach(
    (b) =>
      (b.onclick = () =>
        document
          .getElementById(b.dataset.anchor)
          .scrollIntoView({ behavior: reduced() ? "auto" : "smooth" })),
  );
  const entries = $$(".toc button");
  if (entries.length > 1) {
    const outline = document.createElement("section");
    outline.className = "compact-outline";
    const name = document.createElement("small");
    name.textContent = lang("CONTENTS", "目录");
    outline.append(name);
    for (const e of entries) {
      const link = document.createElement("button");
      link.textContent = e.textContent;
      link.onclick = () => {
        panel(false);
        $("#size").focus({ preventScroll: true });
        e.click();
      };
      outline.append(link);
    }
    $("#type-panel").append(outline);
  }
  for (const button of $$(".annotated .fn")) {
    const note = document.getElementById(button.getAttribute("aria-controls"));
    button.onclick = () => {
      if (getComputedStyle(note).position === "relative") {
        if (!reduced())
          note.animate(
            [{ background: "#dbe5ff" }, { background: "transparent" }],
            { duration: 1250 },
          );
        return;
      }
      button.setAttribute(
        "aria-expanded",
        String(note.classList.toggle("expanded")),
      );
    };
  }
  applyType();
}
export function track() {
  let article = $("article");
  if (!article) return;
  const total = Math.max(
    1,
    $(".finish").offsetTop + $(".finish").offsetHeight - innerHeight + 40,
  );
  const bar = $("#progress");
  bar.style.transform =
    "scaleX(" + Math.min(1, Math.max(0, scrollY / total)) + ")";
  const buttons = $$(".toc button");
  let i = 0;
  buttons.forEach((el, n) => {
    if (
      document.getElementById(el.dataset.anchor).getBoundingClientRect().top <
      innerHeight * 0.34
    )
      i = n;
  });
  if (
    scrollY > 10 &&
    scrollY + innerHeight >= document.documentElement.scrollHeight - 3
  )
    i = buttons.length - 1;
  buttons.forEach((el, n) => el.classList.toggle("selected", i === n));
  $$(".compact-outline button").forEach((el, n) =>
    el.classList.toggle("selected", n === i),
  );
  const show = $(".lead h1").getBoundingClientRect().bottom < 30;
  $("header").classList.toggle("reading-now", show);
}
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".reader-tools")) panel(false);
});
addEventListener("resize", track);
addEventListener("scroll", track, { passive: true });
