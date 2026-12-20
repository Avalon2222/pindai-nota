import type { Lang } from "./types.ts";

const DAY = 86_400_000;
const WIB = 7 * 3_600_000;

/** Today's date in Jakarta time, YYYY-MM-DD. */
export function todayWib(now = Date.now()): string {
  return new Date(now + WIB).toISOString().slice(0, 10);
}

/** Minutes since midnight, Jakarta time. */
export function minutesWib(now = Date.now()): number {
  const d = new Date(now + WIB);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

/** b - a in whole days. */
export function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

export function weekday(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

const MONTHS = {
  id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const MONTHS_LONG = {
  id: ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const DAYS = {
  id: ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

export function monthName(index: number, lang: Lang, long = false): string {
  return (long ? MONTHS_LONG : MONTHS)[lang][index]!;
}

export function dayName(iso: string, lang: Lang, short = false): string {
  const name = DAYS[lang][weekday(iso)]!;
  return short ? name.slice(0, 3) : name;
}

/** "19 Des 2026" / "Dec 19, 2026"; without year when `year` is false. */
export function fmtDate(iso: string, lang: Lang, opts: { year?: boolean; day?: boolean; long?: boolean } = {}): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const month = monthName(m - 1, lang, opts.long);
  const year = opts.year === false ? "" : lang === "id" ? ` ${y}` : `, ${y}`;
  const prefix = opts.day ? `${dayName(iso, lang, !opts.long)}, ` : "";
  return lang === "id" ? `${prefix}${d} ${month}${year}` : `${prefix}${month} ${d}${year}`;
}

/** 19/12/2026 as printed on Indonesian receipts. */
export function slashDate(iso: string, shortYear = false): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${shortYear ? y!.slice(2) : y}`;
}

export function thousands(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "-" : "";
  return sign + String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function rupiah(value: number): string {
  return `Rp ${thousands(value)}`;
}

/** Rp 1,2 jt / Rp 850 rb, for chart labels. */
export function rupiahShort(value: number, lang: Lang): string {
  const abs = Math.abs(value);
  const comma = (n: number) => (lang === "id" ? n.toFixed(1).replace(".", ",") : n.toFixed(1)).replace(/[.,]0$/, "");
  if (abs >= 1e9) return `Rp ${comma(value / 1e9)} ${lang === "id" ? "M" : "B"}`;
  if (abs >= 1e6) return `Rp ${comma(value / 1e6)} ${lang === "id" ? "jt" : "M"}`;
  if (abs >= 1e3) return `Rp ${Math.round(value / 1e3)} ${lang === "id" ? "rb" : "K"}`;
  return rupiah(value);
}

export function qtyText(value: number, lang: Lang): string {
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return lang === "id" ? text.replace(".", ",") : text;
}

const ONES = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];

/** Indonesian number words ("terbilang"), as printed on invoices. */
export function terbilang(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n < 12) return ONES[n]!;
  if (n < 20) return `${terbilang(n - 10)} belas`;
  if (n < 100) return `${terbilang(Math.floor(n / 10))} puluh${n % 10 ? ` ${terbilang(n % 10)}` : ""}`;
  if (n < 200) return `seratus${n - 100 ? ` ${terbilang(n - 100)}` : ""}`;
  if (n < 1000) return `${terbilang(Math.floor(n / 100))} ratus${n % 100 ? ` ${terbilang(n % 100)}` : ""}`;
  if (n < 2000) return `seribu${n - 1000 ? ` ${terbilang(n - 1000)}` : ""}`;
  if (n < 1e6) return `${terbilang(Math.floor(n / 1000))} ribu${n % 1000 ? ` ${terbilang(n % 1000)}` : ""}`;
  if (n < 1e9) return `${terbilang(Math.floor(n / 1e6))} juta${n % 1e6 ? ` ${terbilang(n % 1e6)}` : ""}`;
  return `${terbilang(Math.floor(n / 1e9))} miliar${n % 1e9 ? ` ${terbilang(n % 1e9)}` : ""}`;
}

/** Small deterministic PRNG (mulberry32) seeded from a string. */
export function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
