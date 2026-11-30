/**
 * Guardado de Contingencias desde el navegador (mismo patrón que
 * guardarCompraMaterial): inserts directos con RLS y PDFs a R2 con URL prefirmada.
 */
import { createClient } from "@/lib/supabase/client";
import type { ArchivosGasto, GastoNuevo } from "@/components/contingencias/FormularioGasto";
import { filasReparto } from "@/lib/contingencias/filas";

export function carpetaContingencia(contingenciaId: string): string {
  return `contingencias/${contingenciaId}/gastos`;
}

async function subirArchivo(
  contingenciaId: string,
  file: File,
): Promise<{ key: string; nombre: string }> {
  const nombre = file.name || "documento.pdf";
  const res = await fetch("/api/storage/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nombreArchivo: nombre,
      tipoArchivo: file.type || "application/octet-stream",
      carpeta: carpetaContingencia(contingenciaId),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; key?: string; error?: string };
  if (!res.ok || !data.url || !data.key) {
    throw new Error(data.error ?? "No se pudo preparar la subida del archivo");
  }
  const put = await fetch(data.url, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": file.type || "application/octet-stream" },
  });
  if (!put.ok) {
    throw new Error(`No se pudo subir “${nombre}” (${put.status}). Intenta de nuevo.`);
  }
  return { key: data.key, nombre };
}

export type NuevaContingencia = {
  /** Subcategoría del menú Contingencias donde se crea (Lluvias, Robos…). */
  subtipoId: string;
  /** Nombre automático (ver nombre.ts). */
  nombre: string;
  fechaInicio: string;
  fechaFin: string | null;
  descripcion: string;
  /** Evento de Lluvias y temporales enlazado (opcional). */
  eventoId: string | null;
};

/** Mensaje en simple para los rechazos esperables de la base. */
export function mensajeErrorCrear(error: { code?: string; message?: string }): string {
  const m = error.message ?? "";
  if (error.code === "23505" && m.includes("contingencias_nombre_unico")) {
    return "Ya existe una contingencia con ese nombre en esta subcategoría. Recarga la página e intenta de nuevo.";
  }
  if (error.code === "23505" && m.includes("evento_id")) {
    return "Ese evento ya está enlazado a otra contingencia. Elige otro o deja el campo vacío.";
  }
  return `No se pudo crear la contingencia: ${m}`;
}

export async function crearContingencia(input: NuevaContingencia): Promise<string> {
  const supabase = createClient();
  const id = crypto.randomUUID();
  const { error } = await supabase.from("contingencias").insert({
    id,
    subtipo_id: input.subtipoId,
    nombre: input.nombre.trim(),
    fecha_inicio: input.fechaInicio,
    fecha_fin: input.fechaFin || null,
    descripcion: input.descripcion.trim(),
    evento_id: input.eventoId || null,
  });
  if (error) throw new Error(mensajeErrorCrear(error));
  return id;
}

export async function guardarGasto(
  contingenciaId: string,
  gasto: GastoNuevo,
  archivos: ArchivosGasto,
): Promise<void> {
  const supabase = createClient();
  const documento = archivos.documento ? await subirArchivo(contingenciaId, archivos.documento) : null;
  const cotizacion = archivos.cotizacion ? await subirArchivo(contingenciaId, archivos.cotizacion) : null;

  const gastoId = crypto.randomUUID();
  const { error } = await supabase.from("contingencia_gastos").insert({
    id: gastoId,
    contingencia_id: contingenciaId,
    tipo_gasto: gasto.tipo,
    empresa: gasto.empresa.trim(),
    fecha: gasto.fecha,
    detalle: gasto.detalle.trim(),
    tipo_documento: gasto.tipoDocumento,
    numero_documento: gasto.numeroDocumento,
    numero_cotizacion: gasto.numeroCotizacion,
    monto_cotizacion: gasto.montoCotizacion,
    cuota_numero: gasto.cuota?.numero ?? null,
    cuota_total: gasto.cuota?.de ?? null,
    quien_paga: gasto.quienPaga ?? "por_definir",
    valor_neto: gasto.valorNeto,
    valor_iva: gasto.valorIva,
    valor_total: gasto.valorNeto + gasto.valorIva,
    documento_key: documento?.key ?? null,
    documento_nombre: documento?.nombre ?? null,
    cotizacion_key: cotizacion?.key ?? null,
    cotizacion_nombre: cotizacion?.nombre ?? null,
  });
  if (error) throw new Error(`No se pudo guardar el gasto: ${error.message}`);

  const filas = filasReparto(gastoId, gasto.repartos);
  if (filas.length > 0) {
    const { error: errorReparto } = await supabase.from("contingencia_gasto_repartos").insert(filas);
    if (errorReparto) {
      // Sin reparto el gasto quedaría a medias: se borra para no dejar datos inconsistentes.
      await supabase.from("contingencia_gastos").delete().eq("id", gastoId);
      throw new Error(`No se pudo guardar el reparto por bodega: ${errorReparto.message}`);
    }
  }
}

export async function adjuntarArchivoGasto(
  contingenciaId: string,
  gastoId: string,
  tipo: "documento" | "cotizacion",
  file: File,
): Promise<void> {
  const supabase = createClient();
  const { key, nombre } = await subirArchivo(contingenciaId, file);
  const cambios =
    tipo === "documento"
      ? { documento_key: key, documento_nombre: nombre }
      : { cotizacion_key: key, cotizacion_nombre: nombre };
  const { error } = await supabase.from("contingencia_gastos").update(cambios).eq("id", gastoId);
  if (error) throw new Error(`No se pudo adjuntar el archivo: ${error.message}`);
}

/** quienPaga (propuesta). El cambio queda solo en el historial (lo anota la base). */
export async function cambiarQuienPaga(
  gastoId: string,
  pagador: "seguro" | "bodetek" | "arrendatario" | "por_definir",
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("contingencia_gastos").update({ quien_paga: pagador }).eq("id", gastoId);
  if (error) throw new Error(`No se pudo cambiar quién paga: ${error.message}`);
}

export async function guardarAprendizajes(contingenciaId: string, texto: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("contingencias")
    .update({ aprendizajes: texto.trim() })
    .eq("id", contingenciaId);
  if (error) throw new Error(`No se pudieron guardar los aprendizajes: ${error.message}`);
}
