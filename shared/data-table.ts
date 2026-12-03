import { z } from "zod";

export const tableColumns = z.array(z.object({
  key: z.string().min(1),
  label: z.string(),
  align: z.enum(["left", "center", "right"]).optional(),
})).min(1);

export const tableRows = z.array(z.record(z.string(), z.unknown()));
type Row = z.infer<typeof tableRows>[number];
type Column = z.infer<typeof tableColumns>[number];
export type TableSort = { key: string; descending: boolean };

export function tableCell(row: Row, key: string): string | number | boolean | undefined {
  if (!Object.prototype.hasOwnProperty.call(row, key)) return undefined;
  const value = row[key];
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  return undefined;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function visibleTableRows(rows: Row[], columns: Column[], query: string, sort: TableSort | null): Row[] {
  const term = query.trim().toLocaleLowerCase();
  const visible = term
    ? rows.filter((row) => columns.some(({ key }) => String(tableCell(row, key) ?? "").toLocaleLowerCase().includes(term)))
    : rows;
  if (!sort || !columns.some(({ key }) => key === sort.key)) return visible;
  return [...visible].sort((a, b) => {
    const left = tableCell(a, sort.key);
    const right = tableCell(b, sort.key);
    if (left === undefined) return right === undefined ? 0 : 1;
    if (right === undefined) return -1;
    const order = typeof left === "number" && typeof right === "number"
      ? left - right
      : collator.compare(String(left), String(right));
    return sort.descending ? -order : order;
  });
}
