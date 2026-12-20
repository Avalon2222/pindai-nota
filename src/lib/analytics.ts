import { CATEGORIES } from "./types.ts";
import type { Category, Entry } from "./types.ts";
import { similarity } from "./checks.ts";
import { addDays, diffDays, weekday } from "./format.ts";
import { outstanding, dueStatus } from "./checks.ts";

export function monthKey(iso: string) {
  return iso.slice(0, 7);
}

export type Kpis = {
  spentMonth: number;
  spentPrevSameDays: number;
  open: number;
  openCount: number;
  openSuppliers: number;
  dueWeek: number;
  dueWeekCount: number;
  overdue: number;
  overdueCount: number;
  receiptsMonth: number;
  scannedMonth: number;
};

export function kpis(entries: Entry[], today: string): Kpis {
  const month = monthKey(today);
  const day = Number(today.slice(8, 10));
  const prevMonthDate = addDays(`${month}-01`, -1);
  const prevMonth = monthKey(prevMonthDate);
  let spentMonth = 0;
  let spentPrevSameDays = 0;
  let open = 0;
  let openCount = 0;
  const suppliers = new Set<string>();
  let dueWeek = 0;
  let dueWeekCount = 0;
  let overdue = 0;
  let overdueCount = 0;
  let receiptsMonth = 0;
  let scannedMonth = 0;
  for (const entry of entries) {
    if (monthKey(entry.date) === month) {
      spentMonth += entry.total;
      receiptsMonth++;
      if (entry.source !== "seed") scannedMonth++;
    } else if (monthKey(entry.date) === prevMonth && Number(entry.date.slice(8, 10)) <= day) spentPrevSameDays += entry.total;
    const left = outstanding(entry);
    if (left > 0 && entry.dueDate) {
      open += left;
      openCount++;
      suppliers.add(entry.supplier);
      const status = dueStatus(entry, today);
      if (status.status === "overdue") {
        overdue += left;
        overdueCount++;
      } else if (status.days <= 7) {
        dueWeek += left;
        dueWeekCount++;
      }
    }
  }
  return { spentMonth, spentPrevSameDays, open, openCount, openSuppliers: suppliers.size, dueWeek, dueWeekCount, overdue, overdueCount, receiptsMonth, scannedMonth };
}

export type WeekBar = { start: string; total: number; byCategory: Record<Category, number> };

/** Spending per week (Monday to Sunday), oldest first, the current week last. */
export function weekly(entries: Entry[], today: string, weeks = 8): WeekBar[] {
  const thisMonday = addDays(today, -((weekday(today) + 6) % 7));
  const bars: WeekBar[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(thisMonday, -7 * i);
    bars.push({ start, total: 0, byCategory: Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number> });
  }
  for (const entry of entries) {
    const offset = diffDays(bars[0]!.start, entry.date);
    const index = Math.floor(offset / 7);
    if (index < 0 || index >= bars.length) continue;
    bars[index]!.total += entry.total;
    bars[index]!.byCategory[entry.category] += entry.total;
  }
  return bars;
}

export function bySupplier(entries: Entry[], today: string, days = 30): { supplier: string; total: number; count: number; open: number }[] {
  const map = new Map<string, { supplier: string; total: number; count: number; open: number }>();
  for (const entry of entries) {
    const age = diffDays(entry.date, today);
    if (age < 0 || age >= days) continue;
    const key = [...map.keys()].find((name) => similarity(name, entry.supplier) >= 0.8) ?? entry.supplier;
    const row = map.get(key) ?? { supplier: key, total: 0, count: 0, open: 0 };
    row.total += entry.total;
    row.count++;
    row.open += outstanding(entry);
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

export type Mover = { name: string; unit: string; now: number; before: number; pct: number; supplier: string };

/** Items whose latest price differs most from what they cost 4-8 weeks ago. */
export function priceMovers(entries: Entry[], today: string, limit = 6): Mover[] {
  const lines: { name: string; unit: string; price: number; date: string; supplier: string }[] = [];
  for (const entry of entries) for (const item of entry.items) if (item.price > 0) lines.push({ name: item.name, unit: item.unit, price: item.price, date: entry.date, supplier: entry.supplier });
  lines.sort((a, b) => (a.date < b.date ? 1 : -1));
  const seen: string[] = [];
  const movers: Mover[] = [];
  for (const latest of lines) {
    if (diffDays(latest.date, today) > 14) continue;
    if (seen.some((name) => similarity(name, latest.name) >= 0.75)) continue;
    seen.push(latest.name);
    const old = lines.filter((line) => similarity(line.name, latest.name) >= 0.75 && diffDays(line.date, today) >= 28 && diffDays(line.date, today) <= 56);
    if (!old.length) continue;
    const before = Math.round(old.reduce((sum, line) => sum + line.price, 0) / old.length);
    const pct = (latest.price - before) / before;
    movers.push({ name: latest.name, unit: latest.unit, now: latest.price, before, pct, supplier: latest.supplier });
  }
  return movers.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, limit);
}
