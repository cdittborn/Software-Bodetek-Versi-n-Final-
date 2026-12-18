/**
 * Pórtico de entrada: lo común de sus páginas (servidor): revisa la subcategoría, los permisos y carga los datos.
 */
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { leerCategoria, leerSubtipo } from "@/lib/categorias/lectura";
import { isSubtipoPorticoEntrada } from "@/lib/trabajos";
import { cargarPortico, type CargaPortico } from "@/lib/portico/cargar";

export type PaginaPortico = {
  carga: CargaPortico;
  /** Igual que Fachadas: permiso de editar Trabajos y rol Gerente General, Administrador o Asistente. */
  puedeEditar: boolean;
  /** Borran solo Gerente General y Administrador. */
  puedeBorrar: boolean;
};

export async function prepararPaginaPortico(categoriaId: string, subtipoId: string): Promise<PaginaPortico> {
  const supabase = await createClient();
  const user = await getAuthUser();
  if (!user) redirect("/login");

  const [categoria, subtipo, perfil] = await Promise.all([
    leerCategoria(supabase, categoriaId),
    leerSubtipo(supabase, subtipoId),
    getPerfil(user.id),
  ]);
  if (!categoria || !subtipo || subtipo.categoria_id !== categoriaId || !isSubtipoPorticoEntrada(subtipo.clave)) {
    notFound();
  }

  const rol = perfil?.rol ?? "";
  const [{ data: permiso }, carga] = await Promise.all([
    supabase.from("modulo_permisos").select("puede_editar").eq("rol", rol).eq("modulo", "trabajos").maybeSingle(),
    cargarPortico(supabase),
  ]);

  return {
    carga,
    puedeEditar: permiso?.puede_editar === true && ["admin", "pablo", "asistente"].includes(rol),
    puedeBorrar: permiso?.puede_editar === true && ["admin", "pablo"].includes(rol),
  };
}
