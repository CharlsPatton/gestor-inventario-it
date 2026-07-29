import seed from "../../data/inventory-seed.json";
import { authorizeRequest } from "../../server-auth";

type Asset = (typeof seed)[number];

const createTable = `CREATE TABLE IF NOT EXISTS assets (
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
)`;

const toParams = (asset: Asset) => [asset.id, asset.source, asset.assignedTo, asset.hostName, asset.status, asset.ownership, asset.type, asset.serial, asset.brand, asset.model, asset.specs, asset.previousUsers, asset.notes, asset.value, asset.createdAt, asset.updatedAt, JSON.stringify(asset.qualityFlags ?? [])];
const insertSql = `INSERT OR IGNORE INTO assets (id,source,assigned_to,host_name,status,ownership,type,serial,brand,model,specs,previous_users,notes,value,created_at,updated_at,quality_flags) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;

async function initialize(db: D1Database) {
  await db.prepare(createTable).run();
  const count = await db.prepare("SELECT COUNT(*) AS count FROM assets").first<{ count: number }>();
  if ((count?.count ?? 0) === 0) {
    for (let index = 0; index < seed.length; index += 50) {
      await db.batch(seed.slice(index, index + 50).map(asset => db.prepare(insertSql).bind(...toParams(asset))));
    }
  }
}

const mapRow = (row: Record<string, unknown>) => ({
  id: String(row.id), source: String(row.source), assignedTo: String(row.assigned_to ?? ""), hostName: String(row.host_name ?? ""),
  status: String(row.status), ownership: String(row.ownership ?? ""), type: String(row.type ?? ""), serial: String(row.serial ?? ""),
  brand: String(row.brand ?? ""), model: String(row.model ?? ""), specs: String(row.specs ?? ""), previousUsers: String(row.previous_users ?? ""),
  notes: String(row.notes ?? ""), value: String(row.value ?? ""), createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  qualityFlags: JSON.parse(String(row.quality_flags || "[]")), revision: Number(row.revision ?? 1),
});

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, ["superadmin", "admin", "user"]);
  if (auth instanceof Response) return auth;
  const { db } = auth;
  await initialize(db);
  const result = await db.prepare("SELECT * FROM assets ORDER BY CAST(id AS INTEGER), id").all();
  return Response.json({ assets: result.results.map(row => mapRow(row as Record<string, unknown>)) });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, ["superadmin", "admin"]);
  if (auth instanceof Response) return auth;
  const { db } = auth;
  await initialize(db);
  const payload = await request.json() as Asset;
  const max = await db.prepare("SELECT MAX(CAST(id AS INTEGER)) AS id FROM assets").first<{ id: number }>();
  const now = new Date().toISOString().slice(0, 10);
  const asset = { ...payload, id: String((max?.id ?? 0) + 1).padStart(4, "0"), createdAt: now, updatedAt: now } as Asset;
  await db.prepare(insertSql).bind(...toParams(asset)).run();
  return Response.json({ asset }, { status: 201 });
}

export async function PUT(request: Request) {
  const auth = await authorizeRequest(request, ["superadmin", "admin"]);
  if (auth instanceof Response) return auth;
  const { db } = auth;
  await initialize(db);
  const asset = await request.json() as Asset;
  const updatedAt = new Date().toISOString().slice(0, 10);
  await db.prepare(`UPDATE assets SET source=?, assigned_to=?, host_name=?, status=?, ownership=?, type=?, serial=?, brand=?, model=?, specs=?, previous_users=?, notes=?, value=?, updated_at=?, quality_flags=?, revision=revision+1 WHERE id=?`)
    .bind(asset.source, asset.assignedTo, asset.hostName, asset.status, asset.ownership, asset.type, asset.serial, asset.brand, asset.model, asset.specs, asset.previousUsers, asset.notes, asset.value, updatedAt, JSON.stringify(asset.qualityFlags ?? []), asset.id).run();
  return Response.json({ asset: { ...asset, updatedAt } });
}
