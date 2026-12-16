import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { isSubtipoLetrerosLocales } from "@/lib/trabajos";
import { leerCategoria, leerSubtipo } from "@/lib/categorias/lectura";
import { cargarLetreros } from "@/lib/letreros/cargar";
import { hoyChile, LETRERO_UUID_RE, listaLetrerosHref } from "@/lib/letreros/reglas";
import { FichaLetreros } from "@/components/letreros/FichaLetreros";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; recintoId: string }>;
};

/** Letreros de locales: los 4 bloques (Marca y Número, Antes y Después) de un local o bodega. */
export default async function FichaLetrerosPage({ params }: PageProps) {
  const { categoriaId, subtipoId, recintoId } = await params;
  if (!LETRERO_UUID_RE.test(recintoId)) notFound();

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
    !isSubtipoLetrerosLocales(subtipo.clave)
  ) {
    notFound();
  }

  const rol = perfil?.rol ?? "";
  const [{ data: permiso }, carga] = await Promise.all([
    supabase
      .from("modulo_permisos")
      .select("puede_editar")
      .eq("rol", rol)
      .eq("modulo", "trabajos")
      .maybeSingle(),
    cargarLetreros(supabase, { recintoId }),
  ]);

  if (!carga.ok) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {carga.faltaSql
            ? "Falta aplicar en la base el SQL de Letreros de locales."
            : `No se pudo cargar el recinto: ${carga.error}`}
        </p>
      </main>
    );
  }
  const recinto = carga.recintos[0];
  if (!recinto) notFound();

  // Igual que Fachadas: editan quienes tienen permiso de editar Trabajos (la base además exige
  // Gerente General, Administrador o Asistente); borran Gerente General y Administrador.
  const puedeEditar = permiso?.puede_editar === true && ["admin", "pablo", "asistente"].includes(rol);
  const puedeBorrar = rol === "admin" || rol === "pablo";

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 md:py-10">
      <FichaLetreros
        recinto={recinto}
        hrefVolver={listaLetrerosHref(categoriaId, subtipoId)}
        hoy={hoyChile()}
        puedeEditar={puedeEditar}
        puedeBorrar={puedeBorrar}
      />
    </main>
  );
}
