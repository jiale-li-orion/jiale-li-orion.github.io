export const paths = Object.freeze({
  settings: ".local/state/appearance.json",
  snapshots: ".local/state/versions.json",
  candidate: ".local/build/candidate.json",
  proof: ".local/build/proof",
  site: ".local/build/site",
  previous: ".local/build/previous",
  process: ".local/run/process.json",
  log: ".local/run/build.log",
  local: ".local/state/workspace.json",
  fixtures: ".local/fixtures/workspace.json",
  fixtureBaseline: ".local/fixtures/published.json",
  published: "content/workspace.json",
  pending: ".local/state/publishing.json",
});
const scratch = (name) => ".local/build/" + name;
const targets = {
  release: { out: "dist", source: "public" },
  proof: {
    out: paths.proof,
    source: "public",
    catalog: true,
    appearance: paths.candidate,
  },
  empty: { out: scratch("empty"), source: "empty", base: "/empty/" },
  fixtures: {
    out: scratch("fixtures"),
    source: "fixtures",
    catalog: true,
    base: "/atelier/fixtures/",
    fixture: true,
  },
  preview: { out: scratch("preview"), source: "working", preview: true },
  sandbox: {
    out: scratch("sandbox"),
    source: "fixtures",
    preview: true,
    fixture: true,
  },
  review: {
    out: scratch("review"),
    source: "selected",
    input: scratch("review.json"),
  },
  rehearsal: {
    out: scratch("rehearsal"),
    source: "selected",
    input: scratch("rehearsal.json"),
    fixture: true,
  },
};
export function buildTarget(env = process.env) {
  const key = env.ORION_TARGET ?? "release";
  if (!Object.hasOwn(targets, key)) throw Error("Unknown build target");
  return {
    base: "/",
    catalog: false,
    fixture: false,
    preview: false,
    appearance: "",
    input: "",
    ...targets[key],
  };
}
export const output = (env) => buildTarget(env).out;
