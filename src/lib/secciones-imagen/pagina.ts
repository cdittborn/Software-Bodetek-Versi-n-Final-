/**
 * Jardines y Banderas: lo común de sus páginas (servidor): revisa la sección y la subcategoría,
 * los permisos y carga los datos.
 */
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { leerCategoria, leerSubtipo } from "@/lib/categorias/lectura";
import { CONFIG_SECCION, esSeccion, type ConfigSeccion } from "@/lib/secciones-imagen/config";
import { cargarSeccion, type CargaSeccion } from "@/lib/secciones-imagen/cargar";

export type PaginaSeccion = {
  config: ConfigSeccion;
  carga: CargaSeccion;
  /** Igual que el Pórtico: permiso de editar Trabajos y rol Gerente General, Administrador o Asistente. */
  puedeEditar: boolean;
  /** Trabajos, documentos y fotos: borran solo Gerente General y Administrador. */
  puedeBorrar: boolean;
};

export async function prepararPaginaSeccion(seccion: string, categoriaId: string, subtipoId: string): Promise<PaginaSeccion> {
  if (!esSeccion(seccion)) notFound();
  const config = CONFIG_SECCION[seccion];
  const supabase = await createClient();
  const user = await getAuthUser();
  if (!user) redirect("/login");

  const [categoria, subtipo, perfil] = await Promise.all([
    leerCategoria(supabase, categoriaId),
    leerSubtipo(supabase, subtipoId),
    getPerfil(user.id),
  ]);
  if (!categoria || !subtipo || subtipo.categoria_id !== categoriaId || subtipo.clave !== config.claveSubtipo) {
    notFound();
  }

  const rol = perfil?.rol ?? "";
  const [{ data: permiso }, carga] = await Promise.all([
    supabase.from("modulo_permisos").select("puede_editar").eq("rol", rol).eq("modulo", "trabajos").maybeSingle(),
    cargarSeccion(supabase, config),
  ]);

  return {
    config,
    carga,
    puedeEditar: permiso?.puede_editar === true && ["admin", "pablo", "asistente"].includes(rol),
    puedeBorrar: permiso?.puede_editar === true && ["admin", "pablo"].includes(rol),
  };
}
