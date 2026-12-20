import { business } from "../data/business.ts";
import { dueStatus, outstanding } from "./checks.ts";
import { addDays, diffDays, fmtDate, minutesWib, rupiah, weekday } from "./format.ts";
import type { Entry, Lang } from "./types.ts";

export type ReminderSettings = { before3: boolean; before1: boolean; onDay: boolean; overdue: boolean; weekly: boolean; hour: number };
export const defaultSettings: ReminderSettings = { before3: true, before1: true, onDay: true, overdue: true, weekly: true, hour: 8 };

export type Reminder = {
  id: string;
  /** YYYY-MM-DD the WhatsApp message goes out, at settings.hour WIB */
  on: string;
  kind: "before3" | "before1" | "onDay" | "overdue" | "weekly";
  entryId?: string;
  text: string;
};

function when(entry: Entry, today: string, lang: Lang): string {
  const days = diffDays(today, entry.dueDate!);
  const date = fmtDate(entry.dueDate!, lang, { year: false, day: true });
  if (lang === "id") return days === 0 ? `*hari ini* (${date})` : days === 1 ? `*besok* (${date})` : days < 0 ? `sudah *lewat ${-days} hari* (${date})` : `*${days} hari lagi* (${date})`;
  return days === 0 ? `*today* (${date})` : days === 1 ? `*tomorrow* (${date})` : days < 0 ? `*${-days} days overdue* (${date})` : `in *${days} days* (${date})`;
}

/** The WhatsApp message the owner receives for one bill, as seen on `on`. */
export function reminderText(entry: Entry, on: string, lang: Lang): string {
  const amount = rupiah(outstanding(entry));
  const bank = entry.bank ? (lang === "id" ? `\nTransfer ke ${entry.bank.name} ${entry.bank.account} a.n. ${entry.bank.holder}.` : `\nPay to ${entry.bank.name} ${entry.bank.account} (${entry.bank.holder}).`) : "";
  const ref = entry.number ? (lang === "id" ? ` (nota ${entry.number})` : ` (receipt ${entry.number})`) : "";
  return lang === "id"
    ? `Halo ${business.owner}, pengingat dari Pindai 🔔\nTagihan *${entry.supplier}*${ref} sebesar *${amount}* jatuh tempo ${when(entry, on, lang)}.${bank}\nBalas *LUNAS* kalau sudah dibayar.`
    : `Hi ${business.owner}, a reminder from Pindai 🔔\nThe bill from *${entry.supplier}*${ref} for *${amount}* is due ${when(entry, on, lang)}.${bank}\nReply *PAID* once it's settled.`;
}

export function weeklyText(entries: Entry[], on: string, lang: Lang): string {
  const open = entries.filter((entry) => outstanding(entry) > 0 && entry.dueDate && !entry.paidOn);
  const week = open.filter((entry) => diffDays(on, entry.dueDate!) <= 7);
  const late = open.filter((entry) => diffDays(on, entry.dueDate!) < 0);
  const sum = (list: Entry[]) => rupiah(list.reduce((s, e) => s + outstanding(e), 0));
  return lang === "id"
    ? `Selamat pagi ${business.owner} ☀️ Rangkuman Senin dari Pindai:\n• Jatuh tempo 7 hari ke depan: *${week.length} tagihan, ${sum(week)}*\n• Terlambat: *${late.length}* (${sum(late)})\n• Total hutang berjalan: ${sum(open)}\nDetail lengkap ada di Pindai.`
    : `Good morning ${business.owner} ☀️ Pindai's Monday summary:\n• Due in the next 7 days: *${week.length} bills, ${sum(week)}*\n• Overdue: *${late.length}* (${sum(late)})\n• All open bills: ${sum(open)}\nFull details in Pindai.`;
}

/** Upcoming WhatsApp reminders from now on, soonest first. */
export function upcomingReminders(entries: Entry[], settings: ReminderSettings, today: string, lang: Lang, now = Date.now(), limit = 8): Reminder[] {
  const passedToday = minutesWib(now) >= settings.hour * 60;
  const first = passedToday ? addDays(today, 1) : today;
  const out: Reminder[] = [];
  for (const entry of entries) {
    const status = dueStatus(entry, today);
    if (status.status === "paid") continue;
    const due = entry.dueDate!;
    const plan: [Reminder["kind"], string][] = [];
    if (settings.before3) plan.push(["before3", addDays(due, -3)]);
    if (settings.before1) plan.push(["before1", addDays(due, -1)]);
    if (settings.onDay) plan.push(["onDay", due]);
    if (settings.overdue) plan.push(["overdue", diffDays(due, first) > 0 ? first : addDays(due, 1)]);
    for (const [kind, on] of plan) {
      if (diffDays(first, on) < 0 || diffDays(first, on) > 21) continue;
      if (kind === "overdue" && diffDays(due, on) <= 0) continue;
      out.push({ id: `${entry.id}:${kind}`, on, kind, entryId: entry.id, text: reminderText(entry, on, lang) });
    }
  }
  if (settings.weekly) {
    const monday = addDays(first, (8 - weekday(first)) % 7);
    out.push({ id: `weekly:${monday}`, on: monday, kind: "weekly", text: weeklyText(entries, monday, lang) });
  }
  return out.sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : a.kind === "weekly" ? -1 : 0)).slice(0, limit);
}
