import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { isSubtipoFachadas } from "@/lib/trabajos";
import { leerCategoria, leerSubtipo } from "@/lib/categorias/lectura";
import { hoyIsoChile } from "@/lib/fachadas/ficha";
import { logErrorFachadas } from "@/lib/fachadas/log";
import { costosHref, reporteHref } from "@/lib/fachadas/rutas";
import { cargarFachadasVista } from "@/lib/fachadas/vista/cargarReal";
import { puedeVerRemuneracion } from "@/lib/fachadas/vista/planillaCostos";
import { FachadasVistaReal } from "@/components/fachadas/vista/FachadasVistaReal";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string }>;
};

/** Imagen › Fachadas: plano, indicadores, calendario, tabla y fichas de las 69 fachadas. */
export default async function FachadasSubtipoPage({ params }: PageProps) {
  const { categoriaId, subtipoId } = await params;
  const supabase = await createClient();
  const user = await getAuthUser();
  if (!user) redirect("/login");

  const [categoria, subtipo, perfil] = await Promise.all([
    leerCategoria(supabase, categoriaId),
    leerSubtipo(supabase, subtipoId),
    getPerfil(user.id),
  ]);

  if (
    !categoria ||
    !subtipo ||
    subtipo.categoria_id !== categoriaId ||
    !isSubtipoFachadas(subtipo.clave)
  ) {
    notFound();
  }

  const [{ data: permiso }, carga] = await Promise.all([
    supabase
      .from("modulo_permisos")
      .select("puede_editar")
      .eq("rol", perfil?.rol ?? "")
      .eq("modulo", "trabajos")
      .maybeSingle(),
    cargarFachadasVista(supabase),
  ]);

  if (!carga.ok) {
    logErrorFachadas("FachadasSubtipoPage", carga.error);
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {carga.faltaPaso1
            ? "Falta aplicar en la base el paso 1 de Fachadas (datos del plano y costos). Sin eso esta pantalla no puede cargar."
            : `No se pudo cargar Fachadas: ${carga.error}`}
        </p>
      </main>
    );
  }

  return (
    <FachadasVistaReal
      datos={carga.datos}
      hoy={hoyIsoChile()}
      titulo={subtipo.nombre}
      subtitulo={categoria.nombre}
      puedeEditar={permiso?.puede_editar === true}
      puedeBorrar={perfil?.rol === "admin" || perfil?.rol === "pablo"}
      puedeEditarEmpresas={perfil?.rol === "admin" || perfil?.rol === "pablo"}
      orientacionDisponible={carga.orientacionDisponible}
      fase2Disponible={carga.fase2Disponible}
      hrefReporte={reporteHref(categoriaId, subtipoId)}
      hrefCostos={costosHref(categoriaId, subtipoId)}
      verRemuneracion={puedeVerRemuneracion(perfil?.rol ?? null)}
    />
  );
}
