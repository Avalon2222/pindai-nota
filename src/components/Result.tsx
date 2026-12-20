"use client";

import { useMemo } from "react";
import { business } from "@/data/business";
import { checkMath, dueStatus, findDuplicate, priceChanges } from "@/lib/checks";
import { fmtDate, qtyText, rupiah, slashDate, thousands } from "@/lib/format";
import { catKey } from "@/lib/i18n";
import type { Key } from "@/lib/i18n";
import { owed } from "@/lib/money";
import { parseAmount, parseQty } from "@/lib/normalize";
import { CATEGORIES } from "@/lib/types";
import type { Entry, Extract, FieldKey, Item, ReadMode } from "@/lib/types";
import { IconAlert, IconBell, IconCheck, IconCopyDoc, IconShield, IconSparkle, IconTrendDown, IconTrendUp, IconWa, useT } from "./ui";

type Props = {
  data: Extract;
  mode: ReadMode;
  model?: string;
  ms: number;
  note?: string;
  entries: Entry[];
  today: string;
  hour: number;
  saved: boolean;
  onChange: (data: Extract) => void;
  onSave: () => void;
  onScanOther: () => void;
  onSeeDues: () => void;
};

const LOW = 0.75;

function Field({ label, field, data, children, wide }: { label: string; field?: FieldKey; data: Extract; children: React.ReactNode; wide?: boolean }) {
  const { t } = useT();
  const low = field && (data.confidence[field] ?? 1) < LOW;
  return (
    <div className={`field${wide ? " wide" : ""}${low ? " low" : ""}`}>
      <span className="field-label">
        {label}
        {low && <em className="low-tag">{t("checkAgain")}</em>}
      </span>
      {children}
    </div>
  );
}

export function useChecks(data: Extract, entries: Entry[]) {
  return useMemo(() => {
    const math = checkMath(data);
    const duplicate = findDuplicate(data, entries);
    const prices = priceChanges(data, entries);
    const known = data.items.some((item) => entries.some((entry) => entry.items.some((line) => line.name.toLowerCase() === item.name.toLowerCase())));
    return { math, duplicate, prices, known };
  }, [data, entries]);
}

export function Result({ data, mode, model, ms, note, entries, today, hour, saved, onChange, onSave, onScanOther, onSeeDues }: Props) {
  const { t, lang } = useT();
  const { math, duplicate, prices, known } = useChecks(data, entries);
  const left = owed(data);
  const due = data.dueDate ? dueStatus({ ...data, paidOn: null }, today) : null;

  const set = (patch: Partial<Extract>) => onChange({ ...data, ...patch });
  const setItem = (index: number, patch: Partial<Item>) => {
    const items = data.items.map((item, i) => {
      if (i !== index) return item;
      const next = { ...item, ...patch };
      if (patch.qty !== undefined || patch.price !== undefined) next.total = Math.round(next.qty * next.price);
      return next;
    });
    onChange({ ...data, items });
  };

  const whenText = (days: number) => (days === 0 ? t("today") : days === 1 ? t("tomorrow") : days < 0 ? t("daysAgo", { n: -days }) : t("inDays", { n: days }));
  const fixLink = `https://wa.me/?text=${encodeURIComponent(
    t("fixMessage", { supplier: data.supplier, business: business.name, number: data.number || "-", date: slashDate(data.date), written: rupiah(data.total), expected: rupiah(math.expectedTotal) }),
  )}`;

  let i = 0;
  const step = () => ({ "--i": i++ }) as React.CSSProperties;

  return (
    <div className="result">
      <div className="result-head reveal" style={step()}>
        <div>
          <span className={`mode-badge m-${mode}`}>
            <IconSparkle size={14} />
            {t(`mode_${mode}` as Key)}
            {model && <span className="mono"> · {model.replace(/^[^/]+\//, "")}</span>}
            {ms >= 100 && <span className="mono"> · {(ms / 1000).toFixed(1)} {t("seconds")}</span>}
          </span>
          {note && <span className="mode-note">{t(`note_${note}` as Key)}</span>}
        </div>
        <span className="doc-chip">{t(`doc_${data.docType}` as Key)}</span>
      </div>

      <div className="fields reveal" style={step()}>
        <Field label={t("f_supplier")} field="supplier" data={data} wide>
          <input className="in big" value={data.supplier} onChange={(e) => set({ supplier: e.target.value })} aria-label={t("f_supplier")} />
        </Field>
        <Field label={t("f_number")} field="number" data={data}>
          <input className="in mono" value={data.number} onChange={(e) => set({ number: e.target.value })} aria-label={t("f_number")} />
        </Field>
        <Field label={t("f_date")} field="date" data={data}>
          <input className="in" type="date" value={data.date} onChange={(e) => e.target.value && set({ date: e.target.value })} aria-label={t("f_date")} />
        </Field>
        <Field label={t("f_category")} data={data}>
          <select className="in" value={data.category} onChange={(e) => set({ category: e.target.value as Extract["category"] })} aria-label={t("f_category")}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(catKey(c))}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className={`items reveal${(data.confidence.items ?? 1) < LOW ? " low" : ""}`} style={step()}>
        <div className="items-head">
          <span>{t("f_items")}</span>
          {(data.confidence.items ?? 1) < LOW && <em className="low-tag">{t("checkAgain")}</em>}
        </div>
        <div className="items-table" role="table">
          <div className="it-row it-th" role="row">
            <span role="columnheader">{t("f_items")}</span>
            <span role="columnheader">{t("f_qty")}</span>
            <span role="columnheader">{t("f_price")}</span>
            <span role="columnheader">{t("f_amount")}</span>
          </div>
          {data.items.map((item, index) => {
            const wrong = math.lines.some((line) => line.index === index);
            const moved = prices.find((p) => p.name === item.name);
            return (
              <div className={`it-row${wrong ? " wrong" : ""}`} role="row" key={index} style={{ animationDelay: `${index * 70}ms` }}>
                <span role="cell" className="it-name">
                  <input className="in" value={item.name} onChange={(e) => setItem(index, { name: e.target.value })} aria-label={t("f_items")} />
                  {moved && <i className={`trend ${moved.pct > 0 ? "up" : "down"}`}>{moved.pct > 0 ? "▲" : "▼"} {Math.round(Math.abs(moved.pct) * 100)}%</i>}
                </span>
                <span role="cell" className="it-qty">
                  <input className="in num" inputMode="decimal" value={qtyText(item.qty, lang)} onChange={(e) => setItem(index, { qty: parseQty(e.target.value) })} aria-label={t("f_qty")} />
                  <small>{item.unit}</small>
                </span>
                <span role="cell">
                  <input className="in num" inputMode="numeric" value={thousands(item.price)} onChange={(e) => setItem(index, { price: parseAmount(e.target.value) })} aria-label={t("f_price")} />
                </span>
                <span role="cell" className="num strong">{thousands(item.total)}</span>
              </div>
            );
          })}
        </div>
        <div className="totals">
          {(data.discount > 0 || data.tax > 0 || data.fees > 0) && (
            <div>
              <span>{t("f_subtotal")}</span>
              <b className="num">{thousands(math.itemsSum)}</b>
            </div>
          )}
          {data.discount > 0 && (
            <div>
              <span>{t("f_discount")}</span>
              <b className="num">−{thousands(data.discount)}</b>
            </div>
          )}
          {data.tax > 0 && (
            <div>
              <span>{t("f_tax")}</span>
              <b className="num">{thousands(data.tax)}</b>
            </div>
          )}
          <div className={`grand${math.ok ? "" : " bad"}`}>
            <span>{t("f_total")}</span>
            <b className="num">
              Rp <input className="in num" inputMode="numeric" value={thousands(data.total)} onChange={(e) => set({ total: parseAmount(e.target.value) })} aria-label={t("f_total")} />
            </b>
          </div>
          {data.paidAmount > 0 && left > 0 && (
            <>
              <div>
                <span>{t("f_paid")}</span>
                <b className="num">−{thousands(data.paidAmount)}</b>
              </div>
              <div className="grand owe">
                <span>{t("f_remaining")}</span>
                <b className="num">Rp {thousands(left)}</b>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="checks">
        <div className={`check reveal ${math.ok ? "ok" : "warn"}`} style={step()}>
          <span className="check-ico">{math.ok ? <IconCheck /> : <IconAlert />}</span>
          <div>
            <b>{math.ok ? t("mathOk") : t("mathBad", { amount: rupiah(Math.abs(math.diff) || math.lines.reduce((s, l) => s + Math.abs(l.written - l.expected), 0)) })}</b>
            <p>
              {math.ok
                ? t("mathOkDesc", { n: data.items.length, extra: [data.discount > 0 && t("f_discount").toLowerCase(), data.tax > 0 && t("f_tax").replace(/ \(.*\)/, "").toLowerCase()].filter(Boolean).map((x) => `, ${x}`).join("") })
                : t("mathBadDesc", { written: rupiah(data.total), expected: rupiah(math.expectedTotal), who: math.diff > 0 ? t("mathOver") : t("mathUnder") })}
            </p>
            {math.lines.map((line) => (
              <p className="mono small" key={line.index}>
                {t("mathLine", { n: line.index + 1, qty: qtyText(data.items[line.index]!.qty, lang), price: thousands(data.items[line.index]!.price), expected: thousands(line.expected), written: thousands(line.written) })}
              </p>
            ))}
            {!math.ok && (
              <div className="check-actions">
                <button type="button" className="btn tiny" onClick={() => set({ total: math.expectedTotal, items: data.items.map((item) => ({ ...item, total: Math.round(item.qty * item.price) })) })}>
                  {t("useExpected")}
                </button>
                <a className="btn tiny ghost" href={fixLink} target="_blank" rel="noopener noreferrer">
                  <IconWa size={15} /> {t("askFix")}
                </a>
              </div>
            )}
          </div>
        </div>

        <div className={`check reveal ${duplicate ? "bad" : "ok"}`} style={step()}>
          <span className="check-ico">{duplicate ? <IconCopyDoc /> : <IconShield />}</span>
          <div>
            <b>{duplicate ? t("dupFound") : t("dupNone")}</b>
            <p>{duplicate ? t("dupFoundDesc", { supplier: duplicate.supplier, number: duplicate.number || "-", date: fmtDate(duplicate.date, lang) }) : t("dupNoneDesc")}</p>
          </div>
        </div>

        <div className={`check reveal ${prices.length ? (prices[0]!.pct > 0 ? "warn" : "ok") : "ok"}`} style={step()}>
          <span className="check-ico">{prices.length && prices[0]!.pct < 0 ? <IconTrendDown /> : <IconTrendUp />}</span>
          <div>
            {prices.length ? (
              <>
                <b>{t(prices[0]!.pct > 0 ? "priceUp" : "priceDown", { item: prices[0]!.name, pct: `${Math.round(prices[0]!.pct * 100)}%` })}</b>
                <p>{t("priceDesc", { price: rupiah(prices[0]!.price), unit: prices[0]!.unit || "pcs", avg: rupiah(prices[0]!.average) })}</p>
                {prices.length > 1 && <p className="small">{t("priceMore", { n: prices.length - 1 })}: {prices.slice(1, 4).map((p) => `${p.name} ${p.pct > 0 ? "+" : ""}${Math.round(p.pct * 100)}%`).join(", ")}</p>}
              </>
            ) : known ? (
              <>
                <b>{t("priceStable")}</b>
                <p>{t("priceStableDesc")}</p>
              </>
            ) : (
              <>
                <b>{t("priceNew")}</b>
                <p>{t("priceNewDesc")}</p>
              </>
            )}
          </div>
        </div>

        <div className={`check reveal ${left > 0 ? (due && due.days < 0 ? "bad" : "info") : "ok"}`} style={step()}>
          <span className="check-ico">{left > 0 ? <IconBell /> : <IconCheck />}</span>
          <div className="grow">
            {left > 0 && data.dueDate && due ? (
              <>
                <b>{t("dueSet", { date: fmtDate(data.dueDate, lang, { day: true }) })}</b>
                <p>{t("dueSetDesc", { when: whenText(due.days), amount: rupiah(left), plan: t("duePlan", { hour: `${String(hour).padStart(2, "0")}.00` }) })}</p>
                <div className="due-edit">
                  <label>
                    <span>{t("f_due")}</span>
                    <input className="in" type="date" value={data.dueDate} min={data.date} onChange={(e) => e.target.value && set({ dueDate: e.target.value })} />
                  </label>
                  {data.bank && (
                    <span className="bank">
                      {t("f_bank")}: <b>{data.bank.name} {data.bank.account}</b> a.n. {data.bank.holder}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <b>{t("duePaid")}</b>
                <p>{t("duePaidDesc")}</p>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="result-actions reveal" style={step()}>
        {saved ? (
          <>
            <span className="saved-pill">
              <IconCheck size={16} /> {t("saved")}
            </span>
            <button type="button" className="btn ghost" onClick={onScanOther}>
              {t("scanOther")}
            </button>
            {left > 0 && (
              <button type="button" className="btn" onClick={onSeeDues}>
                {t("seeDues")}
              </button>
            )}
          </>
        ) : (
          <button type="button" className="btn primary big" onClick={onSave}>
            {t("save")} <span className="mono">· {rupiah(data.total)}</span>
          </button>
        )}
      </div>
    </div>
  );
}
