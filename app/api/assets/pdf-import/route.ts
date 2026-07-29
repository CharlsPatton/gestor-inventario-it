import { authorizeRequest } from "../../../server-auth";

type ImportProduct = {
  assetId?: string;
  article?: string;
  brandOrModel?: string;
  serial?: string;
};

type AssetRow = {
  id: string;
  source: string;
  assigned_to: string;
  host_name: string;
  status: string;
  ownership: string;
  type: string;
  serial: string;
  brand: string;
  model: string;
  specs: string;
  previous_users: string;
  notes: string;
  value: string;
  created_at: string;
  updated_at: string;
  quality_flags: string;
  revision: number;
};

const normalizeSerial = (value: unknown) => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const cleanText = (value: unknown, maximum = 160) => String(value || "").replace(/\s+/g, " ").trim().slice(0, maximum);
const typeNames = new Map([
  ["PORTATIL", "Portátil"], ["RATON", "Ratón"], ["TECLADO", "Teclado"],
  ["CASCOS", "Cascos"], ["AURICULARES", "Auriculares"], ["SPLIT", "Split"],
  ["MONITOR", "Monitor"], ["TELEFONO", "Teléfono"], ["DOCK", "Dock"],
]);
const inventoryType = (value: unknown) => {
  const cleaned = cleanText(value, 80);
  const key = cleaned.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  return typeNames.get(key) || cleaned || "Periférico";
};
const previousUsers = (row: AssetRow, person: string) => {
  if (!row.assigned_to || row.assigned_to.localeCompare(person, "es", { sensitivity: "base" }) === 0) return row.previous_users || "";
  return Array.from(new Set([...(row.previous_users || "").split(",").map(value => value.trim()).filter(Boolean), row.assigned_to])).join(", ");
};
const pdfNote = (notes: string, article: string, date: string) => {
  const note = `Asignación confirmada desde PDF el ${date}${article ? ` · ${article}` : ""}`;
  return notes.includes(note) ? notes : [notes, note].filter(Boolean).join(" · ");
};
const mapRow = (row: AssetRow) => ({
  id: String(row.id), source: row.source, assignedTo: row.assigned_to || "", hostName: row.host_name || "",
  status: row.status, ownership: row.ownership || "", type: row.type || "", serial: row.serial || "",
  brand: row.brand || "", model: row.model || "", specs: row.specs || "", previousUsers: row.previous_users || "",
  notes: row.notes || "", value: row.value || "", createdAt: row.created_at, updatedAt: row.updated_at,
  qualityFlags: JSON.parse(row.quality_flags || "[]"), revision: Number(row.revision || 1),
});

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, ["superadmin", "admin"]);
  if (auth instanceof Response) return auth;
  const payload = await request.json() as { person?: string; products?: ImportProduct[] };
  const person = cleanText(payload.person);
  const products = Array.isArray(payload.products) ? payload.products.slice(0, 100) : [];
  if (!person) return Response.json({ error: "Indica la persona a la que se asignarán los productos." }, { status: 400 });
  if (!products.length) return Response.json({ error: "El PDF no contiene productos importables." }, { status: 400 });

  const result = await auth.db.prepare("SELECT * FROM assets").all<AssetRow>();
  const rows = result.results;
  const byId = new Map(rows.map(row => [String(row.id), row]));
  const bySerial = new Map(rows.filter(row => normalizeSerial(row.serial)).map(row => [normalizeSerial(row.serial), row]));
  const unique = new Map<string, { product: ImportProduct; existing: AssetRow | null; serial: string }>();
  for (const product of products) {
    const assetId = cleanText(product.assetId, 40);
    const serial = cleanText(product.serial, 80).toUpperCase();
    const normalized = normalizeSerial(serial);
    const existing = (assetId && byId.get(assetId)) || (normalized && bySerial.get(normalized)) || null;
    if (!existing && normalized.length < 3) {
      return Response.json({ error: "Todos los productos nuevos necesitan un número de serie válido." }, { status: 400 });
    }
    const key = existing ? `id:${existing.id}` : `serial:${normalized}`;
    if (!unique.has(key)) unique.set(key, { product, existing, serial });
  }

  const maximum = rows.reduce((value, row) => Math.max(value, Number(row.id) || 0), 0);
  let nextId = maximum;
  let created = 0;
  const now = new Date().toISOString().slice(0, 10);
  const displayDate = new Intl.DateTimeFormat("es-ES").format(new Date());
  const savedIds: string[] = [];
  const statements: D1PreparedStatement[] = [];

  for (const { product, existing, serial } of unique.values()) {
    const article = cleanText(product.article, 80);
    if (existing) {
      statements.push(auth.db.prepare(`UPDATE assets SET assigned_to=?, status='En uso', previous_users=?, notes=?, updated_at=?, revision=revision+1 WHERE id=?`)
        .bind(person, previousUsers(existing, person), pdfNote(existing.notes || "", article, displayDate), now, existing.id));
      savedIds.push(existing.id);
      continue;
    }

    nextId += 1;
    created += 1;
    const id = String(nextId).padStart(4, "0");
    statements.push(auth.db.prepare(`INSERT INTO assets (
      id,source,assigned_to,host_name,status,ownership,type,serial,brand,model,specs,previous_users,notes,value,created_at,updated_at,quality_flags
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
      id, "Alta desde PDF", person, "", "En uso", "Organización", inventoryType(article), serial,
      cleanText(product.brandOrModel, 120), "", "", "", pdfNote("", article, displayDate), "", now, now, "[]",
    ));
    savedIds.push(id);
  }

  await auth.db.batch(statements);
  const savedRows = await auth.db.batch(savedIds.map(id => auth.db.prepare("SELECT * FROM assets WHERE id=?").bind(id)));
  return Response.json({
    assets: savedRows.map(item => mapRow(item.results[0] as unknown as AssetRow)),
    assigned: savedIds.length,
    created,
  });
}
