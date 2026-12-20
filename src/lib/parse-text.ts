import { parseAmount, parseDate, parseQty } from "./normalize.ts";

/**
 * Quick mode for your own photos: turns OCR text into the same raw shape the AI
 * returns, using the patterns Indonesian receipts usually follow. It is a best
 * effort (handwriting rarely survives OCR), so every field gets a low confidence.
 */

const AMOUNT = /\d{1,3}(?:[.,]\d{3})+(?:,\d{2})?|\d+/g;

function amounts(line: string): number[] {
  return (line.match(AMOUNT) || []).map(parseAmount);
}

const LABELS: [key: string, pattern: RegExp][] = [
  ["change", /\b(kembali|kembalian|change)\b/i],
  ["subtotal", /\b(sub\s*total|subtotal|jumlah\s*harga|dpp)\b/i],
  ["discount", /\b(diskon|discount|potongan|disc)\b/i],
  ["tax", /\b(ppn|pajak|tax|vat)\b/i],
  ["paid", /\b(dp|uang\s*muka|tunai|cash|dibayar|bayar)\b/i],
  ["remaining", /\b(sisa|kurang)\b/i],
  ["total", /\b(grand\s*total|total|jumlah|jml|netto|tagihan)\b/i],
];

const SKIP = /\bno\.\s*\d|\b(bca|bri|bni|mandiri|bsi|btn|cimb|tel|telp|hp|wa|npwp|alamat|jl\.?|jalan|kepada|yth|tuan|toko\s*:|kasir|terima\s*kasih|hormat|tanda\s*terima|rek|rekening|a\.?n\.?|terbilang|halaman)\b/i;
const HEADER = /^(faktur|nota|invoice|struk|kwitansi|kuitansi|receipt|faktur penjualan|nota kontan)\b/i;
const UNITS = /\b(kg|gr|g|ons|pcs|pc|btl|botol|sak|krg|karung|jrg|jerigen|ikat|ika|papan|pack|pak|bks|dus|box|lsn|tbg|tabung|ltr|liter|l|ekor|buah|bh)\b\.?/i;

export type ParsedText = Record<string, unknown> & { lineCount: number };

export function parseReceiptText(text: string): ParsedText {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/[|_~*]+/g, " ").replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 1);

  const supplierLine =
    lines.slice(0, 6).find((line) => /\b(cv|pt|ud|toko|grosir|agen|warung|tb)\b/i.test(line) && !HEADER.test(line)) ||
    lines.slice(0, 4).find((line) => /[a-z]{3,}/i.test(line) && !HEADER.test(line) && amounts(line).length === 0) ||
    "";

  const joined = lines.join("\n");
  // Receipt number: of all "No./Faktur/Nota ..." values, the longest (street numbers are short).
  const number = [...joined.matchAll(/\b(?:no\.?|nomor|invoice|faktur|nota|struk)[ \t]*(?:faktur|nota|invoice)?[ \t]*[:.#]?[ \t]*([A-Z0-9][A-Z0-9/\-.]*\d[A-Z0-9/\-.]*)/gi)].map((m) => m[1]!).sort((a, b) => b.length - a.length)[0] ?? "";

  let date: string | null = null;
  let dueDate: string | null = null;
  let termsDays: number | null = null;
  for (const line of lines) {
    if (/jatuh\s*tempo|due/i.test(line)) dueDate = dueDate ?? parseDate(line);
    else if (/\b(tgl|tanggal|date)\b/i.test(line)) date = date ?? parseDate(line);
    const terms = line.match(/tempo\s*:?\s*(\d{1,3})\s*hari|(\d{1,3})\s*hari/i);
    if (terms) termsDays = Number(terms[1] ?? terms[2]);
  }
  date = date ?? lines.map(parseDate).find(Boolean) ?? null;
  // "Bayar Jumat" = due on the next Friday after the receipt date.
  const payDay = joined.match(/bayar\s+(?:hari\s+)?(minggu|senin|selasa|rabu|kamis|jumat|jum'at|sabtu)/i)?.[1]?.toLowerCase().replace("'", "");
  if (payDay && date && !dueDate) {
    const target = ["minggu", "senin", "selasa", "rabu", "kamis", "jumat", "sabtu"].indexOf(payDay);
    const from = new Date(`${date}T00:00:00Z`);
    const ahead = (target - from.getUTCDay() + 7) % 7 || 7;
    dueDate = new Date(from.getTime() + ahead * 86_400_000).toISOString().slice(0, 10);
  }

  const found: Record<string, number> = {};
  const items: { name: string; qty: number; unit: string; price: number; total: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const label = LABELS.find(([, pattern]) => pattern.test(line));
    const nums = amounts(line).filter((n) => n > 0);
    if (label) {
      const value = nums[nums.length - 1];
      if (value && value >= 100 && !(label[0] in found && label[0] !== "total")) found[label[0]] = label[0] === "total" ? Math.max(found.total ?? 0, value) : value;
      continue;
    }
    if (SKIP.test(line) || HEADER.test(line) || parseDate(line)) continue;

    // Till receipts: name on one line, "10 x 29.500   295.000" on the next.
    const next = lines[i + 1];
    const qtyLine = next?.match(/^(\d+(?:[.,]\d+)?)\s*([a-z]+)?\s*[x@×]\s*([\d.,]+)\s+([\d.,]+)$/i);
    if (nums.length <= 1 && qtyLine && /[a-z]{3,}/i.test(line)) {
      items.push({ name: line, qty: parseQty(qtyLine[1]), unit: qtyLine[2] ?? "", price: parseAmount(qtyLine[3]), total: parseAmount(qtyLine[4]) });
      i++;
      continue;
    }
    if (nums.length < 2 || !/[a-z]{3,}/i.test(line)) continue;
    const total = nums[nums.length - 1]!;
    if (total < 100) continue;
    const price = nums.length >= 2 && nums[nums.length - 2]! >= 100 ? nums[nums.length - 2]! : 0;
    // Quantity: the number whose product with the price gives the line total
    // (skips row numbers and sizes like "25 kg" in the item name).
    const candidates = nums.slice(0, price ? -2 : -1);
    let qty = price ? candidates.reverse().find((n) => n > 0 && Math.abs(n * price - total) <= 2) ?? 0 : 0;
    if (!qty && price) qty = Math.round((total / price) * 100) / 100;
    if (!qty) qty = 1;
    const qtyPattern = `(?:${String(qty).replace(".", "[.,]")}|${String(qty).replace(/\B(?=(\d{3})+(?!\d))/g, ".")})`;
    const unit = line.match(new RegExp(`(?:^|\\s)${qtyPattern}\\s*${UNITS.source}`, "i"))?.[1]?.toLowerCase() ?? "";
    const name = line
      .replace(new RegExp(`(?:^|\\s)${qtyPattern}\\s*${UNITS.source}`, "i"), " ")
      .replace(/^\s*\d{1,2}[.)]?\s+/, "")
      .replace(/\s\d{1,3}(?:[.,]\d{3})+/g, " ")
      .replace(/\s\d+\s*$/g, " ")
      .replace(/\brp\.?|\s[x@×=:]\s/gi, " ")
      .replace(/^\W+|\W+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (name.length < 2) continue;
    items.push({ name, qty: qty || 1, unit, price: price || (qty ? Math.round(total / qty) : total), total });
  }

  const bankMatch = joined.match(/\b(BCA|BRI|BNI|Mandiri|BSI|BTN|CIMB|Danamon|Permata)\b\D{0,12}(\d[\d\s.-]{6,}\d)/i);
  const holder = (joined.match(/\ba\.\s?n\.\s*:?\s*([A-Za-z][A-Za-z .]{2,40})/i)?.[1] ?? "").replace(/\s+(total|rp|subtotal|ppn)\b.*$/i, "").trim();
  const cash = /\b(tunai|cash|lunas)\b/i.test(joined);
  const total = found.total ?? (found.subtotal ? found.subtotal - (found.discount ?? 0) + (found.tax ?? 0) : items.reduce((sum, item) => sum + item.total, 0));
  const paid = found.paid && found.paid <= total ? found.paid : cash && !dueDate && !termsDays ? total : 0;

  return {
    doc_type: /faktur|invoice/i.test(joined) ? "faktur" : /struk|kasir|kembali/i.test(joined) ? "struk" : /kwitansi|kuitansi/i.test(joined) ? "kwitansi" : "nota",
    supplier: { name: supplierLine.replace(/[^\w .&'-]/g, "").replace(/\s+(faktur|invoice|nota|struk|penjualan|kwitansi)\b.*$/i, "").trim() },
    number,
    date,
    items,
    subtotal: found.subtotal ?? 0,
    discount: found.discount ?? 0,
    tax: found.tax ?? 0,
    total,
    payment: { method: cash && !dueDate ? "tunai" : dueDate || termsDays ? "tempo" : "lainnya", paid_amount: paid, terms_days: termsDays, due_date: dueDate },
    bank: bankMatch ? { name: bankMatch[1], account: bankMatch[2]!.replace(/\s+/g, " ").trim(), holder } : null,
    confidence: { supplier: supplierLine ? 0.6 : 0.2, number: number ? 0.6 : 0.2, date: date ? 0.65 : 0.3, items: items.length ? 0.55 : 0.2, total: found.total ? 0.7 : 0.4, due: dueDate || termsDays ? 0.6 : 0.5 },
    lineCount: lines.length,
  };
}
