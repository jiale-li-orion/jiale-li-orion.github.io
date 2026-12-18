import { loadAppearance } from "../src/design-system/load.mjs";
import { syncMain } from "./sync.mjs";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { parse } from "yaml";
const run = (cmd, args, cwd = ".") => {
  try {
    return execFileSync(cmd, args, {
      cwd,
      encoding: "utf8",
      timeout: 60000,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        ...(cmd === "git" ? { TZ: "UTC" } : {}),
        GIT_TERMINAL_PROMPT: "0",
        GIT_HTTP_LOW_SPEED_LIMIT: "1",
        GIT_HTTP_LOW_SPEED_TIME: "20",
        GH_PROMPT_DISABLED: "1",
      },
    }).trim();
  } catch (err) {
    throw Error(
      [err.stderr, err.stdout].filter(Boolean).join("\n").slice(-3500) ||
        cmd + " failed",
    );
  }
};
export const git = (cwd, ...args) =>
  run(
    "git",
    [
      "-c",
      "credential.helper=",
      "-c",
      "credential.helper=!gh auth git-credential",
      ...args,
    ],
    cwd,
  );
const pub = "jiale-li-orion/jiale-li-orion.github.io",
  priv = "jiale-li-orion/Orion";
const root = "content";
export const documentName =
  /^(?:site\.yml|timeline\.yml|(?:notes|work)\/[a-z0-9-]+\.md)$/;
export const assetName =
  /^media\/[a-zA-Z0-9_-][a-zA-Z0-9._-]*\.(?:png|jpg|jpeg|webp|avif|gif|pdf|mp3|mp4)$/i;
export function safe(name) {
  if (
    typeof name !== "string" ||
    !(documentName.test(name) || assetName.test(name))
  )
    throw Error("不支持的文件名");
  const file = path.resolve(root, name),
    dir = path.dirname(file);
  if (
    fs.realpathSync(dir) !== dir ||
    (fs.lstatSync(file, { throwIfNoEntry: false }) &&
      !fs.lstatSync(file).isFile())
  )
    throw Error("不允许链接或目录");
  return file;
}
export const list = () =>
  [
    "site.yml",
    "timeline.yml",
    ...["notes", "work", "media"].flatMap((dir) =>
      fs
        .readdirSync(root + "/" + dir)
        .map((f) => dir + "/" + f)
        .filter((s) => documentName.test(s) || assetName.test(s)),
    ),
  ].map((s) => {
    safe(s);
    return s;
  });
export const hash = (s) => createHash("sha256").update(s).digest("hex");
export function digest(dir) {
  const h = createHash("sha256");
  for (const file of fs.readdirSync(dir, { recursive: true }).sort()) {
    const f = dir + "/" + file;
    if (!fs.lstatSync(f).isDirectory()) {
      if (!fs.lstatSync(f).isFile()) throw Error("Unsafe path " + file);
      h.update(file + "\0" + hash(fs.readFileSync(f)));
    }
  }
  return h.digest("hex");
}
function sourceHash() {
  return hash(
    JSON.stringify([
      loadAppearance().values,
      list().map((f) => [f, hash(fs.readFileSync(safe(f)))]),
    ]),
  );
}
function ensureRepos() {
  for (const [dir, repo] of [
    [".", pub],
    [root, priv],
  ]) {
    if (
      git(dir, "rev-parse", "--show-toplevel") !== path.resolve(dir) ||
      git(dir, "branch", "--show-current") !== "main" ||
      git(dir, "remote", "get-url", "--push", "origin") !==
        "https://github.com/" + repo + ".git"
    )
      throw Error("请检查 " + dir + " 分支和远端");
  }
  if (git(".", "status", "--porcelain", "--", ".", ":(exclude)docs"))
    throw Error("引擎有未提交的改动，请先在终端检查并提交。");
}
export function build(preview) {
  process.env.ORION_PREVIEW = preview ? "1" : "";
  try {
    run("npm", ["run", "build"]);
  } finally {
    delete process.env.ORION_PREVIEW;
  }
}
let pending;
export function review() {
  pending = null;
  ensureRepos();
  const files = list(),
    src = sourceHash();
  build(false);
  if (sourceHash() !== src) throw Error("构建期间文件有变化，请重试");
  const names = JSON.parse(fs.readFileSync("dist/search.json", "utf8")).map(
    (a) => a.path,
  );
  const media = fs.existsSync("dist/media") ? fs.readdirSync("dist/media") : [];
  const status = git(root, "status", "--short", "-uall");
  const added = git(root, "ls-files", "--others", "--exclude-standard")
    .split("\n")
    .filter((n) => documentName.test(n))
    .map((n) => "+++ " + n + "\n" + fs.readFileSync(safe(n), "utf8"))
    .join("\n");
  const diff = git(
    root,
    "diff",
    "--no-color",
    "HEAD",
    "--",
    "site.yml",
    "timeline.yml",
    "work",
    "notes",
  ).slice(0, 50000);
  const drafts = files.filter(
    (n) =>
      n.endsWith(".md") &&
      parse(
        fs
          .readFileSync(safe(n), "utf8")
          .replaceAll("\r", "")
          .split("\n---\n")[0],
      ).status === "draft",
  );
  const out = digest("dist"),
    ticket = hash(src + out);
  pending = { src, out, ticket };
  return {
    ticket,
    report: [
      "公开范围 · 个人资料、时间线和以下中英文页面",
      ...names,
      "\n公开附件 · " + (media.join(", ") || "无"),
      "\n仅私有仓库存档的草稿",
      drafts.join("\n") || "无",
      "\n私有仓库改动",
      status || "无",
      diff,
      added.slice(0, 50000),
    ].join("\n"),
  };
}
export function publish(ticket) {
  const last = pending;
  pending = null;
  ensureRepos();
  if (
    !last ||
    last.ticket !== ticket ||
    sourceHash() !== last.src ||
    digest("dist") !== last.out
  )
    throw Error("内容已变化，请重新检查");
  if (
    run("gh", [
      "repo",
      "view",
      priv,
      "--json",
      "visibility",
      "--jq",
      ".visibility",
    ]) !== "PRIVATE"
  )
    throw Error("内容仓库不是私有状态，发布已中止");
  const save = (dir, paths, msg) => {
    git(dir, "add", "-A", "--", ...paths);
    if (git(dir, "diff", "--cached", "--name-only", "--", ...paths))
      git(dir, "commit", "--only", "-m", msg, "--", ...paths);
    syncMain(dir, dir === root ? priv : pub, git);
    return git(dir, "rev-parse", "--short", "HEAD");
  };
  const paths = [
    ...new Set([
      ...list(),
      ...git(root, "ls-files")
        .split("\n")
        .filter((n) => documentName.test(n) || assetName.test(n)),
    ]),
  ];
  const source = save(root, paths, "Update Orion content");
  if (last.src !== sourceHash() || last.out !== digest("dist"))
    throw Error("内容有更新，请重新检查");
  if (fs.existsSync("docs")) {
    if (
      fs.realpathSync("docs") !== path.resolve("docs") ||
      !fs.existsSync("docs/.nojekyll") ||
      git(".", "status", "--porcelain", "--", "docs")
    )
      throw Error("请先检查 docs 目录改动");
    fs.rmSync("docs", { recursive: true });
  }
  fs.cpSync("dist", "docs", { recursive: true });
  if (digest("docs") !== last.out) throw Error("输出校验失败");
  const web = save(".", ["docs"], "Publish Orion site");
  return {
    message:
      "已推送 · 私有内容 " +
      source +
      " / 公开网站 " +
      web +
      "。GitHub Pages 部署完成后生效。",
  };
}
