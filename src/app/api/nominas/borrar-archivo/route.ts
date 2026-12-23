import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { borrarObjetosR2 } from "@/lib/r2/deleteObjects";
import { keyPerteneceACarpeta } from "@/lib/storage/autorizarCarpeta";
import { CARPETA_NOMINAS } from "@/lib/nominas/rutas";

const schema = z.object({ id: z.string().uuid() });

/**
 * Quita un PDF o foto de Nóminas. La base decide si se puede (Pablo o Cristóbal, y la quincena no puede
 * estar presentada o aprobada). Primero la fila en la base; después el archivo en R2.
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

    const { data: archivo } = await supabase
      .from("nomina_archivos")
      .select("id, object_key")
      .eq("id", parsed.data.id)
      .maybeSingle();
    if (!archivo) return NextResponse.json({ error: "Archivo no encontrado o sin acceso" }, { status: 404 });

    const { error, count } = await supabase.from("nomina_archivos").delete({ count: "exact" }).eq("id", archivo.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    if (count === 0) return NextResponse.json({ error: "No tienes permiso para quitar este archivo." }, { status: 403 });

    const key = String(archivo.object_key);
    if (keyPerteneceACarpeta(key, CARPETA_NOMINAS)) {
      try {
        await borrarObjetosR2([key]);
      } catch (err) {
        console.error("[nominas borrar R2]", err instanceof Error ? err.message : err);
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Error al quitar el archivo" }, { status: 500 });
  }
}
