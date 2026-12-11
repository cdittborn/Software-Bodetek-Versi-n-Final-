import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { puedeVerRemuneracion } from "@/lib/fachadas/vista/planillaCostos";
import { isSubtipoFachadas } from "@/lib/trabajos";
import { leerCategoria, leerSubtipo } from "@/lib/categorias/lectura";
import { logErrorFachadas } from "@/lib/fachadas/log";
import { cargarFachadasVista, type CargaFachadasVista } from "@/lib/fachadas/vista/cargarReal";

/**
 * Lo mismo que carga Imagen › Fachadas, para sus reportes: pide sesión, revisa que el subtipo sea Fachadas
 * y lee los datos con los permisos de quien mira (RLS). Los reportes solo muestran: no guardan nada.
 */
export async function cargarParaReporte(
  categoriaId: string,
  subtipoId: string,
  origen: string,
): Promise<CargaFachadasVista & { verRemuneracion: boolean }> {
  const supabase = await createClient();
  const user = await getAuthUser();
  if (!user) redirect("/login");

  const [categoria, subtipo, perfil] = await Promise.all([
    leerCategoria(supabase, categoriaId),
    leerSubtipo(supabase, subtipoId),
    getPerfil(user.id),
  ]);
  if (!categoria || !subtipo || subtipo.categoria_id !== categoriaId || !isSubtipoFachadas(subtipo.clave)) {
    notFound();
  }

  const carga = await cargarFachadasVista(supabase);
  if (!carga.ok) logErrorFachadas(origen, carga.error);
  return { ...carga, verRemuneracion: puedeVerRemuneracion(perfil?.rol ?? null) };
}
