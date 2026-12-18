const $ = (id) => document.getElementById(id);
const node = (tag, cls = "", text = "") => {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
};
const button = (text, fn, cls = "") => {
  const el = node("button", cls, text);
  el.type = "button";
  el.onclick = fn;
  return el;
};
let labels;
const site = "site.yml",
  timeline = "timeline.yml";
let catalog,
  name = "",
  data,
  base,
  version,
  tab = "home",
  lang = "zh",
  busy = false,
  choice = "note",
  mediaTarget = null;
const key = (k) => k + (lang === "zh" ? "Zh" : "");
const display = (a, k) => a[key(k)] || a[k] || a[k + "Zh"] || "";
const dirty = () => !!data && JSON.stringify(data) !== base;
const cacheKey = () => "orion-edits:" + name;
function say(s, error = false) {
  $("notice").hidden = !s;
  $("notice").textContent = s;
  $("notice").classList.toggle("error", error);
}
function changed() {
  $("state").textContent = dirty() ? "未保存" : "已保存";
  $("state").classList.toggle("changed", dirty());
  try {
    if (dirty())
      sessionStorage.setItem(cacheKey(), JSON.stringify({ data, version }));
    else sessionStorage.removeItem(cacheKey());
  } catch {}
}
async function api(route, payload = {}) {
  const r = await fetch("/" + route, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Orion": document.querySelector("meta[name=token]").content,
    },
    body: JSON.stringify(payload),
  });
  if (r.status === 403) throw Error("工作台已重启，请刷新页面。");
  const result = await r.json();
  if (!r.ok) throw Error(result.error);
  return result;
}
async function run(fn, msg = "") {
  if (busy) return;
  busy = true;
  document.querySelector("main").inert = true;
  $("rail").inert = true;
  say(msg);
  try {
    await fn();
  } catch (e) {
    say(e.message, true);
  } finally {
    busy = false;
    document.querySelector("main").inert = false;
    $("rail").inert = false;
  }
}
function navigation() {
  const nav = $("nav");
  nav.replaceChildren();
  const term = $("search").value.toLowerCase().trim();
  const go = (file, title, subtitle = "") => {
    const b = button(
      "",
      () => run(() => openFile(file)),
      file === name ? "current" : "",
    );
    b.title = title;
    b.append(node("span", "", title));
    if (subtitle) b.append(node("small", "", subtitle));
    nav.append(b);
  };
  nav.append(node("h4", "", "站点"));
  go(site, "个人资料与首页");
  go(timeline, "经历时间线");
  for (const [id, label] of Object.entries(labels)) {
    const a = catalog.articles.filter(
      (i) =>
        i.section === id &&
        [i.title, i.titleEn, i.name].join(" ").toLowerCase().includes(term),
    );
    if (!a.length) continue;
    nav.append(node("h4", "", label + "  /  " + a.length));
    a.forEach((i) =>
      go(
        i.name,
        lang === "zh" ? i.title : i.titleEn,
        i.status === "draft" ? "草稿" : "",
      ),
    );
  }
}
async function refresh() {
  catalog = await api("catalog");
  labels = Object.fromEntries(
    Object.entries(catalog.volumes).map(([id, v]) => [id, v.labels[1]]),
  );
  navigation();
}
function canLeave() {
  return !dirty() || confirm("放弃当前文稿尚未保存的改动？");
}
async function openFile(n, force = false) {
  if (n === name && !force) {
    document.body.classList.remove("showRail");
    return;
  }
  if (!force && !canLeave()) return;
  const item = await api("read", { name: n });
  if (dirty()) sessionStorage.removeItem(cacheKey());
  name = n;
  data = item.data;
  version = item.version;
  base = JSON.stringify(data);
  tab = "home";
  try {
    const backup = JSON.parse(sessionStorage.getItem(cacheKey()) || "null");
    if (
      backup?.version === version &&
      confirm("上次编辑尚未保存。恢复本标签页中的改动？")
    )
      data = backup.data;
  } catch {}
  if (n.endsWith(".md")) lang = data.blocksZh.length ? "zh" : "en";
  document.body.classList.remove("showRail");
  draw();
  window.scrollTo(0, 0);
}
async function save() {
  if (!dirty()) return;
  const res = await api("save", { name, data, version });
  version = res.version;
  base = JSON.stringify(data);
  changed();
  await refresh();
}
function field(parent, obj, k, label, opts = {}) {
  const { area = 0, options, placeholder = "", after, rich } = opts;
  const box = node("label", rich ? "rich" : "");
  const input = node(options ? "select" : area ? "textarea" : "input");
  if (area) input.rows = area;
  if (options)
    for (const [v, label] of options) input.add(new Option(label, v));
  input.value = obj[k] ?? "";
  input.placeholder = placeholder;
  input.dataset.field = k;
  input.autocomplete = "off";
  input.oninput = () => {
    obj[k] = input.value;
    changed();
    say("");
    after?.();
  };
  box.append(node("span", "", label), input);
  parent.append(box);
  return input;
}
function duo(parent) {
  const pair = node("div", "duo");
  parent.append(pair);
  return pair;
}
function section(title, id = "") {
  const s = node("section", "chunk");
  s.id = "chunk-" + $("fields").childElementCount;
  const h = node("div", "sectionHead");
  h.append(node("h2", "", title));
  s.append(h);
  $("fields").append(s);
  const b = button(
    id || title,
    () => s.scrollIntoView({ block: "start" }),
    "bare anchor",
  );
  $("index").append(b);
  return s;
}
function controls(s, arr, i, after = () => {}) {
  const bar = node("div", "controls");
  const move = (j) => {
    const [x] = arr.splice(i, 1);
    if (j >= 0) arr.splice(j, 0, x);
    after();
    draw();
    if (j >= 0)
      document
        .querySelectorAll(".reorder")
        [j]?.scrollIntoView({ block: "nearest" });
  };
  for (const [label, icon, j] of [
    ["上移", "↑", i - 1],
    ["下移", "↓", i + 1],
    ["移除", "×", -1],
  ]) {
    const b = button(
      icon,
      () => {
        if (label === "移除") {
          if (confirm("移除这一项？保存前可重新载入。")) move(-1);
        } else move(j);
      },
      "bare",
    );
    b.disabled = label !== "移除" && (j < 0 || j >= arr.length);
    b.title = label;
    b.setAttribute("aria-label", label);
    bar.append(b);
  }
  s.classList.add("reorder");
  s.firstChild.append(bar);
}
function addButton(title, fn) {
  $("fields").append(
    button(
      "＋　" + title,
      () => {
        fn();
        draw();
        document
          .querySelector(".chunk:last-of-type")
          ?.scrollIntoView({ block: "center" });
      },
      "add",
    ),
  );
}
const mediaOptions = (regexp) => [
  ["", "未选择"],
  ...catalog.assets
    .filter((f) => regexp.test(f))
    .map((f) => [f.slice(6), f.slice(6)]),
];
function mediaButton(s, obj, k) {
  s.append(
    button(
      "上传新文件",
      () => {
        mediaTarget = { obj, k };
        $("asset").click();
      },
      "bare blue",
    ),
  );
}
function profile() {
  const tabs = [
    ["home", "首页"],
    ["about", "履历与论文"],
  ];
  for (const [id, label] of tabs)
    $("tabs").append(
      button(
        label,
        () => {
          tab = id;
          draw();
        },
        tab === id ? "selected" : "",
      ),
    );
  if (tab === "home") {
    let s = section("个人介绍");
    field(s, data, key("focus"), "方向标识", { placeholder: "ML SYSTEMS" });
    field(s, data, key("intro"), "首页简介", {
      area: 3,
      placeholder: "用两句话介绍你关心的问题。",
    });
    field(s, data, key("degree"), "身份与专业");
    field(s, data, key("school"), "学校或机构");
    s = section("站点身份");
    const pair = duo(s);
    field(pair, data, "name", "英文名");
    field(pair, data, "han", "中文名");
    field(s, data, "brand", "站点名");
    s = section("公开联系方式");
    field(s, data, "email", "联系邮箱");
    field(s, data, "github", "GitHub 主页");
  }
  if (tab === "about") {
    const s = section("个人履历");
    field(s, data, key("bio"), "个人经历", { area: 6 });
    field(s, data, "cv", "简历 PDF", { options: mediaOptions(/\.pdf$/i) });
    mediaButton(s, data, "cv");
    const pubs = data.publications || [];
    pubs.forEach((p, i) => {
      const box = section("论文 " + (i + 1), display(p, "title") || "论文");
      controls(box, pubs, i);
      field(box, p, key("title"), "论文题目", {
        area: 2,
        placeholder: display(p, "title"),
      });
      const row = duo(box);
      field(row, p, key("venue"), "会议或期刊", {
        placeholder: display(p, "venue"),
      });
      field(row, p, key("role"), "作者身份");
      field(box, p, "url", "公开链接");
    });
    addButton("添加论文", () => {
      data.publications = [...pubs, {}];
    });
  }
}
function trajectory() {
  const options = [
    ["", "不关联"],
    ...catalog.articles
      .filter((a) => a.status === "public")
      .map((a) => [a.path, a.title]),
  ];
  $("fields").append(
    button(
      "＋　添加一段经历",
      () => {
        data.unshift({
          date: new Date().toISOString().slice(0, 7).replace("-", "."),
        });
        draw();
      },
      "add",
    ),
  );
  data.forEach((e, i) => {
    const s = section(e.date || "新经历", display(e, "title") || e.date);
    controls(s, data, i);
    field(s, e, key("title"), "标题", { placeholder: display(e, "title") });
    field(s, e, key("text"), "这次经历带来了什么变化？", { area: 3 });
    const p = duo(s);
    field(p, e, "date", "时间");
    field(p, e, "path", "关联页面", {
      options:
        e.path && !options.some((a) => a[0] === e.path)
          ? [...options, [e.path, "已隐藏 · " + e.path]]
          : options,
    });
  });
}

function tableEditor(parent, block) {
  const box = node("div", "spread");
  const grid = node("div", "gridScroll");
  const raw = node("details", "extras");
  raw.append(node("summary", "", "粘贴整表或编辑原始数据"));
  const area = field(
    raw,
    block,
    "text",
    "每行一行数据，列之间用制表符或 | 隔开",
    { area: 4, rich: true, after: render },
  );
  const tools = node("div", "gridTools");
  function read() {
    if (!block.text.trim())
      return [
        ["", ""],
        ["", ""],
      ];
    const rows = block.text
      .replaceAll("\r", "")
      .split("\n")
      .map((line) => line.split(block.text.includes("\t") ? "\t" : "|"));
    const width = Math.max(2, ...rows.map((r) => r.length));
    for (const row of rows) while (row.length < width) row.push("");
    return rows;
  }
  function sync(rows) {
    block.text = rows.some((r) => r.some((v) => v.trim()))
      ? rows.map((r) => r.join("\t")).join("\n")
      : "";
    area.value = block.text;
    changed();
  }
  function render() {
    const rows = read();
    grid.replaceChildren();
    tools.replaceChildren();
    if (rows.length * rows[0].length > 500) {
      grid.append(
        node("p", "hint", "大表请在下方直接粘贴，在排版预览里检查。"),
      );
      raw.open = true;
      return;
    }
    const table = node("table");
    rows.forEach((r, i) => {
      const tr = node("tr");
      r.forEach((v, j) => {
        const cell = node(i ? "td" : "th"),
          input = node("input");
        input.value = v;
        input.placeholder = i ? "数据" : "表头 " + (j + 1);
        input.setAttribute(
          "aria-label",
          "第 " + (i + 1) + " 行第 " + (j + 1) + " 列",
        );
        input.oninput = () => {
          rows[i][j] = input.value;
          sync(rows);
        };
        input.onpaste = (e) => {
          const pasted = e.clipboardData
            .getData("text/plain")
            .replaceAll("\r", "")
            .trimEnd();
          if (!/[\t\n]/.test(pasted)) return;
          e.preventDefault();
          pasted.split("\n").forEach((line, y) => {
            const row = (rows[i + y] ??= []);
            line.split("\t").forEach((value, x) => {
              row[j + x] = value;
            });
          });
          sync(rows);
          render();
        };
        cell.append(input);
        tr.append(cell);
      });
      table.append(tr);
    });
    grid.append(table);
    for (const [label, op] of [
      ["加一行", () => rows.push(Array(rows[0].length).fill(""))],
      ["加一列", () => rows.forEach((row) => row.push(""))],
      [
        "删末行",
        () => {
          if (rows.length > 1) rows.pop();
        },
      ],
      [
        "删末列",
        () => {
          if (rows[0].length > 2) rows.forEach((r) => r.pop());
        },
      ],
    ]) {
      tools.append(
        button(
          label,
          () => {
            if (label[0] === "删" && !confirm("移除最后一行或一列？")) return;
            op();
            sync(rows);
            render();
          },
          "bare",
        ),
      );
    }
  }
  box.append(grid, tools, raw);
  parent.append(box);
  render();
}
function article() {
  const s = section("文稿信息");
  const tpl = catalog.templates[data.template || data.section];
  const row = duo(s);
  field(row, data, "status", "发布状态", {
    options: [
      ["draft", "草稿 · 仅本机预览"],
      ["public", "公开 · 下次推送生效"],
    ],
  });
  field(row, data, "date", "日期", { placeholder: "2026-12-18" });
  field(s, data, key("title"), "标题", {
    area: 2,
    placeholder: display(data, "title") || "用一句话概括这篇内容",
  });
  field(s, data, key("summary"), "摘要", {
    area: 3,
    placeholder: display(data, "summary") || "用于列表页、文章开头和搜索摘要",
  });
  field(s, data, key("tag"), "主题标签", {
    placeholder: display(data, "tag") || "例如 Multimodal Inference",
  });
  if (data.section !== "writing" || data.template === "experiment") {
    const details = node("details", "extras");
    details.append(node("summary", "", "补充信息与资源链接（可选）"));
    const role = {
      research: "研究进展",
      engineering: "我的职责",
      writing: "实验环境",
    }[data.section];
    field(details, data, key("context"), role, {
      placeholder: display(data, "context"),
    });
    for (const [k, label] of [
      ["paperUrl", "论文"],
      ["codeUrl", "代码"],
      ["demoUrl", "演示"],
    ])
      field(details, data, k, label + "链接", { placeholder: "https://…" });
    s.append(details);
  }
  const blocks = data[key("blocks")];
  if (!blocks.length) {
    $("fields").append(
      node("p", "hint", "此语言暂时沿用另一版正文。填写后独立展示。"),
    );
    if (tpl)
      $("fields").append(
        button(
          "套用本语言的小节模板",
          () => {
            data[key("blocks")] = initial(tpl);
            draw();
          },
          "add",
        ),
      );
  }
  blocks.forEach((b, i) => {
    const label = catalog.kinds[b.type];
    const box = section(
      String(i + 1).padStart(2, "0") + "　" + label,
      b.title || label,
    );
    controls(box, blocks, i);
    const input = field(box, b, "title", "小节标题", {
      placeholder: "选填，填写后自动加入目录",
    });
    const anchor = $("index").lastChild;
    input.addEventListener("input", () => {
      anchor.textContent = b.title || label;
    });
    const figure = catalog.figures[b.type];
    if (figure) {
      field(box, b, "caption", "插图标题", {
        placeholder: figure.caption[Number(lang === "zh")],
      });
      const options = Object.entries(figure.fields);
      if (options.length) {
        const panel = node("details", "extras");
        panel.append(node("summary", "", figure.legend || "插图参数"));
        panel.append(
          node(
            "p",
            "hint",
            "留空采用默认值。参数只控制本图，正文与表格由你独立编辑。",
          ),
        );
        const params = b.params ?? {};
        for (const [k, [name, initial]] of options) {
          const entry = field(panel, params, k, name, {
            placeholder: String(initial),
            after: () => {
              b.params = params;
              changed();
            },
          });
          entry.inputMode = "numeric";
        }
        box.append(panel);
      }
      return;
    }
    if (b.type === "text") {
      const add = button(
        "＋ 添加文内链接",
        () => {
          (b.refs ??= []).push({ caption: "", url: "" });
          draw();
        },
        "bare blue",
      );
      const panel = node("details", "extras");
      panel.open = Boolean(b.refs?.length);
      panel.append(node("summary", "", "文内链接"));
      for (const ref of b.refs || []) {
        const pair = duo(panel);
        field(pair, ref, "caption", "正文中已有的文字");
        field(pair, ref, "url", "链接地址", { placeholder: "清空可取消链接" });
      }
      panel.append(add);
      box.append(panel);
    }
    if (b.type === "table") {
      tableEditor(box, b);
    } else if (b.type === "image") {
      field(box, b, "text", "选择图片", {
        options: mediaOptions(/\.(png|jpg|jpeg|gif|webp|avif)$/i).map(
          ([v, n]) => [v ? "/media/" + v : "", n],
        ),
      });
      mediaButton(box, b, "text");
    } else {
      if (b.type === "code")
        field(box, b, "language", "语言", {
          placeholder: "python / cpp / rust …",
        });
      const hints = {
        text: "直接写文字，空行分段。",
        list: "每行一项，自动排版为列表。",
        markdown: "支持 Markdown、代码、表格和数学公式。",
        code: "直接粘贴代码。",
        table: "粘贴电子表格，或用 | 分列。首行自动作为表头。",
        equation: "直接输入 LaTeX，不用加美元符号。",
        link: "https://… 或站内路径",
        callout: "最希望读者记住的一点。",
      };
      field(
        box,
        b,
        "text",
        b.type === "link"
          ? "链接地址"
          : b.type === "markdown"
            ? "正文 · 兼容原稿"
            : label,
        {
          area:
            b.type === "link"
              ? 0
              : Math.min(
                  24,
                  Math.max(
                    ["markdown", "text", "code"].includes(b.type) ? 6 : 3,
                    (b.text || "").split("\n").length + 1,
                  ),
                ),
          rich: ["code", "markdown", "equation", "table"].includes(b.type),
          placeholder: hints[b.type],
        },
      );
      if (b.type === "link") {
        const assets = catalog.assets;
        if (assets.length) {
          const target = {};
          field(box, target, "path", "或选用私有附件", {
            options: [
              ["", "选择附件"],
              ...assets.map((f) => ["/" + f, f.slice(6)]),
            ],
            after: () => {
              if (target.path) {
                b.text = target.path;
                draw();
              }
            },
          });
        }
        mediaButton(box, b, "text");
      }
    }
    if (b.type === "text") {
      const panel = node("details", "extras");
      panel.open = Boolean(b.note);
      panel.append(node("summary", "", "旁注"));
      field(panel, b, "note", "与这段正文一起移动", {
        area: 2,
        placeholder: "桌面版显示在页边，窄屏点击注号展开",
      });
      box.append(panel);
    }
    if (!["text", "list", "callout", "markdown"].includes(b.type))
      field(
        box,
        b,
        "caption",
        b.type === "link"
          ? "链接文字"
          : b.type === "quote"
            ? "来源"
            : "图注或说明",
      );
  });
  const add = node("div", "palette");
  for (const [type, label] of Object.entries(catalog.kinds))
    add.append(
      button("＋ " + label, () => {
        const block = { type, title: "", text: "" };
        if (catalog.figures[type]) {
          block.id = crypto.randomUUID();
          block.params = Object.fromEntries(
            Object.entries(catalog.figures[type].fields).map(([key, field]) => [
              key,
              field[1],
            ]),
          );
        }
        blocks.push(block);
        draw();
        document
          .querySelector(".chunk:last-of-type")
          ?.scrollIntoView({ block: "center" });
      }),
    );
  const other = lang === "zh" ? data.blocks : data.blocksZh;
  for (const source of other.filter(
    (b) => catalog.figures[b.type] && !blocks.some((x) => x.id === b.id),
  )) {
    add.append(
      button(
        "＋ 沿用另一语言的" + (source.caption || catalog.kinds[source.type]),
        () => {
          blocks.push({
            type: source.type,
            id: source.id,
            params: structuredClone(source.params ?? {}),
            text: "",
            title: "",
          });
          draw();
          document
            .querySelector(".chunk:last-of-type")
            ?.scrollIntoView({ block: "center" });
        },
      ),
    );
  }
  $("fields").append(add);
  $("index").append(
    button(
      "＋ 插入内容",
      () => add.scrollIntoView({ block: "center" }),
      "bare blue",
    ),
  );
}
function draw() {
  for (const id of ["fields", "index", "tabs"]) $(id).replaceChildren();
  $("index").append(node("h4", "", "本页目录"));
  $("zh").classList.toggle("selected", lang === "zh");
  $("en").classList.toggle("selected", lang === "en");
  const isSite = name === site,
    isTime = name === timeline;
  $("crumb").textContent = isSite
    ? "站点　/　个人资料与首页"
    : isTime
      ? "站点　/　经历时间线"
      : labels[data.section] + "　/　" + name.split("/")[1];
  $("eyebrow").textContent = isSite
    ? "SITE SETTINGS"
    : isTime
      ? "TRAJECTORY"
      : data.section.toUpperCase();
  $("heading").textContent = isSite
    ? "个人资料与首页"
    : isTime
      ? "经历时间线"
      : catalog.templates[data.template]?.label ||
        labels[data.section] + "文稿";
  if (isSite) profile();
  else if (isTime) trajectory();
  else article();
  const help = node(
    "p",
    "help",
    isSite
      ? "个人资料随站点发布。两种语言留空的一侧沿用另一侧的文字。"
      : isTime
        ? "按日期倒序展示。关联草稿的时间线条目会一起隐藏。"
        : "空白小节自动隐藏。排版预览不会改动磁盘上的原稿。",
  );
  $("index").append(help);
  $("index").append(
    button(
      "撤销未保存的改动",
      () => {
        if (dirty() && confirm("恢复到上次保存的内容？")) {
          data = JSON.parse(base);
          say("");
          draw();
        }
      },
      "bare reset",
    ),
  );
  navigation();
  changed();
}
function initial(tpl) {
  return tpl[lang === "zh" ? "titles" : "en"].map((title) => ({
    title,
    type: "text",
    text: "",
  }));
}
function choices() {
  $("choices").replaceChildren();
  for (const [id, t] of Object.entries(catalog.templates)) {
    const el = button(
      "",
      () => {
        choice = id;
        choices();
      },
      id === choice ? "chosen" : "",
    );
    el.append(
      node("strong", "", t.label),
      node("small", "", t.titles.join(" · ") || "自由书写，不预设结构"),
    );
    $("choices").append(el);
  }
}
$("create").onclick = () => {
  if (!canLeave()) return;
  choices();
  $("slug").value = "";
  $("title").value = "";
  $("new").showModal();
  $("title").focus();
};
$("add").onclick = () => {
  const title = $("title").value.trim(),
    custom = $("slug").value.trim();
  if (!title) {
    $("title").focus();
    return;
  }
  if (custom && !/^[a-z0-9][a-z0-9-]{0,79}$/.test(custom)) {
    alert("网址只用小写字母、数字和短横线");
    return;
  }
  const tpl = catalog.templates[choice],
    date = new Date().toLocaleDateString("sv-SE", {
      timeZone: "Asia/Shanghai",
    });
  const slug =
    custom ||
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 65)
      .replace(/^-|-$/g, "") ||
    choice + "-" + date + "-" + crypto.randomUUID().slice(0, 5);
  const file = catalog.volumes[tpl.section].folder + "/" + slug + ".md";
  if (
    catalog.articles.some(
      (a) => a.name === file || a.path === tpl.section + "/" + slug,
    )
  ) {
    alert("网址已被使用，请自定义另一个网址");
    return;
  }
  const draft = {
    status: "draft",
    section: tpl.section,
    template: choice,
    date,
    [key("title")]: title,
    blocks: [],
    blocksZh: [],
    [key("blocks")]: initial(tpl),
  };
  $("new").close();
  run(async () => {
    await api("save", { name: file, version: null, data: draft });
    await refresh();
    await openFile(file, true);
    say("草稿已创建。空白小节不会出现在页面中。");
  });
};
$("search").oninput = navigation;
$("menu").onclick = () => document.body.classList.toggle("showRail");
$("closeRail").onclick = () => document.body.classList.remove("showRail");
for (const id of ["en", "zh"])
  $(id).onclick = () => {
    lang = id;
    draw();
  };
$("save").onclick = () =>
  run(async () => {
    await save();
    say("已保存至本机，公开站未变更。");
  });
$("preview").onclick = () =>
  run(async () => {
    const result = await api("preview", {
      name,
      data,
      version,
      lang,
      view: tab,
    });
    $("frame").src = result.url;
    $("external").href = result.url;
    $("proof").showModal();
    say("");
  }, "正在使用正式排版引擎生成本机预览…");
$("phone").onclick = () => $("frame").classList.add("phone");
$("desktop").onclick = () => $("frame").classList.remove("phone");
$("proof").onclose = () => $("frame").removeAttribute("src");
let ticket;
$("review").onclick = () =>
  run(async () => {
    await save();
    const result = await api("review");
    ticket = result.ticket;
    $("diff").textContent = result.report;
    $("check").showModal();
    $("diff").scrollTop = 0;
    say("");
  }, "正在保存并检查整个公开站…");
$("publish").onclick = () => {
  $("check").close();
  run(async () => {
    say((await api("publish", { ticket })).message);
  }, "正在推送两个仓库…");
};
$("upload").onclick = () => {
  mediaTarget = null;
  $("asset").click();
};
$("asset").onchange = () =>
  run(async () => {
    const f = $("asset").files[0];
    $("asset").value = "";
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) throw Error("附件上限 20 MB");
    const ext = f.name.split(".").pop().toLowerCase();
    if (mediaTarget?.k === "cv" && ext !== "pdf") throw Error("请选择 PDF");
    if (
      mediaTarget?.obj.type === "image" &&
      !/^(jpg|jpeg|webp|gif|avif|png)$/.test(ext)
    )
      throw Error("请选择图片");
    const text = await new Promise((ok, no) => {
      const r = new FileReader();
      r.onload = () => ok(r.result.split(",")[1]);
      r.onerror = no;
      r.readAsDataURL(f);
    });
    const file = /^[a-z0-9_-][a-z0-9._-]*$/i.test(f.name)
      ? f.name
      : "asset-" + crypto.randomUUID().slice(0, 10) + "." + ext;
    await api("upload", { name: "media/" + file, text });
    await refresh();
    if (mediaTarget) {
      mediaTarget.obj[mediaTarget.k] =
        mediaTarget.k === "cv" ? file : "/media/" + file;
      mediaTarget = null;
      draw();
    }
    say("已上传 " + file + "。只有公开页面引用的附件会对外发布。");
  });
for (const el of document.querySelectorAll(".cancel"))
  el.onclick = () => el.closest("dialog").close();
window.onbeforeunload = (e) => {
  if (dirty()) {
    e.preventDefault();
    e.returnValue = true;
  }
};
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    if (!document.querySelector("dialog[open]")) $("save").click();
  }
});
run(async () => {
  await refresh();
  await openFile(site);
});
