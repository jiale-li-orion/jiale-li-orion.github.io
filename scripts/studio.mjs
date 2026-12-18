import { volumes } from "../src/content-engine/catalog.mjs";
import { figures } from "../src/contracts/figures.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import {
  decode,
  encode,
  templates,
  kinds,
  local,
} from "../src/content-engine/document.mjs";
import {
  build,
  list,
  hash,
  safe,
  documentName,
  assetName,
  review,
  publish,
} from "./publish.mjs";
const host = "127.0.0.1",
  origin = "http://" + host + ":4322",
  secret = randomBytes(32).toString("hex");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".xml": "application/xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".pdf": "application/pdf",
};
function send(res, code, data, type = "text/plain; charset=utf-8") {
  res.writeHead(code, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...(res.orionPreview
      ? { "Content-Security-Policy": "frame-ancestors " + origin }
      : { "X-Frame-Options": "DENY" }),
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  res.end(data);
}
function staticFile(res, base, name) {
  const file = path.resolve(
    base,
    "." + name + (name.endsWith("/") ? "index.html" : ""),
  );
  if (
    !file.startsWith(path.resolve(base) + "/") ||
    !fs.existsSync(file) ||
    fs.realpathSync(file) !== file ||
    !fs.statSync(file).isFile()
  )
    return send(res, 404, "未找到页面，请先在工作台保存并预览。");
  send(
    res,
    200,
    fs.readFileSync(file),
    types[path.extname(file).toLowerCase()] || "application/octet-stream",
  );
}
const preview = http.createServer((req, res) => {
  try {
    if (req.headers.host !== host + ":4321" || req.method !== "GET")
      return send(res, 403, "Forbidden");
    res.orionPreview = true;
    staticFile(
      res,
      ".local/preview",
      decodeURIComponent(new URL(req.url, origin).pathname),
    );
  } catch {
    send(res, 400, "Bad request");
  }
});
function handle(route, { name, text, version, ticket, data, view, lang }) {
  if (route === "/catalog") {
    const files = list();
    return {
      templates,
      kinds,
      volumes,
      figures,
      assets: files.filter((n) => assetName.test(n)),
      articles: files
        .filter((n) => n.endsWith(".md"))
        .map((n) => {
          const { title, titleZh, section, status, date } = decode(
            n,
            fs.readFileSync(safe(n), "utf8"),
          );
          const slug = path.basename(n, ".md");
          return {
            name: n,
            slug,
            path: section + "/" + slug,
            title: titleZh || title,
            titleEn: title || titleZh,
            section,
            status,
            date,
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date)),
    };
  }

  if (route === "/files") return { files: list() };
  if (route === "/review") return review();
  if (route === "/publish") return publish(ticket);
  if (route === "/upload") {
    if (!assetName.test(name))
      throw Error("附件名只用英文、数字、点、短横线和下划线");
    fs.writeFileSync(safe(name), Buffer.from(text, "base64"), { flag: "wx" });
    return { message: "已保存，仅公开页面引用后才会发布。" };
  }
  if (!documentName.test(name)) throw Error("非法文件名");
  const file = safe(name),
    old = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (route === "/read" && old !== null)
    return { data: decode(name, old), version: hash(old) };
  if (route === "/save" || route === "/preview") {
    if (data === undefined) throw Error("工作台已升级，请刷新页面");
    text = encode(name, data, old);
    if (Buffer.byteLength(text) > 2e6) throw Error("单篇文本上限 2 MB");
  }
  if (route === "/save") {
    if ((old === null ? null : hash(old)) !== version)
      throw Error(
        "磁盘版本已变化或文件重名。请先备份当前编辑，再重新打开文件。",
      );
    if (typeof text !== "string" || Buffer.byteLength(text) > 2e6)
      throw Error("单篇文本上限 2 MB");
    const temp = file + "." + randomBytes(8).toString("hex") + ".tmp";
    fs.writeFileSync(temp, text, { flag: "wx" });
    fs.renameSync(temp, file);
    return { version: hash(text) };
  }
  if (route === "/preview") {
    const target = ".local/overlay.json";
    fs.writeFileSync(target, JSON.stringify({ name, text }), { mode: 0o600 });
    process.env.ORION_OVERLAY = "1";
    try {
      build(true);
    } finally {
      delete process.env.ORION_OVERLAY;
      fs.unlinkSync(target);
    }
    const dest = name.endsWith(".md")
      ? data.section + "/" + path.basename(name, ".md") + "/"
      : name === "timeline.yml"
        ? "trajectory/"
        : view === "about"
          ? "about/"
          : "";
    return {
      url: "http://127.0.0.1:4321/" + (lang === "en" ? "" : "zh/") + dest,
    };
  }
  throw Error("找不到文件");
}
const admin = http.createServer(async (req, res) => {
  const json = (data, code = 200) =>
    send(res, code, JSON.stringify(data), "application/json");
  if (req.headers.host !== host + ":4322") return send(res, 403, "Forbidden");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-src http://127.0.0.1:4321; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'",
  );
  if (req.method === "GET") {
    if (req.url === "/")
      return send(
        res,
        200,
        fs
          .readFileSync("studio/index.html", "utf8")
          .replace("__TOKEN__", secret),
        types[".html"],
      );
    if (["/admin.css", "/admin.js", "/mark.svg"].includes(req.url))
      return staticFile(
        res,
        req.url === "/mark.svg" ? "public" : "studio",
        req.url,
      );
    return send(res, 404, "Not found");
  }
  if (
    req.method !== "POST" ||
    req.headers.origin !== origin ||
    req.headers["x-orion"] !== secret ||
    req.headers["content-type"] !== "application/json"
  )
    return send(res, 403, "Forbidden");
  try {
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 29000000) throw Error("附件上限 20 MB");
    }
    json(handle(req.url, JSON.parse(body)));
  } catch (e) {
    json({ error: e.message }, 400);
  }
});
preview.listen(4321, host, () =>
  admin.listen(4322, host, () => console.log("Orion Studio · " + origin)),
);
