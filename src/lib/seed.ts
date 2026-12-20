import { suppliers } from "../data/business.ts";
import type { Supplier } from "../data/business.ts";
import { addDays, diffDays, rng } from "./format.ts";
import { roundTax, sumItems } from "./money.ts";
import type { Entry, Item } from "./types.ts";

const HISTORY_DAYS = 84;

function roundPrice(value: number): number {
  if (value >= 10_000) return Math.round(value / 500) * 500;
  if (value >= 1_000) return Math.round(value / 50) * 50;
  return Math.round(value / 10) * 10;
}

/** Price of a catalog item `age` days before today (prices drift towards today's). */
export function priceAt(price: number, drift: number, age: number, noise = 0): number {
  const factor = 1 - drift * Math.min(1, age / 60);
  return roundPrice(price * factor * (1 + noise));
}

function purchase(supplier: Supplier, date: string, today: string, seq: number, rand: () => number): Entry {
  const age = diffDays(date, today);
  const count = supplier.lines[0] + Math.floor(rand() * (supplier.lines[1] - supplier.lines[0] + 1));
  // Draw every roll up front so the history does not shift when one branch changes.
  const order = supplier.catalog.map((item, index) => ({ item, key: index < 2 ? rand() * 0.5 : rand() })).sort((a, b) => a.key - b.key);
  const items: Item[] = order.slice(0, Math.min(count, order.length)).map(({ item }) => {
    const step = item.step ?? 1;
    const span = Math.round((item.qty[1] - item.qty[0]) / step);
    const qty = item.qty[0] + Math.floor(rand() * (span + 1)) * step;
    const price = priceAt(item.price, item.drift, age, (rand() - 0.5) * 0.03);
    return { name: item.name, qty, unit: item.unit, price, total: qty * price };
  });
  const subtotal = sumItems(items);
  const discount = supplier.discountRate ? Math.round(subtotal * supplier.discountRate) : 0;
  const tax = supplier.taxRate ? roundTax((subtotal - discount) * supplier.taxRate) : 0;
  const total = subtotal - discount + tax;
  const onTerms = supplier.method === "tempo";
  const paidAmount = !onTerms ? total : supplier.downPayment ? Math.round((total * supplier.downPayment) / 50_000) * 50_000 : 0;
  const dueDate = onTerms ? addDays(date, supplier.termsDays ?? 0) : null;
  const early = rand();
  const lateRoll = rand();
  let paidOn: string | null = null;
  if (dueDate) {
    const daysLeft = diffDays(today, dueDate);
    const overdueOnPurpose = daysLeft < 0 && daysLeft >= -3 && (supplier.id === "bu-darmi" || supplier.id === "ayam-segar") && lateRoll < 0.75;
    if (daysLeft < 0 && !overdueOnPurpose) paidOn = addDays(dueDate, -Math.floor(early * 3));
    else if (daysLeft >= 0 && early < 0.12) paidOn = addDays(today, -1);
  }
  const [y, m] = date.split("-") as [string, string];
  const number = supplier.numberPrefix
    ? `${supplier.numberPrefix}/${y.slice(2)}${m}/${String(seq).padStart(4, "0")}`.replace(/^(AS|BL)\//, "$1-")
    : String(seq).padStart(4, "0");
  return {
    id: `seed-${supplier.id}-${date}`,
    source: "seed",
    savedAt: Date.parse(`${date}T10:00:00+07:00`),
    paidOn,
    docType: supplier.docType,
    supplier: supplier.name,
    supplierPhone: supplier.phone,
    number,
    date,
    items,
    subtotal,
    discount,
    tax,
    fees: 0,
    total,
    paidAmount,
    method: supplier.method,
    termsDays: supplier.termsDays,
    dueDate,
    bank: onTerms ? supplier.bank : null,
    category: supplier.category,
    confidence: {},
    note: "",
  };
}

/**
 * The business's last ~12 weeks of receipts, generated the same way for the same day.
 * Purchases stop the day before `today`, so every sample receipt is new.
 */
export function seedEntries(today: string): Entry[] {
  const entries: Entry[] = [];
  for (const supplier of suppliers) {
    // Anchored to a fixed epoch so a supplier's purchase days do not move from day to day.
    const rand = rng(`${supplier.id}:${today}`);
    let date = addDays(today, -HISTORY_DAYS + Math.floor(rand() * supplier.every[0]));
    let seq = 100 + Math.floor(rand() * 400);
    while (diffDays(date, today) >= 2 || (diffDays(date, today) >= 1 && supplier.every[0] <= 3)) {
      entries.push(purchase(supplier, date, today, seq, rand));
      seq += 1 + Math.floor(rand() * 6);
      date = addDays(date, supplier.every[0] + Math.floor(rand() * (supplier.every[1] - supplier.every[0] + 1)));
    }
  }
  return entries.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.supplier.localeCompare(b.supplier)));
}
