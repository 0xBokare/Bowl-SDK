import test from "node:test";
import assert from "node:assert/strict";
import { Browser } from "../dist/index.js";

test("workflow input probe precedes validation and dispatch", async () => {
  const calls = [];
  const track = (method, params) => calls.push([method, params]);
  const browser = new Browser({ request: track, start: track });
  await browser.runWorkflow("id", { inputs: { records: "[]" } });
  const payload = {
    workflowId: "id",
    inputs: [{ name: "records", value: "[]" }],
  };
  assert.deepEqual(calls, [
    ["workflow.support", { inputsVersion: 1 }],
    ["workflow.validate", payload],
    ["workflow.run", payload],
  ]);
});

test("refused probe never dispatches or silently drops inputs", async () => {
  let count = 0;
  const browser = new Browser({
    request() {
      count++;
      throw Error("unsupported");
    },
    start: assert.fail,
  });
  const options = { inputs: { records: "[]" } };
  await assert.rejects(browser.runWorkflow("id", options), /unsupported/);
  assert.equal(count, 1);
});

test("legacy validation retains the original payload", async () => {
  const calls = [];
  const browser = new Browser({
    request(method, params) {
      calls.push([method, params]);
      return { version: 2 };
    },
  });
  await browser.validateWorkflow("id");
  assert.deepEqual(calls, [
    ["workflow.support", {}],
    ["workflow.validate", { workflowId: "id" }],
  ]);
});

test("ordered inputs include position 100 and reject overflow", async () => {
  const { namedInputs } = await import("../dist/records/dataset.js");
  const files = Array.from({ length: 100 }, (_, i) => String(i));
  assert.equal(namedInputs(files, ["last=100"]).last, "99");
  assert.throws(() => namedInputs(files, ["bad=101"]));
  assert.throws(() => namedInputs([...files, "extra"], []));
});
