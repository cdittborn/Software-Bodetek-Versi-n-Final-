import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { isSubtipoFachadas, subtipoHref } from "@/lib/trabajos";
import { leerCategoria, leerSubtipo } from "@/lib/categorias/lectura";
import { hoyIsoChile } from "@/lib/fachadas/ficha";
import { logErrorFachadas } from "@/lib/fachadas/log";
import { cargarFachadasVista } from "@/lib/fachadas/vista/cargarReal";
import { puedeVerRemuneracion } from "@/lib/fachadas/vista/planillaCostos";
import { CostosFachadasReal } from "@/components/fachadas/vista/costos/CostosFachadasReal";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string }>;
};

/**
 * Imagen › Fachadas › Costos: tarjetas, período y pestañas como la planilla de Pablo.
 * Mismos permisos que la vista principal; la remuneración solo llega al Gerente General y al Administrador (RLS).
 */
export default async function CostosFachadasPage({ params }: PageProps) {
  const { categoriaId, subtipoId } = await params;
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
    logErrorFachadas("CostosFachadasPage", carga.error);
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No se pudieron cargar los costos de Fachadas: {carga.error}
        </p>
      </main>
    );
  }

  const rol = perfil?.rol ?? null;
  return (
    <CostosFachadasReal
      datos={carga.datos}
      hoy={hoyIsoChile()}
      subtitulo={categoria.nombre}
      titulo={subtipo.nombre}
      hrefVolver={subtipoHref(categoriaId, subtipoId)}
      puedeEditar={permiso?.puede_editar === true}
      puedeBorrar={rol === "admin" || rol === "pablo"}
      verRemuneracion={puedeVerRemuneracion(rol)}
    />
  );
}
