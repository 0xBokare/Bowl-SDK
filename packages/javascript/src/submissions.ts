import { parseDataJSON, records } from "./records/dataset.js";

/** Read a bounded, single-line submission table in the expected column order. */
export function readSubmissionCsv(raw: Uint8Array, columns: readonly string[]) {
  if (!raw.length || raw.length > 16384)
    throw Error("Choose a nonempty CSV up to 16 KiB");
  const text = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(raw);
  if (
    text
      .split(/\r\n|\r|\n/)
      .slice(0, -1)
      .some((line) => !line.length)
  )
    throw Error("Unexpected blank record");
  const rows = records(text, false);
  const keys = Object.keys(rows[0]);
  if (
    keys.length !== columns.length ||
    keys.some((key, i) => key !== columns[i])
  )
    throw Error("Unexpected CSV headers");
  for (const row of rows) {
    if (Object.values(row).some((value) => /(?! )[\p{C}\p{Z}]/u.test(value)))
      throw Error("Invalid submission field");
  }
  return rows;
}

type ResultPage = {
  more: boolean;
  rows: readonly { text: string; visible: boolean; children: number }[];
};

/** Only an empty complete result means absent. Filter by ID before calling. */
export function hasReceipt(result: ResultPage, expected: string): boolean {
  if (result.more !== false || !Array.isArray(result.rows) || !expected)
    throw Error("Incomplete receipt search");
  const rows = result.rows;
  if (!rows.length) return false;
  if (
    rows.length !== 1 ||
    rows[0]?.visible !== true ||
    rows[0].children !== 1 ||
    rows[0].text !== expected
  )
    throw Error("Ambiguous or conflicting receipt. Check the destination.");
  return true;
}

/** Count consecutive resolved rows. A partial attempt requires manual review. */
export function confirmedPrefix(
  text: string,
  batch: string,
  states: readonly string[],
): number {
  if (
    !text.endsWith("\n") ||
    text.length > 65536 ||
    !/^[0-9a-f]{64}$/.test(batch)
  )
    throw Error("Empty or incomplete report");
  let count = 0,
    started = false;
  for (const line of text.slice(0, -1).split("\n")) {
    const event = parseDataJSON(line);
    if (
      count >= states.length ||
      !event ||
      Object.keys(event).length !== 3 ||
      typeof event.status !== "string" ||
      event.batch !== batch ||
      event.row !== count + 1
    )
      throw Error("Changed or out-of-order report");
    const status = event.status;
    if (states[count] === "eligible") {
      if (!started && status === "started") {
        started = true;
        continue;
      }
      if (status !== (started ? "confirmed" : "existing"))
        throw Error("Unresolved submission. Review the destination.");
    } else if (
      status !== states[count] ||
      !["ineligible", "duplicate", "invalid"].includes(status)
    ) {
      throw Error("Unexpected row status");
    }
    started = false;
    count++;
  }
  if (started) throw Error("Incomplete attempt. Review the destination.");
  return count;
}
