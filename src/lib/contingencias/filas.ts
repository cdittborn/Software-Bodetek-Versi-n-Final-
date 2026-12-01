/**
 * Conversión entre las filas de Supabase (contingencia_gastos, contingencia_gasto_repartos,
 * contingencia_cotizaciones…) y los tipos de pantalla de gastos.ts y cotizaciones.ts.
 * Los gastos y las cotizaciones cuelgan del evento (el evento es la contingencia).
 * Sin dependencias de servidor: se puede probar con node:test.
 */
import {
  TIPOS_GASTO,
  type Contingencia,
  type GastoContingencia,
  type OpcionDestino,
  type TipoDocumento,
  type TipoGasto,
} from "@/lib/contingencias/gastos";
import {
  ESTADOS_COTIZACION,
  type Cotizacion,
  type EstadoCotizacion,
} from "@/lib/contingencias/cotizaciones";
import { cambioDesdeBase, type AccionHistorial, type EntradaHistorial } from "@/lib/contingencias/historial";

export const SELECT_GASTO = `
  id, evento_id, tipo_gasto, empresa, fecha, detalle, tipo_documento, numero_documento,
  cotizacion_id, cuota_numero, cuota_total, quien_paga,
  valor_neto, valor_iva, valor_total, documento_key, documento_nombre, created_at,
  contingencia_gasto_repartos ( id, recinto_id, destino_texto, monto_neto, created_at )
`;

export const SELECT_COTIZACION = `
  id, evento_id, tipo_gasto, empresa, numero, fecha, monto_neto, estado, pdf_key, pdf_nombre, created_at,
  contingencia_cotizacion_bodegas ( id, recinto_id, destino_texto )
`;

export type FilaReparto = {
  id: string;
  recinto_id: string | null;
  destino_texto: string;
  monto_neto: number;
  created_at?: string;
};

export type FilaGasto = {
  id: string;
  evento_id?: string;
  tipo_gasto: string;
  empresa: string;
  fecha: string | null;
  detalle: string | null;
  tipo_documento: string;
  numero_documento: string | null;
  cotizacion_id?: string | null;
  cuota_numero?: number | null;
  cuota_total?: number | null;
  quien_paga?: string | null;
  valor_neto: number;
  valor_iva: number;
  valor_total: number;
  documento_key: string | null;
  documento_nombre: string | null;
  created_at?: string;
  contingencia_gasto_repartos?: FilaReparto[] | null;
};

export type FilaCotizacion = {
  id: string;
  evento_id?: string;
  tipo_gasto: string;
  empresa: string;
  numero: string | null;
  fecha: string | null;
  monto_neto: number;
  estado: string;
  pdf_key: string | null;
  pdf_nombre: string | null;
  created_at?: string;
  contingencia_cotizacion_bodegas?: { id: string; recinto_id: string | null; destino_texto: string }[] | null;
};

/** Evento (la contingencia) con sus columnas descripcion y aprendizajes. */
export type FilaEventoContingencia = {
  id: string;
  nombre: string;
  fecha: string | null;
  descripcion?: string | null;
  aprendizajes?: string | null;
};

const TIPOS_DOCUMENTO: TipoDocumento[] = ["factura", "boleta_honorarios", "otro"];
const PAGADORES_BASE = ["seguro", "bodetek", "arrendatario", "por_definir"] as const;

// ---------------------------------------------------------------------------
// Historial (tabla contingencia_gasto_historial, la escribe la base)
// ---------------------------------------------------------------------------

export const SELECT_HISTORIAL = "id, gasto_id, ocurrido_at, accion, cambios, autor:perfiles(nombre)";

export type FilaHistorial = {
  id: string;
  gasto_id: string;
  ocurrido_at: string;
  accion: string;
  cambios: { campo: string; antes: string | null; despues: string | null }[] | null;
  autor: { nombre: string | null } | { nombre: string | null }[] | null;
};

const ACCIONES: AccionHistorial[] = ["creado", "editado", "archivo", "eliminado"];

export function mapearHistorial(fila: FilaHistorial): EntradaHistorial {
  const autor = Array.isArray(fila.autor) ? fila.autor[0] : fila.autor;
  return {
    id: fila.id,
    fecha: fila.ocurrido_at,
    autor: autor?.nombre?.trim() || "Usuario",
    accion: ACCIONES.includes(fila.accion as AccionHistorial) ? (fila.accion as AccionHistorial) : "editado",
    cambios: (fila.cambios ?? []).map(cambioDesdeBase),
  };
}

/** Agrega a cada gasto su historial. */
export function conHistorial(c: Contingencia, filas: FilaHistorial[]): Contingencia {
  const porGasto = new Map<string, EntradaHistorial[]>();
  for (const f of filas) porGasto.set(f.gasto_id, [...(porGasto.get(f.gasto_id) ?? []), mapearHistorial(f)]);
  return { ...c, gastos: c.gastos.map((g) => ({ ...g, historial: porGasto.get(g.id) ?? [] })) };
}

function tipoGasto(v: string): TipoGasto {
  return (TIPOS_GASTO as string[]).includes(v) ? (v as TipoGasto) : "servicio";
}

function tipoDocumento(v: string): TipoDocumento {
  return (TIPOS_DOCUMENTO as string[]).includes(v) ? (v as TipoDocumento) : "otro";
}

function porFecha(a?: string, b?: string): number {
  return (a ?? "").localeCompare(b ?? "");
}

// ---------------------------------------------------------------------------
// Cotizaciones
// ---------------------------------------------------------------------------

export function mapearCotizacion(
  fila: FilaCotizacion,
  urlDe: (key: string) => string | null,
): Cotizacion {
  return {
    id: fila.id,
    tipo: tipoGasto(fila.tipo_gasto),
    empresa: fila.empresa,
    numero: fila.numero,
    fecha: fila.fecha,
    montoNeto: fila.monto_neto,
    estado: (ESTADOS_COTIZACION as string[]).includes(fila.estado)
      ? (fila.estado as EstadoCotizacion)
      : "pendiente",
    bodegas: [...(fila.contingencia_cotizacion_bodegas ?? [])]
      .sort((a, b) => a.destino_texto.localeCompare(b.destino_texto, "es"))
      .map((b) => ({ recintoId: b.recinto_id, destino: b.destino_texto })),
    tienePdf: !!fila.pdf_key,
    pdfNombre: fila.pdf_nombre,
    pdfUrl: fila.pdf_key ? urlDe(fila.pdf_key) : null,
  };
}

export function mapearCotizaciones(
  filas: FilaCotizacion[],
  urlDe: (key: string) => string | null,
): Cotizacion[] {
  return [...filas]
    .sort((a, b) => porFecha(a.fecha ?? undefined, b.fecha ?? undefined) || porFecha(a.created_at, b.created_at) || a.id.localeCompare(b.id))
    .map((f) => mapearCotizacion(f, urlDe));
}

/** Bodegas que cubre una cotización (sin montos). */
export function filasBodegasCotizacion(
  cotizacionId: string,
  bodegas: OpcionDestino[],
): { cotizacion_id: string; recinto_id: string | null; destino_texto: string }[] {
  const vistos = new Set<string>();
  const filas: { cotizacion_id: string; recinto_id: string | null; destino_texto: string }[] = [];
  for (const b of bodegas) {
    const destino = b.destino.trim();
    const clave = b.recintoId ?? `texto:${destino}`;
    if (!destino || vistos.has(clave)) continue;
    vistos.add(clave);
    filas.push({ cotizacion_id: cotizacionId, recinto_id: b.recintoId, destino_texto: destino });
  }
  return filas;
}

// ---------------------------------------------------------------------------
// Gastos
// ---------------------------------------------------------------------------

export function mapearGasto(
  fila: FilaGasto,
  urlDe: (key: string) => string | null,
  cotizaciones: Map<string, Cotizacion> = new Map(),
): GastoContingencia {
  const repartos = [...(fila.contingencia_gasto_repartos ?? [])]
    .sort((a, b) => porFecha(a.created_at, b.created_at) || a.id.localeCompare(b.id))
    .map((r) => ({
      recintoId: r.recinto_id,
      destino: r.destino_texto,
      montoNeto: r.monto_neto,
    }));
  const cot = fila.cotizacion_id ? (cotizaciones.get(fila.cotizacion_id) ?? null) : null;
  return {
    id: fila.id,
    tipo: tipoGasto(fila.tipo_gasto),
    empresa: fila.empresa,
    fecha: fila.fecha,
    detalle: fila.detalle ?? "",
    tipoDocumento: tipoDocumento(fila.tipo_documento),
    numeroDocumento: fila.numero_documento,
    // N° y monto de la cotización salen de la cotización asociada (tabla aparte).
    numeroCotizacion: cot?.numero ?? null,
    montoCotizacion: cot?.montoNeto ?? null,
    cotizacionId: fila.cotizacion_id ?? null,
    valorNeto: fila.valor_neto,
    valorIva: fila.valor_iva,
    valorTotal: fila.valor_total,
    tieneDocumentoAdjunto: !!fila.documento_key,
    tieneCotizacionAdjunta: cot?.tienePdf === true,
    cuota:
      fila.cuota_numero != null && fila.cuota_total != null
        ? { numero: fila.cuota_numero, de: fila.cuota_total }
        : null,
    quienPaga: PAGADORES_BASE.includes(fila.quien_paga as (typeof PAGADORES_BASE)[number])
      ? (fila.quien_paga as (typeof PAGADORES_BASE)[number])
      : "por_definir",
    documentoUrl: fila.documento_key ? urlDe(fila.documento_key) : null,
    cotizacionUrl: cot?.pdfUrl ?? null,
    repartos,
  };
}

/** Gastos del evento, por fecha (sin fecha al principio) y luego por creación. */
export function mapearGastos(
  filas: FilaGasto[],
  urlDe: (key: string) => string | null,
  cotizaciones: Cotizacion[] = [],
): GastoContingencia[] {
  const porId = new Map(cotizaciones.map((c) => [c.id, c]));
  return [...filas]
    .sort(
      (a, b) =>
        porFecha(a.fecha ?? undefined, b.fecha ?? undefined) ||
        porFecha(a.created_at, b.created_at) ||
        a.id.localeCompare(b.id),
    )
    .map((g) => mapearGasto(g, urlDe, porId));
}

/** El evento visto como contingencia (ficha de gastos). */
export function contingenciaDeEvento(
  evento: FilaEventoContingencia,
  subtipoId: string,
  subcategoria: string,
  gastos: GastoContingencia[],
): Contingencia {
  return {
    id: evento.id,
    nombre: evento.nombre,
    subtipoId,
    subcategoria: subcategoria.trim() || "Contingencia",
    evento: null,
    fechaInicio: evento.fecha ?? "",
    fechaFin: null,
    descripcion: evento.descripcion ?? "",
    aprendizajes: evento.aprendizajes ?? "",
    gastos,
  };
}

/** Espacios sin recinto que siempre se ofrecen en el reparto. */
export const DESTINOS_SIN_RECINTO = ["Espacio común", "Administración", "Garita de acceso"];

export type FilaRecintoDestino = {
  id: string;
  codigo: string | null;
  nombre: string | null;
  arrendatario_actual: string | null;
};

/** Nombre visible de un recinto en el reparto: arrendatario y código. */
export function etiquetaDestinoRecinto(r: FilaRecintoDestino): string {
  const principal = r.arrendatario_actual?.trim() || r.nombre?.trim() || r.codigo?.trim() || "Recinto";
  const codigo = r.codigo?.trim();
  return codigo && codigo !== principal ? `${principal} · ${codigo}` : principal;
}

export function opcionesDestino(recintos: FilaRecintoDestino[]): OpcionDestino[] {
  const deRecintos = recintos
    .map((r) => ({ recintoId: r.id, destino: etiquetaDestinoRecinto(r) }))
    .sort((a, b) => a.destino.localeCompare(b.destino, "es"));
  return [
    ...deRecintos,
    ...DESTINOS_SIN_RECINTO.map((destino) => ({ recintoId: null, destino })),
  ];
}

/** Filas a insertar en contingencia_gasto_repartos (se omiten montos en 0). */
export function filasReparto(
  gastoId: string,
  repartos: GastoContingencia["repartos"],
): { gasto_id: string; recinto_id: string | null; destino_texto: string; monto_neto: number }[] {
  return repartos
    .filter((r) => r.montoNeto > 0)
    .map((r) => ({
      gasto_id: gastoId,
      recinto_id: r.recintoId,
      destino_texto: r.destino.trim(),
      monto_neto: r.montoNeto,
    }));
}

/** ¿El error de Supabase indica que la tabla todavía no existe (migración sin aplicar)? */
export function tablaNoExiste(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const m = (error.message ?? "").toLowerCase();
  return m.includes("does not exist") || m.includes("could not find the table") || m.includes("schema cache");
}
