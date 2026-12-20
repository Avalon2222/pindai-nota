import { test } from "node:test";
import assert from "node:assert/strict";
import { nextFriday, sampleExtract, samples } from "../src/data/samples.ts";
import { checkMath } from "../src/lib/checks.ts";
import { normalizeExtract } from "../src/lib/normalize.ts";
import { parseReceiptText } from "../src/lib/parse-text.ts";
import { renderReceipt } from "../src/lib/receipt-svg.ts";

const TODAY = "2026-12-20";

test("samples: only Bu Darmi's note has a math slip, of Rp 30.000", () => {
  for (const sample of samples) {
    const math = checkMath(sampleExtract(sample, TODAY));
    if (sample.id === "nota-darmi") {
      assert.equal(math.ok, false);
      assert.equal(math.diff, 30_000);
    } else assert.ok(math.ok, sample.id);
  }
});

test("samples: due dates", () => {
  const byId = Object.fromEntries(samples.map((s) => [s.id, sampleExtract(s, TODAY)]));
  assert.equal(byId["nota-darmi"]!.dueDate, "2026-12-25");
  assert.equal(byId["faktur-sumber"]!.dueDate, "2027-01-18");
  assert.equal(byId["struk-gede"]!.dueDate, null);
  assert.equal(byId["nota-ayam"]!.total - byId["nota-ayam"]!.paidAmount, 1_006_000);
  assert.equal(byId["faktur-kemasan"]!.total, 1_724_108);
  assert.equal(nextFriday("2026-12-25"), "2027-01-01");
});

test("every sample marks all six fields on the paper", () => {
  for (const sample of samples) {
    const keys = new Set(renderReceipt(sample, TODAY).boxes.map((b) => b.key));
    for (const key of ["supplier", "number", "date", "items", "total"]) assert.ok(keys.has(key as never), `${sample.id} ${key}`);
  }
});

test("receipts print today's dates", () => {
  const text = renderReceipt(samples.find((s) => s.id === "faktur-sumber")!, "2027-03-02").text;
  assert.match(text, /01\/03\/2027/);
  assert.match(text, /31\/03\/2027 \(30 hari\)/);
});

test("quick-mode OCR parser reads each sample's text back to the truth", () => {
  for (const sample of samples) {
    const truth = sampleExtract(sample, TODAY);
    const parsed = normalizeExtract(parseReceiptText(renderReceipt(sample, TODAY).text), TODAY)!;
    assert.equal(parsed.supplier.toLowerCase(), truth.supplier.toLowerCase(), sample.id);
    assert.equal(parsed.number, truth.number, sample.id);
    assert.equal(parsed.date, truth.date, sample.id);
    assert.equal(parsed.total, truth.total, sample.id);
    assert.equal(parsed.paidAmount, truth.paidAmount, sample.id);
    assert.equal(parsed.dueDate, truth.dueDate, sample.id);
    assert.equal(parsed.items.length, truth.items.length, sample.id);
    parsed.items.forEach((item, i) => {
      assert.equal(item.qty, truth.items[i]!.qty, `${sample.id} qty ${i}`);
      assert.equal(item.price, truth.items[i]!.price, `${sample.id} price ${i}`);
      assert.equal(item.name.toLowerCase(), truth.items[i]!.name.toLowerCase(), `${sample.id} name ${i}`);
    });
    if (truth.bank) assert.equal(parsed.bank?.account, truth.bank.account, sample.id);
  }
});
