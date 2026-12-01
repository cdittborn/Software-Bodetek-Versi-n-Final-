/**
 * Gastos de una contingencia (Lluvias, y cada subcategoría de Contingencias):
 * resumen por tipo, total por bodega y validación del reparto.
 *
 * Todo en pesos enteros. Los montos del reparto son NETOS (sin IVA),
 * igual que la planilla de gastos por bodega.
 */
import { ivaDesdeNeto, repartirEntero } from "@/lib/filtracion/materiales";

/** Evento de Lluvias y temporales enlazado a una contingencia. */
export type EventoEnlazado = {
  id: string;
  nombre: string;
  fecha: string | null;
  /** Enlace a la página del evento; null si no se pudo armar. */
  href: string | null;
};

export type TipoGasto = "contratista" | "insumo" | "servicio" | "personal";

/** Orden fijo en que se muestran los tipos de gasto. */
export const TIPOS_GASTO: TipoGasto[] = [
  "contratista",
  "insumo",
  "servicio",
  "personal",
];

export const TIPO_GASTO_LABEL: Record<TipoGasto, string> = {
  contratista: "Contratistas",
  insumo: "Insumos",
  servicio: "Servicios adicionales",
  personal: "Personal Bodetek",
};

export type TipoDocumento = "factura" | "boleta_honorarios" | "otro";

export const TIPO_DOCUMENTO_LABEL: Record<TipoDocumento, string> = {
  factura: "Factura",
  boleta_honorarios: "Boleta de honorarios",
  otro: "Otro documento",
};

/** Una parte del gasto asignada a una bodega o a un espacio sin recinto. */
export type RepartoGasto = {
  /** null = destino sin recinto (Espacio común, Administración…). */
  recintoId: string | null;
  /** Nombre visible del destino (arrendatario o espacio). */
  destino: string;
  montoNeto: number;
};

export type GastoContingencia = {
  id: string;
  tipo: TipoGasto;
  empresa: string;
  /** YYYY-MM-DD o null si no se sabe. */
  fecha: string | null;
  detalle: string;
  tipoDocumento: TipoDocumento;
  numeroDocumento: string | null;
  numeroCotizacion: string | null;
  montoCotizacion: number | null;
  valorNeto: number;
  valorIva: number;
  valorTotal: number;
  tieneDocumentoAdjunto: boolean;
  tieneCotizacionAdjunta: boolean;
  /** Enlace para abrir el PDF (solo en la versión con base de datos). */
  documentoUrl?: string | null;
  cotizacionUrl?: string | null;
  /** Correcciones aplicadas a este gasto respecto de la planilla original. */
  notasCorreccion?: string[];
  /** Cuota de una cotización pagada en partes (ej. 1 de 2). */
  cuota?: { numero: number; de: number } | null;
  /** Gasto agregado desde una compra de "Materiales comprados" (ver comprasYGastos.ts). */
  origenCompra?: { proveedor: string; material: string };
  /** Cotización a la que corresponde esta factura (ver cotizaciones.ts). */
  cotizacionId?: string | null;
  /** quienPaga (propuesta, ver quienPaga.ts). Sin dato = "Por definir". */
  quienPaga?: "seguro" | "bodetek" | "arrendatario" | "por_definir";
  /** Historial de cambios (ver historial.ts). Sin dato = no se muestra. */
  historial?: import("@/lib/contingencias/historial").EntradaHistorial[];
  repartos: RepartoGasto[];
};

export type Contingencia = {
  id: string;
  nombre: string;
  /** Subcategoría del menú Contingencias (Lluvias, Robos…). */
  subtipoId: string;
  subcategoria: string;
  /** Evento de Lluvias y temporales enlazado (opcional). */
  evento: EventoEnlazado | null;
  fechaInicio: string;
  fechaFin: string | null;
  descripcion: string;
  aprendizajes: string;
  gastos: GastoContingencia[];
};

/** Destino elegible en el formulario de reparto. */
export type OpcionDestino = {
  recintoId: string | null;
  destino: string;
};

// ---------------------------------------------------------------------------
// IVA
// ---------------------------------------------------------------------------

/** Las boletas de honorarios no llevan IVA; el resto, 19% del neto. */
export function ivaSugerido(neto: number, tipoDocumento: TipoDocumento): number {
  if (tipoDocumento === "boleta_honorarios") return 0;
  return ivaDesdeNeto(neto);
}

// ---------------------------------------------------------------------------
// Resumen total
// ---------------------------------------------------------------------------

export type TotalesMonto = { neto: number; iva: number; total: number; n: number };

export type ResumenContingencia = TotalesMonto & {
  porTipo: (TotalesMonto & { tipo: TipoGasto; label: string })[];
};

function totalesVacios(): TotalesMonto {
  return { neto: 0, iva: 0, total: 0, n: 0 };
}

export function resumenContingencia(gastos: GastoContingencia[]): ResumenContingencia {
  const general = totalesVacios();
  const porTipo = new Map<TipoGasto, TotalesMonto>(
    TIPOS_GASTO.map((t) => [t, totalesVacios()]),
  );
  for (const g of gastos) {
    for (const acc of [general, porTipo.get(g.tipo)!]) {
      acc.neto += g.valorNeto;
      acc.iva += g.valorIva;
      acc.total += g.valorTotal;
      acc.n += 1;
    }
  }
  return {
    ...general,
    porTipo: TIPOS_GASTO.map((tipo) => ({
      tipo,
      label: TIPO_GASTO_LABEL[tipo],
      ...porTipo.get(tipo)!,
    })),
  };
}

// ---------------------------------------------------------------------------
// Total por bodega
// ---------------------------------------------------------------------------

export type MontosPorTipo = Record<TipoGasto, number>;

export type FilaBodega = {
  clave: string;
  destino: string;
  /** true si es un recinto (bodega/local); false si es espacio común u otro. */
  esRecinto: boolean;
  porTipo: MontosPorTipo;
  total: number;
};

export type TotalPorBodega = {
  /** Ordenadas de mayor a menor total. */
  filas: FilaBodega[];
  /** Parte del neto que no está asignada a ningún destino (ej. personal). */
  sinRepartir: { porTipo: MontosPorTipo; total: number };
  /** Suma de filas + sin repartir = neto total de la contingencia. */
  totalGeneral: number;
};

function montosVacios(): MontosPorTipo {
  return { contratista: 0, insumo: 0, servicio: 0, personal: 0 };
}

/** Quita espacios sobrantes ("FLUITEK " = "FLUITEK"). */
export function normalizarDestino(nombre: string): string {
  return nombre.trim().replace(/\s+/g, " ");
}

function claveDestino(r: Pick<RepartoGasto, "recintoId" | "destino">): string {
  if (r.recintoId) return `recinto:${r.recintoId}`;
  return `texto:${normalizarDestino(r.destino).toLocaleUpperCase("es-CL")}`;
}

export function totalPorBodega(gastos: GastoContingencia[]): TotalPorBodega {
  const filas = new Map<string, FilaBodega>();
  const sinRepartir = { porTipo: montosVacios(), total: 0 };
  let totalGeneral = 0;

  for (const g of gastos) {
    totalGeneral += g.valorNeto;
    let asignado = 0;
    for (const r of g.repartos) {
      const clave = claveDestino(r);
      let fila = filas.get(clave);
      if (!fila) {
        fila = {
          clave,
          destino: normalizarDestino(r.destino),
          esRecinto: r.recintoId != null,
          porTipo: montosVacios(),
          total: 0,
        };
        filas.set(clave, fila);
      }
      fila.porTipo[g.tipo] += r.montoNeto;
      fila.total += r.montoNeto;
      asignado += r.montoNeto;
    }
    const resto = g.valorNeto - asignado;
    if (resto !== 0) {
      sinRepartir.porTipo[g.tipo] += resto;
      sinRepartir.total += resto;
    }
  }

  return {
    filas: [...filas.values()].sort(
      (a, b) => b.total - a.total || a.destino.localeCompare(b.destino, "es"),
    ),
    sinRepartir,
    totalGeneral,
  };
}

// ---------------------------------------------------------------------------
// Reparto en el formulario
// ---------------------------------------------------------------------------

export type EstadoReparto = {
  asignado: number;
  /** Positivo: falta repartir. Negativo: se repartió de más. */
  falta: number;
  cuadra: boolean;
};

export function estadoReparto(
  neto: number,
  repartos: Pick<RepartoGasto, "montoNeto">[],
): EstadoReparto {
  const asignado = repartos.reduce((s, r) => s + r.montoNeto, 0);
  const falta = neto - asignado;
  return { asignado, falta, cuadra: falta === 0 };
}

/** Divide el neto en partes iguales; el resto de la división va a los primeros. */
export function repartoIgual(neto: number, destinos: OpcionDestino[]): RepartoGasto[] {
  const montos = repartirEntero(neto, destinos.length);
  return destinos.map((d, i) => ({
    recintoId: d.recintoId,
    destino: d.destino,
    montoNeto: montos[i] ?? 0,
  }));
}

// ---------------------------------------------------------------------------
// Presentación del reparto (tabla y panel de detalle)
// ---------------------------------------------------------------------------

/** Nombres para la columna Reparto: los primeros `max` y cuántos quedan. */
export function nombresReparto(
  repartos: Pick<RepartoGasto, "destino">[],
  max = 2,
): { visibles: string[]; resto: number } {
  const nombres = repartos.map((r) => normalizarDestino(r.destino));
  return { visibles: nombres.slice(0, max), resto: Math.max(0, nombres.length - max) };
}

export type FilaDetalleReparto = {
  destino: string;
  esRecinto: boolean;
  monto: number;
  /** Porcentaje del neto, con un decimal. */
  porcentaje: number;
};

export type DetalleReparto = {
  filas: FilaDetalleReparto[];
  /** true si hay 2 o más destinos y los montos difieren a lo más en $1 (resto de la división). */
  partesIguales: boolean;
  /** Positivo: falta repartir. Negativo: se repartió de más. 0: cuadra. */
  falta: number;
};

export function detalleReparto(neto: number, repartos: RepartoGasto[]): DetalleReparto {
  const filas = repartos.map((r) => ({
    destino: normalizarDestino(r.destino),
    esRecinto: r.recintoId != null,
    monto: r.montoNeto,
    porcentaje: neto > 0 ? Math.round((r.montoNeto / neto) * 1000) / 10 : 0,
  }));
  const montos = repartos.map((r) => r.montoNeto);
  const partesIguales =
    montos.length >= 2 && Math.max(...montos) - Math.min(...montos) <= 1;
  return { filas, partesIguales, falta: estadoReparto(neto, repartos).falta };
}

// ---------------------------------------------------------------------------
// Validación y datos faltantes
// ---------------------------------------------------------------------------

export type InputGasto = {
  tipo: TipoGasto;
  empresa: string;
  fecha: string;
  detalle: string;
  tipoDocumento: TipoDocumento;
  numeroDocumento: string;
  valorNeto: number | null;
  valorIva: number | null;
  repartos: RepartoGasto[];
};

/**
 * Lo que impide guardar el gasto. El personal puede quedar sin repartir
 * (se muestra como "Sin repartir"); el resto debe repartirse completo.
 */
export function erroresGasto(input: InputGasto): string[] {
  const out: string[] = [];
  if (!input.empresa.trim()) {
    out.push(input.tipo === "personal" ? "nombre" : "empresa");
  }
  if (!input.detalle.trim() && input.tipo !== "personal") out.push("detalle");
  if (input.valorNeto == null || input.valorNeto <= 0) out.push("valor neto");
  if (input.valorIva == null || input.valorIva < 0) out.push("IVA");

  if (input.valorNeto != null && input.valorNeto > 0) {
    const sinReparto = input.repartos.length === 0;
    if (sinReparto && input.tipo !== "personal") {
      out.push("reparto por bodega");
    } else if (!sinReparto) {
      const { falta } = estadoReparto(input.valorNeto, input.repartos);
      if (falta > 0) out.push("terminar el reparto");
      if (falta < 0) out.push("reparto mayor que el neto");
    }
    if (input.repartos.some((r) => r.montoNeto < 0)) out.push("montos de reparto negativos");
  }
  return out;
}

/**
 * Datos importantes que conviene completar (se marcan FALTA, pero no impiden guardar).
 * La fecha es opcional: si falta se muestra "Sin fecha" en gris y no cuenta aquí.
 */
export function faltantesGasto(g: GastoContingencia): string[] {
  const out: string[] = [];
  if (g.tipo !== "personal") {
    if (!g.numeroDocumento?.trim()) out.push("N° de documento");
    if (!g.tieneDocumentoAdjunto) out.push("documento adjunto");
  }
  if (g.tipo === "contratista" && !g.numeroCotizacion?.trim()) {
    out.push("N° de cotización");
  }
  return out;
}

/** Gastos sin PDF de factura o boleta. El personal no lleva factura y no cuenta. */
export function gastosSinFactura(gastos: GastoContingencia[]): GastoContingencia[] {
  return gastos.filter((g) => g.tipo !== "personal" && !g.tieneDocumentoAdjunto);
}

export function contarGastosConFaltantes(gastos: GastoContingencia[]): number {
  return gastos.filter((g) => faltantesGasto(g).length > 0).length;
}

/** Primera y última fecha de los gastos (para "Fechas registradas"). Null si ninguno tiene fecha. */
export function rangoFechasGastos(gastos: GastoContingencia[]): { desde: string; hasta: string } | null {
  const fechas = gastos
    .map((g) => g.fecha)
    .filter((f): f is string => !!f)
    .sort();
  if (fechas.length === 0) return null;
  return { desde: fechas[0]!, hasta: fechas[fechas.length - 1]! };
}
