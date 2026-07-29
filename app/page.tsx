import InventoryApp from "./inventory-app";
import { chatGPTSignInPath, chatGPTSignOutPath, getChatGPTUser } from "./chatgpt-auth";
import { findAuthorizedUser, getDatabase } from "./server-auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (process.env.DEPLOYMENT_MODE === "docker") {
    return <InventoryApp currentUser={{
      email: "administrador@local",
      displayName: "Administrador local",
      role: "admin",
    }} />;
  }

  const identity = await getChatGPTUser();
  if (!identity) {
    return <AccessScreen title="Accede al inventario" text="Identifícate con el correo que el Superadmin haya autorizado." action="Iniciar sesión con ChatGPT" href={chatGPTSignInPath("/")} />;
  }

  const user = await findAuthorizedUser(await getDatabase(), identity.email, identity.fullName);
  if (!user) {
    return <AccessScreen title="Acceso pendiente" text={`El correo ${identity.email} se ha validado correctamente, pero todavía no está autorizado. Pide al Superadmin que lo añada al panel.`} action="Usar otra cuenta" href={chatGPTSignOutPath("/")} />;
  }

  return <InventoryApp currentUser={user} />;
}

function AccessScreen({ title, text, action, href }: { title: string; text: string; action: string; href: string }) {
  return <main className="access-page"><section className="access-card"><span className="access-mark" aria-hidden="true">IT</span><p className="eyebrow">Inventario IT</p><h1>{title}</h1><p>{text}</p><a className="primary access-action" href={href}>{action}</a><small>La identidad se valida de forma segura mediante tu cuenta de ChatGPT.</small></section></main>;
}
