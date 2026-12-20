import { test } from "node:test";
import assert from "node:assert/strict";
import { bySupplier, kpis, priceMovers, weekly } from "../src/lib/analytics.ts";
import { checkMath, dueStatus } from "../src/lib/checks.ts";
import { billsIcs, ledgerCsv } from "../src/lib/exporters.ts";
import { diffDays } from "../src/lib/format.ts";
import { upcomingReminders, defaultSettings } from "../src/lib/reminders.ts";
import { seedEntries } from "../src/lib/seed.ts";

const TODAY = "2026-12-20";
const seed = seedEntries(TODAY);

test("seed history is the same for the same day and adds up", () => {
  assert.deepEqual(seedEntries(TODAY), seed);
  assert.ok(seed.length > 80);
  for (const entry of seed) {
    assert.ok(checkMath(entry).ok, entry.id);
    assert.ok(diffDays(entry.date, TODAY) >= 1, entry.id);
    assert.ok(entry.paidAmount <= entry.total);
  }
  assert.equal(new Set(seed.map((e) => e.id)).size, seed.length);
});

test("seed has open, overdue and paid bills", () => {
  const statuses = seed.map((entry) => dueStatus(entry, TODAY).status);
  assert.ok(statuses.includes("overdue"));
  assert.ok(statuses.filter((s) => s === "soon" || s === "today").length >= 2);
  assert.ok(statuses.filter((s) => s === "paid").length > seed.length / 2);
});

test("kpis, weekly bars, suppliers, movers", () => {
  const k = kpis(seed, TODAY);
  assert.ok(k.spentMonth > 0 && k.open > 0 && k.openCount > 0);
  const bars = weekly(seed, TODAY);
  assert.equal(bars.length, 8);
  assert.equal(bars[7]!.start, "2026-12-14");
  assert.ok(bars.slice(0, 7).every((bar) => bar.total > 0));
  assert.equal(bySupplier(seed, TODAY)[0]!.supplier.length > 0, true);
  const movers = priceMovers(seed, TODAY);
  assert.ok(movers.length >= 3);
  assert.ok(movers.some((m) => m.name === "Cabai rawit" && m.pct > 0.2));
});

test("reminders: soonest first, nothing for paid bills, Monday summary", () => {
  const now = Date.parse("2026-12-20T05:00:00Z"); // 12:00 WIB, after the 08:00 send time
  const list = upcomingReminders(seed, defaultSettings, TODAY, "id", now, 50);
  assert.ok(list.length > 3);
  assert.ok(list.every((r, i) => i === 0 || list[i - 1]!.on <= r.on));
  assert.ok(list.every((r) => r.on > TODAY), "today's 08:00 slot has passed");
  assert.ok(list.some((r) => r.kind === "weekly" && r.on === "2026-12-21"));
  const paidIds = new Set(seed.filter((e) => dueStatus(e, TODAY).status === "paid").map((e) => e.id));
  assert.ok(list.every((r) => !r.entryId || !paidIds.has(r.entryId)));
  const sample = list.find((r) => r.kind === "before1");
  if (sample) assert.match(sample.text, /\*besok\*/);
});

test("exports", () => {
  const csv = ledgerCsv(seed, TODAY);
  assert.ok(csv.startsWith("\ufeffTanggal;Supplier;"));
  assert.equal(csv.split("\r\n").length, seed.length + 1);
  const open = seed.filter((e) => dueStatus(e, TODAY).status !== "paid");
  const ics = billsIcs(open, "id", Date.parse("2026-12-20T05:00:00Z"));
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, open.length);
  assert.match(ics, /TRIGGER:-P3DT-8H/);
});
