import { business } from "../data/business.ts";
import { nextFriday, sampleDate, sampleMoney, sampleNumber } from "../data/samples.ts";
import type { Sample } from "../data/samples.ts";
import { addDays, slashDate, terbilang, thousands } from "./format.ts";
import type { FieldKey } from "./types.ts";

/**
 * Draws the sample receipts as SVG, with today's dates, so the demo never shows
 * stale paper. Also records where each field sits (for the scan highlights) and
 * the plain text in reading order (what an OCR would see; used by the tests).
 */

export type Box = { key: FieldKey; x: number; y: number; w: number; h: number };
export type Rendered = { svg: string; width: number; height: number; boxes: Box[]; text: string };

type Family = "inter" | "mono" | "hand" | "display";
type TextOpts = { size?: number; weight?: number; family?: Family; anchor?: "start" | "middle" | "end"; fill?: string; rotate?: number; opacity?: number; italic?: boolean; spacing?: number; ocr?: boolean };

const FONT: Record<Family, string> = {
  inter: "Inter, 'Helvetica Neue', Arial, sans-serif",
  mono: "'IBM Plex Mono', 'Courier New', monospace",
  hand: "Caveat, 'Comic Sans MS', cursive",
  display: "'Bricolage Grotesque', Inter, Arial, sans-serif",
};
const CHAR: Record<Family, number> = { inter: 0.55, mono: 0.6, hand: 0.44, display: 0.56 };

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

class Canvas {
  parts: string[] = [];
  boxes: Box[] = [];
  words: { x: number; y: number; text: string }[] = [];

  text(x: number, y: number, value: string, o: TextOpts = {}) {
    const size = o.size ?? 16;
    const attrs = [
      `x="${x}"`,
      `y="${y}"`,
      `font-family="${FONT[o.family ?? "inter"]}"`,
      `font-size="${size}"`,
      o.weight ? `font-weight="${o.weight}"` : "",
      o.anchor && o.anchor !== "start" ? `text-anchor="${o.anchor}"` : "",
      `fill="${o.fill ?? "#1f2937"}"`,
      o.opacity ? `fill-opacity="${o.opacity}"` : "",
      o.italic ? `font-style="italic"` : "",
      o.spacing ? `letter-spacing="${o.spacing}"` : "",
      o.rotate ? `transform="rotate(${o.rotate} ${x} ${y})"` : "",
    ].filter(Boolean);
    this.parts.push(`<text ${attrs.join(" ")}>${esc(value)}</text>`);
    if (o.ocr !== false) {
      const width = this.width(value, size, o.family);
      const left = o.anchor === "end" ? x - width : o.anchor === "middle" ? x - width / 2 : x;
      this.words.push({ x: left, y, text: value });
    }
  }

  width(value: string, size: number, family: Family = "inter") {
    if (family === "mono") return value.length * size * CHAR.mono;
    let units = 0;
    for (const ch of value) units += /[A-Z0-9]/.test(ch) ? CHAR[family] * 1.25 : ch === " " ? CHAR[family] * 0.55 : CHAR[family];
    return units * size;
  }

  line(x1: number, y1: number, x2: number, y2: number, stroke = "#9ca3af", width = 1, dash?: string) {
    this.parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`);
  }

  rect(x: number, y: number, w: number, h: number, fill: string, extra = "") {
    this.parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`);
  }

  raw(markup: string) {
    this.parts.push(markup);
  }

  box(key: FieldKey, x: number, y: number, w: number, h: number) {
    this.boxes.push({ key, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
  }

  /** Text lines in reading order, grouped by baseline. */
  plainText(): string {
    const rows: { y: number; words: { x: number; text: string }[] }[] = [];
    for (const word of [...this.words].sort((a, b) => a.y - b.y)) {
      const row = rows.find((r) => Math.abs(r.y - word.y) <= 9);
      if (row) row.words.push(word);
      else rows.push({ y: word.y, words: [word] });
    }
    return rows.map((row) => row.words.sort((a, b) => a.x - b.x).map((w) => w.text).join("  ")).join("\n");
  }

  finish(width: number, height: number, paper: string, torn = false): Rendered {
    const edge = torn
      ? `<path d="M0 0 H${width} V${height - 10} ${Array.from({ length: Math.ceil(width / 20) }, (_, i) => `L${width - i * 20 - 10} ${height} L${Math.max(0, width - i * 20 - 20)} ${height - 10}`).join(" ")} Z" fill="${paper}"/>`
      : `<rect width="${width}" height="${height}" fill="${paper}"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
<defs><filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 0 0.2  0 0 0 0.07 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<linearGradient id="fold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="0.48" stop-color="#000" stop-opacity="0"/><stop offset="0.5" stop-color="#000" stop-opacity="0.05"/><stop offset="0.52" stop-color="#fff" stop-opacity="0.12"/><stop offset="1" stop-color="#000" stop-opacity="0.03"/></linearGradient></defs>
${edge}
${this.parts.join("\n")}
<g filter="url(#grain)">${edge}</g>
<rect width="${width}" height="${height}" fill="url(#fold)" pointer-events="none"/>
</svg>`;
    return { svg, width, height, boxes: this.boxes, text: this.plainText() };
  }
}

const initials = (name: string) =>
  name
    .replace(/^(CV|PT|UD)\s+/i, "")
    .split(/\s+/)
    .slice(0, 3)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

function wrap(value: string, perLine: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of value.split(" ")) {
    if ((current + " " + word).trim().length > perLine) {
      lines.push(current.trim());
      current = word;
    } else current += ` ${word}`;
  }
  if (current.trim()) lines.push(current.trim());
  return lines;
}

/* ---------- printed tax invoice ---------- */

function faktur(sample: Sample, today: string): Rendered {
  const { supplier, items, subtotal, discount, tax, total } = sampleMoney(sample);
  const date = sampleDate(sample, today);
  const due = addDays(date, supplier.termsDays ?? 0);
  const W = 900;
  const c = new Canvas();
  const A = sample.accent;

  c.raw(`<circle cx="86" cy="92" r="36" fill="${A}"/>`);
  c.text(86, 101, initials(supplier.name), { size: 24, weight: 800, family: "display", anchor: "middle", fill: "#fff", ocr: false });
  c.text(140, 84, supplier.name, { size: 27, weight: 750, fill: "#0f172a" });
  c.text(140, 110, supplier.address, { size: 15, fill: "#475569" });
  c.text(140, 132, `Telp ${supplier.phone}  ·  NPWP 0${supplier.id === "kemasan-hijau" ? "82" : "95"}.555.${supplier.id === "kemasan-hijau" ? "407" : "132"}.4-541.000`, { size: 14, fill: "#64748b" });
  c.text(840, 78, sample.id === "faktur-kemasan" ? "INVOICE" : "FAKTUR", { size: 30, weight: 800, anchor: "end", fill: A, spacing: 2 });
  c.text(840, 104, "PENJUALAN", { size: 15, weight: 600, anchor: "end", fill: "#64748b", spacing: 3 });
  c.rect(60, 158, 780, 4, A);
  c.box("supplier", 130, 58, c.width(supplier.name, 27) + 20, 36);

  c.text(60, 204, "Kepada Yth.", { size: 14, fill: "#64748b" });
  c.text(60, 230, business.name, { size: 18, weight: 650, fill: "#0f172a" });
  c.text(60, 254, business.address, { size: 14, fill: "#475569" });
  c.text(60, 276, business.city, { size: 14, fill: "#475569" });

  const meta: [string, string, FieldKey | null][] = [
    ["No. Faktur", sampleNumber(sample, date), "number"],
    ["Tanggal", slashDate(date), "date"],
    ["Jatuh Tempo", `${slashDate(due)} (${supplier.termsDays} hari)`, "due"],
    ["Pembayaran", "Transfer / Tempo", null],
  ];
  meta.forEach(([label, value, key], i) => {
    const y = 204 + i * 26;
    c.text(520, y, label, { size: 14, fill: "#64748b" });
    c.text(840, y, value, { size: 15, weight: 600, anchor: "end", fill: "#0f172a" });
    if (key) c.box(key, 840 - c.width(value, 15) - 12, y - 19, c.width(value, 15) + 20, 27);
  });

  const top = 312;
  c.rect(60, top, 780, 38, A, `fill-opacity="0.1"`);
  const head: [number, string, "start" | "end"][] = [
    [74, "No", "start"],
    [110, "Nama Barang", "start"],
    [530, "Qty", "end"],
    [545, "Sat", "start"],
    [705, "Harga (Rp)", "end"],
    [828, "Jumlah (Rp)", "end"],
  ];
  for (const [x, label, anchor] of head) c.text(x, top + 25, label, { size: 14, weight: 700, anchor, fill: A });
  items.forEach((item, i) => {
    const y = top + 78 + i * 42;
    c.text(74, y, String(i + 1), { size: 16, fill: "#334155" });
    c.text(110, y, item.name, { size: 16, fill: "#0f172a" });
    c.text(530, y, thousands(item.qty), { size: 16, anchor: "end", fill: "#0f172a" });
    c.text(545, y, item.unit, { size: 15, fill: "#475569" });
    c.text(705, y, thousands(item.price), { size: 16, anchor: "end", fill: "#0f172a" });
    c.text(828, y, thousands(item.total), { size: 16, anchor: "end", fill: "#0f172a" });
    c.line(60, y + 16, 840, y + 16, "#e2e8f0");
  });
  const tableEnd = top + 50 + items.length * 42;
  c.box("items", 60, top + 46, 780, items.length * 42 + 4);

  let y = tableEnd + 44;
  const rows: [string, number, boolean][] = [["Subtotal", subtotal, false]];
  if (discount) rows.push([`Diskon ${Math.round((supplier.discountRate ?? 0) * 100)}%`, -discount, false], ["DPP", subtotal - discount, false]);
  if (tax) rows.push([`PPN ${Math.round((supplier.taxRate ?? 0) * 100)}%`, tax, false]);
  for (const [label, value] of rows) {
    c.text(560, y, label, { size: 15, fill: "#475569" });
    c.text(828, y, value < 0 ? `(${thousands(-value)})` : thousands(value), { size: 16, anchor: "end", fill: "#0f172a" });
    y += 30;
  }
  c.rect(540, y - 18, 300, 50, A);
  c.text(560, y + 14, "TOTAL", { size: 17, weight: 800, fill: "#fff", spacing: 1 });
  c.text(828, y + 15, `Rp ${thousands(total)}`, { size: 22, weight: 800, anchor: "end", fill: "#fff" });
  c.box("total", 535, y - 24, 310, 62);

  let ty = tableEnd + 44;
  c.text(60, ty, "Terbilang:", { size: 13, weight: 700, fill: "#64748b" });
  for (const line of wrap(`# ${terbilang(total)} rupiah #`, 52)) {
    ty += 22;
    c.text(60, ty, line, { size: 14, italic: true, fill: "#334155" });
  }
  ty += 40;
  c.text(60, ty, "Pembayaran mohon ditransfer ke:", { size: 13, weight: 700, fill: "#64748b" });
  c.text(60, ty + 24, `${supplier.bank!.name} ${supplier.bank!.account}`, { size: 17, weight: 700, fill: "#0f172a" });
  c.text(60, ty + 46, `a.n. ${supplier.bank!.holder}`, { size: 14, fill: "#334155" });

  const sy = Math.max(y + 110, ty + 110);
  c.text(700, sy - 40, "Hormat kami,", { size: 14, anchor: "middle", fill: "#475569" });
  c.raw(`<g transform="rotate(-14 700 ${sy + 20})" opacity="0.55"><circle cx="700" cy="${sy + 20}" r="62" fill="none" stroke="${A}" stroke-width="4"/><circle cx="700" cy="${sy + 20}" r="52" fill="none" stroke="${A}" stroke-width="1.5"/></g>`);
  c.text(700, sy + 14, supplier.short.toUpperCase(), { size: 10, weight: 800, anchor: "middle", fill: A, opacity: 0.6, rotate: -14, ocr: false });
  c.text(700, sy + 34, "SLEMAN", { size: 11, weight: 700, anchor: "middle", fill: A, opacity: 0.6, rotate: -14, ocr: false });
  c.text(690, sy + 30, sample.id === "faktur-kemasan" ? "Dewi S." : "H. Wiryo", { size: 46, family: "hand", anchor: "middle", fill: "#1e3a8a", rotate: -6, opacity: 0.9, ocr: false });
  c.line(610, sy + 62, 790, sy + 62, "#94a3b8");
  c.text(700, sy + 84, "Bagian Penjualan", { size: 13, anchor: "middle", fill: "#64748b" });
  c.text(60, sy + 84, "Barang yang sudah dibeli tidak dapat dikembalikan.", { size: 12, italic: true, fill: "#94a3b8" });
  return c.finish(W, sy + 120, sample.paper);
}

/* ---------- handwritten note on a printed form ---------- */

const INK = "#1e3a8a";

function jitter(seed: number) {
  return Math.sin(seed * 12.9898) * 0.5;
}

function nota(sample: Sample, today: string): Rendered {
  const { supplier, items, total, paidAmount } = sampleMoney(sample);
  const date = sampleDate(sample, today);
  const W = 760;
  const c = new Canvas();
  const A = sample.accent;
  const hand = (x: number, y: number, value: string, size = 31, anchor: "start" | "end" | "middle" = "start", seed = 0) =>
    c.text(x, y + jitter(seed) * 4, value, { size, family: "hand", weight: 500, fill: INK, opacity: 0.93, anchor, rotate: jitter(seed + 3) * 2 });

  c.text(48, 70, supplier.name.toUpperCase(), { size: 32, weight: 800, family: "display", fill: A });
  c.text(48, 98, supplier.address, { size: 15, fill: A, opacity: 0.85 });
  c.text(48, 120, `HP/WA ${supplier.phone}`, { size: 15, fill: A, opacity: 0.85 });
  c.box("supplier", 38, 38, c.width(supplier.name, 32, "display") + 24, 42);
  c.text(712, 66, "NOTA", { size: 30, weight: 800, family: "display", anchor: "end", fill: A, spacing: 3 });
  const number = sampleNumber(sample, date);
  c.text(712, 96, `No. ${number}`, { size: 19, family: "mono", weight: 500, anchor: "end", fill: "#b91c1c" });
  c.box("number", 712 - c.width(`No. ${number}`, 19, "mono") - 10, 76, c.width(`No. ${number}`, 19, "mono") + 18, 28);

  c.line(48, 140, 712, 140, A, 2);
  c.text(48, 180, "Kepada Yth.", { size: 15, fill: A });
  hand(150, 182, "Dapur Lumbung (Bu Ratri)", 30, "start", 1);
  c.line(145, 188, 440, 188, A, 1, "2 4");
  c.text(470, 180, "Tgl.", { size: 15, fill: A });
  const written = slashDate(date, true);
  hand(512, 182, written, 32, "start", 2);
  c.line(505, 188, 712, 188, A, 1, "2 4");
  c.box("date", 500, 152, c.width(written, 32, "hand") + 30, 44);

  const top = 214;
  const rowH = 46;
  const rowCount = Math.max(items.length + 2, 8);
  const cols = [48, 150, 470, 600, 712];
  c.rect(48, top, 664, 36, A, `fill-opacity="0.12"`);
  const headers = ["Banyaknya", "Nama Barang", "Harga", "Jumlah"];
  headers.forEach((label, i) => c.text((cols[i]! + cols[i + 1]!) / 2, top + 24, label, { size: 14, weight: 700, anchor: "middle", fill: A }));
  for (let i = 0; i <= rowCount; i++) c.line(48, top + 36 + i * rowH, 712, top + 36 + i * rowH, A, 0.8);
  for (const x of cols) c.line(x, top, x, top + 36 + rowCount * rowH, A, 0.8);
  c.line(48, top, 712, top, A, 0.8);

  items.forEach((item, i) => {
    const y = top + 36 + i * rowH + 34;
    hand(99, y, `${item.qty} ${item.unit}`, 29, "middle", i * 4 + 1);
    hand(162, y, item.name, 30, "start", i * 4 + 2);
    hand(590, y, thousands(item.price), 29, "end", i * 4 + 3);
    hand(702, y, thousands(item.total), 30, "end", i * 4 + 4);
  });
  c.box("items", 48, top + 36, 664, items.length * rowH + 4);

  const bottom = top + 36 + rowCount * rowH;
  let y = bottom + 46;
  c.text(470, y - 4, "Jumlah Rp", { size: 16, weight: 700, fill: A });
  hand(702, y, thousands(total), 38, "end", 40);
  c.raw(`<path d="M ${592} ${y + 10} q 50 -4 112 2 M ${596} ${y + 16} q 50 -3 104 2" stroke="${INK}" stroke-width="2" fill="none" opacity="0.8"/>`);
  c.box("total", 580, y - 36, 136, 58);

  let note = "";
  if (paidAmount > 0 && paidAmount < total) {
    y += 46;
    c.text(470, y - 4, "DP", { size: 16, weight: 700, fill: A });
    hand(702, y, thousands(paidAmount), 32, "end", 41);
    y += 42;
    c.text(470, y - 4, "Sisa", { size: 16, weight: 700, fill: A });
    hand(702, y, thousands(total - paidAmount), 34, "end", 42);
    note = `Tempo ${supplier.termsDays} hari`;
  } else if (sample.due === "friday") {
    note = "Bayar Jumat ya Bu :)";
  }
  if (note) {
    const ny = bottom + 60;
    hand(58, ny, note, 36, "start", 43);
    c.box("due", 48, ny - 34, c.width(note, 36, "hand") + 26, 48);
    if (sample.due === "friday") c.text(62, ny + 28, `(Jumat ${slashDate(nextFriday(date), true)})`, { size: 14, fill: "#64748b", ocr: false });
  }
  const sy = Math.max(y, bottom + 100) + 60;
  c.text(130, sy, "Tanda terima", { size: 14, anchor: "middle", fill: A });
  c.text(600, sy, "Hormat kami", { size: 14, anchor: "middle", fill: A });
  c.text(600, sy + 52, supplier.id === "bu-darmi" ? "Darmi" : "Yanto", { size: 40, family: "hand", anchor: "middle", fill: INK, rotate: -5, ocr: false });
  c.text(130, sy + 50, "Ratri", { size: 36, family: "hand", anchor: "middle", fill: "#0f172a", rotate: -3, opacity: 0.8, ocr: false });
  c.text(380, sy + 94, "Barang yang sudah dibeli tidak dapat ditukar", { size: 12, italic: true, anchor: "middle", fill: A, opacity: 0.7 });
  return c.finish(W, sy + 120, sample.paper);
}

/* ---------- thermal till receipt ---------- */

function struk(sample: Sample, today: string): Rendered {
  const { supplier, items, total } = sampleMoney(sample);
  const date = sampleDate(sample, today);
  const W = 520;
  const c = new Canvas();
  const ink = "#262626";
  const mono = (x: number, y: number, value: string, o: TextOpts = {}) => c.text(x, y, value, { family: "mono", size: 19, fill: ink, opacity: 0.88, ...o });
  const rule = (y: number, char = "-") => mono(W / 2, y, char.repeat(36), { anchor: "middle", ocr: false });

  mono(W / 2, 64, supplier.name.toUpperCase(), { size: 26, weight: 500, anchor: "middle" });
  c.box("supplier", W / 2 - c.width(supplier.name, 26, "mono") / 2 - 10, 38, c.width(supplier.name, 26, "mono") + 20, 36);
  mono(W / 2, 94, supplier.address, { size: 16, anchor: "middle" });
  mono(W / 2, 118, `Telp ${supplier.phone}`, { size: 16, anchor: "middle" });
  rule(146, "=");
  const number = sampleNumber(sample, date);
  mono(30, 176, `No  : ${number}`);
  c.box("number", 24, 156, c.width(`No  : ${number}`, 19, "mono") + 12, 28);
  const stamp = `${slashDate(date)} ${sample.time ?? "08:15"}`;
  mono(30, 204, `Tgl : ${stamp}`);
  c.box("date", 24, 184, c.width(`Tgl : ${stamp}`, 19, "mono") + 12, 28);
  mono(30, 232, "Kasir: SITI");
  rule(258);
  let y = 290;
  items.forEach((item) => {
    mono(30, y, item.name.toUpperCase());
    mono(54, y + 26, `${item.qty} ${item.unit} x ${thousands(item.price)}`);
    mono(490, y + 26, thousands(item.total), { anchor: "end" });
    y += 60;
  });
  c.box("items", 20, 266, W - 40, items.length * 60 + 4);
  rule(y - 8);
  mono(30, y + 24, "TOTAL", { size: 24, weight: 500 });
  mono(490, y + 24, thousands(total), { size: 24, weight: 500, anchor: "end" });
  c.box("total", 20, y - 2, W - 40, 36);
  mono(30, y + 56, "TUNAI");
  mono(490, y + 56, thousands(sample.cash ?? total), { anchor: "end" });
  mono(30, y + 84, "KEMBALI");
  mono(490, y + 84, thousands((sample.cash ?? total) - total), { anchor: "end" });
  rule(y + 112);
  mono(W / 2, y + 144, "** LUNAS **", { anchor: "middle", weight: 500 });
  c.box("due", W / 2 - 80, y + 122, 160, 30);
  mono(W / 2, y + 172, "TERIMA KASIH ATAS KUNJUNGAN ANDA", { size: 15, anchor: "middle" });
  mono(W / 2, y + 196, "Barang yg sudah dibeli tidak dapat ditukar", { size: 13, anchor: "middle" });
  return c.finish(W, y + 236, sample.paper, true);
}

export function renderReceipt(sample: Sample, today: string): Rendered {
  if (sample.style === "faktur") return faktur(sample, today);
  if (sample.style === "struk") return struk(sample, today);
  return nota(sample, today);
}
