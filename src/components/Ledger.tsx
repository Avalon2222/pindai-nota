"use client";

import { useMemo, useState } from "react";
import { sampleById } from "@/data/samples";
import { bySupplier, kpis, priceMovers, weekly } from "@/lib/analytics";
import { dueStatus, outstanding } from "@/lib/checks";
import { download, ledgerCsv } from "@/lib/exporters";
import { fmtDate, qtyText, rupiah, rupiahShort, thousands } from "@/lib/format";
import { catKey, srcKey } from "@/lib/i18n";
import { renderReceipt } from "@/lib/receipt-svg";
import type { Ledger as LedgerStore } from "@/lib/store";
import { CATEGORIES } from "@/lib/types";
import type { Category, Entry } from "@/lib/types";
import { IconDownload, IconSearch, IconTrendDown, IconTrendUp, IconX, useT } from "./ui";

export const CAT_COLOR: Record<Category, string> = { bahan: "var(--c1)", kemasan: "var(--c2)", utilitas: "var(--c3)", operasional: "var(--c4)", lainnya: "var(--c5)" };

export function StatusChip({ entry, today }: { entry: Entry; today: string }) {
  const { t } = useT();
  const status = dueStatus(entry, today);
  if (status.status === "paid") return <span className="chip ok">{t("st_paid")}</span>;
  if (status.status === "overdue") return <span className="chip bad">{t("st_overdue", { n: -status.days })}</span>;
  if (status.status === "today") return <span className="chip warn">{t("st_today")}</span>;
  return <span className="chip info">{status.days <= 7 ? t("st_soon", { n: status.days }) : t("st_open")}</span>;
}

function WeeklyChart({ entries, today }: { entries: Entry[]; today: string }) {
  const { t, lang } = useT();
  const bars = useMemo(() => weekly(entries, today), [entries, today]);
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...bars.map((b) => b.total), 1);
  const nice = Math.ceil(max / 2_000_000) * 2_000_000;
  const H = 200;
  return (
    <div className="chart" onMouseLeave={() => setActive(null)}>
      <div className="chart-y" aria-hidden="true">
        {[1, 0.5, 0].map((f) => (
          <span key={f} style={{ bottom: `${f * 100}%` }}>
            {rupiahShort(nice * f, lang)}
          </span>
        ))}
      </div>
      <div className="chart-bars" style={{ height: H }}>
        {[1, 0.5].map((f) => (
          <i key={f} className="gridline" style={{ bottom: `${f * 100}%` }} />
        ))}
        {bars.map((bar, index) => (
          <button
            type="button"
            key={bar.start}
            className={`bar${active === index ? " active" : ""}${index === bars.length - 1 ? " current" : ""}`}
            onMouseEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onClick={() => setActive(active === index ? null : index)}
            aria-label={`${t("chartWeekOf", { date: fmtDate(bar.start, lang, { year: false }) })}: ${rupiah(bar.total)}`}
          >
            <span className="bar-stack" style={{ height: `${(bar.total / nice) * 100}%` }}>
              {CATEGORIES.filter((c) => bar.byCategory[c] > 0).map((c) => (
                <span key={c} style={{ flexGrow: bar.byCategory[c], background: CAT_COLOR[c] }} />
              ))}
            </span>
            <span className="bar-x">{fmtDate(bar.start, lang, { year: false })}</span>
            {active === index && (
              <span className={`tip${index > bars.length - 3 ? " left" : ""}`} role="tooltip">
                <b>{t("chartWeekOf", { date: fmtDate(bar.start, lang, { year: false }) })}</b>
                <strong>{rupiah(bar.total)}</strong>
                {CATEGORIES.filter((c) => bar.byCategory[c] > 0).map((c) => (
                  <span key={c}>
                    <i style={{ background: CAT_COLOR[c] }} />
                    {t(catKey(c))} <em>{rupiahShort(bar.byCategory[c], lang)}</em>
                  </span>
                ))}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="chart-sum">
        <div>
          <span>{lang === "id" ? "Total 8 minggu" : "8-week total"}</span>
          <b>{rupiahShort(bars.reduce((s, b) => s + b.total, 0), lang)}</b>
        </div>
        <div>
          <span>{lang === "id" ? "Rata-rata / minggu" : "Average / week"}</span>
          <b>{rupiahShort(bars.slice(0, -1).reduce((s, b) => s + b.total, 0) / Math.max(1, bars.length - 1), lang)}</b>
        </div>
        <div>
          <span>{lang === "id" ? "Porsi bahan baku" : "Ingredients share"}</span>
          <b>{Math.round((bars.reduce((s, b) => s + b.byCategory.bahan, 0) / Math.max(1, bars.reduce((s, b) => s + b.total, 0))) * 100)}%</b>
        </div>
      </div>
      <div className="legend">
        {CATEGORIES.filter((c) => bars.some((b) => b.byCategory[c] > 0)).map((c) => (
          <span key={c}>
            <i style={{ background: CAT_COLOR[c] }} />
            {t(catKey(c))}
          </span>
        ))}
      </div>
    </div>
  );
}

export function EntryDrawer({ entry, today, onClose, onPaid, onUnpaid, onRemove }: { entry: Entry; today: string; onClose: () => void; onPaid: () => void; onUnpaid: () => void; onRemove?: () => void }) {
  const { t, lang } = useT();
  const sample = entry.sampleId ? sampleById(entry.sampleId) : undefined;
  const rendered = useMemo(() => (sample ? renderReceipt(sample, entry.date === today ? today : todayFor(sample.daysAgo, entry.date)) : null), [sample, entry.date, today]);
  const left = outstanding(entry);
  return (
    <div className="drawer-back" onClick={onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={t("detail")} onClick={(e) => e.stopPropagation()}>
        <header>
          <div>
            <small>{t("detail")}</small>
            <h3>{entry.supplier}</h3>
            <p className="muted">
              {entry.number && <span className="mono">{entry.number} · </span>}
              {fmtDate(entry.date, lang, { day: true })} · {t(catKey(entry.category))} · {t(srcKey(entry.source))}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t("close")} autoFocus>
            <IconX />
          </button>
        </header>
        {rendered ? <div className="drawer-paper" dangerouslySetInnerHTML={{ __html: rendered.svg }} /> : entry.thumb ? <img className="drawer-paper" src={entry.thumb} alt="" /> : null}
        <div className="drawer-items">
          {entry.items.map((item, i) => (
            <div key={i}>
              <span>
                {item.name} <small className="muted">{qtyText(item.qty, lang)} {item.unit} × {thousands(item.price)}</small>
              </span>
              <b className="num">{thousands(item.total)}</b>
            </div>
          ))}
          {entry.discount > 0 && (
            <div className="muted">
              <span>{t("f_discount")}</span>
              <b className="num">−{thousands(entry.discount)}</b>
            </div>
          )}
          {entry.tax > 0 && (
            <div className="muted">
              <span>{t("f_tax")}</span>
              <b className="num">{thousands(entry.tax)}</b>
            </div>
          )}
          <div className="sum">
            <span>{t("f_total")}</span>
            <b className="num">{rupiah(entry.total)}</b>
          </div>
          {entry.dueDate && (
            <div className="sum">
              <span>
                {t("f_remaining")} · {t("dueOn", { date: fmtDate(entry.dueDate, lang) })}
              </span>
              <b className="num">{rupiah(left)}</b>
            </div>
          )}
        </div>
        <footer>
          <StatusChip entry={entry} today={today} />
          <span className="grow" />
          {onRemove && (
            <button type="button" className="btn ghost tiny" onClick={onRemove}>
              {t("remove")}
            </button>
          )}
          {entry.dueDate && (entry.paidOn ? (
            <button type="button" className="btn tiny ghost" onClick={onUnpaid}>
              {t("undo")}
            </button>
          ) : left > 0 ? (
            <button type="button" className="btn primary" onClick={onPaid}>
              {t("markPaid")}
            </button>
          ) : null)}
        </footer>
      </aside>
    </div>
  );
}

/** The sample's paper as it looked on the day it was scanned. */
function todayFor(daysAgo: number, date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + daysAgo);
  return d.toISOString().slice(0, 10);
}

export function Ledger({ ledger, onToast }: { ledger: LedgerStore; onToast: (text: string, undo?: () => void) => void }) {
  const { t, lang } = useT();
  const { entries, today } = ledger;
  const k = useMemo(() => kpis(entries, today), [entries, today]);
  const suppliers = useMemo(() => bySupplier(entries, today).slice(0, 6), [entries, today]);
  const movers = useMemo(() => priceMovers(entries, today), [entries, today]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  const [limit, setLimit] = useState(12);
  const [open, setOpen] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => (!category || entry.category === category) && (!q || `${entry.supplier} ${entry.number} ${entry.items.map((i) => i.name).join(" ")}`.toLowerCase().includes(q)));
  }, [entries, query, category]);

  const change = k.spentPrevSameDays ? (k.spentMonth - k.spentPrevSameDays) / k.spentPrevSameDays : 0;
  const topSupplier = suppliers[0]?.total ?? 1;
  const openEntry = entries.find((entry) => entry.id === open);

  return (
    <section className="ledger" aria-label={t("tabLedger")}>
      <div className="kpis">
        <div className="kpi">
          <span>{t("kpiSpent")}</span>
          <b>{rupiahShort(k.spentMonth, lang)}</b>
          <small className={change > 0 ? "up" : "down"}>{t("kpiSpentVs", { pct: `${change > 0 ? "+" : ""}${Math.round(change * 100)}%` })}</small>
        </div>
        <div className="kpi">
          <span>{t("kpiOpen")}</span>
          <b>{rupiahShort(k.open, lang)}</b>
          <small>{t("kpiOpenDesc", { n: k.openCount, m: k.openSuppliers })}</small>
        </div>
        <div className="kpi warn">
          <span>{t("kpiWeek")}</span>
          <b>{rupiahShort(k.dueWeek, lang)}</b>
          <small>{t("kpiWeekDesc", { n: k.dueWeekCount })}</small>
        </div>
        <div className={`kpi${k.overdueCount ? " bad" : ""}`}>
          <span>{t("kpiLate")}</span>
          <b>{rupiahShort(k.overdue, lang)}</b>
          <small>{k.overdueCount ? t("kpiLateDesc", { n: k.overdueCount }) : t("kpiLateNone")}</small>
        </div>
        <div className="kpi">
          <span>{t("kpiReceipts")}</span>
          <b>{k.receiptsMonth}</b>
          <small>{t("kpiReceiptsDesc", { min: k.receiptsMonth * 4 })}</small>
        </div>
      </div>

      <div className="ledger-grid">
        <div className="panel">
          <div className="panel-title">
            <h2>{t("chartTitle")}</h2>
            <span>{t("chartSub")}</span>
          </div>
          <WeeklyChart entries={entries} today={today} />
        </div>
        <div className="panel">
          <div className="panel-title">
            <h2>{t("suppliersTitle")}</h2>
            <span>{t("suppliersSub")}</span>
          </div>
          <ul className="supplier-list">
            {suppliers.map((row) => (
              <li key={row.supplier}>
                <div>
                  <b>{row.supplier}</b>
                  <small>
                    {t("receipts", { n: row.count })}
                    {row.open > 0 && <> · <em>{t("openShort", { amount: rupiahShort(row.open, lang) })}</em></>}
                  </small>
                </div>
                <span className="num">{rupiahShort(row.total, lang)}</span>
                <i className="meter" style={{ width: `${(row.total / topSupplier) * 100}%` }} />
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <div className="panel-title">
            <h2>{t("moversTitle")}</h2>
            <span>{t("moversSub")}</span>
          </div>
          <ul className="movers">
            {movers.map((m) => (
              <li key={m.name}>
                <span className={`mv-ico ${m.pct > 0 ? "up" : "down"}`}>{m.pct > 0 ? <IconTrendUp size={16} /> : <IconTrendDown size={16} />}</span>
                <div>
                  <b>{m.name}</b>
                  <small>
                    {rupiah(m.before)} → {rupiah(m.now)}/{m.unit}
                  </small>
                </div>
                <span className={`pct ${m.pct > 0 ? "up" : "down"}`}>
                  {m.pct > 0 ? "+" : ""}
                  {Math.round(m.pct * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="panel table-panel">
        <div className="panel-title wrap">
          <h2>{t("tableTitle")}</h2>
          <div className="table-tools">
            <label className="search">
              <IconSearch size={16} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search")} aria-label={t("search")} />
            </label>
            <select className="in" value={category} onChange={(e) => setCategory(e.target.value as Category | "")} aria-label={t("col_category")}>
              <option value="">{t("allCategories")}</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(catKey(c))}
                </option>
              ))}
            </select>
            <button type="button" className="btn ghost" onClick={() => download(`buku-kas-dapur-lumbung-${today}.csv`, ledgerCsv(filtered, today), "text/csv;charset=utf-8")}>
              <IconDownload size={16} /> {t("exportCsv")}
            </button>
          </div>
        </div>
        <div className="entries" role="table">
          <div className="er er-th" role="row">
            <span role="columnheader">{t("col_date")}</span>
            <span role="columnheader">{t("col_supplier")}</span>
            <span role="columnheader">{t("col_category")}</span>
            <span role="columnheader" className="num">{t("col_total")}</span>
            <span role="columnheader">{t("col_status")}</span>
            <span role="columnheader">{t("col_source")}</span>
          </div>
          {filtered.slice(0, limit).map((entry) => (
            <button type="button" className={`er${entry.source !== "seed" ? " fresh" : ""}`} role="row" key={entry.id} onClick={() => setOpen(entry.id)}>
              <span role="cell" className="c-date">{fmtDate(entry.date, lang, { year: false })}</span>
              <span role="cell" className="c-sup">
                <b>{entry.supplier}</b>
                <small>{entry.items.slice(0, 3).map((i) => i.name).join(", ")}{entry.items.length > 3 ? "…" : ""}</small>
              </span>
              <span role="cell" className="c-cat">
                <i style={{ background: CAT_COLOR[entry.category] }} />
                {t(catKey(entry.category))}
              </span>
              <span role="cell" className="c-total num">{rupiah(entry.total)}</span>
              <span role="cell" className="c-status">
                <StatusChip entry={entry} today={today} />
              </span>
              <span role="cell" className="c-src">
                <span className={`src s-${entry.source}`}>{t(srcKey(entry.source))}</span>
              </span>
            </button>
          ))}
          {filtered.length === 0 && <p className="muted pad">{t("noResults")}</p>}
        </div>
        {filtered.length > limit && (
          <button type="button" className="btn ghost wide" onClick={() => setLimit(limit + 20)}>
            {t("showMore")} ({filtered.length - limit})
          </button>
        )}
      </div>

      {openEntry && (
        <EntryDrawer
          entry={openEntry}
          today={today}
          onClose={() => setOpen(null)}
          onPaid={() => {
            ledger.markPaid(openEntry.id, today);
            onToast(t("toastPaid", { supplier: openEntry.supplier }), () => ledger.unmarkPaid(openEntry.id));
          }}
          onUnpaid={() => ledger.unmarkPaid(openEntry.id)}
          onRemove={
            openEntry.source !== "seed"
              ? () => {
                  ledger.remove(openEntry.id);
                  setOpen(null);
                  onToast(t("toastRemoved"));
                }
              : undefined
          }
        />
      )}
    </section>
  );
}
