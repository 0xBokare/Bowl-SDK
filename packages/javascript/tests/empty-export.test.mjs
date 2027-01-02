import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/bowl-session.mjs", import.meta.url));
const reader = `
import json, sys, zipfile, xml.etree.ElementTree as xml
with zipfile.ZipFile(sys.argv[1]) as book:
    sheet = xml.fromstring(book.read("xl/worksheets/sheet1.xml"))
    assert sheet.find(".//{*}f") is None
    print(json.dumps([[c.findtext("{*}is/{*}t") for c in row] for row in sheet.findall(".//{*}row")]))
`;

for (const rejected of [false, true]) {
  test(
    "empty export preserves headers for " +
      (rejected ? "rejections" : "matches"),
    (t) => {
      const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "bowl-empty-"));
      t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
      fs.writeFileSync(
        path.join(cwd, "data.csv"),
        "id,name,age\n101,Asha,20\n",
      );
      const columns = ["name", "id"];
      const filters = [{ field: "id", op: "eq", value: "999" }];
      fs.writeFileSync(
        path.join(cwd, "plan.json"),
        JSON.stringify({ version: 1, columns, filters }),
      );
      const headers = rejected ? ["source", "row", "reason"] : columns;
      const args = rejected ? ["--rejected"] : ["--plan", "plan.json"];
      for (const fmt of ["csv", "tsv", "xlsx", "json"]) {
        const file = "report." + fmt;
        const run = () =>
          spawnSync(
            process.execPath,
            [
              cli,
              "data",
              "export",
              "data.csv",
              ...args,
              "--format",
              fmt,
              "--output",
              file,
            ],
            { cwd, encoding: "utf8" },
          );
        const result = run();
        assert.equal(result.status, 0, result.stderr);
        const data = fs.readFileSync(path.join(cwd, file));
        if (fmt === "xlsx") {
          const check = spawnSync(
            "/usr/bin/python3",
            ["-I", "-S", "-c", reader, file],
            { cwd, encoding: "utf8" },
          );
          assert.equal(check.status, 0, check.stderr);
          assert.deepEqual(JSON.parse(check.stdout), [headers]);
        } else if (fmt === "json") {
          assert.deepEqual(JSON.parse(data.toString()), []);
        } else {
          assert.equal(
            data.toString(),
            headers.map((h) => '"' + h + '"').join(fmt === "csv" ? "," : "\t") +
              "\r\n",
          );
        }
        assert.notEqual(run().status, 0);
        assert.deepEqual(fs.readFileSync(path.join(cwd, file)), data);
      }
    },
  );
}
