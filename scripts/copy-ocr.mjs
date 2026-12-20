// Copies the OCR engine (Tesseract) into public/ocr so the browser loads it from
// this site, not from a CDN. Runs after npm install; the folder is gitignored.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const out = join(process.cwd(), "public", "ocr");
mkdirSync(join(out, "lang"), { recursive: true });

const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));
const files = [
  [join(pkgDir("tesseract.js"), "dist", "worker.min.js"), "worker.min.js"],
  ...["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"].map((file) => [join(pkgDir("tesseract.js-core"), file), file]),
  ...["ind", "eng"].map((lang) => [join(pkgDir(`@tesseract.js-data/${lang}`), "4.0.0_best_int", `${lang}.traineddata.gz`), join("lang", `${lang}.traineddata.gz`)]),
];

for (const [from, to] of files) {
  if (!existsSync(from)) {
    console.warn(`[ocr] missing ${from}`);
    continue;
  }
  copyFileSync(from, join(out, to));
}
console.log(`[ocr] ${files.length} files copied to public/ocr`);
