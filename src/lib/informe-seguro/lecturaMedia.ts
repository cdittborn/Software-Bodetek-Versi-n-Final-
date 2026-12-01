/**
 * Lecturas del informe que comparten el editor y el link público del liquidador.
 * Sin dependencias de Lluvias (el link público no debe cargarlas).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SeleccionMedia } from "@/lib/informe-seguro/snapshot";

/** Columna nueva (seccion, mostrar_gastos) que todavía no está en la base. */
export function columnaAusente(error: { code?: string; message?: string } | null, columna: string): boolean {
  return error?.code === "42703" && (error.message ?? "").includes(columna);
}

/** Lee la selección de archivos del informe; sin la columna seccion (SQL sin aplicar), sin ella. */
export async function leerMediaInforme(
  supabase: SupabaseClient,
  informeId: string,
): Promise<{ data: FilaMediaInforme[] | null; error: { code?: string; message: string } | null }> {
  const con = await supabase
    .from("informe_seguro_media")
    .select("trabajo_media_id, incluido, orden, es_portada, seccion")
    .eq("informe_id", informeId);
  if (!columnaAusente(con.error, "seccion")) {
    return { data: con.data as FilaMediaInforme[] | null, error: con.error };
  }
  const sin = await supabase
    .from("informe_seguro_media")
    .select("trabajo_media_id, incluido, orden, es_portada")
    .eq("informe_id", informeId);
  return { data: sin.data as FilaMediaInforme[] | null, error: sin.error };
}

export type FilaMediaInforme = {
  trabajo_media_id: string;
  incluido: boolean;
  orden: number;
  es_portada: boolean;
  seccion?: string | null;
};

export function mapearMediaInforme(filas: FilaMediaInforme[]): SeleccionMedia[] {
  return filas.map((m) => ({
    trabajoMediaId: m.trabajo_media_id,
    incluido: m.incluido,
    orden: m.orden,
    esPortada: m.es_portada,
    ...(m.seccion === "antes" || m.seccion === "despues" ? { seccion: m.seccion } : {}),
  }));
}

/** ¿El informe tiene encendido "Mostrar gastos al liquidador"? false si la columna no existe. */
export async function leerMostrarGastos(supabase: SupabaseClient, informeId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("informes_seguro")
    .select("mostrar_gastos")
    .eq("id", informeId)
    .maybeSingle();
  if (error) return false;
  return (data as { mostrar_gastos?: boolean } | null)?.mostrar_gastos === true;
}
