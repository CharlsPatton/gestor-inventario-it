import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("../app/inventory-app.tsx", import.meta.url),
  "utf8",
);

test("inventory table exposes complete pagination controls", () => {
  assert.match(source, /const pageSizeOptions = \[12, 25, 50, 100\]/);
  assert.match(source, /aria-label="Registros por página"/);
  assert.match(source, />Anterior<\/button>/);
  assert.match(source, />Siguiente<\/button>/);
  assert.match(source, /visibleRows\.map/);
  assert.doesNotMatch(source, /rows\.slice\(0,\s*view === "Resumen"/);
});

test("filters and view changes reset the current page", () => {
  assert.match(source, /setQuery\(e\.target\.value\); setPage\(1\)/);
  assert.match(source, /setStatus\(e\.target\.value\); setPage\(1\)/);
  assert.match(source, /setType\(e\.target\.value\); setPage\(1\)/);
  assert.match(source, /setView\(item\.label\); setPage\(1\)/);
  assert.match(source, /setPageSize\(Number\(e\.target\.value\)\); setPage\(1\)/);
});
