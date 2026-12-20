import { addDays, diffDays, isIsoDate } from "./format.ts";
import { sumItems } from "./money.ts";
import { CATEGORIES } from "./types.ts";
import type { Category, DocType, Extract, FieldKey, Item, Method } from "./types.ts";

/**
 * Reads a rupiah amount the way it is written on Indonesian receipts:
 * "Rp 1.250.000", "1,250,000", "1.250.000,00", "45rb", "1,2jt", 125000.
 */
export function parseAmount(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? Math.round(value) : 0;
  if (typeof value !== "string") return 0;
  let text = value.toLowerCase().replace(/rp\.?|idr|\s|=|:/g, "").replace(/[.,]-+$/, "");
  const negative = /^-|^\(.*\)$/.test(text);
  text = text.replace(/[()\-]/g, "");
  const suffix = text.match(/(rb|ribu|k|jt|juta)$/);
  if (suffix) text = text.slice(0, -suffix[1]!.length);
  let number: number;
  const grouped = text.match(/^(\d{1,3}(?:([.,])\d{3})+)(?:[.,](\d{1,2}))?$/);
  if (grouped && (!grouped[3] || !text.endsWith(`${grouped[2]}${grouped[3]}`))) number = Number(grouped[1]!.replace(/[.,]/g, "")) + (grouped[3] ? Number(`0.${grouped[3]}`) : 0);
  else if (/^\d+([.,]\d{1,2})?$/.test(text)) number = Number(text.replace(",", "."));
  else if (/^\d+([.,]\d{3})+$/.test(text)) number = Number(text.replace(/[.,]/g, ""));
  else return 0;
  if (suffix) number *= /jt|juta/.test(suffix[1]!) ? 1e6 : 1e3;
  return Math.round(negative ? -number : number);
}

export function parseQty(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string") return 0;
  const text = value.replace(/[^\d.,]/g, "");
  if (/^\d{1,3}(\.\d{3})+$/.test(text)) return Number(text.replace(/\./g, ""));
  const number = Number(text.replace(",", "."));
  return Number.isFinite(number) ? number : 0;
}

const MONTHS: Record<string, number> = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, peb: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4,
  mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, agu: 8, agt: 8, ags: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, nopember: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

function isoFrom(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isIsoDate(iso) && new Date(`${iso}T00:00:00Z`).getUTCDate() === d ? iso : null;
}

/** "2026-12-19", "19/12/2026", "19-12-26", "19 Des 2026", "19 Desember 26". */
export function parseDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().toLowerCase();
  let match = text.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (match) return isoFrom(+match[1]!, +match[2]!, +match[3]!);
  match = text.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (match) return isoFrom(+match[3]!, +match[2]!, +match[1]!);
  match = text.match(/(\d{1,2})\s*[-.]?\s*([a-z]{3,9})\.?\s*[-.]?\s*(\d{2,4})/);
  if (match && MONTHS[match[2]!]) return isoFrom(+match[3]!, MONTHS[match[2]!]!, +match[1]!);
  return null;
}

const str = (value: unknown, max = 120) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : typeof value === "number" ? String(value) : "");

const DOC_TYPES: DocType[] = ["faktur", "nota", "struk", "kwitansi", "lainnya"];
const METHODS: Method[] = ["tunai", "transfer", "qris", "tempo", "lainnya"];

function pick<T extends string>(value: unknown, options: T[], fallback: T, aliases: Record<string, T> = {}): T {
  const text = str(value).toLowerCase();
  if ((options as string[]).includes(text)) return text as T;
  for (const [alias, target] of Object.entries(aliases)) if (text.includes(alias)) return target;
  return fallback;
}

/** Category from words in the supplier name and items, when the model gives none. */
export function guessCategory(supplier: string, items: Item[]): Category {
  const text = `${supplier} ${items.map((item) => item.name).join(" ")}`.toLowerCase();
  if (/kemasan|box|bowl|kantong|plastik|cup|sendok|sedotan|packaging|thinwall|mika/.test(text)) return "kemasan";
  if (/lpg|gas|listrik|pln|air|pdam|galon|token|internet|wifi/.test(text)) return "utilitas";
  if (/laundry|cuci|servis|service|parkir|bensin|ongkir|kirim|atk|sewa/.test(text)) return "operasional";
  if (/beras|minyak|gula|tepung|cabai|cabe|bawang|ayam|daging|telur|sayur|tahu|tempe|santan|kecap|garam|ikan|bumbu|susu|kopi|teh/.test(text)) return "bahan";
  return "lainnya";
}

function items(raw: unknown): Item[] {
  if (!Array.isArray(raw)) return [];
  const out: Item[] = [];
  for (const entry of raw.slice(0, 60)) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const name = str(row.name ?? row.nama ?? row.description, 80);
    let qty = parseQty(row.qty ?? row.quantity ?? row.jumlah_barang);
    let price = parseAmount(row.price ?? row.unit_price ?? row.harga);
    let total = parseAmount(row.total ?? row.amount ?? row.jumlah);
    if (!name || (!total && !price)) continue;
    if (!qty) qty = price && total ? Math.round((total / price) * 100) / 100 : 1;
    if (!total) total = Math.round(qty * price);
    if (!price) price = qty ? Math.round(total / qty) : total;
    out.push({ name, qty, unit: str(row.unit ?? row.satuan, 12).toLowerCase(), price, total });
  }
  return out;
}

/**
 * Turns whatever the model (or the OCR parser) returned into a clean Extract.
 * Missing numbers are filled from the others, the due date from the terms.
 */
export function normalizeExtract(raw: unknown, today: string): Extract | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const lines = items(r.items);
  const supplierRaw = r.supplier && typeof r.supplier === "object" ? (r.supplier as Record<string, unknown>) : { name: r.supplier };
  const supplier = str(supplierRaw.name, 80);
  let total = parseAmount(r.total ?? r.grand_total);
  const subtotal = parseAmount(r.subtotal) || sumItems(lines);
  const discount = Math.abs(parseAmount(r.discount));
  const tax = parseAmount(r.tax);
  const fees = parseAmount(r.fees ?? r.other_fees);
  if (!total) total = subtotal - discount + tax + fees;
  if (!supplier && !total && lines.length === 0) return null;

  const date = parseDate(str(r.date)) ?? today;
  const payment = r.payment && typeof r.payment === "object" ? (r.payment as Record<string, unknown>) : r;
  let method = pick(payment.method, METHODS, "lainnya", { cash: "tunai", kontan: "tunai", transfer: "transfer", tf: "transfer", qris: "qris", credit: "tempo", kredit: "tempo", term: "tempo", hutang: "tempo", utang: "tempo" });
  const status = str(payment.status).toLowerCase();
  let paidAmount = parseAmount(payment.paid_amount ?? payment.paidAmount);
  const termsRaw = payment.terms_days ?? payment.termsDays;
  let termsDays = typeof termsRaw === "number" && termsRaw > 0 && termsRaw < 366 ? Math.round(termsRaw) : parseQty(termsRaw) > 0 ? Math.round(parseQty(termsRaw)) : null;
  let dueDate = parseDate(str(payment.due_date ?? payment.dueDate));
  if (dueDate && diffDays(date, dueDate) < 0) dueDate = null;
  if (!dueDate && termsDays) dueDate = addDays(date, termsDays);
  if (dueDate && !termsDays) termsDays = diffDays(date, dueDate);

  if (/^(paid|lunas)$/.test(status) && !dueDate) paidAmount = total;
  if (!paidAmount && !dueDate && (method === "tunai" || method === "qris" || method === "transfer") && status !== "unpaid") paidAmount = total;
  paidAmount = Math.min(Math.max(0, paidAmount), total);
  if (paidAmount < total && !dueDate) {
    // Owed but no date given: assume the common 7-day terms and ask the user to check.
    dueDate = addDays(date, 7);
    termsDays = 7;
  }
  if (paidAmount >= total) dueDate = null;
  if (dueDate && method !== "transfer") method = "tempo";

  const bankRaw = r.bank && typeof r.bank === "object" ? (r.bank as Record<string, unknown>) : null;
  const bank = bankRaw && str(bankRaw.account) ? { name: str(bankRaw.name, 30), account: str(bankRaw.account, 40), holder: str(bankRaw.holder ?? bankRaw.account_name, 80) } : null;

  const confidence: Partial<Record<FieldKey, number>> = {};
  if (r.confidence && typeof r.confidence === "object") {
    for (const [key, value] of Object.entries(r.confidence as Record<string, unknown>)) {
      if (["supplier", "number", "date", "items", "total", "due"].includes(key) && typeof value === "number") confidence[key as FieldKey] = Math.max(0, Math.min(1, value > 1 ? value / 100 : value));
    }
  }
  if (!parseDate(str(r.date))) confidence.date = Math.min(confidence.date ?? 1, 0.4);

  const categoryRaw = str(r.category).toLowerCase();
  const category = (CATEGORIES as string[]).includes(categoryRaw) ? (categoryRaw as Category) : guessCategory(supplier, lines);

  return {
    docType: pick(r.doc_type ?? r.docType, DOC_TYPES, "nota", { invoice: "faktur", receipt: "struk", kuitansi: "kwitansi" }),
    supplier: supplier || "?",
    supplierPhone: str(supplierRaw.phone, 30),
    number: str(r.number ?? r.invoice_number, 40),
    date,
    items: lines,
    subtotal,
    discount,
    tax,
    fees,
    total,
    paidAmount,
    method,
    termsDays,
    dueDate,
    bank,
    category,
    confidence,
    note: str(r.note ?? r.notes, 160),
  };
}
