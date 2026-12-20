import { diffDays } from "./format.ts";
import { owed, roundTax, sumItems } from "./money.ts";
import type { Entry, Extract } from "./types.ts";

/* ---------- arithmetic ---------- */

export type LineIssue = { index: number; expected: number; written: number };

export type MathCheck = {
  ok: boolean;
  lines: LineIssue[];
  itemsSum: number;
  /** What the total should be from the lines, discount, tax and fees. */
  expectedTotal: number;
  /** written total - expected total (positive = overcharged). */
  diff: number;
};

const TOLERANCE = 2; // rupiah, for rounding on printed receipts

/** Re-does the receipt's arithmetic: every line, then the grand total. */
export function checkMath(data: Extract): MathCheck {
  const lines: LineIssue[] = [];
  data.items.forEach((item, index) => {
    const expected = Math.round(item.qty * item.price);
    if (item.price > 0 && Math.abs(expected - item.total) > TOLERANCE) lines.push({ index, expected, written: item.total });
  });
  const itemsSum = data.items.reduce((sum, item) => sum + Math.round(item.qty * item.price || item.total), 0);
  const expectedTotal = itemsSum - data.discount + data.tax + data.fees;
  const diff = data.items.length ? data.total - expectedTotal : 0;
  return { ok: lines.length === 0 && Math.abs(diff) <= TOLERANCE, lines, itemsSum, expectedTotal, diff };
}

/** Tax rate the receipt seems to use, e.g. 0.11, or null. */
export function taxRate(data: Extract): number | null {
  const base = sumItems(data.items) - data.discount;
  if (!data.tax || base <= 0) return null;
  const rate = data.tax / base;
  for (const known of [0.11, 0.12, 0.1]) if (Math.abs(roundTax(base * known) - data.tax) <= TOLERANCE) return known;
  return Math.round(rate * 1000) / 1000;
}

/* ---------- duplicates ---------- */

export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/\bcabe\b/g, "cabai")
    .replace(/\b(cv|pt|ud|tb|toko|ibu|bu|pak|bpk)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokens(value: string): Set<string> {
  return new Set(normalizeName(value).split(" ").filter((token) => token.length > 1));
}

/** Overlap of words, 0..1. */
export function similarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const token of ta) if (tb.has(token)) shared++;
  return shared / Math.min(ta.size, tb.size);
}

export function sameSupplier(a: string, b: string): boolean {
  return similarity(a, b) >= 0.6;
}

const compactNumber = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/** A saved receipt that looks like the same paper scanned again. */
export function findDuplicate(data: Extract, entries: Entry[]): Entry | undefined {
  return entries.find((entry) => {
    if (!sameSupplier(entry.supplier, data.supplier)) return false;
    const number = compactNumber(data.number);
    if (number.length >= 3 && compactNumber(entry.number) === number) return true;
    return entry.date === data.date && Math.abs(entry.total - data.total) <= TOLERANCE;
  });
}

/* ---------- prices ---------- */

export type PriceChange = {
  name: string;
  unit: string;
  price: number;
  /** Average price paid in the 30 days before this receipt. */
  average: number;
  last: number;
  lastDate: string;
  pct: number;
};

function sameItem(a: string, b: string): boolean {
  return similarity(a, b) >= 0.75;
}

/** Compares each line with what the business paid for the same item in the previous 30 days. */
export function priceChanges(data: Extract, entries: Entry[], minPct = 0.05): PriceChange[] {
  const changes: PriceChange[] = [];
  for (const item of data.items) {
    if (!item.price) continue;
    const history: { price: number; date: string }[] = [];
    for (const entry of entries) {
      const age = diffDays(entry.date, data.date);
      if (age < 0 || age > 30 || (entry.number && entry.number === data.number)) continue;
      for (const line of entry.items) if (line.price && sameItem(line.name, item.name)) history.push({ price: line.price, date: entry.date });
    }
    if (history.length === 0) continue;
    history.sort((a, b) => (a.date < b.date ? 1 : -1));
    const average = history.reduce((sum, h) => sum + h.price, 0) / history.length;
    const pct = (item.price - average) / average;
    if (Math.abs(pct) >= minPct) changes.push({ name: item.name, unit: item.unit, price: item.price, average: Math.round(average), last: history[0]!.price, lastDate: history[0]!.date, pct });
  }
  return changes.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}

/* ---------- due dates ---------- */

export type DueStatus = "paid" | "overdue" | "today" | "soon" | "later";

export function dueStatus(entry: Pick<Entry, "total" | "paidAmount" | "dueDate" | "paidOn">, today: string): { status: DueStatus; days: number } {
  if (entry.paidOn || owed(entry) === 0 || !entry.dueDate) return { status: "paid", days: 0 };
  const days = diffDays(today, entry.dueDate);
  if (days < 0) return { status: "overdue", days };
  if (days === 0) return { status: "today", days };
  if (days <= 7) return { status: "soon", days };
  return { status: "later", days };
}

export function outstanding(entry: Entry): number {
  return entry.paidOn ? 0 : owed(entry);
}
