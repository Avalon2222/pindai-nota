"use client";

import { sampleById, sampleExtract } from "../data/samples.ts";
import { normalizeExtract } from "./normalize.ts";
import { parseReceiptText } from "./parse-text.ts";
import type { Extract, Lang, ReadMode, ReadReply } from "./types.ts";

/** What happens to a receipt between the photo and the result panel. */

export type Stage = "prep" | "ai" | "ocr" | "parse" | "check";
export type Progress = (stage: Stage, pct?: number) => void;
export type ReadOutcome = { mode: ReadMode; data: Extract; model?: string; ms: number; note?: "busy" | "no_key" | "rate_limit" } | { error: "not_receipt" | "unreadable" };

const MAX_EDGE = 1600;

/** Photo from the camera or gallery -> upright JPEG, at most 1600 px, as a data URL. */
export async function prepareImage(file: File): Promise<{ dataUrl: string; thumb: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  const t = Math.min(1, 420 / Math.max(canvas.width, canvas.height));
  const small = document.createElement("canvas");
  small.width = Math.round(canvas.width * t);
  small.height = Math.round(canvas.height * t);
  small.getContext("2d")!.drawImage(canvas, 0, 0, small.width, small.height);
  bitmap.close();
  return { dataUrl, thumb: small.toDataURL("image/jpeg", 0.7), width: canvas.width, height: canvas.height };
}

const FONTS: [family: string, file: string, weight: string][] = [
  ["Inter", "inter.woff2", "100 900"],
  ["IBM Plex Mono", "plexmono-400-normal.woff2", "400"],
  ["IBM Plex Mono", "plexmono-500-normal.woff2", "500"],
  ["Caveat", "caveat-500-normal.woff2", "400 600"],
  ["Bricolage Grotesque", "bricolage-800-normal.woff2", "800"],
];
let fontCss: Promise<string> | null = null;

function embeddedFonts(): Promise<string> {
  fontCss ??= Promise.all(
    FONTS.map(async ([family, file, weight]) => {
      const blob = await (await fetch(`/fonts/${file}`)).blob();
      const data = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(blob);
      });
      return `@font-face{font-family:'${family}';src:url(${data}) format('woff2');font-weight:${weight}}`;
    }),
  ).then((rules) => rules.join(""));
  return fontCss;
}

/** A sample receipt (SVG) -> JPEG, the same thing a phone photo would be. */
export async function rasterizeSvg(svg: string, width: number, height: number): Promise<string> {
  const css = await embeddedFonts();
  const withFonts = svg.replace("<defs>", `<defs><style>${css}</style>`);
  const url = URL.createObjectURL(new Blob([withFonts], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("svg"));
      image.src = url;
    });
    const scale = Math.min(1.5, 1400 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#d6d3cd";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ---------- OCR in the browser (Tesseract, served from this site) ---------- */

type OcrWorker = { recognize: (image: string) => Promise<{ data: { text: string } }> };
let worker: Promise<OcrWorker> | null = null;
let onOcrProgress: ((pct: number) => void) | null = null;

function ocrWorker(): Promise<OcrWorker> {
  worker ??= import("tesseract.js").then(({ createWorker }) =>
    createWorker(["ind", "eng"], 1, {
      workerPath: "/ocr/worker.min.js",
      corePath: "/ocr",
      langPath: "/ocr/lang",
      gzip: true,
      workerBlobURL: false,
      logger: (message: { status: string; progress: number }) => {
        if (message.status === "recognizing text") onOcrProgress?.(message.progress);
      },
    }) as unknown as Promise<OcrWorker>,
  );
  worker.catch(() => (worker = null));
  return worker;
}

export async function ocr(image: string, progress?: (pct: number) => void): Promise<string> {
  onOcrProgress = progress ?? null;
  const w = await ocrWorker();
  const result = await w.recognize(image);
  onOcrProgress = null;
  return result.data.text;
}

/* ---------- the reading chain ---------- */

async function askServer(payload: Record<string, unknown>): Promise<ReadReply | null> {
  try {
    const response = await fetch("/api/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(50_000) });
    if (!response.ok) return null;
    return (await response.json()) as ReadReply;
  } catch {
    return null;
  }
}

/**
 * 1. AI vision (Groq) reads the photo.
 * 2. If AI is off or busy: a sample uses its known answer; your own photo goes
 *    through OCR in the browser, then the AI text model (if it is only busy for
 *    images) or the built-in rules.
 */
export async function readReceipt(input: { image: string; sampleId?: string; today: string; lang: Lang; ai: boolean }, progress: Progress): Promise<ReadOutcome> {
  const started = performance.now();
  const ms = () => Math.round(performance.now() - started);
  let note: "busy" | "no_key" | "rate_limit" | undefined = input.ai ? undefined : "no_key";

  if (input.ai) {
    progress("ai");
    const reply = await askServer({ image: input.image, lang: input.lang, today: input.today });
    if (reply && (reply.mode === "ai" || reply.mode === "ocr-ai")) return { mode: "ai", data: reply.data, model: reply.model, ms: ms() };
    if (reply?.mode === "unavailable" && reply.reason === "not_receipt") return { error: "not_receipt" };
    note = reply?.mode === "unavailable" && (reply.reason === "no_key" || reply.reason === "rate_limit") ? reply.reason : "busy";
  }

  const sample = input.sampleId ? sampleById(input.sampleId) : undefined;
  if (sample) {
    progress("parse");
    return { mode: "sample", data: sampleExtract(sample, input.today), ms: ms(), note };
  }

  progress("ocr", 0);
  let text = "";
  try {
    text = await ocr(input.image, (pct) => progress("ocr", pct));
  } catch {
    return { error: "unreadable" };
  }
  if (text.replace(/\s/g, "").length < 15) return { error: "unreadable" };

  if (input.ai && note !== "no_key") {
    progress("parse");
    const reply = await askServer({ text, lang: input.lang, today: input.today });
    if (reply && (reply.mode === "ai" || reply.mode === "ocr-ai")) return { mode: "ocr-ai", data: reply.data, model: reply.model, ms: ms(), note };
  }
  progress("parse");
  const data = normalizeExtract(parseReceiptText(text), input.today);
  if (!data || (!data.total && data.items.length === 0)) return { error: "unreadable" };
  return { mode: "ocr", data, ms: ms(), note };
}
