import { createClient } from "@/lib/supabase/server";
import { borrarObjetosR2 } from "@/lib/r2/deleteObjects";
import { keyPerteneceACarpeta } from "@/lib/storage/autorizarCarpeta";
import { carpetaLetreros } from "@/lib/letreros/reglas";

type Cliente = Awaited<ReturnType<typeof createClient>>;

/** Gerente General (admin) y Administrador (pablo): igual que borrar fotos en Fachadas. */
export const ROLES_BORRAR_LETREROS = ["admin", "pablo"];

export async function rolActual(supabase: Cliente, userId: string): Promise<string | null> {
  const { data } = await supabase.from("perfiles").select("rol").eq("id", userId).maybeSingle();
  return (data?.rol as string | undefined) ?? null;
}

/** Mensaje de la base (reglas en castellano) o uno genérico. */
export function mensajeBase(error: { code?: string; message?: string } | null, porDefecto: string): string {
  if (!error) return porDefecto;
  if (error.code === "23514" || error.code === "P0001") return error.message ?? porDefecto;
  return `${porDefecto}: ${error.message ?? "error"}`;
}

/**
 * Borra de R2 los archivos que ya no usa ninguna foto, solo si están en la carpeta de ese recinto.
 * Si falla, la foto ya no aparece y el archivo queda huérfano (se registra en el log).
 */
export async function borrarArchivosSinUso(
  supabase: Cliente,
  recintoId: string,
  keys: ReadonlyArray<string | null>,
): Promise<void> {
  const carpeta = carpetaLetreros(recintoId);
  const candidatas = [...new Set(keys)].filter(
    (k): k is string => typeof k === "string" && keyPerteneceACarpeta(k, carpeta),
  );
  const borrables: string[] = [];
  for (const key of candidatas) {
    const usos = await Promise.all([
      supabase.from("letrero_fotos").select("id", { count: "exact", head: true }).eq("object_key", key),
      supabase.from("letrero_fotos").select("id", { count: "exact", head: true }).eq("thumbnail_key", key),
    ]);
    if (usos.some((u) => u.error)) continue;
    if (usos.every((u) => (u.count ?? 0) === 0)) borrables.push(key);
  }
  try {
    await borrarObjetosR2(borrables);
  } catch (err) {
    console.error("[letreros borrar R2]", err instanceof Error ? err.message : err);
  }
}
