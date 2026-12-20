import { test } from "node:test";
import assert from "node:assert/strict";
import { guessCategory, normalizeExtract, parseAmount, parseDate } from "../src/lib/normalize.ts";

test("parseAmount reads the ways rupiah is written", () => {
  const cases: [unknown, number][] = [
    ["Rp 1.250.000", 1_250_000],
    ["1,250,000", 1_250_000],
    ["1.250.000,00", 1_250_000],
    ["Rp792.000,-", 792_000],
    ["45rb", 45_000],
    ["1,2jt", 1_200_000],
    ["170.857,50", 170_858],
    [29500, 29_500],
    ["abc", 0],
  ];
  for (const [input, expected] of cases) assert.equal(parseAmount(input), expected, String(input));
});

test("parseDate reads Indonesian date formats", () => {
  assert.equal(parseDate("19/12/2026"), "2026-12-19");
  assert.equal(parseDate("19-12-26"), "2026-12-19");
  assert.equal(parseDate("Tgl : 18/12/2026 07:42"), "2026-12-18");
  assert.equal(parseDate("Sabtu, 20 Des 2026"), "2026-12-20");
  assert.equal(parseDate("2 Januari 27"), "2027-01-02");
  assert.equal(parseDate("31/02/2026"), null);
  assert.equal(parseDate("no date"), null);
});

test("normalizeExtract fills the gaps the model leaves", () => {
  const data = normalizeExtract(
    {
      supplier: { name: "UD Ayam Segar Sleman" },
      date: "19/12/2026",
      items: [{ name: "Ayam potong", qty: "24", unit: "KG", price: "36.500" }],
      total: "Rp 876.000",
      payment: { method: "kredit", paid_amount: "400.000", terms_days: 14 },
      confidence: { total: 95, due: 0.6 },
    },
    "2026-12-20",
  )!;
  assert.equal(data.items[0]!.total, 876_000);
  assert.equal(data.items[0]!.unit, "kg");
  assert.equal(data.dueDate, "2027-01-02");
  assert.equal(data.method, "tempo");
  assert.equal(data.paidAmount, 400_000);
  assert.equal(data.category, "bahan");
  assert.equal(data.confidence.total, 0.95);
});

test("a cash receipt without a due date counts as paid", () => {
  const data = normalizeExtract({ supplier: "Grosir", total: 50_000, payment: { method: "cash" } }, "2026-12-20")!;
  assert.equal(data.paidAmount, 50_000);
  assert.equal(data.dueDate, null);
});

test("an unpaid receipt without terms gets 7 days and a low-confidence flag on the date", () => {
  const data = normalizeExtract({ supplier: "Toko X", total: 90_000, payment: { method: "tempo", paid_amount: 0 } }, "2026-12-20")!;
  assert.equal(data.dueDate, "2026-12-27");
  assert.ok((data.confidence.date ?? 1) < 0.75);
});

test("rejects empty answers", () => {
  assert.equal(normalizeExtract({}, "2026-12-20"), null);
  assert.equal(normalizeExtract("nope", "2026-12-20"), null);
});

test("guessCategory", () => {
  assert.equal(guessCategory("PT Kemasan Hijau", []), "kemasan");
  assert.equal(guessCategory("Agen LPG", []), "utilitas");
  assert.equal(guessCategory("Bersih Laundry", []), "operasional");
  assert.equal(guessCategory("Toko Sayur", [{ name: "Cabe rawit", qty: 1, unit: "kg", price: 1, total: 1 }]), "bahan");
});
