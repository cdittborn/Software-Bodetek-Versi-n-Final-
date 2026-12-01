/**
 * Guardado de los gastos y cotizaciones de un evento (Contingencias › Lluvias) desde el
 * navegador (mismo patrón que guardarCompraMaterial): inserts directos con RLS y PDFs a R2
 * con URL prefirmada. El evento es la contingencia: todo cuelga de evento_id.
 */
import { createClient } from "@/lib/supabase/client";
import type { ArchivosGasto, GastoNuevo } from "@/components/contingencias/FormularioGasto";
import type { CotizacionNueva } from "@/components/contingencias/FormularioCotizacion";
import type { EstadoCotizacion } from "@/lib/contingencias/cotizaciones";
import { filasBodegasCotizacion, filasReparto } from "@/lib/contingencias/filas";

export function carpetaEvento(eventoId: string, tipo: "gastos" | "cotizaciones"): string {
  return `eventos/${eventoId}/${tipo}`;
}

async function subirArchivo(carpeta: string, file: File): Promise<{ key: string; nombre: string }> {
  const nombre = file.name || "documento.pdf";
  const res = await fetch("/api/storage/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nombreArchivo: nombre,
      tipoArchivo: file.type || "application/octet-stream",
      carpeta,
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

/** Mensaje en simple para los rechazos esperables de la base. */
export function mensajeErrorGasto(error: { code?: string; message?: string }): string {
  const m = error.message ?? "";
  if (m.includes("rechazada")) return "Esa cotización está rechazada: no acepta facturas. Elige otra o cámbiale el estado.";
  if (m.includes("contingencia_gastos_cuota_check")) return "La cuota necesita una cotización y un número válido (ej. 1 de 2).";
  if (m.includes("contingencia_gastos_personal_check")) return "Los gastos de personal no llevan cotización.";
  if (m.includes("contingencia_gastos_total_check")) return "El total debe ser neto + IVA.";
  return `No se pudo guardar el gasto: ${m}`;
}

export async function guardarGasto(eventoId: string, gasto: GastoNuevo, archivos: ArchivosGasto): Promise<void> {
  const supabase = createClient();
  const documento = archivos.documento
    ? await subirArchivo(carpetaEvento(eventoId, "gastos"), archivos.documento)
    : null;

  const gastoId = crypto.randomUUID();
  const cotizacionId = gasto.tipo === "personal" ? null : (gasto.cotizacionId ?? null);
  const { error } = await supabase.from("contingencia_gastos").insert({
    id: gastoId,
    evento_id: eventoId,
    tipo_gasto: gasto.tipo,
    empresa: gasto.empresa.trim(),
    fecha: gasto.fecha,
    detalle: gasto.detalle.trim(),
    tipo_documento: gasto.tipoDocumento,
    numero_documento: gasto.numeroDocumento,
    cotizacion_id: cotizacionId,
    cuota_numero: cotizacionId ? (gasto.cuota?.numero ?? null) : null,
    cuota_total: cotizacionId ? (gasto.cuota?.de ?? null) : null,
    quien_paga: gasto.quienPaga ?? "por_definir",
    valor_neto: gasto.valorNeto,
    valor_iva: gasto.valorIva,
    valor_total: gasto.valorNeto + gasto.valorIva,
    documento_key: documento?.key ?? null,
    documento_nombre: documento?.nombre ?? null,
  });
  if (error) throw new Error(mensajeErrorGasto(error));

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

/**
 * Adjunta la factura a un gasto ya registrado, o el PDF de su cotización
 * (la cotización es aparte: el PDF queda en la cotización).
 */
export async function adjuntarArchivoGasto(
  eventoId: string,
  gasto: { id: string; cotizacionId?: string | null },
  tipo: "documento" | "cotizacion",
  file: File,
): Promise<void> {
  const supabase = createClient();
  if (tipo === "cotizacion") {
    if (!gasto.cotizacionId) {
      throw new Error("Este gasto no tiene cotización asociada. Agrega la cotización en la sección Cotizaciones.");
    }
    const { key, nombre } = await subirArchivo(carpetaEvento(eventoId, "cotizaciones"), file);
    const { error } = await supabase
      .from("contingencia_cotizaciones")
      .update({ pdf_key: key, pdf_nombre: nombre })
      .eq("id", gasto.cotizacionId);
    if (error) throw new Error(`No se pudo adjuntar la cotización: ${error.message}`);
    return;
  }
  const { key, nombre } = await subirArchivo(carpetaEvento(eventoId, "gastos"), file);
  const { error } = await supabase
    .from("contingencia_gastos")
    .update({ documento_key: key, documento_nombre: nombre })
    .eq("id", gasto.id);
  if (error) throw new Error(`No se pudo adjuntar la factura: ${error.message}`);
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

/** Aprendizajes del evento (columna eventos.aprendizajes). */
export async function guardarAprendizajes(eventoId: string, texto: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("eventos").update({ aprendizajes: texto.trim() }).eq("id", eventoId);
  if (error) throw new Error(`No se pudieron guardar los aprendizajes: ${error.message}`);
}

export async function crearCotizacion(eventoId: string, c: CotizacionNueva, pdf: File | null): Promise<void> {
  const supabase = createClient();
  const archivo = pdf ? await subirArchivo(carpetaEvento(eventoId, "cotizaciones"), pdf) : null;
  const id = crypto.randomUUID();
  const { error } = await supabase.from("contingencia_cotizaciones").insert({
    id,
    evento_id: eventoId,
    tipo_gasto: c.tipo,
    empresa: c.empresa.trim(),
    numero: c.numero?.trim() || null,
    fecha: c.fecha,
    monto_neto: c.montoNeto,
    estado: c.estado,
    pdf_key: archivo?.key ?? null,
    pdf_nombre: archivo?.nombre ?? null,
  });
  if (error) throw new Error(`No se pudo guardar la cotización: ${error.message}`);
  const bodegas = filasBodegasCotizacion(id, c.bodegas);
  if (bodegas.length > 0) {
    const { error: errorBodegas } = await supabase.from("contingencia_cotizacion_bodegas").insert(bodegas);
    if (errorBodegas) {
      await supabase.from("contingencia_cotizaciones").delete().eq("id", id);
      throw new Error(`No se pudieron guardar las bodegas de la cotización: ${errorBodegas.message}`);
    }
  }
}

export async function cambiarEstadoCotizacion(id: string, estado: EstadoCotizacion): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("contingencia_cotizaciones").update({ estado }).eq("id", id);
  if (error) throw new Error(`No se pudo cambiar el estado de la cotización: ${error.message}`);
}
