"use client";

import { useMemo, useState } from "react";
import { business } from "@/data/business";
import { dueStatus, outstanding } from "@/lib/checks";
import type { DueStatus } from "@/lib/checks";
import { billsIcs, download } from "@/lib/exporters";
import { fmtDate, monthName, rupiah, rupiahShort } from "@/lib/format";
import type { Key } from "@/lib/i18n";
import { reminderText, upcomingReminders } from "@/lib/reminders";
import type { ReminderSettings } from "@/lib/reminders";
import type { Ledger } from "@/lib/store";
import type { Entry } from "@/lib/types";
import { IconBell, IconCalendar, IconCheck, IconCopy, IconWa, useT } from "./ui";

const GROUPS: Exclude<DueStatus, "paid">[] = ["overdue", "today", "soon", "later"];

function WaText({ text }: { text: string }) {
  // WhatsApp-style *bold*.
  return (
    <>
      {text.split("\n").map((line, i) => (
        <span key={i} className="wa-line">
          {line.split(/(\*[^*]+\*)/g).map((part, j) => (part.startsWith("*") && part.endsWith("*") ? <b key={j}>{part.slice(1, -1)}</b> : part))}
        </span>
      ))}
    </>
  );
}

function Bill({ entry, today, highlight, onPaid }: { entry: Entry; today: string; highlight: boolean; onPaid: () => void }) {
  const { t, lang } = useT();
  const [copied, setCopied] = useState(false);
  const status = dueStatus(entry, today);
  const left = outstanding(entry);
  const chip = status.status === "overdue" ? t("chipLate", { n: -status.days }) : status.status === "today" ? t("chipToday") : t("chipDays", { n: status.days });
  const wa = `https://wa.me/?text=${encodeURIComponent(reminderText(entry, today, lang))}`;
  return (
    <article className={`bill s-${status.status}${highlight ? " highlight" : ""}`}>
      <div className="bill-date">
        <b>{entry.dueDate!.slice(8, 10)}</b>
        <span>{monthName(Number(entry.dueDate!.slice(5, 7)) - 1, lang)}</span>
      </div>
      <div className="bill-main">
        <div className="bill-top">
          <h3>{entry.supplier}</h3>
          <span className={`chip ${status.status === "overdue" ? "bad" : status.status === "today" ? "warn" : "info"}`}>{chip}</span>
        </div>
        <p className="muted">
          {entry.number && <span className="mono">{entry.number} · </span>}
          {fmtDate(entry.date, lang, { year: false })} → {t("dueOn", { date: fmtDate(entry.dueDate!, lang, { day: true, year: false }) })}
        </p>
        {entry.bank && (
          <p className="bill-bank">
            <span>
              {entry.bank.name} <b className="mono">{entry.bank.account}</b> a.n. {entry.bank.holder}
            </span>
            <button
              type="button"
              className="link-btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(entry.bank!.account.replace(/\s/g, ""));
                } catch {
                  // Browser menolak akses clipboard: jangan tampilkan "Tersalin".
                  return;
                }
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
            >
              {copied ? <IconCheck size={14} /> : <IconCopy size={14} />} {copied ? t("copied") : t("copyAccount")}
            </button>
          </p>
        )}
      </div>
      <div className="bill-side">
        <b className="bill-amount num">{rupiah(left)}</b>
        {entry.paidAmount > 0 && <small className="muted">DP {rupiahShort(entry.paidAmount, lang)}</small>}
        <div className="bill-actions">
          <a className="btn tiny ghost" href={wa} target="_blank" rel="noopener noreferrer">
            <IconWa size={15} /> {t("remindWa")}
          </a>
          <button type="button" className="btn tiny primary" onClick={onPaid}>
            <IconCheck size={15} /> {t("markPaid")}
          </button>
        </div>
      </div>
    </article>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
      {label}
    </label>
  );
}

export function Dues({ ledger, highlight, onToast }: { ledger: Ledger; highlight: string | null; onToast: (text: string, undo?: () => void) => void }) {
  const { t, lang } = useT();
  const { entries, today, settings } = ledger;
  const open = useMemo(
    () =>
      entries
        .filter((entry) => entry.dueDate && outstanding(entry) > 0)
        .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : a.dueDate! > b.dueDate! ? 1 : outstanding(b) - outstanding(a))),
    [entries],
  );
  const groups = GROUPS.map((group) => ({ group, items: open.filter((entry) => dueStatus(entry, today).status === group) })).filter((g) => g.items.length);
  const week = open.filter((entry) => dueStatus(entry, today).days <= 7);
  const weekSum = week.reduce((s, e) => s + outstanding(e), 0);
  const total = open.reduce((s, e) => s + outstanding(e), 0);
  const queue = useMemo(() => upcomingReminders(entries, settings, today, lang), [entries, settings, today, lang]);
  const hourText = `${String(settings.hour).padStart(2, "0")}.00`;
  const set = (patch: Partial<ReminderSettings>) => ledger.setSettings({ ...settings, ...patch });

  return (
    <section className="dues" aria-label={t("tabDues")}>
      <div className="dues-hero">
        <div>
          <h2>{weekSum ? t("duesHeadline", { amount: rupiah(weekSum) }) : t("duesHeadlineNone")}</h2>
          <p>{t("duesSub", { n: open.length, amount: rupiah(total) })}</p>
        </div>
        <button type="button" className="btn ghost" onClick={() => download(`jatuh-tempo-${today}.ics`, billsIcs(open, lang), "text/calendar;charset=utf-8")} disabled={!open.length}>
          <IconCalendar size={16} /> {t("addCalendar")}
        </button>
      </div>

      <div className="dues-grid">
        <div className="bills">
          {groups.length === 0 && <p className="panel pad">{t("allPaid")}</p>}
          {groups.map(({ group, items }) => (
            <div key={group} className={`bill-group g-${group}`}>
              <h3 className="group-title">
                {t(`g_${group}` as Key)} <span>{items.length} · {rupiah(items.reduce((s, e) => s + outstanding(e), 0))}</span>
              </h3>
              {items.map((entry) => (
                <Bill
                  key={entry.id}
                  entry={entry}
                  today={today}
                  highlight={highlight === entry.id}
                  onPaid={() => {
                    ledger.markPaid(entry.id, today);
                    onToast(t("toastPaid", { supplier: entry.supplier }), () => ledger.unmarkPaid(entry.id));
                  }}
                />
              ))}
            </div>
          ))}
        </div>

        <aside className="remind">
          <div className="panel">
            <div className="panel-title">
              <h2>
                <IconBell size={18} /> {t("settingsTitle")}
              </h2>
              <span>{t("settingsSub", { owner: business.owner, hour: hourText })}</span>
            </div>
            <div className="toggles">
              <Toggle label={t("s_before3")} on={settings.before3} onChange={(v) => set({ before3: v })} />
              <Toggle label={t("s_before1")} on={settings.before1} onChange={(v) => set({ before1: v })} />
              <Toggle label={t("s_onDay")} on={settings.onDay} onChange={(v) => set({ onDay: v })} />
              <Toggle label={t("s_overdue")} on={settings.overdue} onChange={(v) => set({ overdue: v })} />
              <Toggle label={t("s_weekly")} on={settings.weekly} onChange={(v) => set({ weekly: v })} />
              <label className="hour">
                {t("s_hour")}
                <select className="in" value={settings.hour} onChange={(e) => set({ hour: Number(e.target.value) })}>
                  {[6, 7, 8, 9, 10, 12, 16, 19].map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, "0")}.00
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <div className="panel phone">
            <div className="panel-title">
              <h2>{t("queueTitle")}</h2>
              <span>{t("queueSub", { owner: business.owner })}</span>
            </div>
            <div className="wa-screen">
              <div className="wa-bar">
                <span className="wa-avatar">P</span>
                <div>
                  <b>Pindai</b>
                  <small>{t("sent")}</small>
                </div>
              </div>
              <div className="wa-body">
                {queue.length === 0 && <p className="muted pad">{t("queueEmpty")}</p>}
                {queue.map((reminder) => (
                  <div key={reminder.id} className={`wa-msg k-${reminder.kind}`}>
                    <span className="wa-when">
                      {fmtDate(reminder.on, lang, { day: true, year: false })} · {hourText}
                    </span>
                    <p>
                      <WaText text={reminder.text} />
                    </p>
                  </div>
                ))}
              </div>
            </div>
            <p className="small muted">{t("queueNote")}</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
