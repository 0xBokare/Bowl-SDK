import test from "node:test";
import assert from "node:assert/strict";
import { planBatches, streamBatches } from "../dist/index.js";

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

test("stream across windows and stop on duplicate IDs", async () => {
  async function* rows() {
    for (let i = 0; i < 1201; i++) {
      const row = { id: String(i).padStart(5, "0") };
      for (let k = 1; k < 20; k++) row["f" + k] = "x";
      yield row;
    }
  }
  let last = 0;
  for await (const g of streamBatches(rows(), "id")) {
    assert(g.records.length <= 28);
    last = g.positions.at(-1);
  }
  assert.equal(last, 1201);
  await assert.rejects(async () => {
    const duplicates = [{ id: "X" }, { id: "X" }];
    for await (const g of streamBatches(duplicates, "id", 1)) {
      assert.equal(g.positions[0], 1);
    }
  });
});

test("allow for extra writes and uploads in streamed and planned groups", async () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({
    id: String(i).padStart(3, "0"),
  }));
  const { groups } = planBatches(rows, "id", 100, 7);
  assert.deepEqual(
    groups.map((g) => g.records.length),
    [85, 15],
  );
  const streamed = [];
  for await (const g of streamBatches(rows, "id", 100, 7)) streamed.push(g);
  assert.deepEqual(streamed, groups);
  for (const n of [0, 1, 23, 2.5]) {
    assert.throws(() => planBatches(rows, "id", 100, n));
  }
});
