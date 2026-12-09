import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { borrarObjetosR2 } from "@/lib/r2/deleteObjects";
import { autorizarCarpeta, keyPerteneceACarpeta } from "@/lib/storage/autorizarCarpeta";
import { carpetaIntervencionDocs } from "@/lib/fachadas/carpetas";
import { logErrorFachadas } from "@/lib/fachadas/log";

const schema = z.object({ documentoId: z.string().uuid() });

/** Gerente General (admin) y Administrador (pablo): igual que borrar fotos e intervenciones. */
const ROLES_BORRAR = ["admin", "pablo"];

/** Columnas que pueden apuntar a un archivo en R2: si alguna lo usa, el archivo no se borra. */
const USOS_DE_KEY: [tabla: string, columna: string][] = [
  ["fachada_documentos", "archivo_key"],
  ["fachada_archivos", "object_key"],
  ["fachada_archivos", "thumbnail_key"],
  ["fachada_media", "object_key"],
  ["fachada_media", "thumbnail_key"],
  ["fachada_cotizaciones", "cotizacion_key"],
  ["fachada_cotizaciones", "factura_key"],
  ["fachada_hojalateria", "cotizacion_key"],
  ["fachada_hojalateria", "factura_key"],
  ["fachada_materiales", "factura_key"],
  ["fachadas", "foto_key"],
  ["fachadas", "plano_key"],
];

/**
 * Borra un documento de una intervención (cotización, factura o boleta: fachada_documentos).
 * Primero la fila; después su archivo en R2, solo si está en la carpeta de documentos de esa
 * intervención y ningún otro registro lo usa.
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
    const { documentoId } = parsed.data;

    const { data: perfil } = await supabase.from("perfiles").select("rol").eq("id", user.id).maybeSingle();
    if (!ROLES_BORRAR.includes(perfil?.rol ?? "")) {
      return NextResponse.json(
        { error: "Solo el Gerente General y el Administrador pueden borrar documentos." },
        { status: 403 },
      );
    }

    const { data: documento, error: errLeer } = await supabase
      .from("fachada_documentos")
      .select("id, intervencion_id, archivo_key, fachada_intervenciones(fachada_id)")
      .eq("id", documentoId)
      .maybeSingle();
    if (errLeer) return NextResponse.json({ error: errLeer.message }, { status: 500 });
    if (!documento) return NextResponse.json({ error: "Documento no encontrado o sin acceso" }, { status: 404 });

    const rel = documento.fachada_intervenciones as { fachada_id: string } | { fachada_id: string }[] | null;
    const fachadaId = Array.isArray(rel) ? rel[0]?.fachada_id : rel?.fachada_id;
    if (!fachadaId) return NextResponse.json({ error: "No encontré la intervención del documento" }, { status: 404 });

    const carpeta = carpetaIntervencionDocs(fachadaId, documento.intervencion_id as string);
    const authz = await autorizarCarpeta(supabase, user.id, carpeta, "eliminar");
    if (!authz.ok) return NextResponse.json({ error: authz.error }, { status: authz.status });

    const { error: errBorrar, count } = await supabase
      .from("fachada_documentos")
      .delete({ count: "exact" })
      .eq("id", documentoId);
    if (errBorrar) return NextResponse.json({ error: errBorrar.message }, { status: 500 });
    if (count === 0) {
      return NextResponse.json({ error: "No tienes permiso para borrar este documento." }, { status: 403 });
    }

    // El archivo en R2: solo si es de la carpeta de documentos de esa intervención y nadie más lo usa.
    const key = documento.archivo_key as string | null;
    if (key && keyPerteneceACarpeta(key, carpeta)) {
      const usos = await Promise.all(
        USOS_DE_KEY.map(([tabla, columna]) =>
          supabase.from(tabla).select("*", { count: "exact", head: true }).eq(columna, key),
        ),
      );
      const hayError = usos.some((u) => u.error);
      const enUso = usos.some((u) => (u.count ?? 0) > 0);
      if (!hayError && !enUso) {
        try {
          await borrarObjetosR2([key]);
        } catch (err) {
          // El documento ya no aparece; si el archivo no se pudo borrar, queda huérfano y se registra.
          logErrorFachadas("borrar-documento R2", err);
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error al borrar el documento" },
      { status: 500 },
    );
  }
}
