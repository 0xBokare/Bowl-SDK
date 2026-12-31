import test from "node:test";
import assert from "node:assert/strict";
import { planBatches } from "../dist/index.js";

test("reviewed groups preserve positions and reject all duplicates", () => {
  const rows = Array.from({ length: 204 }, (_, i) => ({ id: String(i) }));
  rows[0].id = rows[1].id;
  rows[2].id = "";
  const { rejected, groups } = planBatches(rows, "id");
  assert.deepEqual(rejected, [1, 2, 3]);
  assert.deepEqual(
    groups.map((g) => g.records.length),
    [100, 100, 1],
  );
  assert.deepEqual(groups.at(-1).positions, [204]);
  assert.throws(() => planBatches(rows, "id", 101));
});

test("split groups by encoded size", () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({
    id: String(i),
    name: "म".repeat(120),
  }));
  assert.equal(planBatches(rows, "id").groups.length, 2);
});
