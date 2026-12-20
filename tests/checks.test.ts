import { test } from "node:test";
import assert from "node:assert/strict";
import { sampleExtract, samples } from "../src/data/samples.ts";
import { checkMath, dueStatus, findDuplicate, priceChanges, similarity, taxRate } from "../src/lib/checks.ts";
import { seedEntries } from "../src/lib/seed.ts";
import type { Entry } from "../src/lib/types.ts";

const TODAY = "2026-12-20";
const sample = (id: string) => sampleExtract(samples.find((s) => s.id === id)!, TODAY);
const asEntry = (data: ReturnType<typeof sample>, id = "x"): Entry => ({ ...data, id, source: "sample", savedAt: 0, paidOn: null });

test("checkMath finds a wrong line", () => {
  const data = sample("faktur-sumber");
  data.items[1] = { ...data.items[1]!, total: 900_000 };
  const math = checkMath(data);
  assert.equal(math.ok, false);
  assert.deepEqual(math.lines.map((l) => l.index), [1]);
});

test("taxRate recognises 11% VAT after discount", () => {
  assert.equal(taxRate(sample("faktur-kemasan")), 0.11);
  assert.equal(taxRate(sample("nota-darmi")), null);
});

test("duplicates: same supplier and number, even when spelt differently", () => {
  const data = sample("nota-ayam");
  const saved = asEntry({ ...data, supplier: "Ayam Segar Sleman, UD" });
  assert.ok(findDuplicate(data, [saved]));
  assert.equal(findDuplicate(sample("nota-darmi"), [saved]), undefined);
});

test("similarity ignores CV/PT/UD and 'cabe' vs 'cabai'", () => {
  assert.equal(similarity("CV Sumber Pangan Makmur", "Sumber Pangan Makmur"), 1);
  assert.ok(similarity("Cabe rawit", "Cabai rawit") >= 0.75);
});

test("price changes: chilli and eggs went up against the last 30 days", () => {
  const seed = seedEntries(TODAY);
  const chilli = priceChanges(sample("nota-darmi"), seed).find((p) => p.name === "Cabai rawit");
  assert.ok(chilli && chilli.pct > 0.08, `chilli ${chilli?.pct}`);
  const eggs = priceChanges(sample("struk-gede"), seed).find((p) => p.name === "Telur ayam");
  assert.ok(eggs && eggs.pct > 0.05, `eggs ${eggs?.pct}`);
});

test("dueStatus", () => {
  const base = { total: 100, paidAmount: 0, paidOn: null };
  assert.deepEqual(dueStatus({ ...base, dueDate: "2026-12-18" }, TODAY), { status: "overdue", days: -2 });
  assert.deepEqual(dueStatus({ ...base, dueDate: TODAY }, TODAY), { status: "today", days: 0 });
  assert.equal(dueStatus({ ...base, dueDate: "2026-12-25" }, TODAY).status, "soon");
  assert.equal(dueStatus({ ...base, dueDate: "2027-01-25" }, TODAY).status, "later");
  assert.equal(dueStatus({ ...base, dueDate: "2026-12-18", paidOn: "2026-12-17" }, TODAY).status, "paid");
  assert.equal(dueStatus({ ...base, paidAmount: 100, dueDate: null }, TODAY).status, "paid");
});
