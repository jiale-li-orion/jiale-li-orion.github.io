import { test } from "node:test";
import assert from "node:assert/strict";
import { dateLabel, newest } from "../src/content-engine/chronology.mjs";
test("newest first across year boundaries, ties and partial dates", () => {
  const input = ["2025.12", "2026-01", "2026-01-04", "2026.01", "2026.10"];
  assert.deepEqual(
    input
      .map((date) => ({ date }))
      .sort(newest)
      .map((o) => o.date),
    ["2026.10", "2026-01-04", "2026-01", "2026.01", "2025.12"],
  );
  assert.equal(dateLabel("2026-01"), "Jan 2026");
  assert.equal(dateLabel("2026-01-04"), "Jan 4, 2026");
});
