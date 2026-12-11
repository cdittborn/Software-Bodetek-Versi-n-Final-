/**
 * Costos de una intervención de Imagen › Fachadas, en dos bloques:
 *   "Limpieza / reparación / pintura": documentos de mano de obra y materiales; proveedor de la intervención.
 *   "Hojalatería": documentos de hojalatería; proveedor en fachada_hojalateria.
 *
 * Regla (decidida por Cristóbal, 2026-12-07):
 *   - Si la intervención tiene facturas o boletas, el costo sale de ellas (montos netos).
 *   - Si no tiene ninguna, se usa lo escrito a mano (costo de mano de obra y materiales) como estimado.
 * La pintura usada es solo informativa: no suma.
 *
 * Solo importa tipos de logica.ts (sin ciclo en tiempo de ejecución).
 */

import type { IntervencionDemo } from "@/lib/fachadas/vista/logica";

export type TipoDocumento = "cotizacion" | "factura" | "boleta";
export type CategoriaDocumento = "mano_de_obra" | "materiales" | "hojalateria";

/** Un documento con lo necesario para calcular costos y mostrarlo en su bloque. */
export type DocumentoCosto = {
  id: string;
  intervencionId: string;
  tipo: TipoDocumento;
  categoria: CategoriaDocumento;
  /** cotización: pendiente | aprobada | rechazada; factura o boleta: pendiente | pagada. */
  estado: string;
  valorNeto: number;
  numero: string | null;
  fecha: string | null;
  proveedorId: string | null;
  nombre: string;
  url: string;
  /** Nota libre (fachada_documentos.nota). Ej.: cómo se reparte una factura entre varias fachadas. */
  nota?: string | null;
  /** Solo hojalatería (fachada_documentos.hojalateria_tipo): servicio o materiales. Vacío = servicio. */
  hojalateriaTipo?: HojalateriaTipo | null;
};

export type HojalateriaTipo = "servicio" | "materiales";

export const HOJALATERIA_TIPO_LABEL: Record<HojalateriaTipo, string> = {
  servicio: "Servicio",
  materiales: "Materiales",
};

/**
 * ¿El documento es de materiales? Materiales, o hojalatería marcada como materiales
 * (planchas de zinc, zincalum, PV4…). Todo lo demás es servicio (mano de obra / proveedores).
 */
export function esDeMateriales(d: Pick<DocumentoCosto, "categoria" | "hojalateriaTipo">): boolean {
  return d.categoria === "materiales" || (d.categoria === "hojalateria" && d.hojalateriaTipo === "materiales");
}

/** "Hojalatería · Materiales" (o solo la categoría si no aplica). */
export function textoHojalateriaTipo(d: Pick<DocumentoCosto, "categoria" | "hojalateriaTipo">): string | null {
  if (d.categoria !== "hojalateria") return null;
  return d.hojalateriaTipo === "materiales" ? "Materiales" : d.hojalateriaTipo === "servicio" ? "Servicio" : "Servicio (sin indicar)";
}

/** Tipo con que parte un documento nuevo: cotización solo para mano de obra (materiales casi nunca tienen). */
export function tipoSugerido(categoria: CategoriaDocumento): TipoDocumento {
  return categoria === "mano_de_obra" ? "cotizacion" : "factura";
}

export type BloqueId = "principal" | "hojalateria";

export const BLOQUE_LABEL: Record<BloqueId, string> = {
  principal: "Limpieza / reparación / pintura",
  hojalateria: "Hojalatería",
};

export const CATEGORIAS_BLOQUE: Record<BloqueId, CategoriaDocumento[]> = {
  principal: ["mano_de_obra", "materiales"],
  hojalateria: ["hojalateria"],
};

export type BloqueCosto = {
  bloque: BloqueId;
  proveedorId: string | null;
  documentos: DocumentoCosto[];
  /** Suma neta de facturas y boletas. */
  facturado: number;
  /** Suma neta de cotizaciones no rechazadas. */
  cotizado: number;
  hayFacturas: boolean;
};

export function esFacturaOBoleta(d: Pick<DocumentoCosto, "tipo">): boolean {
  return d.tipo === "factura" || d.tipo === "boleta";
}

function suma(documentos: DocumentoCosto[], filtro: (d: DocumentoCosto) => boolean): number {
  return documentos.filter(filtro).reduce((s, d) => s + (Number.isFinite(d.valorNeto) ? d.valorNeto : 0), 0);
}

export function bloqueCosto(
  bloque: BloqueId,
  documentosIntervencion: DocumentoCosto[],
  proveedorId: string | null,
): BloqueCosto {
  const documentos = documentosIntervencion
    .filter((d) => CATEGORIAS_BLOQUE[bloque].includes(d.categoria))
    .sort((a, b) => (a.fecha ?? "").localeCompare(b.fecha ?? "") || a.id.localeCompare(b.id));
  return {
    bloque,
    proveedorId,
    documentos,
    facturado: suma(documentos, esFacturaOBoleta),
    cotizado: suma(documentos, (d) => d.tipo === "cotizacion" && d.estado !== "rechazada"),
    hayFacturas: documentos.some(esFacturaOBoleta),
  };
}

/** ¿Se muestra el bloque Hojalatería? Si la intervención la incluye o ya tiene algo de hojalatería. */
export function tieneBloqueHojalateria(
  intervencion: Pick<IntervencionDemo, "tipos" | "proveedorHojalateriaId">,
  documentosIntervencion: DocumentoCosto[],
): boolean {
  return (
    intervencion.tipos.includes("hojalateria") ||
    Boolean(intervencion.proveedorHojalateriaId) ||
    documentosIntervencion.some((d) => d.categoria === "hojalateria")
  );
}

export type CostosIntervencion = {
  /** "facturas": hay al menos una factura o boleta. "estimado": se usa lo escrito a mano. */
  fuente: "facturas" | "estimado";
  /** Proveedores - Mano de obra (sin hojalatería). */
  manoObra: number;
  /** Materiales (sin hojalatería). */
  materiales: number;
  /** Toda la hojalatería: servicio y materiales. */
  hojalateria: number;
  total: number;
};

export function costosIntervencion(
  intervencion: Pick<IntervencionDemo, "id" | "costoManoObra" | "costoMateriales">,
  documentos: DocumentoCosto[],
): CostosIntervencion {
  const propios = documentos.filter((d) => d.intervencionId === intervencion.id);
  if (propios.some(esFacturaOBoleta)) {
    const de = (filtro: (d: DocumentoCosto) => boolean) => suma(propios, (d) => esFacturaOBoleta(d) && filtro(d));
    const manoObra = de((d) => d.categoria === "mano_de_obra");
    const materiales = de((d) => d.categoria === "materiales");
    const hojalateria = de((d) => d.categoria === "hojalateria");
    return {
      fuente: "facturas",
      manoObra,
      materiales,
      hojalateria,
      total: manoObra + materiales + hojalateria,
    };
  }
  const manoObra = intervencion.costoManoObra || 0;
  const materiales = intervencion.costoMateriales || 0;
  return {
    fuente: "estimado",
    manoObra,
    materiales,
    hojalateria: 0,
    total: manoObra + materiales,
  };
}

/** Pintura usada en una intervención. Solo informativa: no suma al costo. */
export type PinturaUsada = {
  id: string;
  intervencionId: string;
  marca: string;
  color: string;
  unidad: string;
  cantidad: number;
  precioUnitario: number;
};

export const UNIDADES_PINTURA = ["galón", "tineta", "litro", "cuarto de galón", "unidad"] as const;

export function totalPintura(p: Pick<PinturaUsada, "cantidad" | "precioUnitario">): number {
  if (!Number.isFinite(p.cantidad) || !Number.isFinite(p.precioUnitario)) return 0;
  return Math.round(p.cantidad * p.precioUnitario);
}

/** Lee un monto en pesos escrito a mano: "1.720.000", "$ 25.990", "25990". Vacío = 0. */
export function leerPesos(texto: string): { ok: true; valor: number } | { ok: false; mensaje: string } {
  const limpio = texto.replace(/[\s$]/g, "").replace(/\./g, "");
  if (!limpio) return { ok: true, valor: 0 };
  if (!/^\d+(,\d+)?$/.test(limpio))
    return {
      ok: false,
      mensaje: "Escribe el monto en pesos, por ejemplo 1.720.000.",
    };
  const valor = Math.round(Number(limpio.replace(",", ".")));
  if (valor > 2_000_000_000) return { ok: false, mensaje: "Ese monto es demasiado grande." };
  return { ok: true, valor };
}

/** Lee una cantidad (acepta coma decimal): "2", "2,5". Debe ser mayor que 0. */
export function leerCantidad(texto: string): { ok: true; valor: number } | { ok: false; mensaje: string } {
  const limpio = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(limpio))
    return {
      ok: false,
      mensaje: "Escribe la cantidad como número, por ejemplo 2 o 2,5.",
    };
  const valor = Math.round(Number(limpio) * 100) / 100;
  if (!(valor > 0)) return { ok: false, mensaje: "La cantidad debe ser mayor que 0." };
  if (valor >= 1e10) return { ok: false, mensaje: "Esa cantidad es demasiado grande." };
  return { ok: true, valor };
}
