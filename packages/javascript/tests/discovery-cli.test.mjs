import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/bowl-session.mjs", import.meta.url));
const run = (...args) =>
  spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", env: {} });

test("discovery validates before pairing and requires explicit session details", () => {
  for (const args of [
    ["inspect", "fields"],
    ["inspect", "links"],
    ["find", "input"],
    ["extract", "links", "--output", "data.json"],
  ])
    assert.match(run(...args).stderr, /BOWL_SOCKET/);
  for (const args of [
    ["find"],
    ["find", "input", "extra"],
    ["inspect", "fields", "--output", "data.sh"],
    ["workflow", "run", "id", "--output", "test.json"],
  ]) {
    const result = run(...args);
    assert.equal(result.status, 2);
    assert.doesNotMatch(result.stderr, /BOWL_SOCKET/);
  }
});

test("ambiguous input options stop before opening a file or pairing", () => {
  const plan = run("data", "inspect", "a.csv", "--plan", "p", "--plan", "q");
  assert.equal(plan.status, 2);
  assert.match(plan.stderr, /one nonempty --plan/);
  const data = run("workflow", "run", "id", "--data", "a", "-d", "b");
  assert.equal(data.status, 2);
  assert.match(data.stderr, /one nonempty --data/);
});

test("offline XLSX round trip and collision", async (t) => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { tmpdir } = await import("node:os");
  const root = fs.mkdtempSync(path.join(tmpdir(), "bowl-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "नाव test.csv");
  const output = path.join(root, "results.xlsx");
  fs.writeFileSync(source, "id,name\n00001,=1+1\n00002,सई\n");
  const args = [
    "data",
    "export",
    source,
    "--format",
    "xlsx",
    "--output",
    output,
  ];
  assert.equal(run(...args).status, 0);
  assert.notEqual(run(...args).status, 0);
  assert.deepEqual(JSON.parse(run("data", "preview", output).stdout), [
    { id: "00001", name: "=1+1" },
    { id: "00002", name: "सई" },
  ]);
});
