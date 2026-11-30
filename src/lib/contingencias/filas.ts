/**
 * Conversión entre las filas de Supabase (contingencias, contingencia_gastos,
 * contingencia_gasto_repartos) y los tipos de pantalla de gastos.ts.
 * Sin dependencias de servidor: se puede probar con node:test.
 */
import {
  TIPOS_GASTO,
  type Contingencia,
  type EventoEnlazado,
  type GastoContingencia,
  type OpcionDestino,
  type TipoDocumento,
  type TipoGasto,
} from "@/lib/contingencias/gastos";
import { cambioDesdeBase, type AccionHistorial, type EntradaHistorial } from "@/lib/contingencias/historial";
import { eventoHref } from "@/lib/trabajos";

// Las relaciones van con nombre (!…_fkey): eventos y trabajo_subtipos también se
// unen a través de trabajos y de la propia tabla contingencias.
export const SELECT_CONTINGENCIA = `
  id, nombre, subtipo_id, fecha_inicio, fecha_fin, descripcion, aprendizajes, evento_id,
  subtipo:trabajo_subtipos!contingencias_subtipo_id_fkey ( id, nombre, categoria_id ),
  evento:eventos!contingencias_evento_id_fkey (
    id, nombre, fecha, subtipo_id,
    evento_subtipo:trabajo_subtipos!eventos_subtipo_id_fkey ( categoria_id )
  ),
  contingencia_gastos (
    id, tipo_gasto, empresa, fecha, detalle, tipo_documento, numero_documento,
    numero_cotizacion, monto_cotizacion, cuota_numero, cuota_total, quien_paga,
    valor_neto, valor_iva, valor_total,
    documento_key, documento_nombre, cotizacion_key, cotizacion_nombre, created_at,
    contingencia_gasto_repartos ( id, recinto_id, destino_texto, monto_neto, created_at )
  )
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
  tipo_gasto: string;
  empresa: string;
  fecha: string | null;
  detalle: string | null;
  tipo_documento: string;
  numero_documento: string | null;
  numero_cotizacion: string | null;
  monto_cotizacion: number | null;
  cuota_numero?: number | null;
  cuota_total?: number | null;
  quien_paga?: string | null;
  valor_neto: number;
  valor_iva: number;
  valor_total: number;
  documento_key: string | null;
  documento_nombre: string | null;
  cotizacion_key: string | null;
  cotizacion_nombre: string | null;
  created_at?: string;
  contingencia_gasto_repartos?: FilaReparto[] | null;
};

type Relacion<T> = T | T[] | null | undefined;

function una<T>(v: Relacion<T>): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export type FilaEventoEnlazado = {
  id: string;
  nombre: string;
  fecha: string | null;
  subtipo_id: string;
  evento_subtipo?: Relacion<{ categoria_id: string }>;
};

export type FilaContingencia = {
  id: string;
  nombre: string;
  subtipo_id: string;
  subtipo?: Relacion<{ id: string; nombre: string; categoria_id: string }>;
  evento?: Relacion<FilaEventoEnlazado>;
  fecha_inicio: string;
  fecha_fin: string | null;
  descripcion: string | null;
  aprendizajes: string | null;
  evento_id?: string | null;
  contingencia_gastos?: FilaGasto[] | null;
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

export function mapearEvento(fila: FilaEventoEnlazado | null): EventoEnlazado | null {
  if (!fila) return null;
  const categoriaId = una(fila.evento_subtipo)?.categoria_id;
  return {
    id: fila.id,
    nombre: fila.nombre,
    fecha: fila.fecha,
    href: categoriaId ? eventoHref(categoriaId, fila.subtipo_id, fila.id) : null,
  };
}

function tipoDocumento(v: string): TipoDocumento {
  return (TIPOS_DOCUMENTO as string[]).includes(v) ? (v as TipoDocumento) : "otro";
}

function porFecha(a?: string, b?: string): number {
  return (a ?? "").localeCompare(b ?? "");
}

export function mapearGasto(
  fila: FilaGasto,
  urlDe: (key: string) => string | null,
): GastoContingencia {
  const repartos = [...(fila.contingencia_gasto_repartos ?? [])]
    .sort((a, b) => porFecha(a.created_at, b.created_at) || a.id.localeCompare(b.id))
    .map((r) => ({
      recintoId: r.recinto_id,
      destino: r.destino_texto,
      montoNeto: r.monto_neto,
    }));
  return {
    id: fila.id,
    tipo: tipoGasto(fila.tipo_gasto),
    empresa: fila.empresa,
    fecha: fila.fecha,
    detalle: fila.detalle ?? "",
    tipoDocumento: tipoDocumento(fila.tipo_documento),
    numeroDocumento: fila.numero_documento,
    numeroCotizacion: fila.numero_cotizacion,
    montoCotizacion: fila.monto_cotizacion,
    valorNeto: fila.valor_neto,
    valorIva: fila.valor_iva,
    valorTotal: fila.valor_total,
    tieneDocumentoAdjunto: !!fila.documento_key,
    tieneCotizacionAdjunta: !!fila.cotizacion_key,
    cuota:
      fila.cuota_numero != null && fila.cuota_total != null
        ? { numero: fila.cuota_numero, de: fila.cuota_total }
        : null,
    quienPaga: PAGADORES_BASE.includes(fila.quien_paga as (typeof PAGADORES_BASE)[number])
      ? (fila.quien_paga as (typeof PAGADORES_BASE)[number])
      : "por_definir",
    documentoUrl: fila.documento_key ? urlDe(fila.documento_key) : null,
    cotizacionUrl: fila.cotizacion_key ? urlDe(fila.cotizacion_key) : null,
    repartos,
  };
}

export function mapearContingencia(
  fila: FilaContingencia,
  urlDe: (key: string) => string | null,
): Contingencia {
  const gastos = [...(fila.contingencia_gastos ?? [])]
    .sort(
      (a, b) =>
        porFecha(a.fecha ?? undefined, b.fecha ?? undefined) ||
        porFecha(a.created_at, b.created_at) ||
        a.id.localeCompare(b.id),
    )
    .map((g) => mapearGasto(g, urlDe));
  return {
    id: fila.id,
    nombre: fila.nombre,
    subtipoId: fila.subtipo_id,
    subcategoria: una(fila.subtipo)?.nombre ?? "Contingencia",
    evento: mapearEvento(una(fila.evento)),
    fechaInicio: fila.fecha_inicio,
    fechaFin: fila.fecha_fin,
    descripcion: fila.descripcion ?? "",
    aprendizajes: fila.aprendizajes ?? "",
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
