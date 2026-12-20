import type { Item } from "./types.ts";

export function sumItems(items: Item[]): number {
  return items.reduce((sum, item) => sum + item.total, 0);
}

/** Indonesian invoices round tax to whole rupiah, half up. */
export function roundTax(value: number): number {
  return Math.floor(value + 0.5);
}

/** What is still owed on a receipt. */
export function owed(entry: { total: number; paidAmount: number }): number {
  return Math.max(0, entry.total - entry.paidAmount);
}
