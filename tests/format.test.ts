import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, diffDays, fmtDate, rupiah, rupiahShort, terbilang, todayWib } from "../src/lib/format.ts";

test("terbilang writes Indonesian number words", () => {
  assert.equal(terbilang(11), "sebelas");
  assert.equal(terbilang(115), "seratus lima belas");
  assert.equal(terbilang(1_250_000), "satu juta dua ratus lima puluh ribu");
  assert.equal(terbilang(5_498_940), "lima juta empat ratus sembilan puluh delapan ribu sembilan ratus empat puluh");
  assert.equal(terbilang(1_000), "seribu");
});

test("rupiah uses dots for thousands", () => {
  assert.equal(rupiah(1_724_108), "Rp 1.724.108");
  assert.equal(rupiahShort(16_476_305, "id"), "Rp 16,5 jt");
  assert.equal(rupiahShort(16_476_305, "en"), "Rp 16.5 M");
  assert.equal(rupiahShort(696_000, "id"), "Rp 696 rb");
});

test("dates follow Jakarta time", () => {
  assert.equal(todayWib(Date.parse("2026-12-19T17:30:00Z")), "2026-12-20");
  assert.equal(todayWib(Date.parse("2026-12-19T16:59:00Z")), "2026-12-19");
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(diffDays("2026-12-20", "2027-01-19"), 30);
  assert.equal(fmtDate("2026-12-25", "id", { day: true }), "Jum, 25 Des 2026");
  assert.equal(fmtDate("2026-12-25", "en", { year: false }), "Dec 25");
});
