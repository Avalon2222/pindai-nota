import { normalizeExtract } from "./normalize.ts";
import type { Extract, Lang } from "./types.ts";

/**
 * AI reading. Photos go to a vision model; text from the browser's OCR goes to a
 * text model. Both answer the same JSON, which `normalizeExtract` cleans up and
 * the app re-checks (sums, duplicates, prices), so the model never has the last word.
 */

const API_URL = process.env.READER_API_URL || "https://api.groq.com/openai/v1/chat/completions";

type Model = { id: string; extra?: Record<string, unknown> };

export const VISION_MODELS: Model[] = [{ id: "qwen/qwen3.8-27b", extra: { reasoning_effort: "none" } }];
export const TEXT_MODELS: Model[] = [
  { id: "openai/gpt-oss-120b", extra: { reasoning_effort: "low" } },
  { id: "openai/gpt-oss-20b", extra: { reasoning_effort: "low" } },
  { id: "qwen/qwen3.8-27b", extra: { reasoning_effort: "none" } },
];

export function prompt(today: string, lang: Lang, fromText: boolean): string {
  return `You read purchase receipts for an Indonesian small business (a catering kitchen). ${fromText ? "Below is OCR text of one receipt; OCR may have small errors, fix obvious ones." : "The image is a photo of one receipt, invoice (faktur), handwritten note (nota), till slip (struk) or kwitansi."}
Today is ${today}. Extract exactly what is written. Do not invent values; use "" or 0 or null when something is missing. Copy numbers as written on the paper, even when the paper's own arithmetic is wrong (the app checks the arithmetic itself).

Return ONLY a JSON object:
{
 "is_receipt": true,
 "doc_type": "faktur" | "nota" | "struk" | "kwitansi" | "lainnya",
 "supplier": {"name": "seller/shop name as printed", "phone": ""},
 "number": "invoice/receipt number or \\"\\"",
 "date": "YYYY-MM-DD (Indonesian receipts write DD/MM/YY)",
 "items": [{"name": "", "qty": 0, "unit": "kg/pcs/sak/...", "price": 0, "total": 0}],
 "subtotal": 0, "discount": 0, "tax": 0, "fees": 0,
 "total": 0,
 "payment": {"method": "tunai" | "transfer" | "qris" | "tempo" | "lainnya", "paid_amount": 0, "terms_days": null, "due_date": null},
 "bank": {"name": "", "account": "", "holder": ""} or null,
 "category": "bahan" | "kemasan" | "utilitas" | "operasional" | "lainnya",
 "note": "short note written on the receipt, if any",
 "confidence": {"supplier": 0.0, "number": 0.0, "date": 0.0, "items": 0.0, "total": 0.0, "due": 0.0}
}
Rules:
- Amounts are integers in rupiah: "1.250.000" = 1250000, "45rb" = 45000. qty may be decimal.
- total = the grand total written on the receipt (after discount and tax).
- paid_amount: money already paid on this receipt. "Lunas", "Tunai"/"Cash" with change, or a till slip = the full total. "DP"/"Uang muka" = that amount. Unpaid invoice or "bon" = 0.
- Due date: "Jatuh tempo"/"Tempo 30 hari"/"bayar Jumat" means unpaid; give terms_days and/or due_date (for a weekday, the next such day after the receipt date). Fully paid: due_date null.
- category: bahan = food ingredients; kemasan = packaging; utilitas = gas, electricity, water; operasional = services, transport, laundry, other running costs.
- confidence 0..1 per field: how sure you are you read it right (handwriting, blur, cut-off parts lower it).
- If the image is not a receipt at all, return {"is_receipt": false}.
- Item names: keep the receipt's wording, fix capitalisation. ${lang === "en" ? "Keep names in Indonesian as written." : ""}`;
}

/** A model that answered "rate limited" rests until its limit resets. */
const restingUntil = new Map<string, number>();

export type Attempt = { model: string; result: string };
export type ReadResult = { data?: Extract; notReceipt?: boolean; model?: string; attempts: Attempt[] };

export function extractJson(content: string): unknown {
  const cleaned = content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function readWithModel(key: string, input: { image?: string; text?: string }, today: string, lang: Lang, timeoutMs = 40_000): Promise<ReadResult> {
  const fromText = !input.image;
  const models = fromText ? TEXT_MODELS : VISION_MODELS;
  const attempts: Attempt[] = [];
  const deadline = Date.now() + timeoutMs;
  for (const model of models) {
    if ((restingUntil.get(model.id) ?? 0) > Date.now()) {
      attempts.push({ model: model.id, result: "resting" });
      continue;
    }
    const left = deadline - Date.now();
    if (left < 3000) break;
    const user = fromText
      ? [{ type: "text", text: `OCR TEXT:\n${input.text}` }]
      : [
          { type: "text", text: "Read this receipt." },
          { type: "image_url", image_url: { url: input.image } },
        ];
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: model.id,
          temperature: 0.1,
          max_completion_tokens: 2200,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: prompt(today, lang, fromText) },
            { role: "user", content: user },
          ],
          ...(model.extra || {}),
        }),
        signal: AbortSignal.timeout(left),
      });
      if (!response.ok) {
        let code = "";
        try {
          code = ((await response.json()) as { error?: { code?: string } }).error?.code ?? "";
        } catch {}
        attempts.push({ model: model.id, result: `${response.status}${code ? ` ${code}` : ""}` });
        if (response.status === 429) {
          const wait = Number(response.headers.get("retry-after")) || 20;
          restingUntil.set(model.id, Date.now() + Math.min(120, Math.max(5, wait)) * 1000);
        }
        continue;
      }
      const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
      const raw = extractJson(body.choices?.[0]?.message?.content ?? "");
      if (raw && typeof raw === "object" && (raw as { is_receipt?: unknown }).is_receipt === false) {
        attempts.push({ model: model.id, result: "not_receipt" });
        return { notReceipt: true, model: model.id, attempts };
      }
      const data = normalizeExtract(raw, today);
      if (!data) {
        attempts.push({ model: model.id, result: "unreadable" });
        continue;
      }
      attempts.push({ model: model.id, result: "ok" });
      return { data, model: model.id, attempts };
    } catch (error) {
      attempts.push({ model: model.id, result: (error as Error).name || "error" });
    }
  }
  return { attempts };
}
