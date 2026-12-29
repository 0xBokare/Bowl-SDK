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
