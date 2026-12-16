import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  borrarArchivosSinUso,
  mensajeBase,
  rolActual,
  ROLES_BORRAR_LETREROS,
} from "@/lib/letreros/borrar-servidor";

const schema = z.object({ fotoId: z.string().uuid() });

/**
 * Borra una foto de un bloque de Letreros de locales. Solo Gerente General y Administrador.
 * La base no deja que el bloque quede con menos de 5 fotos o sin frontis o sin letrero.
 * Primero la fila; después el archivo en R2 (solo si es de la carpeta del recinto y nadie más lo usa).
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

    if (!ROLES_BORRAR_LETREROS.includes((await rolActual(supabase, user.id)) ?? "")) {
      return NextResponse.json(
        { error: "Solo el Gerente General y el Administrador pueden borrar fotos." },
        { status: 403 },
      );
    }

    const { data: foto, error: errLeer } = await supabase
      .from("letrero_fotos")
      .select("id, object_key, thumbnail_key, letrero_registros!inner (recinto_id)")
      .eq("id", parsed.data.fotoId)
      .maybeSingle();
    if (errLeer) return NextResponse.json({ error: errLeer.message }, { status: 500 });
    if (!foto) return NextResponse.json({ error: "Foto no encontrada o sin acceso" }, { status: 404 });
    const reg = foto.letrero_registros as unknown as { recinto_id: string } | { recinto_id: string }[];
    const recintoId = Array.isArray(reg) ? reg[0]?.recinto_id : reg.recinto_id;

    const { error: errBorrar, count } = await supabase
      .from("letrero_fotos")
      .delete({ count: "exact" })
      .eq("id", foto.id);
    if (errBorrar) {
      return NextResponse.json({ error: mensajeBase(errBorrar, "No se pudo borrar la foto") }, { status: 409 });
    }
    if (count === 0) {
      return NextResponse.json({ error: "No tienes permiso para borrar esta foto." }, { status: 403 });
    }

    if (recintoId) await borrarArchivosSinUso(supabase, recintoId, [foto.object_key, foto.thumbnail_key]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error al borrar la foto" },
      { status: 500 },
    );
  }
}
