export type Lang = "id" | "en";

export type Category = "bahan" | "kemasan" | "utilitas" | "operasional" | "lainnya";
export const CATEGORIES: Category[] = ["bahan", "kemasan", "utilitas", "operasional", "lainnya"];

export type DocType = "faktur" | "nota" | "struk" | "kwitansi" | "lainnya";
export type Method = "tunai" | "transfer" | "qris" | "tempo" | "lainnya";

export type Item = { name: string; qty: number; unit: string; price: number; total: number };

export type Bank = { name: string; account: string; holder: string };

export type FieldKey = "supplier" | "number" | "date" | "items" | "total" | "due";

/** What a receipt says, after reading it (by the AI, the OCR or a person). */
export type Extract = {
  docType: DocType;
  supplier: string;
  supplierPhone: string;
  number: string;
  /** YYYY-MM-DD */
  date: string;
  items: Item[];
  subtotal: number;
  discount: number;
  tax: number;
  fees: number;
  total: number;
  /** Already paid on this receipt (cash, DP...). Equal to total when fully paid. */
  paidAmount: number;
  method: Method;
  termsDays: number | null;
  /** YYYY-MM-DD, null when nothing is owed */
  dueDate: string | null;
  bank: Bank | null;
  category: Category;
  /** 0..1 per field; below 0.75 the UI asks to double-check. */
  confidence: Partial<Record<FieldKey, number>>;
  note: string;
};

export type Source = "ai" | "ocr-ai" | "ocr" | "sample" | "manual" | "seed";

/** A receipt saved in the ledger. */
export type Entry = Extract & {
  id: string;
  source: Source;
  /** ms epoch */
  savedAt: number;
  /** YYYY-MM-DD when the remaining amount was paid */
  paidOn: string | null;
  sampleId?: string;
  /** Small JPEG of your own photo (data URL), kept for the last few receipts. */
  thumb?: string;
};

export type ReadMode = "ai" | "ocr-ai" | "ocr" | "sample" | "manual";

export type ReadReply =
  | { mode: "ai" | "ocr-ai"; model: string; ms: number; data: Extract }
  | { mode: "unavailable"; reason: "no_key" | "busy" | "rate_limit" | "not_receipt" | "bad_image" };
