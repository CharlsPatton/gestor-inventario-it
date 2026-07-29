"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import PdfAssignmentModal, { type PdfImportProduct } from "./pdf-assignment-modal";
import UserManagement from "./user-management";

type Asset = {
  id: string; source: string; assignedTo: string; hostName: string; status: string;
  ownership: string; type: string; serial: string; brand: string; model: string;
  specs: string; previousUsers: string; notes: string; value: string;
  createdAt: string; updatedAt: string; qualityFlags: string[];
};

type CurrentUser = { email: string; displayName: string; role: "superadmin" | "admin" | "user" };
type IconName = "grid" | "computer" | "users" | "tool" | "plus" | "search" | "box" | "alert" | "download" | "filter" | "close" | "menu" | "upload" | "shield";

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    computer: <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    tool: <path d="M14.7 6.3a4 4 0 0 0-5-5L12 3.6 9.6 6 7.3 3.7a4 4 0 0 0 5 5L4 17l3 3 7.7-8.3a4 4 0 0 0 0-5.4Z"/>,
    plus: <path d="M12 5v14M5 12h14"/>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    box: <><path d="m21 8-9-5-9 5 9 5 9-5Z"/><path d="m3 8 9 5 9-5v9l-9 5-9-5V8Z"/><path d="M12 13v9"/></>,
    alert: <><path d="M10.3 2.9 1.8 17a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 2.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></>,
    download: <><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/></>,
    filter: <path d="M4 5h16M7 12h10M10 19h4"/>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    menu: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
    upload: <><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></>,
    shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="M9 12l2 2 4-4"/></>,
  };
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const statusOrder = ["Todos", "En uso", "Disponible", "No localizado", "Estropeado", "Retirado"];
const pageSizeOptions = [12, 25, 50, 100];
const emptyAsset: Asset = { id: "", source: "Alta manual", assignedTo: "", hostName: "", status: "Disponible", ownership: "Organización", type: "Portátil", serial: "", brand: "", model: "", specs: "", previousUsers: "", notes: "", value: "", createdAt: "", updatedAt: "", qualityFlags: [] };

export default function InventoryApp({ currentUser }: { currentUser: CurrentUser }) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [view, setView] = useState("Resumen");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Todos");
  const [type, setType] = useState("Todos");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [selected, setSelected] = useState<Asset | null>(null);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [pdfAssignment, setPdfAssignment] = useState(false);
  const [notice, setNotice] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const canWrite = currentUser.role === "superadmin" || currentUser.role === "admin";

  useEffect(() => {
    let active = true;
    fetch("/api/assets").then(response => response.ok ? response.json() : Promise.reject()).then(data => {
      if (active && Array.isArray(data.assets)) setAssets(data.assets);
    }).catch(() => {
      setNotice("No se pudo cargar el inventario");
      window.setTimeout(() => setNotice(""), 2600);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); searchRef.current?.focus(); }
      if (event.key === "Escape") { setSelected(null); setEditing(null); setPdfAssignment(false); setMobileNav(false); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const types = useMemo(() => ["Todos", ...Array.from(new Set(assets.map(a => a.type).filter(Boolean))).sort()], [assets]);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("es");
    return assets.filter(asset => {
      if (status !== "Todos" && asset.status !== status) return false;
      if (type !== "Todos" && asset.type !== type) return false;
      if (!term) return true;
      return [asset.id, asset.hostName, asset.brand, asset.model, asset.serial, asset.assignedTo, asset.type, asset.notes].join(" ").toLocaleLowerCase("es").includes(term);
    });
  }, [assets, query, status, type]);

  const counts = useMemo(() => ({
    total: assets.length,
    used: assets.filter(a => a.status === "En uso").length,
    available: assets.filter(a => a.status === "Disponible").length,
    issues: assets.filter(a => a.qualityFlags.length || ["No localizado", "Estropeado"].includes(a.status)).length,
  }), [assets]);

  const showNotice = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(""), 2600); };
  const saveAsset = async (asset: Asset) => {
    if (!canWrite) { showNotice("Tu cuenta tiene permisos de solo lectura"); return false; }
    const now = new Date().toISOString().slice(0, 10);
    const next = { ...asset, updatedAt: now, createdAt: asset.createdAt || now, id: asset.id || String(Math.max(...assets.map(a => Number(a.id) || 0)) + 1).padStart(4, "0"), qualityFlags: asset.serial ? asset.qualityFlags.filter(f => f !== "Sin número de serie") : Array.from(new Set([...asset.qualityFlags, "Sin número de serie"])) };
    const method = asset.id ? "PUT" : "POST";
    try {
      const response = await fetch("/api/assets", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo guardar el equipo");
      const saved = data.asset as Asset;
      setAssets(current => current.some(a => a.id === saved.id) ? current.map(a => a.id === saved.id ? saved : a) : [saved, ...current]);
      setEditing(null); setSelected(saved); showNotice(asset.id ? "Equipo actualizado" : "Equipo añadido");
      return true;
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "No se pudo guardar el equipo");
      return false;
    }
  };
  const importPdfAssets = async (person: string, products: PdfImportProduct[]) => {
    if (!canWrite) { showNotice("Tu cuenta tiene permisos de solo lectura"); return null; }
    try {
      const response = await fetch("/api/assets/pdf-import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ person, products }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo importar el PDF");
      const saved = data.assets as Asset[];
      setAssets(current => {
        const incoming = new Map(saved.map(asset => [asset.id, asset]));
        return [...saved, ...current.filter(asset => !incoming.has(asset.id))];
      });
      return { assigned: Number(data.assigned || saved.length), created: Number(data.created || 0) };
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "No se pudo importar el PDF");
      return null;
    }
  };
  const exportCsv = () => {
    const fields: (keyof Asset)[] = ["id", "source", "assignedTo", "hostName", "status", "ownership", "type", "serial", "brand", "model", "specs", "previousUsers", "notes", "value"];
    const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const csv = [fields.join(","), ...filtered.map(asset => fields.map(field => escape(asset[field])).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `inventario-it-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
    showNotice(`${filtered.length} registros exportados`);
  };

  const nav = [{ label: "Resumen", icon: "grid" as const }, { label: "Equipos", icon: "computer" as const }, { label: "Asignaciones", icon: "users" as const }, { label: "Mantenimiento", icon: "tool" as const }, ...(currentUser.role === "superadmin" ? [{ label: "Usuarios", icon: "shield" as const }] : [])];
  const rows = view === "Mantenimiento" ? filtered.filter(a => a.qualityFlags.length || ["No localizado", "Estropeado"].includes(a.status)) : view === "Asignaciones" ? filtered.filter(a => a.assignedTo) : filtered;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * pageSize;
  const visibleRows = rows.slice(pageStart, pageStart + pageSize);
  const rangeStart = rows.length ? pageStart + 1 : 0;
  const rangeEnd = Math.min(pageStart + pageSize, rows.length);

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? "open" : ""}`}>
      <div className="brand"><span className="brand-mark"><Icon name="computer" size={22}/></span><span>Inventario <b>IT</b></span></div>
      <nav aria-label="Navegación principal">{nav.map(item => <button key={item.label} className={view === item.label ? "active" : ""} onClick={() => { setView(item.label); setPage(1); setMobileNav(false); }}><Icon name={item.icon}/><span>{item.label}</span></button>)}</nav>
      <div className="source-note"><span className="source-dot"/>Sesión iniciada<br/><b>{currentUser.email}</b></div>
    </aside>
    {mobileNav && <button className="nav-backdrop" aria-label="Cerrar menú" onClick={() => setMobileNav(false)}/>} 
    <main className="main-content">
      <header className="topbar"><button className="mobile-menu" aria-label="Abrir menú" onClick={() => setMobileNav(true)}><Icon name="menu"/></button><div><p>Parque informático</p><h1>{view}</h1></div><div className="topbar-actions">{canWrite && view !== "Usuarios" && <><button className="secondary pdf-action" onClick={() => setPdfAssignment(true)}><Icon name="upload"/><span>Asignar desde PDF</span></button><button className="primary add-action" onClick={() => setEditing({ ...emptyAsset })}><Icon name="plus"/><span>Añadir equipo</span></button></>}<div className="account-chip"><span>{currentUser.displayName}</span><small>{currentUser.role === "superadmin" ? "Superadmin" : currentUser.role === "admin" ? "Admin" : "Solo lectura"}</small></div>{currentUser.email !== "administrador@local" && <a className="signout-link" href="/signout-with-chatgpt?return_to=%2F">Salir</a>}</div></header>
      {view === "Usuarios" ? <UserManagement currentEmail={currentUser.email} /> : <>
      <section className="search-row" aria-label="Búsqueda y filtros">
        <label className="search-box"><Icon name="search"/><input ref={searchRef} value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder="Buscar por equipo, usuario, ubicación o serie…"/><kbd>Ctrl K</kbd></label>
        <select aria-label="Filtrar por estado" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>{statusOrder.map(option => <option key={option}>{option}</option>)}</select>
        <select aria-label="Filtrar por tipo" value={type} onChange={e => { setType(e.target.value); setPage(1); }}>{types.map(option => <option key={option}>{option}</option>)}</select>
        <button className="secondary icon-button" onClick={exportCsv} title="Exportar vista a CSV"><Icon name="download"/><span>Exportar</span></button>
      </section>
      {view === "Resumen" && <section className="kpi-grid" aria-label="Resumen del inventario">
        <button className="kpi" onClick={() => { setStatus("Todos"); setPage(1); }}><span className="kpi-icon blue"><Icon name="computer" size={26}/></span><span><small>Total equipos</small><strong>{counts.total}</strong></span></button>
        <button className="kpi" onClick={() => { setStatus("En uso"); setPage(1); }}><span className="kpi-icon green"><Icon name="users" size={26}/></span><span><small>En uso</small><strong>{counts.used}</strong></span></button>
        <button className="kpi" onClick={() => { setStatus("Disponible"); setPage(1); }}><span className="kpi-icon blue"><Icon name="box" size={26}/></span><span><small>Disponibles</small><strong>{counts.available}</strong></span></button>
        <button className="kpi" onClick={() => { setView("Mantenimiento"); setStatus("Todos"); setPage(1); }}><span className="kpi-icon orange"><Icon name="alert" size={26}/></span><span><small>Requieren revisión</small><strong>{counts.issues}</strong></span></button>
      </section>}
      <section className="table-card">
        <div className="table-heading"><div><h2>{view === "Resumen" ? "Inventario reciente" : view}</h2><p>{rows.length} registros · {status === "Todos" ? "todos los estados" : status.toLowerCase()}</p></div><button className="secondary filter-reset" onClick={() => { setQuery(""); setStatus("Todos"); setType("Todos"); setPage(1); }}><Icon name="filter"/>Limpiar filtros</button></div>
        <div className="table-scroll"><table><thead><tr><th>Equipo</th><th>Usuario / ubicación</th><th>Estado</th><th>Tipo</th><th>Serie</th><th aria-label="Acciones"/></tr></thead><tbody>
          {visibleRows.map(asset => <tr key={`${asset.source}-${asset.id}`} tabIndex={0} onClick={() => setSelected(asset)} onKeyDown={e => e.key === "Enter" && setSelected(asset)}>
            <td><span className="device-cell"><span className="device-icon"><Icon name="computer"/></span><span><b>{[asset.brand, asset.model].filter(Boolean).join(" ") || asset.hostName || `Equipo ${asset.id}`}</b><small>{asset.hostName || asset.source}</small></span></span></td>
            <td><b>{asset.assignedTo || "Sin asignar"}</b><small>{asset.previousUsers ? `Anterior: ${asset.previousUsers}` : asset.source}</small></td>
            <td><span className={`status status-${asset.status.toLowerCase().replaceAll(" ", "-")}`}>{asset.status}</span>{asset.qualityFlags.length > 0 && <span className="quality-dot" title={asset.qualityFlags.join(", ")}/>}</td>
            <td>{asset.type || "Sin clasificar"}</td><td className="serial">{asset.serial || "—"}</td><td><button className="row-action" aria-label={`Ver ${asset.model || asset.id}`}><Icon name="menu"/></button></td>
          </tr>)}
          {!rows.length && <tr><td colSpan={6}><div className="empty-state"><Icon name="search" size={30}/><b>No hay resultados</b><span>Prueba a cambiar la búsqueda o los filtros.</span></div></td></tr>}
        </tbody></table></div>
        <div className="table-footer">
          <label className="page-size">Mostrar
            <select aria-label="Registros por página" value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}>
              {pageSizeOptions.map(option => <option key={option} value={option}>{option}</option>)}
            </select>
            por página
          </label>
          <span className="page-range">Mostrando {rangeStart}–{rangeEnd} de {rows.length} registros</span>
          <nav className="pagination" aria-label="Paginación del inventario">
            <button className="secondary" type="button" onClick={() => setPage(Math.max(1, currentPage - 1))} disabled={currentPage === 1}>Anterior</button>
            <span>Página {currentPage} de {pageCount}</span>
            <button className="secondary" type="button" onClick={() => setPage(Math.min(pageCount, currentPage + 1))} disabled={currentPage === pageCount}>Siguiente</button>
          </nav>
        </div>
      </section>
      </>}
    </main>
    {selected && <DetailDrawer asset={selected} canEdit={canWrite} onClose={() => setSelected(null)} onEdit={() => setEditing({ ...selected })}/>}
    {canWrite && editing && <EditModal asset={editing} onClose={() => setEditing(null)} onSave={saveAsset}/>}
    {canWrite && pdfAssignment && <PdfAssignmentModal assets={assets} onClose={() => setPdfAssignment(false)} onImport={importPdfAssets} onComplete={(assigned, created) => showNotice(`${assigned} ${assigned === 1 ? "equipo asignado" : "equipos asignados"}${created ? ` · ${created} ${created === 1 ? "alta nueva" : "altas nuevas"}` : ""}`)}/>}
    {notice && <div className="toast" role="status">{notice}</div>}
  </div>;
}

function DetailDrawer({ asset, canEdit, onClose, onEdit }: { asset: Asset; canEdit: boolean; onClose: () => void; onEdit: () => void }) {
  const fields = [["Identificador", asset.id], ["N.º de serie", asset.serial || "No registrado"], ["Host name", asset.hostName || "—"], ["Propiedad", asset.ownership || "—"], ["Origen", asset.source], ["Valor aproximado", asset.value || "—"]];
  return <><button className="drawer-backdrop" aria-label="Cerrar ficha" onClick={onClose}/><aside className="drawer" aria-label="Ficha del equipo"><div className="drawer-head"><span className="device-icon large"><Icon name="computer" size={26}/></span><button className="close-button" onClick={onClose} aria-label="Cerrar"><Icon name="close"/></button></div><p className="eyebrow">Ficha del equipo</p><h2>{[asset.brand, asset.model].filter(Boolean).join(" ") || asset.hostName || `Equipo ${asset.id}`}</h2><div className="drawer-status"><span className={`status status-${asset.status.toLowerCase().replaceAll(" ", "-")}`}>{asset.status}</span><span>{asset.type || "Sin clasificar"}</span></div>{asset.qualityFlags.length > 0 && <div className="warning-box"><Icon name="alert"/><div><b>Datos por revisar</b>{asset.qualityFlags.map(flag => <span key={flag}>{flag}</span>)}</div></div>}<dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><section className="drawer-section"><h3>Asignación</h3><p>{asset.assignedTo || "Sin asignar"}</p>{asset.previousUsers && <small>Usuario(s) anterior: {asset.previousUsers}</small>}</section><section className="drawer-section"><h3>Especificaciones</h3><p>{asset.specs || "Sin información técnica"}</p></section><section className="drawer-section"><h3>Comentarios</h3><p>{asset.notes || "Sin comentarios"}</p></section>{canEdit && <button className="primary full" onClick={onEdit}>Editar equipo</button>}</aside></>;
}

function EditModal({ asset, onClose, onSave }: { asset: Asset; onClose: () => void; onSave: (asset: Asset) => void }) {
  const [form, setForm] = useState(asset);
  const set = (key: keyof Asset, value: string) => setForm(current => ({ ...current, [key]: value }));
  return <div className="modal-wrap" role="dialog" aria-modal="true" aria-label={asset.id ? "Editar equipo" : "Añadir equipo"}><button className="modal-backdrop" aria-label="Cerrar" onClick={onClose}/><form className="modal" onSubmit={e => { e.preventDefault(); onSave(form); }}><div className="modal-head"><div><p className="eyebrow">Inventario</p><h2>{asset.id ? "Editar equipo" : "Añadir equipo"}</h2></div><button type="button" className="close-button" onClick={onClose}><Icon name="close"/></button></div><div className="form-grid">
    <label>Marca<input value={form.brand} onChange={e => set("brand", e.target.value)} placeholder="Dell"/></label><label>Modelo<input value={form.model} onChange={e => set("model", e.target.value)} placeholder="Latitude 5540"/></label>
    <label>N.º de serie<input value={form.serial} onChange={e => set("serial", e.target.value)} placeholder="Service Tag"/></label><label>Host name<input value={form.hostName} onChange={e => set("hostName", e.target.value)} placeholder="PC-001"/></label>
    <label>Estado<select value={form.status} onChange={e => set("status", e.target.value)}>{statusOrder.slice(1).map(option => <option key={option}>{option}</option>)}</select></label><label>Tipo<input value={form.type} onChange={e => set("type", e.target.value)} placeholder="Portátil"/></label>
    <label className="wide">Usuario o ubicación<input value={form.assignedTo} onChange={e => set("assignedTo", e.target.value)} placeholder="Persona, oficina o cliente"/></label>
    <label className="wide">Especificaciones<textarea value={form.specs} onChange={e => set("specs", e.target.value)} rows={3}/></label><label className="wide">Comentarios<textarea value={form.notes} onChange={e => set("notes", e.target.value)} rows={3}/></label>
  </div><div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button className="primary" type="submit">Guardar equipo</button></div></form></div>;
}
