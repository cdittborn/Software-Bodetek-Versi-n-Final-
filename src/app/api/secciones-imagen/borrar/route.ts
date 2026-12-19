import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { borrarObjetosR2 } from "@/lib/r2/deleteObjects";
import { keyPerteneceACarpeta } from "@/lib/storage/autorizarCarpeta";
import { carpetaSeccion } from "@/lib/secciones-imagen/rutas";

const schema = z.object({
  seccion: z.enum(["jardines", "banderas"]),
  que: z.enum(["intervencion", "documento", "foto"]),
  id: z.string().uuid(),
});

/** Gerente General (admin) y Administrador (pablo): igual que el Pórtico. La base lo exige también. */
const ROLES_BORRAR = ["admin", "pablo"];

type Cliente = Awaited<ReturnType<typeof createClient>>;
type Archivos = { intervencionId: string; keys: (string | null)[] };
type Seccion = z.infer<typeof schema>["seccion"];
type Que = z.infer<typeof schema>["que"];

async function archivosDe(supabase: Cliente, seccion: Seccion, que: Que, id: string): Promise<Archivos | null> {
  if (que === "foto") {
    const { data } = await supabase
      .from(`${seccion}_fotos`)
      .select("intervencion_id, object_key, thumbnail_key")
      .eq("id", id)
      .maybeSingle();
    return data ? { intervencionId: data.intervencion_id, keys: [data.object_key, data.thumbnail_key] } : null;
  }
  if (que === "documento") {
    const { data } = await supabase.from(`${seccion}_documentos`).select("intervencion_id, object_key").eq("id", id).maybeSingle();
    return data ? { intervencionId: data.intervencion_id, keys: [data.object_key] } : null;
  }
  const { data } = await supabase.from(`${seccion}_intervenciones`).select("id").eq("id", id).maybeSingle();
  if (!data) return null;
  const [fotos, docs] = await Promise.all([
    supabase.from(`${seccion}_fotos`).select("object_key, thumbnail_key").eq("intervencion_id", id),
    supabase.from(`${seccion}_documentos`).select("object_key").eq("intervencion_id", id),
  ]);
  return {
    intervencionId: data.id as string,
    keys: [
      ...((fotos.data ?? []) as { object_key: string; thumbnail_key: string | null }[]).flatMap((f) => [f.object_key, f.thumbnail_key]),
      ...((docs.data ?? []) as { object_key: string | null }[]).map((d) => d.object_key),
    ],
  };
}

/**
 * Borra un trabajo de Jardines o Banderas (con sus documentos y fotos), un documento o una foto.
 * Primero la fila en la base; después los archivos en R2, solo los de la carpeta de ese trabajo.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    const { seccion, que, id } = parsed.data;

    const { data: perfil } = await supabase.from("perfiles").select("rol").eq("id", user.id).maybeSingle();
    if (!ROLES_BORRAR.includes((perfil?.rol as string | undefined) ?? "")) {
      return NextResponse.json({ error: "Solo el Gerente General y el Administrador pueden borrar." }, { status: 403 });
    }

    const archivos = await archivosDe(supabase, seccion, que, id);
    if (!archivos) return NextResponse.json({ error: "No encontrado o sin acceso" }, { status: 404 });

    const tabla = que === "foto" ? `${seccion}_fotos` : que === "documento" ? `${seccion}_documentos` : `${seccion}_intervenciones`;
    const { error, count } = await supabase.from(tabla).delete({ count: "exact" }).eq("id", id);
    if (error) return NextResponse.json({ error: `No se pudo borrar: ${error.message}` }, { status: 409 });
    if (count === 0) return NextResponse.json({ error: "No tienes permiso para borrar esto." }, { status: 403 });

    const carpeta = carpetaSeccion(seccion, archivos.intervencionId);
    const borrables = archivos.keys.filter((k): k is string => typeof k === "string" && keyPerteneceACarpeta(k, carpeta));
    try {
      await borrarObjetosR2(borrables);
    } catch (err) {
      // La fila ya no existe: el archivo queda huérfano en R2 (solo se registra).
      console.error("[secciones-imagen borrar R2]", err instanceof Error ? err.message : err);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Error al borrar" }, { status: 500 });
  }
}
