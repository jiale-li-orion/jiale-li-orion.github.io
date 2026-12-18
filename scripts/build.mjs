import { execFileSync } from "node:child_process";
import { buildTarget } from "../src/contracts/workspace.mjs";
import fs from "node:fs";

export function buildEnv(target, env = process.env) {
  const child = { ...env, ORION_TARGET: target, ASTRO_TELEMETRY_DISABLED: "1" };
  buildTarget(child);
  return child;
}
// Local builds are serialized. Never let an earlier preview write through
// to a later release, even when a browser cancels its request.
export function buildSite(target) {
  const env = buildEnv(target);
  try {
    return execFileSync("npm", ["run", "build"], {
      env,
      stdio: "pipe",
      timeout: 120000,
      maxBuffer: 16e6,
      encoding: "utf8",
    });
  } catch (e) {
    const log = [e.stderr, e.stdout].filter(Boolean).join("\n") || e.message;
    throw Object.assign(Error(log.slice(-2800)), { log });
  }
}
export function replaceDirectory(from, to, previous) {
  if (fs.existsSync(to)) fs.renameSync(to, previous);
  try {
    fs.renameSync(from, to);
  } catch (e) {
    if (fs.existsSync(previous)) fs.renameSync(previous, to);
    throw e;
  }
}
