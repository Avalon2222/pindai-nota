import { addDays, diffDays, weekday } from "../lib/format.ts";
import { roundTax, sumItems } from "../lib/money.ts";
import type { Extract, FieldKey, Item } from "../lib/types.ts";
import { supplierById } from "./business.ts";

/** How the receipt looks on paper. */
export type SampleStyle = "faktur" | "nota" | "struk";

export type Sample = {
  id: string;
  style: SampleStyle;
  supplierId: string;
  /** Receipt date = today minus this many days. */
  daysAgo: number;
  items: [name: string, qty: number, unit: string, price: number][];
  /** A total written on paper that differs from the real sum (supplier's mistake). */
  writtenTotal?: number;
  /** Paid up front on the receipt (DP or cash). */
  paid?: "all" | number;
  /** "friday" = the handwritten "bayar Jumat" note. */
  due?: "terms" | "friday";
  cash?: number;
  time?: string;
  confidence: Partial<Record<FieldKey, number>>;
  /** Headline for the picker, id + en. */
  label: { id: string; en: string };
  hint: { id: string; en: string };
  accent: string;
  paper: string;
};

export const samples: Sample[] = [
  {
    id: "nota-darmi",
    style: "nota",
    supplierId: "bu-darmi",
    daysAgo: 0,
    items: [
      ["Cabai merah keriting", 4, "kg", 52_000],
      ["Cabai rawit", 2, "kg", 68_000],
      ["Bawang merah", 5, "kg", 38_000],
      ["Bawang putih", 3, "kg", 34_000],
      ["Tomat", 4, "kg", 12_000],
      ["Kol", 6, "kg", 8_000],
      ["Daun bawang", 6, "ikat", 5_000],
    ],
    writtenTotal: 792_000,
    due: "friday",
    confidence: { supplier: 0.93, number: 0.8, date: 0.88, items: 0.84, total: 0.9, due: 0.72 },
    label: { id: "Nota tulisan tangan", en: "Handwritten note" },
    hint: { id: "Ada salah hitung, coba temukan", en: "There's a math slip, see if it's caught" },
    accent: "#c2410c",
    paper: "#fff8e6",
  },
  {
    id: "faktur-sumber",
    style: "faktur",
    supplierId: "sumber-pangan",
    daysAgo: 1,
    items: [
      ["Beras Mentik Wangi 25 kg", 8, "sak", 345_000],
      ["Minyak Goreng 18 L", 3, "jrg", 298_000],
      ["Gula Pasir 50 kg", 1, "krg", 870_000],
      ["Tepung Terigu 25 kg", 2, "sak", 215_000],
    ],
    due: "terms",
    confidence: { supplier: 0.99, number: 0.98, date: 0.98, items: 0.97, total: 0.99, due: 0.97 },
    label: { id: "Faktur + PPN, tempo 30 hari", en: "Tax invoice, 30-day terms" },
    hint: { id: "Jatuh tempo & rekening terbaca", en: "Due date and bank account picked up" },
    accent: "#1d4ed8",
    paper: "#ffffff",
  },
  {
    id: "struk-gede",
    style: "struk",
    supplierId: "grosir-gede",
    daysAgo: 2,
    items: [
      ["Telur ayam", 10, "kg", 29_500],
      ["Kecap manis 600 ml", 6, "btl", 24_500],
      ["Santan kara 200 ml", 24, "pcs", 7_800],
      ["Garam halus 500 g", 5, "pcs", 4_500],
      ["Tahu putih", 4, "papan", 18_000],
    ],
    paid: "all",
    cash: 750_000,
    time: "07:42",
    confidence: { supplier: 0.95, number: 0.9, date: 0.96, items: 0.92, total: 0.98, due: 0.99 },
    label: { id: "Struk kasir (lunas)", en: "Till receipt (paid)" },
    hint: { id: "Harga telur naik, kelihatan?", en: "Egg prices went up, spot it?" },
    accent: "#111827",
    paper: "#fbfbf7",
  },
  {
    id: "nota-ayam",
    style: "nota",
    supplierId: "ayam-segar",
    daysAgo: 1,
    items: [
      ["Ayam potong", 24, "kg", 36_500],
      ["Fillet dada ayam", 8, "kg", 58_000],
      ["Ceker ayam", 3, "kg", 22_000],
    ],
    paid: 400_000,
    due: "terms",
    confidence: { supplier: 0.96, number: 0.86, date: 0.9, items: 0.9, total: 0.94, due: 0.86 },
    label: { id: "Nota dengan DP", en: "Note with a deposit" },
    hint: { id: "DP dipotong, sisa jadi hutang", en: "Deposit deducted, the rest becomes a bill" },
    accent: "#0f766e",
    paper: "#f3f8ff",
  },
  {
    id: "faktur-kemasan",
    style: "faktur",
    supplierId: "kemasan-hijau",
    daysAgo: 3,
    items: [
      ["Paper box nasi M", 500, "pcs", 1_350],
      ["Paper bowl 650 ml", 400, "pcs", 1_100],
      ["Sendok kayu", 1000, "pcs", 250],
      ["Kantong kertas", 300, "pcs", 900],
    ],
    due: "terms",
    confidence: { supplier: 0.99, number: 0.97, date: 0.98, items: 0.96, total: 0.98, due: 0.96 },
    label: { id: "Faktur diskon + PPN", en: "Invoice with discount + VAT" },
    hint: { id: "Diskon & pajak dihitung ulang", en: "Discount and tax re-checked" },
    accent: "#15803d",
    paper: "#ffffff",
  },
];

export function sampleById(id: string): Sample | undefined {
  return samples.find((sample) => sample.id === id);
}

export function sampleDate(sample: Sample, today: string): string {
  return addDays(today, -sample.daysAgo);
}

/** Running number printed on the receipt; stable for a given date. */
export function sampleNumber(sample: Sample, date: string): string {
  const [y, m, d] = date.split("-") as [string, string, string];
  const seq = (Number(d) * 37 + Number(m) * 11) % 900;
  switch (sample.id) {
    case "faktur-sumber":
      return `SPM/FJ/${y.slice(2)}${m}/${String(100 + seq).padStart(4, "0")}`;
    case "faktur-kemasan":
      return `KHN/INV/${y}/${m}/${String(200 + seq).padStart(4, "0")}`;
    case "struk-gede":
      return `T03-${y.slice(2)}${m}${d}-${String(40 + (seq % 60)).padStart(4, "0")}`;
    case "nota-ayam":
      return `AS-${y.slice(2)}${m}-${String(300 + (seq % 200)).padStart(4, "0")}`;
    default:
      return String(400 + (seq % 500)).padStart(4, "0");
  }
}

/** The next Friday after `date` (a week later when `date` is a Friday). */
export function nextFriday(date: string): string {
  const day = weekday(date);
  const ahead = (5 - day + 7) % 7 || 7;
  return addDays(date, ahead);
}

/** Money lines as printed on the receipt. */
export function sampleMoney(sample: Sample) {
  const supplier = supplierById(sample.supplierId)!;
  const items: Item[] = sample.items.map(([name, qty, unit, price]) => ({ name, qty, unit, price, total: qty * price }));
  const subtotal = sumItems(items);
  const discount = supplier.discountRate ? Math.round(subtotal * supplier.discountRate) : 0;
  const tax = supplier.taxRate ? roundTax((subtotal - discount) * supplier.taxRate) : 0;
  const total = sample.writtenTotal ?? subtotal - discount + tax;
  const paidAmount = sample.paid === "all" ? total : (sample.paid ?? 0);
  return { supplier, items, subtotal, discount, tax, total, paidAmount };
}

/** What a perfect reader would extract from the sample: the ground truth. */
export function sampleExtract(sample: Sample, today: string): Extract {
  const { supplier, items, subtotal, discount, tax, total, paidAmount } = sampleMoney(sample);
  const date = sampleDate(sample, today);
  const owed = total - paidAmount > 0;
  const dueDate = !owed ? null : sample.due === "friday" ? nextFriday(date) : addDays(date, supplier.termsDays ?? 0);
  return {
    docType: sample.style,
    supplier: supplier.name,
    supplierPhone: supplier.phone,
    number: sampleNumber(sample, date),
    date,
    items,
    subtotal,
    discount,
    tax,
    fees: 0,
    total,
    paidAmount,
    method: !owed ? "tunai" : "tempo",
    termsDays: dueDate ? diffDays(date, dueDate) : null,
    dueDate,
    bank: owed && sample.style === "faktur" ? supplier.bank : null,
    category: supplier.category,
    confidence: sample.confidence,
    note: sample.due === "friday" ? "Bayar Jumat" : paidAmount > 0 && owed ? "DP" : "",
  };
}
