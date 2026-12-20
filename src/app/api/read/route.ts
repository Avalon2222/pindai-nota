import { readWithModel } from "@/lib/ai";
import { todayWib } from "@/lib/format";
import { LIMIT_PER_WINDOW, originAllowed, rateLimit } from "@/lib/guard";
import type { Lang, ReadReply } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 45;

const MAX_BODY = 4_000_000; // ~3 MB of JPEG after base64; the browser sends ~300 KB
const MAX_TEXT = 6000;

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

/**
 * Reads one receipt with AI: a photo (vision model) or OCR text (text model).
 * Nothing is stored or logged except how it was read. Without GROQ_API_KEY, or
 * when the models are busy, it answers "unavailable" and the browser falls back
 * to its own OCR + rules, so the demo always works.
 */
export async function POST(request: Request) {
  if (!originAllowed(request.headers)) return json(403, { error: "forbidden" });
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0]!.trim() || "anon";
  const quota = rateLimit(ip);
  const quotaHeaders = { "RateLimit-Limit": String(LIMIT_PER_WINDOW), "RateLimit-Remaining": String(quota.remaining) };
  if (quota.blocked) return json(200, { mode: "unavailable", reason: "rate_limit" } satisfies ReadReply, quotaHeaders);

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json(413, { error: "too_large" }, quotaHeaders);
    body = JSON.parse(raw || "{}");
  } catch {
    return json(400, { error: "bad_request" }, quotaHeaders);
  }

  const image = typeof body.image === "string" ? body.image : undefined;
  const text = typeof body.text === "string" ? body.text.slice(0, MAX_TEXT) : undefined;
  if (image && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) return json(200, { mode: "unavailable", reason: "bad_image" } satisfies ReadReply, quotaHeaders);
  if (!image && !(text && text.trim().length > 10)) return json(400, { error: "bad_request" }, quotaHeaders);
  const lang: Lang = body.lang === "en" ? "en" : "id";
  const today = typeof body.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : todayWib();

  const key = process.env.GROQ_API_KEY || process.env.READER_API_KEY;
  if (!key) return json(200, { mode: "unavailable", reason: "no_key" } satisfies ReadReply, quotaHeaders);

  const started = Date.now();
  const result = await readWithModel(key, { image, text }, today, lang);
  const ms = Date.now() - started;
  console.info("[read]", JSON.stringify({ input: image ? "image" : "text", kb: Math.round((image?.length ?? text?.length ?? 0) / 1024), model: result.model ?? null, attempts: result.attempts, items: result.data?.items.length ?? 0, ms }));

  if (result.notReceipt) return json(200, { mode: "unavailable", reason: "not_receipt" } satisfies ReadReply, quotaHeaders);
  if (!result.data) return json(200, { mode: "unavailable", reason: "busy" } satisfies ReadReply, quotaHeaders);
  return json(200, { mode: image ? "ai" : "ocr-ai", model: result.model!, ms, data: result.data } satisfies ReadReply, quotaHeaders);
}
