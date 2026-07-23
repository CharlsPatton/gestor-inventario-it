"use client";

import { useCallback, useEffect, useState } from "react";

type UserRole = "superadmin" | "admin" | "user";
type ManagedUser = { email: string; displayName: string; role: UserRole; createdAt: string };

const roleLabels: Record<UserRole, string> = {
  superadmin: "Superadmin",
  admin: "Admin",
  user: "Usuario",
};

export default function UserManagement({ currentEmail }: { currentEmail: string }) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("user");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/users");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudieron cargar los usuarios.");
      setUsers(data.users);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudieron cargar los usuarios.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const addUser = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true); setMessage("");
    try {
      const response = await fetch("/api/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, role }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo añadir el usuario.");
      setEmail(""); setRole("user"); setMessage("Usuario autorizado correctamente.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo añadir el usuario.");
    } finally { setSaving(false); }
  };

  const changeRole = async (user: ManagedUser, nextRole: UserRole) => {
    setMessage("");
    try {
      const response = await fetch("/api/users", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: user.email, role: nextRole }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo cambiar el rol.");
      setUsers(current => current.map(item => item.email === user.email ? { ...item, role: nextRole } : item));
      setMessage("Permisos actualizados.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "No se pudo cambiar el rol."); }
  };

  const removeUser = async (user: ManagedUser) => {
    if (!window.confirm(`¿Quitar el acceso a ${user.email}?`)) return;
    setMessage("");
    try {
      const response = await fetch("/api/users", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: user.email }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo quitar el acceso.");
      setUsers(current => current.filter(item => item.email !== user.email));
      setMessage("Acceso eliminado.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "No se pudo quitar el acceso."); }
  };

  return <section className="users-panel">
    <div className="users-intro"><div><h2>Personas con acceso</h2><p>Autoriza el correo exacto que cada persona utiliza en su cuenta de ChatGPT.</p></div><span>{users.length} usuarios</span></div>
    <form className="invite-form" onSubmit={addUser}>
      <label>Correo electrónico<input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="persona@empresa.com" autoComplete="off" /></label>
      <label>Permisos<select value={role} onChange={event => setRole(event.target.value as UserRole)}><option value="user">Usuario · lectura</option><option value="admin">Admin · lectura y escritura</option><option value="superadmin">Superadmin · acceso total</option></select></label>
      <button className="primary" disabled={saving}>{saving ? "Añadiendo…" : "Añadir usuario"}</button>
    </form>
    {message && <p className="users-message" role="status">{message}</p>}
    <div className="role-guide"><div><b>Superadmin</b><span>Inventario y usuarios</span></div><div><b>Admin</b><span>Lectura y escritura</span></div><div><b>Usuario</b><span>Solo lectura</span></div></div>
    <div className="users-table"><table><thead><tr><th>Persona</th><th>Rol</th><th>Acceso desde</th><th/></tr></thead><tbody>
      {users.map(user => <tr key={user.email}><td><span className="user-avatar">{(user.displayName || user.email).slice(0, 1).toUpperCase()}</span><span><b>{user.displayName || "Pendiente de primer acceso"}</b><small>{user.email}{user.email === currentEmail ? " · Tú" : ""}</small></span></td><td><select aria-label={`Rol de ${user.email}`} value={user.role} disabled={user.email === currentEmail} onChange={event => void changeRole(user, event.target.value as UserRole)}>{Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></td><td>{new Date(user.createdAt).toLocaleDateString("es-ES")}</td><td><button className="danger-link" disabled={user.email === currentEmail} onClick={() => void removeUser(user)}>Quitar</button></td></tr>)}
      {!loading && users.length === 0 && <tr><td colSpan={4}>No hay usuarios autorizados.</td></tr>}
      {loading && <tr><td colSpan={4}>Cargando usuarios…</td></tr>}
    </tbody></table></div>
  </section>;
}
