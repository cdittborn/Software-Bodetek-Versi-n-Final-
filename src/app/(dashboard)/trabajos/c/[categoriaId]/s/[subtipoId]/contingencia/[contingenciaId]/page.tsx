import { notFound, redirect } from "next/navigation";
import { AvisoTablasPendientes } from "@/components/contingencias/AvisoTablasPendientes";
import { FichaContingenciaVista } from "@/components/contingencias/FichaContingenciaVista";
import { cargarFichaContingencia, permisoContingencias } from "@/lib/contingencias/cargar";
import { leerCategoria } from "@/lib/categorias/lectura";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { isCategoriaContingencias, subtipoHref } from "@/lib/trabajos";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; contingenciaId: string }>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ficha de una contingencia, dentro de Contingencias › subcategoría (el layout ya revisa la visibilidad). */
export default async function ContingenciaPage({ params }: PageProps) {
  const { categoriaId, subtipoId, contingenciaId } = await params;
  if (!UUID.test(contingenciaId)) notFound();

  const supabase = await createClient();
  const user = await getAuthUser();
  if (!user) redirect("/login");
  const perfil = await getPerfil(user.id);
  if (!perfil?.rol) redirect("/login");

  const [categoria, permiso, ficha] = await Promise.all([
    leerCategoria(supabase, categoriaId),
    permisoContingencias(supabase, perfil.rol),
    cargarFichaContingencia(supabase, contingenciaId),
  ]);
  if (!categoria || !isCategoriaContingencias(categoria.clave)) notFound();
  if (!permiso.puedeVer) redirect("/login");

  if (ficha.tablasPendientes) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-10">
        <AvisoTablasPendientes />
      </main>
    );
  }
  if (ficha.error) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-10">
        <p className="text-sm text-destructive">{ficha.error}</p>
      </main>
    );
  }
  if (!ficha.contingencia || ficha.contingencia.subtipoId !== subtipoId) notFound();

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10">
      <FichaContingenciaVista
        contingencia={ficha.contingencia}
        destinos={ficha.destinos}
        hrefLista={subtipoHref(categoriaId, subtipoId)}
        puedeEditar={permiso.puedeEditar}
      />
    </main>
  );
}
