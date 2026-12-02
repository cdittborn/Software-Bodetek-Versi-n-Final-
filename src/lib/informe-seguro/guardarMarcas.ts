/**
 * Guarda las marcas "No incluido en su inspección" (tabla informe_seguro_marcas_liquidador).
 * Aparte del guardado del borrador: cada marca se guarda al instante y no toca el informe.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CambioMarca } from "@/lib/informe-seguro/marcasLiquidador";

/** Guarda un cambio de marca "No incluido en su inspección". El informe tiene que estar guardado. */
export async function guardarCambioMarca(input: {
  supabase: SupabaseClient;
  eventoId: string;
  cambio: CambioMarca;
}): Promise<{ ok: boolean; error?: string }> {
  const { data: informe, error: errorInforme } = await input.supabase
    .from("informes_seguro")
    .select("id")
    .eq("evento_id", input.eventoId)
    .maybeSingle();
  if (errorInforme) return { ok: false, error: errorInforme.message };
  if (!informe) return { ok: false, error: "Guarda el informe una vez antes de marcar." };
  const tabla = input.supabase.from("informe_seguro_marcas_liquidador");
  const c = input.cambio;
  const zona = c.tipo === "recinto" ? null : c.zona;
  const delMismo = <T extends { eq: (col: string, v: string) => T; is: (col: string, v: null) => T }>(q: T) => {
    const base = q.eq("informe_id", informe.id as string).eq("trabajo_id", c.trabajoId);
    return zona === null ? base.is("tipo_problema", null) : base.eq("tipo_problema", zona);
  };
  let error: { code?: string; message: string } | null = null;
  if (c.tipo === "confirmar") {
    ({ error } = await delMismo(tabla.update({ por_revisar: false })));
  } else {
    ({ error } = await delMismo(tabla.delete()));
    const poner = c.tipo === "zona" ? c.marcada : c.motivo !== null;
    if (!error && poner) {
      ({ error } = await input.supabase.from("informe_seguro_marcas_liquidador").insert({
        informe_id: informe.id,
        trabajo_id: c.trabajoId,
        tipo_problema: zona,
        motivo: c.tipo === "zona" ? "zona_no_anotada" : c.motivo,
        por_revisar: false,
      }));
    }
  }
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return { ok: false, error: "Falta aplicar el SQL de las marcas en la base." };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
