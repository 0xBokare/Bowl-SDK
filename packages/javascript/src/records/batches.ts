export type Group = { positions: number[]; records: Record<string, string>[] };
export type BatchPlan = { groups: Group[]; rejected: number[] };

/** Partition locally. Review rejected one-based source positions before running. */
export function planBatches(
  rows: readonly Record<string, string>[],
  key: string,
  size = 100,
  writesPerRow?: number,
): BatchPlan {
  if (!Number.isInteger(size) || size < 1 || size > 100 || !rows.length || rows.length > 1000)
    throw Error("Choose 1–1000 rows and a group size of 1–100");
  const fields = Object.keys(rows[0]);
  if (!fields.includes(key) || fields.length > 20)
    throw Error("Map 1–20 fields including the ID");
  for (const name of fields)
    if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name) || ["constructor", "prototype"].includes(name))
      throw Error("Invalid field name");
  const writes = writesPerRow ?? fields.length + 1;
  if (!Number.isInteger(writes) || writes < 2 || writes > 22)
    throw Error("Choose 2–22 writes per row including submit and optional upload");
  size = Math.min(size, Math.floor(600 / Math.max(writes, fields.length + 1)));
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row[key], (counts.get(row[key]) ?? 0) + 1);
  const groups: Group[] = [], rejected: number[] = [];
  let budget = 2;
  for (const [index, row] of rows.entries()) {
    if (Object.keys(row).length !== fields.length ||
        !fields.every(k => Object.hasOwn(row,k) && typeof row[k] === "string" &&
          row[k].trim() && row[k].length <= 120 && !/\p{C}/u.test(row[k])) ||
        !/^[A-Za-z0-9_-]{1,48}$/.test(row[key]) || counts.get(row[key]) !== 1) {
      rejected.push(index+1);
      continue;
    }
    const record = Object.fromEntries(fields.map(k=>[k,row[k]]));
    const cost = Buffer.byteLength(JSON.stringify(JSON.stringify(record)))+1;
    if (!groups.length || groups.at(-1)!.records.length >= size || budget + cost > 27000) {
      groups.push({positions:[], records:[]});
      budget = 2;
    }
    groups.at(-1)!.positions.push(index+1);
    groups.at(-1)!.records.push(record);
    budget += cost;
  }
  return { groups, rejected };
}

/** Read a bounded chunk at a time. Require strictly increasing ASCII IDs. */
export async function* streamBatches(
  rows: AsyncIterable<Record<string,string>> | Iterable<Record<string,string>>,
  key: string, size = 100, writesPerRow?: number,
): AsyncGenerator<Group> {
  if (!Number.isInteger(size) || size < 1 || size > 100) throw Error("Choose 1–100 records");
  let previous = "", offset = 0, fields: string | undefined;
  const chunk: Record<string,string>[] = [];
  function* flush() {
    const plan = planBatches(chunk,key,size,writesPerRow);
    if (plan.rejected.length) throw Error("Invalid record at row "+(offset+plan.rejected[0]));
    for (const group of plan.groups)
      yield {records: group.records, positions: group.positions.map(n=>n+offset)};
    offset += chunk.length;
    chunk.length = 0;
  }
  for await (const row of rows) {
    const names = JSON.stringify(Object.keys(row).sort());
    fields ??= names;
    if (fields !== names || typeof row[key] !== "string" || row[key] <= previous)
      throw Error("Changed fields or unordered ID at row "+(offset+chunk.length+1));
    previous = row[key];
    chunk.push({...row});
    if (chunk.length === size) yield* flush();
  }
  if (chunk.length) yield* flush();
}
