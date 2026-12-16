import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  borrarArchivosSinUso,
  mensajeBase,
  rolActual,
  ROLES_BORRAR_LETREROS,
} from "@/lib/letreros/borrar-servidor";

const schema = z.object({ registroId: z.string().uuid() });

/**
 * Borra un bloque completo (Antes o Después de un letrero) con sus fotos. Solo Gerente General y Administrador.
 * La base no deja borrar un "Antes" mientras exista su "Después".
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
        { error: "Solo el Gerente General y el Administrador pueden borrar registros." },
        { status: 403 },
      );
    }

    const { data: registro, error: errLeer } = await supabase
      .from("letrero_registros")
      .select("id, recinto_id, letrero_fotos (object_key, thumbnail_key)")
      .eq("id", parsed.data.registroId)
      .maybeSingle();
    if (errLeer) return NextResponse.json({ error: errLeer.message }, { status: 500 });
    if (!registro) return NextResponse.json({ error: "Registro no encontrado o sin acceso" }, { status: 404 });

    const { error: errBorrar, count } = await supabase
      .from("letrero_registros")
      .delete({ count: "exact" })
      .eq("id", registro.id);
    if (errBorrar) {
      return NextResponse.json({ error: mensajeBase(errBorrar, "No se pudo borrar el registro") }, { status: 409 });
    }
    if (count === 0) {
      return NextResponse.json({ error: "No tienes permiso para borrar este registro." }, { status: 403 });
    }

    const fotos = (registro.letrero_fotos ?? []) as { object_key: string; thumbnail_key: string | null }[];
    await borrarArchivosSinUso(
      supabase,
      registro.recinto_id as string,
      fotos.flatMap((f) => [f.object_key, f.thumbnail_key]),
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error al borrar el registro" },
      { status: 500 },
    );
  }
}
