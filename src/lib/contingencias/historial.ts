/**
 * Historial de cambios de un gasto: quién lo creó o editó, cuándo y qué cambió.
 * Aquí solo está la lógica de comparar y describir los cambios; en la versión
 * real los registros los escribe la base de datos (ver explicación al final del PR).
 */
import {
  TIPO_DOCUMENTO_LABEL,
  TIPO_GASTO_LABEL,
  normalizarDestino,
  type GastoContingencia,
} from "@/lib/contingencias/gastos";

export type AccionHistorial = "creado" | "editado" | "archivo" | "eliminado";

export type CambioCampo = { campo: string; antes: string; despues: string };

export type EntradaHistorial = {
  id: string;
  /** Fecha y hora ISO (UTC). */
  fecha: string;
  /** Nombre o cargo de quien hizo el cambio. */
  autor: string;
  accion: AccionHistorial;
  /** Nota libre, ej. "Cargado desde la planilla". */
  nota?: string;
  cambios: CambioCampo[];
};

const VACIO = "—";

function pesos(n: number | null | undefined): string {
  return n == null ? VACIO : `$${Math.round(n).toLocaleString("es-CL")}`;
}

function texto(s: string | null | undefined): string {
  const t = (s ?? "").trim();
  return t ? t : VACIO;
}

function fecha(s: string | null | undefined): string {
  if (!s) return "Sin fecha";
  const [a, m, d] = s.split("-");
  return a && m && d ? `${d}-${m}-${a}` : s;
}

const PAGADOR: Record<string, string> = {
  seguro: "Seguro",
  bodetek: "Bodetek",
  arrendatario: "Arrendatario",
  por_definir: "Por definir",
};

function reparto(g: GastoContingencia): string {
  if (g.repartos.length === 0) return "Sin repartir";
  return g.repartos.map((r) => `${normalizarDestino(r.destino)} ${pesos(r.montoNeto)}`).join(", ");
}

/** Campos que se comparan, con su nombre visible y cómo se muestra el valor. */
const CAMPOS: { campo: string; valor: (g: GastoContingencia) => string }[] = [
  { campo: "Tipo de gasto", valor: (g) => TIPO_GASTO_LABEL[g.tipo] },
  { campo: "Empresa", valor: (g) => texto(g.empresa) },
  { campo: "Fecha", valor: (g) => fecha(g.fecha) },
  { campo: "Detalle", valor: (g) => texto(g.detalle) },
  { campo: "Documento", valor: (g) => TIPO_DOCUMENTO_LABEL[g.tipoDocumento] },
  { campo: "N° de documento", valor: (g) => texto(g.numeroDocumento) },
  { campo: "N° de cotización", valor: (g) => texto(g.numeroCotizacion) },
  { campo: "Monto cotizado", valor: (g) => pesos(g.montoCotizacion) },
  { campo: "Cuota", valor: (g) => (g.cuota ? `${g.cuota.numero} de ${g.cuota.de}` : VACIO) },
  { campo: "Neto", valor: (g) => pesos(g.valorNeto) },
  { campo: "IVA", valor: (g) => pesos(g.valorIva) },
  { campo: "Total", valor: (g) => pesos(g.valorTotal) },
  { campo: "Factura o boleta (PDF)", valor: (g) => (g.tieneDocumentoAdjunto ? "Adjunta" : "Sin PDF") },
  { campo: "Cotización (PDF)", valor: (g) => (g.tieneCotizacionAdjunta ? "Adjunta" : "Sin PDF") },
  { campo: "¿Quién paga?", valor: (g) => PAGADOR[g.quienPaga ?? "por_definir"]! },
  { campo: "Reparto", valor: reparto },
];

/** Lista de cambios entre dos versiones de un gasto (vacía si no cambió nada). */
export function diferencias(antes: GastoContingencia, despues: GastoContingencia): CambioCampo[] {
  const out: CambioCampo[] = [];
  for (const c of CAMPOS) {
    const a = c.valor(antes);
    const d = c.valor(despues);
    if (a !== d) out.push({ campo: c.campo, antes: a, despues: d });
  }
  return out;
}

/** Nombre visible y formato de cada columna que registra el historial de la base. */
const CAMPOS_BASE: Record<string, { campo: string; valor: (v: string | null) => string }> = {
  tipo_gasto: { campo: "Tipo de gasto", valor: (v) => (v && v in TIPO_GASTO_LABEL ? TIPO_GASTO_LABEL[v as keyof typeof TIPO_GASTO_LABEL] : texto(v)) },
  empresa: { campo: "Empresa", valor: texto },
  fecha: { campo: "Fecha", valor: fecha },
  detalle: { campo: "Detalle", valor: texto },
  tipo_documento: { campo: "Documento", valor: (v) => (v && v in TIPO_DOCUMENTO_LABEL ? TIPO_DOCUMENTO_LABEL[v as keyof typeof TIPO_DOCUMENTO_LABEL] : texto(v)) },
  numero_documento: { campo: "N° de documento", valor: texto },
  numero_cotizacion: { campo: "N° de cotización", valor: texto },
  monto_cotizacion: { campo: "Monto cotizado", valor: (v) => (v == null ? VACIO : pesos(Number(v))) },
  cuota_numero: { campo: "Cuota (número)", valor: texto },
  cuota_total: { campo: "Cuota (total)", valor: texto },
  quien_paga: { campo: "¿Quién paga?", valor: (v) => PAGADOR[v ?? "por_definir"] ?? texto(v) },
  valor_neto: { campo: "Neto", valor: (v) => (v == null ? VACIO : pesos(Number(v))) },
  valor_iva: { campo: "IVA", valor: (v) => (v == null ? VACIO : pesos(Number(v))) },
  valor_total: { campo: "Total", valor: (v) => (v == null ? VACIO : pesos(Number(v))) },
  documento_nombre: { campo: "Factura o boleta (PDF)", valor: (v) => (v ? v : "Sin PDF") },
  cotizacion_nombre: { campo: "Cotización (PDF)", valor: (v) => (v ? v : "Sin PDF") },
  // "GMS · B-12 1000" → "GMS · B-12 $1.000"
  reparto: {
    campo: "Reparto",
    valor: (v) => {
      if (!v) return VACIO;
      const m = /^(.*)\s(\d+)$/.exec(v);
      return m ? `${m[1]} ${pesos(Number(m[2]))}` : v;
    },
  },
};

/** Cambio tal como lo guarda la base (nombre de columna y valores crudos) → texto en palabras. */
export function cambioDesdeBase(c: { campo: string; antes: string | null; despues: string | null }): CambioCampo {
  const def = CAMPOS_BASE[c.campo];
  if (!def) return { campo: c.campo, antes: texto(c.antes), despues: texto(c.despues) };
  return { campo: def.campo, antes: def.valor(c.antes), despues: def.valor(c.despues) };
}

/** "Neto: $1.000.000 → $1.200.000" */
export function describirCambio(c: CambioCampo): string {
  return `${c.campo}: ${c.antes} → ${c.despues}`;
}

const VERBO: Record<AccionHistorial, string> = {
  creado: "creó el gasto",
  editado: "editó el gasto",
  archivo: "adjuntó un archivo",
  eliminado: "eliminó el gasto",
};

export function tituloEntrada(e: EntradaHistorial): string {
  return `${e.autor} ${VERBO[e.accion]}`;
}

/** Fecha y hora de Chile: "28-11-2026 14:32". */
export function fechaHoraChile(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const partes = new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return `${p("day")}-${p("month")}-${p("year")} ${p("hour")}:${p("minute")}`;
}

/** Más reciente primero. */
export function ordenarHistorial(h: EntradaHistorial[]): EntradaHistorial[] {
  return [...h].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));
}

/** Nueva entrada de edición a partir de dos versiones; null si no cambió nada. */
export function entradaEdicion(
  antes: GastoContingencia,
  despues: GastoContingencia,
  autor: string,
  fechaIso: string,
  id: string,
): EntradaHistorial | null {
  const cambios = diferencias(antes, despues);
  if (cambios.length === 0) return null;
  return { id, fecha: fechaIso, autor, accion: "editado", cambios };
}
