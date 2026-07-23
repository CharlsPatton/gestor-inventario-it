export type UserRole = "superadmin" | "admin" | "user";

export type AuthorizedUser = {
  email: string;
  displayName: string;
  role: UserRole;
};

export const BOOTSTRAP_SUPERADMIN_EMAIL =
  process.env.BOOTSTRAP_SUPERADMIN_EMAIL ?? "admin@example.invalid";

const createUsersTable = `CREATE TABLE IF NOT EXISTS app_users (
  email TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('superadmin', 'admin', 'user')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`;

export async function getDatabase(): Promise<D1Database> {
  const runtime = await import("cloudflare:workers");
  return runtime.env.DB;
}

export async function initializeUsers(db: D1Database) {
  await db.prepare(createUsersTable).run();
  const now = new Date().toISOString();
  await db
    .prepare(
      "INSERT OR IGNORE INTO app_users (email, display_name, role, created_at, updated_at) VALUES (?, ?, 'superadmin', ?, ?)",
    )
    .bind(BOOTSTRAP_SUPERADMIN_EMAIL, "Administrador", now, now)
    .run();
}

export function normalizeEmail(value: string) {
  return value.trim().toLocaleLowerCase("es");
}

export function isUserRole(value: unknown): value is UserRole {
  return value === "superadmin" || value === "admin" || value === "user";
}

export async function findAuthorizedUser(
  db: D1Database,
  email: string,
  identityName?: string | null,
): Promise<AuthorizedUser | null> {
  await initializeUsers(db);
  const normalized = normalizeEmail(email);
  const row = await db
    .prepare("SELECT email, display_name, role FROM app_users WHERE email = ?")
    .bind(normalized)
    .first<{ email: string; display_name: string; role: UserRole }>();
  if (!row) return null;

  const displayName = identityName?.trim() || row.display_name || row.email;
  if (identityName?.trim() && identityName.trim() !== row.display_name) {
    await db
      .prepare("UPDATE app_users SET display_name = ?, updated_at = ? WHERE email = ?")
      .bind(identityName.trim(), new Date().toISOString(), normalized)
      .run();
  }
  return { email: row.email, displayName, role: row.role };
}

export async function authorizeRequest(
  request: Request,
  allowedRoles: UserRole[],
): Promise<{ db: D1Database; user: AuthorizedUser } | Response> {
  const email = request.headers.get("oai-authenticated-user-email");
  if (!email) return Response.json({ error: "Debes iniciar sesión." }, { status: 401 });

  const db = await getDatabase();
  const fullName = request.headers.get("oai-authenticated-user-full-name");
  const user = await findAuthorizedUser(db, email, fullName);
  if (!user || !allowedRoles.includes(user.role)) {
    return Response.json({ error: "No tienes permisos para realizar esta acción." }, { status: 403 });
  }
  return { db, user };
}
