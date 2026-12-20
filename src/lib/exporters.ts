import { dueStatus, outstanding } from "./checks.ts";
import type { Entry, Lang } from "./types.ts";

const CATEGORY_ID: Record<string, string> = { bahan: "Bahan baku", kemasan: "Kemasan", utilitas: "Gas & utilitas", operasional: "Operasional", lainnya: "Lainnya" };

const cell = (value: string | number) => {
  const text = String(value);
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Ledger as CSV for Excel (semicolon-separated, as Indonesian Excel expects). */
export function ledgerCsv(entries: Entry[], today: string): string {
  const head = ["Tanggal", "Supplier", "No. nota", "Kategori", "Jenis", "Total", "Sudah dibayar", "Sisa", "Jatuh tempo", "Status", "Dibaca oleh", "Barang"];
  const rows = entries.map((entry) => {
    const status = dueStatus(entry, today).status;
    return [
      entry.date,
      entry.supplier,
      entry.number,
      CATEGORY_ID[entry.category] ?? entry.category,
      entry.docType,
      entry.total,
      entry.total - outstanding(entry),
      outstanding(entry),
      entry.dueDate ?? "",
      status === "paid" ? "Lunas" : status === "overdue" ? "Terlambat" : "Belum lunas",
      entry.source,
      entry.items.map((item) => `${item.qty} ${item.unit} ${item.name} @${item.price}`).join(" | "),
    ];
  });
  return "\ufeff" + [head, ...rows].map((row) => row.map(cell).join(";")).join("\r\n");
}

const icsDate = (iso: string) => iso.replace(/-/g, "");
const icsText = (value: string) => value.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");

/** One all-day calendar event per open bill, with alarms 3 days and 1 day before. */
export function billsIcs(entries: Entry[], lang: Lang, now = Date.now()): string {
  const stamp = new Date(now).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const events = entries
    .filter((entry) => entry.dueDate && outstanding(entry) > 0)
    .map((entry) => {
      const next = new Date(Date.parse(`${entry.dueDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
      const title = lang === "id" ? `Bayar ${entry.supplier}: Rp ${outstanding(entry).toLocaleString("id-ID")}` : `Pay ${entry.supplier}: Rp ${outstanding(entry).toLocaleString("id-ID")}`;
      const desc = [entry.number && `No. ${entry.number}`, entry.bank && `${entry.bank.name} ${entry.bank.account} a.n. ${entry.bank.holder}`].filter(Boolean).join("\n");
      const alarm = (trigger: string) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(title)}`, `TRIGGER:${trigger}`, "END:VALARM"];
      return [
        "BEGIN:VEVENT",
        `UID:${entry.id}@pindai`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${icsDate(entry.dueDate!)}`,
        `DTEND;VALUE=DATE:${icsDate(next)}`,
        `SUMMARY:${icsText(title)}`,
        `DESCRIPTION:${icsText(desc)}`,
        ...alarm("-P3DT-8H"),
        ...alarm("-PT16H"),
        "END:VEVENT",
      ].join("\r\n");
    });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pindai//Jatuh tempo//ID", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].join("\r\n");
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
