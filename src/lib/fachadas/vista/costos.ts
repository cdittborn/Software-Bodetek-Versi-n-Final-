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

// ---------------------------------------------------------------------------------------------
// Mano de obra de Maestros Bodetek (pedido de Pablo y Cristóbal, 2026-12-14)
// ---------------------------------------------------------------------------------------------

/**
 * Remuneración Bodetek de una intervención:
 *   - Si tiene horas asignadas del personal: el cálculo real (horas × valor hora).
 *   - Si no, y la hizo Maestros Bodetek: lo escrito a mano como mano de obra, como ESTIMADO.
 *   - Lo escrito a mano de Maestros Bodetek NUNCA va a "Proveedores - Mano de obra".
 * Solo la ven Gerente General y Administrador: para los demás es siempre 0 (ni real ni estimado).
 */
export type RemuneracionIntervencion = {
  monto: number;
  /** "real": horas asignadas. "estimado": mano de obra escrita a mano de Maestros Bodetek. */
  origen: "real" | "estimado" | null;
  /** "Revisar si faltan horas: …" cuando lo real puede estar incompleto. */
  aviso?: string | null;
};

export const SIN_REMUNERACION: RemuneracionIntervencion = { monto: 0, origen: null };

/** Lo necesario para calcular la remuneración: quién puede verla y lo real por intervención. */
export type OpcionesRemuneracion = {
  /** Gerente General y Administrador. */
  ver: boolean;
  /** Remuneración real (por horas) de cada intervención que tiene horas asignadas. */
  real: ReadonlyMap<string, number>;
  /** "Revisar si faltan horas" por intervención (solo las que tienen horas). */
  avisos?: ReadonlyMap<string, string>;
  /** De dónde sale lo real: "Juan Soto 12 h (nov 2026) · Pedro Díaz 8 h (nov 2026)". */
  detalles?: ReadonlyMap<string, string>;
};

export const REMUNERACION_OCULTA: OpcionesRemuneracion = { ver: false, real: new Map() };

export function esDeMaestrosBodetek(i: Pick<IntervencionDemo, "ejecutor">): boolean {
  return i.ejecutor === "maestros_bodetek";
}

export function remuneracionIntervencion(
  i: Pick<IntervencionDemo, "id" | "ejecutor" | "costoManoObra">,
  op: OpcionesRemuneracion,
): RemuneracionIntervencion {
  if (!op.ver) return SIN_REMUNERACION;
  const real = op.real.get(i.id);
  if (real !== undefined) return { monto: real, origen: "real", aviso: op.avisos?.get(i.id) ?? null };
  const escrito = i.costoManoObra || 0;
  if (esDeMaestrosBodetek(i) && escrito > 0) return { monto: escrito, origen: "estimado" };
  return SIN_REMUNERACION;
}

/** Mano de obra escrita a mano que cuenta como "Proveedores": solo la de proveedores externos. */
export function manoObraEscritaProveedores(i: Pick<IntervencionDemo, "ejecutor" | "costoManoObra">): number {
  return esDeMaestrosBodetek(i) ? 0 : i.costoManoObra || 0;
}

export type CostosIntervencion = {
  /** "facturas": hay al menos una factura o boleta. "estimado": se usa lo escrito a mano. */
  fuente: "facturas" | "estimado";
  /** Proveedores - Mano de obra (sin hojalatería). Solo contratistas externos. */
  manoObra: number;
  /** Materiales (sin hojalatería). */
  materiales: number;
  /** Toda la hojalatería: servicio y materiales. */
  hojalateria: number;
  /** Remuneración Bodetek (0 para quien no puede verla). */
  remuneracion: number;
  remuneracionOrigen: RemuneracionIntervencion["origen"];
  /** "Revisar si faltan horas: …" (solo con remuneración real). */
  remuneracionAviso?: string | null;
  total: number;
};

/**
 * Costo de una intervención. Sin `rem`, la remuneración queda oculta (0): así lo escrito a mano de
 * Maestros Bodetek no aparece para quien no es Gerente General ni Administrador.
 */
export function costosIntervencion(
  intervencion: Pick<IntervencionDemo, "id" | "ejecutor" | "costoManoObra" | "costoMateriales">,
  documentos: DocumentoCosto[],
  rem: OpcionesRemuneracion = REMUNERACION_OCULTA,
): CostosIntervencion {
  const r = remuneracionIntervencion(intervencion, rem);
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
      remuneracion: r.monto,
      remuneracionOrigen: r.origen,
      remuneracionAviso: r.aviso ?? null,
      total: manoObra + materiales + hojalateria + r.monto,
    };
  }
  const manoObra = manoObraEscritaProveedores(intervencion);
  const materiales = intervencion.costoMateriales || 0;
  return {
    fuente: "estimado",
    manoObra,
    materiales,
    hojalateria: 0,
    remuneracion: r.monto,
    remuneracionOrigen: r.origen,
    remuneracionAviso: r.aviso ?? null,
    total: manoObra + materiales + r.monto,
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
