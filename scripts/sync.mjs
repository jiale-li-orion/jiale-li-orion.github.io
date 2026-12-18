import { execFileSync } from "node:child_process";

// Reproduce a single, unsigned UTC commit exactly, including the final newline.
// Never change the remote ref unless both Git object IDs match local Git.
export function syncMain(dir, repo, git) {
  const read = (...args) =>
    execFileSync("git", args, { cwd: dir, maxBuffer: 32 * 1024 * 1024 });
  const local = (...args) => git(dir, ...args);
  const api = (path, body, method = "POST") => {
    const args = ["api", "repos/" + repo + "/git/" + path];
    if (body) args.push("-X", method, "--input", "-");
    return JSON.parse(
      execFileSync("gh", args, {
        cwd: dir,
        input: body ? JSON.stringify(body) : undefined,
        timeout: 45000,
        stdio: ["pipe", "pipe", "pipe"],
        maxBuffer: 2 * 1024 * 1024,
      }),
    );
  };
  const head = local("rev-parse", "HEAD"),
    base = local("rev-parse", "origin/main");
  const remote = () => api("ref/heads/main").object.sha;
  const track = () => {
    if (base !== head)
      local("update-ref", "refs/remotes/origin/main", head, base);
  };
  const old = remote();
  if (old === head) {
    track();
    return;
  }
  if (old !== base || head === base)
    throw Error("远端有新的提交，请先同步 " + repo);
  const normal = () => local("push", "origin", "main");
  const raw = read("cat-file", "commit", head).toString();
  const record = raw.match(
    /^tree ([a-f0-9]{40})\nparent ([a-f0-9]{40})\nauthor (.+) <([^>]+)> (\d+) \+0000\ncommitter (.+) <([^>]+)> (\d+) \+0000\n\n([\s\S]*)$/,
  );
  if (!record || record[2] !== base) return normal();
  const [, tree, parent, an, ae, at, cn, ce, ct, message] = record;
  try {
    const paths = read("diff", "--name-only", "--no-renames", "-z", base, head)
      .toString()
      .split("\0")
      .filter(Boolean);
    const entries = new Map(
      read("ls-tree", "-r", "-z", head)
        .toString()
        .split("\0")
        .filter(Boolean)
        .map((row) => [
          row.slice(row.indexOf("\t") + 1),
          row.split("\t")[0].split(" "),
        ]),
    );
    const changes = [];
    for (const path of paths) {
      const entry = entries.get(path);
      if (!entry) {
        changes.push({ path, type: "blob", mode: "100644", sha: null });
        continue;
      }
      const [mode, type, sha] = entry;
      if (type !== "blob") return normal();
      const buffer = read("cat-file", "blob", sha);
      const content = buffer.toString("utf8");
      if (
        buffer.length < 400000 &&
        !content.includes("\0") &&
        Buffer.from(content).equals(buffer)
      )
        changes.push({ path, mode, type, content });
      else {
        const blob = api("blobs", {
          content: buffer.toString("base64"),
          encoding: "base64",
        });
        if (blob.sha !== sha) throw Error("附件校验失败");
        changes.push({ path, mode, type, sha });
      }
    }
    if (
      api("trees", {
        base_tree: local("rev-parse", base + "^{tree}"),
        tree: changes,
      }).sha !== tree
    )
      throw Error("目录校验失败");
    const person = (name, email, ts) => ({
      name,
      email,
      date: new Date(Number(ts) * 1000).toISOString().replace(".000Z", "Z"),
    });
    const result = api("commits", {
      message,
      tree,
      parents: [parent],
      author: person(an, ae, at),
      committer: person(cn, ce, ct),
    });
    if (result.sha !== head) throw Error("提交校验失败");
    if (local("rev-parse", "HEAD") !== head)
      throw Error("发布过程中当前分支已变化");
    if (
      api("refs/heads/main", { sha: head, force: false }, "PATCH").object
        .sha !== head
    )
      throw Error("分支校验失败");
    track();
  } catch (err) {
    // A lost response to PATCH can still mean success. Git push is fast-forward only.
    const current = remote();
    if (current === head) {
      track();
      return;
    }
    if (current !== base || local("rev-parse", "HEAD") !== head)
      throw Error("分支已变化，请重新检查 " + repo);
    try {
      normal();
    } catch {
      throw Error(
        repo +
          " 同步失败，请检查网络和 GitHub 授权后重试。" +
          (err.status === undefined ? err.message : ""),
      );
    }
  }
}
