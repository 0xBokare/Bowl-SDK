import { test } from "node:test";
import assert from "node:assert/strict";
import {
  confirmedPrefix,
  hasReceipt,
  readSubmissionCsv,
} from "@bowl/sdk/submissions";

test("strict CSV columns, quoting and record boundaries", () => {
  assert.throws(() => readSubmissionCsv(Buffer.from("id\r\n\r\n"), ["id"]));
  const read = (text) => readSubmissionCsv(Buffer.from(text), ["id", "name"]);
  assert.equal(read('id,name\r\n1,"आरव, K"\r\n')[0].name, "आरव, K");
  for (const text of [
    "id,name\n\n1,A",
    "id,name,x\n1,A,B",
    'id,name\n1,A"b',
    'id,name\n1,"A\nB"',
  ])
    assert.throws(() => read(text));
});
test("receipt must be unique, exact and visible", () => {
  const ok = { visible: true, text: "Registered [101]", children: 1 };
  const check = (rows, more = false) => hasReceipt({ rows, more }, ok.text);
  for (const rows of [
    [ok, ok],
    [{ ...ok, text: "Not Registered [101]" }],
    [{ ...ok, visible: false }],
  ])
    assert.throws(() => check(rows));
  assert.equal(check([ok]), true);
  assert.equal(check([]), false);
  assert.throws(() => check([], true));
});
test("recovery rejects empty, incomplete and out-of-order histories", () => {
  const batch = "a".repeat(64);
  const line = (status, row = 1) =>
    JSON.stringify({ row, status, batch }) + "\n";
  const count = (text) =>
    confirmedPrefix(text, batch, ["eligible", "duplicate"]);
  const valid = line("started") + line("confirmed");
  assert.equal(count(valid + line("duplicate", 2)), 2);
  for (const text of [
    "",
    "\n",
    valid.replace("{", '{"status":"review",'),
    valid.slice(0, -1),
    line("started"),
    line("confirmed"),
    valid + valid,
    line("review"),
  ])
    assert.throws(() => count(text));
});
