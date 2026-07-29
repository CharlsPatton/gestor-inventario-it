import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("Docker API creates new PDF products once and reuses them on repeat imports", async t => {
  const directory = await mkdtemp(join(tmpdir(), "inventory-pdf-import-"));
  const port = 32191;
  const child = spawn(process.execPath, ["docker/api/server.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port), DATABASE_PATH: join(directory, "inventory.sqlite") },
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(async () => {
    child.kill("SIGTERM");
    await new Promise(resolve => child.once("exit", resolve));
    await rm(directory, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      if ((await fetch(`${base}/health`)).ok) break;
    } catch {
      await new Promise(resolve => setTimeout(resolve, 40));
    }
  }

  const products = [
    { assetId: "0001", article: "PORTATIL", brandOrModel: "Dell", serial: "DEMO-LAP-0001" },
    { assetId: "", article: "SPLIT", brandOrModel: "Marca Demo", serial: "TEST-PDF-SPLIT-91" },
    { assetId: "", article: "RATON", brandOrModel: "Marca Demo", serial: "TEST-PDF-MOUSE-92" },
    { assetId: "", article: "TECLADO", brandOrModel: "Marca Demo", serial: "TEST-PDF-KEY-93" },
    { assetId: "", article: "CASCOS", brandOrModel: "Marca Demo", serial: "TEST-PDF-HEAD-94" },
  ];
  const importPdf = () => fetch(`${base}/api/assets/pdf-import`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ person: "Persona Demo", products }),
  }).then(async response => ({ response, body: await response.json() }));

  const first = await importPdf();
  assert.equal(first.response.status, 200);
  assert.equal(first.body.assigned, 5);
  assert.equal(first.body.created, 4);
  assert.equal(first.body.assets.every(asset => asset.assignedTo === "Persona Demo"), true);
  assert.deepEqual(first.body.assets.slice(1).map(asset => asset.type), ["Split", "Ratón", "Teclado", "Cascos"]);

  const second = await importPdf();
  assert.equal(second.response.status, 200);
  assert.equal(second.body.assigned, 5);
  assert.equal(second.body.created, 0);

  const inventory = await fetch(`${base}/api/assets`).then(response => response.json());
  assert.equal(inventory.assets.length, 34);
  assert.equal(inventory.assets.filter(asset => asset.serial === "TEST-PDF-MOUSE-92").length, 1);
});
