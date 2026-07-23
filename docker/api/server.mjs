import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const port = Number(process.env.PORT || 3001);
const databasePath = process.env.DATABASE_PATH || "/data/inventory.sqlite";
const packagedSeed = new URL("./inventory-seed.json", import.meta.url);
const projectSeed = new URL("../../app/data/inventory-seed.json", import.meta.url);
const seed = JSON.parse(readFileSync(existsSync(packagedSeed) ? packagedSeed : projectSeed, "utf8"));
const db = new DatabaseSync(databasePath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS assets (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    assigned_to TEXT NOT NULL DEFAULT '',
    host_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Disponible',
    ownership TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT '',
    serial TEXT NOT NULL DEFAULT '',
    brand TEXT NOT NULL DEFAULT '',
    model TEXT NOT NULL DEFAULT '',
    specs TEXT NOT NULL DEFAULT '',
    previous_users TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    value TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    quality_flags TEXT NOT NULL DEFAULT '[]',
    revision INTEGER NOT NULL DEFAULT 1
  );
`);

const insert = db.prepare(`INSERT OR IGNORE INTO assets (
  id, source, assigned_to, host_name, status, ownership, type, serial, brand,
  model, specs, previous_users, notes, value, created_at, updated_at, quality_flags
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

const toParams = asset => [
  asset.id, asset.source || "Digitalización", asset.assignedTo || "", asset.hostName || "",
  asset.status || "Disponible", asset.ownership || "", asset.type || "", asset.serial || "",
  asset.brand || "", asset.model || "", asset.specs || "", asset.previousUsers || "",
  asset.notes || "", asset.value || "", asset.createdAt || new Date().toISOString().slice(0, 10),
  asset.updatedAt || new Date().toISOString().slice(0, 10), JSON.stringify(asset.qualityFlags || []),
];

if (db.prepare("SELECT COUNT(*) AS count FROM assets").get().count === 0) {
  db.exec("BEGIN");
  try {
    for (const asset of seed) insert.run(...toParams(asset));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

const mapRow = row => ({
  id: String(row.id), source: String(row.source), assignedTo: String(row.assigned_to || ""),
  hostName: String(row.host_name || ""), status: String(row.status), ownership: String(row.ownership || ""),
  type: String(row.type || ""), serial: String(row.serial || ""), brand: String(row.brand || ""),
  model: String(row.model || ""), specs: String(row.specs || ""), previousUsers: String(row.previous_users || ""),
  notes: String(row.notes || ""), value: String(row.value || ""), createdAt: String(row.created_at),
  updatedAt: String(row.updated_at), qualityFlags: JSON.parse(String(row.quality_flags || "[]")),
  revision: Number(row.revision || 1),
});

function json(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(body);
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error("PAYLOAD_TOO_LARGE");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const update = db.prepare(`UPDATE assets SET
  source=?, assigned_to=?, host_name=?, status=?, ownership=?, type=?, serial=?, brand=?,
  model=?, specs=?, previous_users=?, notes=?, value=?, updated_at=?, quality_flags=?, revision=revision+1
  WHERE id=?`);

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", "http://api");
  if (url.pathname === "/health") return json(response, 200, { status: "ok" });
  if (url.pathname !== "/api/assets") return json(response, 404, { error: "Not found" });

  try {
    if (request.method === "GET") {
      const rows = db.prepare("SELECT * FROM assets ORDER BY CAST(id AS INTEGER), id").all();
      return json(response, 200, { assets: rows.map(mapRow) });
    }

    if (request.method === "POST") {
      const payload = await readJson(request);
      const max = db.prepare("SELECT MAX(CAST(id AS INTEGER)) AS id FROM assets").get();
      const now = new Date().toISOString().slice(0, 10);
      const asset = { ...payload, id: String(Number(max.id || 0) + 1).padStart(4, "0"), createdAt: now, updatedAt: now };
      insert.run(...toParams(asset));
      return json(response, 201, { asset });
    }

    if (request.method === "PUT") {
      const asset = await readJson(request);
      if (!asset?.id) return json(response, 400, { error: "El identificador es obligatorio" });
      const now = new Date().toISOString().slice(0, 10);
      const result = update.run(
        asset.source || "", asset.assignedTo || "", asset.hostName || "", asset.status || "Disponible",
        asset.ownership || "", asset.type || "", asset.serial || "", asset.brand || "", asset.model || "",
        asset.specs || "", asset.previousUsers || "", asset.notes || "", asset.value || "", now,
        JSON.stringify(asset.qualityFlags || []), String(asset.id),
      );
      if (result.changes === 0) return json(response, 404, { error: "El equipo no existe" });
      return json(response, 200, { asset: { ...asset, updatedAt: now } });
    }

    response.setHeader("allow", "GET, POST, PUT");
    return json(response, 405, { error: "Method not allowed" });
  } catch (error) {
    console.error(error);
    if (error?.message === "PAYLOAD_TOO_LARGE") return json(response, 413, { error: "Payload too large" });
    return json(response, 400, { error: "Solicitud no válida" });
  }
});

server.listen(port, "0.0.0.0", () => console.log(`Inventory API listening on :${port}`));

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
