/**
 * Cotizaciones de un evento (aparte de las facturas). Cada factura puede
 * corresponder a una cotización y a una cuota de ella. Lo facturado y lo que
 * falta no se guardan: se calculan con las facturas de cada cotización.
 */
import { normalizarEmpresa } from "@/lib/contingencias/alertas";
import type { GastoContingencia, OpcionDestino, TipoGasto } from "@/lib/contingencias/gastos";

export type EstadoCotizacion = "pendiente" | "aprobada" | "rechazada";

export const ESTADOS_COTIZACION: EstadoCotizacion[] = ["pendiente", "aprobada", "rechazada"];

export const ESTADO_COTIZACION_LABEL: Record<EstadoCotizacion, string> = {
  pendiente: "Pendiente",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
};

/** Tipos de gasto que pueden tener cotización (todos menos personal). */
export const TIPOS_CON_COTIZACION: TipoGasto[] = ["contratista", "insumo", "servicio"];

export type Cotizacion = {
  id: string;
  tipo: TipoGasto;
  empresa: string;
  numero: string | null;
  /** YYYY-MM-DD o null. */
  fecha: string | null;
  montoNeto: number;
  estado: EstadoCotizacion;
  /** Bodegas o espacios que cubre (sin montos: los montos van en cada factura). */
  bodegas: OpcionDestino[];
  tienePdf: boolean;
  pdfNombre?: string | null;
  /** Enlace para abrir el PDF (solo con la base de datos). */
  pdfUrl?: string | null;
};

export type AvanceCotizacion = {
  facturas: GastoContingencia[];
  facturado: number;
  /** Lo que falta por facturar (0 si ya se completó o se pasó). */
  falta: number;
  /** Lo facturado por sobre lo cotizado. */
  deMas: number;
  /** 0 a 100, para la barra. */
  porcentaje: number;
};

export function avanceCotizacion(c: Cotizacion, gastos: GastoContingencia[]): AvanceCotizacion {
  const facturas = gastos
    .filter((g) => g.cotizacionId === c.id)
    .sort(
      (a, b) =>
        (a.cuota?.numero ?? 99) - (b.cuota?.numero ?? 99) || (a.fecha ?? "").localeCompare(b.fecha ?? "") || a.id.localeCompare(b.id),
    );
  const facturado = facturas.reduce((s, g) => s + g.valorNeto, 0);
  return {
    facturas,
    facturado,
    falta: Math.max(c.montoNeto - facturado, 0),
    deMas: Math.max(facturado - c.montoNeto, 0),
    porcentaje: c.montoNeto > 0 ? Math.min(100, Math.round((facturado / c.montoNeto) * 100)) : 0,
  };
}

/** Al registrar una factura de una cotización pendiente, la cotización pasa sola a Aprobada. */
export function aprobarAlFacturar(cotizaciones: Cotizacion[], cotizacionId: string | null | undefined): Cotizacion[] {
  if (!cotizacionId) return cotizaciones;
  return cotizaciones.map((c) => (c.id === cotizacionId && c.estado === "pendiente" ? { ...c, estado: "aprobada" } : c));
}

/** Texto corto para elegir la cotización en el formulario de la factura. */
export function etiquetaCotizacion(c: Cotizacion, avance?: AvanceCotizacion): string {
  const partes = [c.empresa, c.numero ? `N° ${c.numero}` : "sin N°", `$${c.montoNeto.toLocaleString("es-CL")} neto`];
  if (avance) partes.push(avance.falta > 0 ? `falta $${avance.falta.toLocaleString("es-CL")}` : "facturada completa");
  if (c.estado !== "aprobada") partes.push(ESTADO_COTIZACION_LABEL[c.estado].toLowerCase());
  return partes.join(" · ");
}

function claveCotizacion(g: GastoContingencia): string {
  return `${g.tipo}|${normalizarEmpresa(g.empresa).toUpperCase()}|${(g.numeroCotizacion ?? "").trim().toUpperCase()}|${g.montoCotizacion}`;
}

/**
 * Arma las cotizaciones a partir de gastos que traen N° y monto cotizado (la planilla).
 * Misma empresa, mismo N° y mismo monto = una sola cotización. Quedan Aprobadas
 * (ya se pagaron), sin PDF ni fecha (la planilla no los trae), con las bodegas de
 * sus facturas. Devuelve los gastos con su cotizacionId.
 */
export function cotizacionesDesdeGastos(gastos: GastoContingencia[]): {
  cotizaciones: Cotizacion[];
  gastos: GastoContingencia[];
} {
  const porClave = new Map<string, Cotizacion>();
  const idDe = new Map<string, string>();
  for (const g of gastos) {
    if (!TIPOS_CON_COTIZACION.includes(g.tipo) || g.montoCotizacion == null || g.montoCotizacion <= 0) continue;
    const k = claveCotizacion(g);
    let c = porClave.get(k);
    if (!c) {
      c = {
        id: `cot-${porClave.size + 1}`,
        tipo: g.tipo,
        empresa: normalizarEmpresa(g.empresa),
        numero: g.numeroCotizacion?.trim() || null,
        fecha: null,
        montoNeto: g.montoCotizacion,
        estado: "aprobada",
        bodegas: [],
        tienePdf: g.tieneCotizacionAdjunta,
      };
      porClave.set(k, c);
    }
    for (const r of g.repartos) {
      if (!c.bodegas.some((b) => b.recintoId === r.recintoId && b.destino === r.destino)) {
        c.bodegas.push({ recintoId: r.recintoId, destino: r.destino });
      }
    }
    idDe.set(g.id, c.id);
  }
  return {
    cotizaciones: [...porClave.values()],
    gastos: gastos.map((g) => (idDe.has(g.id) ? { ...g, cotizacionId: idDe.get(g.id)! } : g)),
  };
}

/** Resumen de las cotizaciones aprobadas (para el informe al liquidador). */
export function resumenCotizacionesAprobadas(cotizaciones: Cotizacion[], gastos: GastoContingencia[]) {
  const filas = cotizaciones
    .filter((c) => c.estado === "aprobada")
    .map((c) => {
      const a = avanceCotizacion(c, gastos);
      return { empresa: c.empresa, numero: c.numero, cotizado: c.montoNeto, facturado: a.facturado, falta: a.falta, deMas: a.deMas };
    })
    .sort((a, b) => a.empresa.localeCompare(b.empresa, "es") || (a.numero ?? "").localeCompare(b.numero ?? "", "es"));
  return {
    filas,
    cotizado: filas.reduce((s, f) => s + f.cotizado, 0),
    facturado: filas.reduce((s, f) => s + f.facturado, 0),
    falta: filas.reduce((s, f) => s + f.falta, 0),
  };
}
