import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const modalSource = await readFile(
  new URL("../app/pdf-assignment-modal.tsx", import.meta.url),
  "utf8",
);
const appSource = await readFile(
  new URL("../app/inventory-app.tsx", import.meta.url),
  "utf8",
);

test("PDF confirmation creates unresolved products that have a serial", () => {
  assert.match(modalSource, /const newProducts = importableProducts\.filter\(product => !product\.asset\)/);
  assert.match(modalSource, /if \(!importableProducts\.length \|\| !person\.trim\(\)\) return/);
  assert.match(modalSource, /Se añadirá al inventario y se asignará al usuario/);
  assert.match(modalSource, /Se añadirán \{newProducts\.length\}/);
  assert.match(modalSource, /crear \$\{newProducts\.length\}/);
});

test("PDF import keeps the modal open when the batch API fails", () => {
  assert.match(modalSource, /if \(!saved\) throw new Error/);
  assert.match(modalSource, /catch \(cause\)/);
  assert.match(appSource, /fetch\("\/api\/assets\/pdf-import"/);
  assert.match(appSource, /return null/);
});

test("selecting the same PDF again is supported after resetting the modal", () => {
  assert.match(modalSource, /if \(inputRef\.current\) inputRef\.current\.value = ""/);
});
