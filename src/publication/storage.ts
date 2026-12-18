import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { parse } from "yaml";
import { paths, buildTarget } from "../contracts/workspace.mjs";
import type { Workspace, Asset } from "../domain/model.ts";
import { emptyWorkspace, parseWorkspace, parseDraft } from "../domain/index.ts";

export const sha = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
export function json(file: string): unknown {
  if (fs.realpathSync(file) !== path.resolve(file))
    throw Error("不允许链接文件");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
export function store(file: string, data: string | Buffer) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (fs.realpathSync(dir) !== path.resolve(dir))
    throw Error("目录必须位于指定位置");
  const temp = file + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(temp, data, { flag: "wx", mode: 0o600 });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}
export function writeJson(file: string, data: unknown) {
  store(file, JSON.stringify(data, null, 2) + "\n");
}
// Initial identity is opt-in. Never publish arbitrary keys from an existing profile.
function initial() {
  const workspace = emptyWorkspace();
  if (fs.existsSync("content/site.yml")) {
    const profile: unknown = parse(fs.readFileSync("content/site.yml", "utf8"));
    if (
      profile &&
      typeof profile === "object" &&
      "brand" in profile &&
      typeof profile.brand === "string"
    )
      workspace.site.name = profile.brand;
  }
  return workspace;
}
export function published(): Workspace {
  if (fs.existsSync(paths.pending)) {
    const job = json(paths.pending);
    if (!job || typeof job !== "object" || !("before" in job))
      throw Error("发布记录无效");
    return parseWorkspace(job.before);
  }
  return fs.existsSync(paths.published)
    ? parseWorkspace(json(paths.published))
    : initial();
}
export function working(fixture = false) {
  const file = fixture ? paths.fixtures : paths.local;
  if (fs.existsSync(file)) return parseDraft(json(file));
  if (fixture) throw Error("样本尚未生成");
  return published();
}
export function source(): Workspace {
  const target = buildTarget();
  switch (target.source) {
    case "empty":
      return emptyWorkspace();
    case "selected":
      return parseWorkspace(json(target.input));
    case "working":
      return working();
    case "fixtures":
      return working(true);
    case "public":
      return published();
    default:
      throw Error("未知构建来源");
  }
}
export function assetFile(a: Asset, fixture: boolean) {
  if (!/^[a-z][a-z0-9_-]{0,63}\.(png|jpg|jpeg|avif|webp)$/.test(a.file))
    throw Error("素材路径不合法");
  const file = (fixture ? ".local/fixtures/media/" : "content/media/") + a.file;
  if (
    !fs.existsSync(file) ||
    fs.realpathSync(file) !== path.resolve(file) ||
    !fs.statSync(file).isFile()
  )
    throw Error("素材缺失或路径错误 " + a.id);
  if (sha(fs.readFileSync(file)) !== a.digest)
    throw Error("素材内容已改变 " + a.id);
  return file;
}
