import { $, lang } from "../runtime/ui.js";
let index;
export function setupSearch() {
  const dialog = $("#finder"),
    box = $("#query"),
    results = $("#results");
  let chosen = 0,
    rows = [];
  function select(i) {
    if (!rows.length) return;
    rows[chosen]?.classList.remove("active");
    chosen = (i + rows.length) % rows.length;
    rows[chosen].classList.add("active");
    rows[chosen].scrollIntoView({ block: "nearest" });
  }
  function filter() {
    if (!index) return;
    const term = box.value.toLowerCase().trim();
    results.replaceChildren();
    rows = index
      .filter((item) =>
        Object.values(item).join(" ").toLowerCase().includes(term),
      )
      .map((item) => {
        const link = document.createElement("a"),
          label = document.createElement("strong"),
          date = document.createElement("time");
        label.textContent = lang(item.title, item.titleZh || item.title);
        date.textContent = item.date;
        link.href = lang("/", "/zh/") + item.path + "/";
        link.append(label, date);
        results.append(link);
        return link;
      });
    if (!rows.length) results.textContent = lang("No matches", "无结果");
    select(0);
  }
  $("#search").onclick = async () => {
    dialog.showModal();
    box.value = "";
    box.focus();
    results.textContent = "…";
    try {
      if (!index) {
        const response = await fetch("/search.json", { cache: "no-cache" });
        if (!response.ok) throw Error();
        index = await response.json();
      }
      filter();
    } catch {
      results.textContent = lang(
        "Search unavailable. Reopen to retry.",
        "搜索暂不可用，请重新打开重试。",
      );
    }
  };
  box.oninput = filter;
  box.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      rows[chosen]?.click();
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      select(chosen + (e.key === "ArrowDown" ? 1 : -1));
    }
  };
  dialog.onclick = (e) => {
    if (e.target === dialog || e.target.closest("a")) dialog.close();
  };
}
