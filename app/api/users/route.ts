import {
  authorizeRequest,
  isUserRole,
  normalizeEmail,
  type UserRole,
} from "../../server-auth";

type UserRow = {
  email: string;
  display_name: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
};

const mapUser = (row: UserRow) => ({
  email: row.email,
  displayName: row.display_name,
  role: row.role,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, ["superadmin"]);
  if (auth instanceof Response) return auth;
  const result = await auth.db
    .prepare("SELECT email, display_name, role, created_at, updated_at FROM app_users ORDER BY role, email")
    .all<UserRow>();
  return Response.json({ users: result.results.map(mapUser) });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, ["superadmin"]);
  if (auth instanceof Response) return auth;
  const payload = (await request.json()) as { email?: string; role?: unknown };
  const email = normalizeEmail(payload.email ?? "");
  if (!/^\S+@\S+\.\S+$/.test(email) || !isUserRole(payload.role)) {
    return Response.json({ error: "Indica un correo y un rol válidos." }, { status: 400 });
  }
  const now = new Date().toISOString();
  const existing = await auth.db.prepare("SELECT email FROM app_users WHERE email = ?").bind(email).first();
  if (existing) return Response.json({ error: "Ese correo ya está autorizado." }, { status: 409 });
  await auth.db
    .prepare("INSERT INTO app_users (email, display_name, role, created_at, updated_at) VALUES (?, '', ?, ?, ?)")
    .bind(email, payload.role, now, now)
    .run();
  return Response.json({ user: mapUser({ email, display_name: "", role: payload.role, created_at: now, updated_at: now }) }, { status: 201 });
}

export async function PUT(request: Request) {
  const auth = await authorizeRequest(request, ["superadmin"]);
  if (auth instanceof Response) return auth;
  const payload = (await request.json()) as { email?: string; role?: unknown };
  const email = normalizeEmail(payload.email ?? "");
  if (!email || !isUserRole(payload.role)) {
    return Response.json({ error: "Indica un correo y un rol válidos." }, { status: 400 });
  }
  if (email === auth.user.email && payload.role !== "superadmin") {
    return Response.json({ error: "No puedes quitarte tus propios permisos de Superadmin." }, { status: 400 });
  }
  const result = await auth.db
    .prepare("UPDATE app_users SET role = ?, updated_at = ? WHERE email = ?")
    .bind(payload.role, new Date().toISOString(), email)
    .run();
  if (!result.meta.changes) return Response.json({ error: "Usuario no encontrado." }, { status: 404 });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await authorizeRequest(request, ["superadmin"]);
  if (auth instanceof Response) return auth;
  const payload = (await request.json()) as { email?: string };
  const email = normalizeEmail(payload.email ?? "");
  if (!email) return Response.json({ error: "Falta el correo." }, { status: 400 });
  if (email === auth.user.email) {
    return Response.json({ error: "No puedes eliminar tu propio acceso." }, { status: 400 });
  }
  const result = await auth.db.prepare("DELETE FROM app_users WHERE email = ?").bind(email).run();
  if (!result.meta.changes) return Response.json({ error: "Usuario no encontrado." }, { status: 404 });
  return Response.json({ ok: true });
}
