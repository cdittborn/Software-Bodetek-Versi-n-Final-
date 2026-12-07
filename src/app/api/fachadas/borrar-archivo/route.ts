import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { borrarObjetosR2 } from "@/lib/r2/deleteObjects";
import { autorizarCarpeta, carpetaFachadaGeneral, keyPerteneceACarpeta } from "@/lib/storage/autorizarCarpeta";
import { logErrorFachadas } from "@/lib/fachadas/log";

const schema = z.object({ archivoId: z.string().uuid() });

/** Gerente General (admin) y Administrador (pablo): igual que borrar una intervención. */
const ROLES_BORRAR = ["admin", "pablo"];

/**
 * Borra una foto o video de la ficha de una fachada (fachada_archivos).
 * Primero la fila; después el archivo en R2, solo si está en la carpeta de esa fachada
 * y ninguna otra fila lo usa (las fotos antiguas pueden compartir el archivo con la ficha vieja).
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
    const { archivoId } = parsed.data;

    const { data: perfil } = await supabase.from("perfiles").select("rol").eq("id", user.id).maybeSingle();
    if (!ROLES_BORRAR.includes(perfil?.rol ?? "")) {
      return NextResponse.json(
        { error: "Solo el Gerente General y el Administrador pueden borrar fotos y videos." },
        { status: 403 },
      );
    }

    const { data: archivo, error: errLeer } = await supabase
      .from("fachada_archivos")
      .select("id, fachada_id, object_key, thumbnail_key")
      .eq("id", archivoId)
      .maybeSingle();
    if (errLeer) return NextResponse.json({ error: errLeer.message }, { status: 500 });
    if (!archivo) return NextResponse.json({ error: "Archivo no encontrado o sin acceso" }, { status: 404 });

    const authz = await autorizarCarpeta(supabase, user.id, carpetaFachadaGeneral(archivo.fachada_id), "eliminar");
    if (!authz.ok) return NextResponse.json({ error: authz.error }, { status: authz.status });

    const { error: errBorrar, count } = await supabase
      .from("fachada_archivos")
      .delete({ count: "exact" })
      .eq("id", archivoId);
    if (errBorrar) return NextResponse.json({ error: errBorrar.message }, { status: 500 });
    if (count === 0) {
      return NextResponse.json({ error: "No tienes permiso para borrar este archivo." }, { status: 403 });
    }

    // El archivo en R2: solo si es de la carpeta de esta fachada y nadie más lo usa.
    const carpetaFachada = `fachadas/${archivo.fachada_id}`;
    const candidatas = [archivo.object_key, archivo.thumbnail_key].filter(
      (k): k is string => typeof k === "string" && keyPerteneceACarpeta(k, carpetaFachada),
    );
    const borrables: string[] = [];
    for (const key of candidatas) {
      const usos = await Promise.all([
        supabase.from("fachada_archivos").select("id", { count: "exact", head: true }).eq("object_key", key),
        supabase.from("fachada_archivos").select("id", { count: "exact", head: true }).eq("thumbnail_key", key),
        supabase.from("fachadas").select("id", { count: "exact", head: true }).eq("foto_key", key),
        supabase.from("fachadas").select("id", { count: "exact", head: true }).eq("plano_key", key),
      ]);
      const hayError = usos.some((u) => u.error);
      const enUso = usos.some((u) => (u.count ?? 0) > 0);
      if (!hayError && !enUso) borrables.push(key);
    }
    try {
      await borrarObjetosR2(borrables);
    } catch (err) {
      // La foto ya no aparece en la ficha; si el archivo no se pudo borrar, queda huérfano y se registra.
      logErrorFachadas("borrar-archivo R2", err);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error al borrar el archivo" },
      { status: 500 },
    );
  }
}
