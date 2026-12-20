import { test } from "node:test";
import assert from "node:assert/strict";
import { dict } from "../src/lib/i18n.ts";
import { extractJson, prompt } from "../src/lib/ai.ts";

test("English and Indonesian have the same keys and placeholders", () => {
  const keys = Object.keys(dict.id).sort();
  assert.deepEqual(Object.keys(dict.en).sort(), keys);
  const vars = (text: string) => (text.match(/\{\w+\}/g) || []).sort().join(",");
  for (const key of keys) assert.equal(vars(dict.en[key as keyof typeof dict.en]), vars(dict.id[key as keyof typeof dict.id]), key);
});

test("extractJson survives think tags and chatter", () => {
  assert.deepEqual(extractJson('<think>hmm</think>Here: {"total": 5}'), { total: 5 });
  assert.equal(extractJson("no json"), null);
});

test("the prompt carries today's date and the schema", () => {
  const text = prompt("2026-12-20", "id", false);
  assert.match(text, /Today is 2026-12-20/);
  assert.match(text, /"due_date"/);
  assert.match(prompt("2026-12-20", "id", true), /OCR text/);
});
