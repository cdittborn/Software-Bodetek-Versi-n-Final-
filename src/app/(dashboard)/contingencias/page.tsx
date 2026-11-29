import { redirect } from "next/navigation";
import { ContingenciasVista } from "@/components/contingencias/ContingenciasVista";
import { cargarContingencias, permisoContingencias } from "@/lib/contingencias/cargar";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";

export default async function ContingenciasPage() {
  const supabase = await createClient();
  const user = await getAuthUser();
  if (!user) redirect("/login");
  const perfil = await getPerfil(user.id);
  if (!perfil?.rol) redirect("/login");

  const [permiso, listado] = await Promise.all([
    permisoContingencias(supabase, perfil.rol),
    cargarContingencias(supabase),
  ]);
  if (!permiso.puedeVer) redirect("/login");

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10">
      {listado.error ? (
        <p className="text-sm text-destructive">{listado.error}</p>
      ) : (
        <ContingenciasVista
          contingencias={listado.contingencias}
          puedeEditar={permiso.puedeEditar}
          tablasPendientes={listado.tablasPendientes}
        />
      )}
    </main>
  );
}
