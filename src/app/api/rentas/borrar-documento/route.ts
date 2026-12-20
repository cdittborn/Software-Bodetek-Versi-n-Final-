import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { borrarObjetosR2 } from "@/lib/r2/deleteObjects";
import { keyPerteneceACarpeta } from "@/lib/storage/autorizarCarpeta";
import { puedeEditarRentas } from "@/lib/rentas/permisos";
import { carpetaRentas } from "@/lib/rentas/rutas";

const schema = z.object({ id: z.string().uuid() });

/**
 * Borra un documento de un contrato de Rentas (solo el Gerente General; la base lo exige también).
 * Primero la fila en la base; después el archivo en R2, solo si está en la carpeta de ese contrato.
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

    if (!(await puedeEditarRentas(supabase))) {
      return NextResponse.json({ error: "Solo el Gerente General puede borrar documentos de Rentas." }, { status: 403 });
    }

    const { data: doc } = await supabase
      .from("rentas_documentos")
      .select("id, contrato_id, object_key")
      .eq("id", parsed.data.id)
      .maybeSingle();
    if (!doc) return NextResponse.json({ error: "Documento no encontrado o sin acceso" }, { status: 404 });

    const { error, count } = await supabase.from("rentas_documentos").delete({ count: "exact" }).eq("id", doc.id);
    if (error) return NextResponse.json({ error: `No se pudo borrar: ${error.message}` }, { status: 409 });
    if (count === 0) return NextResponse.json({ error: "No tienes permiso para borrar esto." }, { status: 403 });

    const key = doc.object_key as string;
    if (keyPerteneceACarpeta(key, carpetaRentas(doc.contrato_id as string))) {
      try {
        await borrarObjetosR2([key]);
      } catch (err) {
        // La fila ya no existe: el archivo queda huérfano en R2 (solo se registra).
        console.error("[rentas borrar R2]", err instanceof Error ? err.message : err);
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Error al borrar" }, { status: 500 });
  }
}
