/**
 * Costos de Imagen › Fachadas con la metodología de la planilla de Pablo (FACHADAS.xlsx),
 * pedido de Cristóbal (2026-12-10). Reutiliza los documentos que ya existen (fachada_documentos):
 *
 * Cuatro categorías de costo (pedido de Cristóbal, 2026-12-11):
 *   1. Proveedores - Mano de obra (hoja SERVICIO): mano de obra de contratistas, SIN hojalatería: cotización
 *      (N° y neto), una o varias facturas (N° y neto) y observaciones (nota).
 *   2. Materiales (hoja SUMINISTRO): facturas y boletas de materiales, SIN hojalatería.
 *   3. Hojalatería (hoja HOJALATERÍA): TODOS los documentos de hojalatería, sean de servicio o de materiales.
 *   4. Remuneración Bodetek: horas del personal (solo Gerente General y Administrador).
 *   RESUMEN = costo del trabajo = suma de las 4 (la remuneración solo si se puede ver).
 *
 * Reglas:
 *   - Un documento sin reparto cuenta 100% para su intervención (igual que hoy).
 *   - Una factura o boleta puede repartirse entre varias intervenciones (partes iguales o montos a mano,
 *     como en Contingencias › Lluvias). Una parte puede ir "Fuera de Fachadas" (ej. garita, muro): no suma.
 *   - Si una intervención no tiene ninguna factura o boleta (propia o repartida), se usa lo escrito a mano
 *     como estimado (regla de Cristóbal, 2026-12-07).
 *   - Valor m² = cotización de mano de obra ÷ m² (m² trabajados si se anotaron; si no, los de la fachada).
 *   - Remuneración: valor hora = remuneración total del mes ÷ horas totales del mes;
 *     a cada intervención le toca horas × valor hora. Solo la ven Gerente General y Administrador.
 *   - Maestros Bodetek (2026-12-14): su mano de obra escrita a mano va a "Remuneración Bodetek" como
 *     estimado mientras la intervención no tenga horas asignadas; nunca a "Proveedores - Mano de obra".
 *   - Indicadores: cuentan las intervenciones que TERMINARON en el período (igual que el reporte).
 *
 * Fase 1: solo cálculos (demo en /dev/fachadas-costos). No cambia los costos que hoy usa la app.
 */

import {
  esDeMaestrosBodetek,
  esFacturaOBoleta,
  manoObraEscritaProveedores,
  remuneracionIntervencion,
  type CategoriaDocumento,
  type DocumentoCosto,
  type OpcionesRemuneracion,
  type RemuneracionIntervencion,
} from "@/lib/fachadas/vista/costos";
import {
  estadoIntervencionDemo,
  formatoPesos,
  m2EsEstimado,
  m2Fachada,
  nombreFachada,
  textoEmpresas,
  textoOrientacion,
  type FachadaVista,
  type IntervencionDemo,
} from "@/lib/fachadas/vista/logica";
import { terminadaEnPeriodo } from "@/lib/fachadas/vista/reportes";

// ---------------------------------------------------------------------------------------------
// Grupos de costo
// ---------------------------------------------------------------------------------------------

/**
 * Categoría de costo de un documento (la remuneración no es un documento):
 *   mano_obra   = mano de obra de contratistas (hoja SERVICIO), sin hojalatería.
 *   materiales  = materiales (hoja SUMINISTRO), sin hojalatería.
 *   hojalateria = todo lo de hojalatería, sea servicio o materiales (hoja HOJALATERÍA).
 * El "servicio / materiales" de la hojalatería solo se muestra como dato: no la cambia de categoría.
 */
export type GrupoCosto = "mano_obra" | "materiales" | "hojalateria";

export const GRUPO_COSTO_LABEL: Record<GrupoCosto, string> = {
  mano_obra: "Proveedores - Mano de obra",
  materiales: "Materiales",
  hojalateria: "Hojalatería",
};

export const REMUNERACION_LABEL = "Remuneración Bodetek";

export function grupoDeCategoria(categoria: CategoriaDocumento): GrupoCosto {
  if (categoria === "hojalateria") return "hojalateria";
  return categoria === "materiales" ? "materiales" : "mano_obra";
}

export function grupoDocumento(d: Pick<DocumentoCosto, "categoria">): GrupoCosto {
  return grupoDeCategoria(d.categoria);
}

// ---------------------------------------------------------------------------------------------
// Reparto de una factura o boleta entre intervenciones
// ---------------------------------------------------------------------------------------------

/** Una parte de un documento (fachada_documento_repartos). */
export type RepartoDocumento = {
  id: string;
  documentoId: string;
  /** null = "Fuera de Fachadas" (no suma a los costos de Fachadas). */
  intervencionId: string | null;
  /** Solo para la parte de fuera: a qué fue (ej. "Garita principal y muro perimetral"). */
  detalleFuera: string | null;
  montoNeto: number;
};

/** Lo que se edita en el formulario de reparto (sin ids). */
export type LineaReparto = Pick<RepartoDocumento, "intervencionId" | "detalleFuera" | "montoNeto">;

/** Cuánto de un documento le toca a una intervención (o a fuera de Fachadas). */
export type ParteDocumento = {
  documento: DocumentoCosto;
  intervencionId: string | null;
  detalleFuera: string | null;
  monto: number;
  repartido: boolean;
  /** 1 de 3, 2 de 3… (1 de 1 si no está repartido). */
  numeroParte: number;
  totalPartes: number;
};

export function esRepartible(d: Pick<DocumentoCosto, "tipo">): boolean {
  return esFacturaOBoleta(d);
}

/** Partes de un documento: las del reparto o, si no tiene, el 100% para su intervención. */
export function partesDocumento(documento: DocumentoCosto, repartos: RepartoDocumento[]): ParteDocumento[] {
  const propios = esRepartible(documento) ? repartos.filter((r) => r.documentoId === documento.id) : [];
  if (!propios.length) {
    return [
      {
        documento,
        intervencionId: documento.intervencionId,
        detalleFuera: null,
        monto: montoValido(documento.valorNeto),
        repartido: false,
        numeroParte: 1,
        totalPartes: 1,
      },
    ];
  }
  // Primero las intervenciones; la parte de fuera de Fachadas al final.
  const ordenados = [...propios.filter((r) => r.intervencionId), ...propios.filter((r) => !r.intervencionId)];
  return ordenados.map((r, i) => ({
    documento,
    intervencionId: r.intervencionId,
    detalleFuera: r.intervencionId ? null : r.detalleFuera,
    monto: montoValido(r.montoNeto),
    repartido: true,
    numeroParte: i + 1,
    totalPartes: ordenados.length,
  }));
}

function montoValido(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

/** Todas las partes de todos los documentos. */
export function todasLasPartes(documentos: DocumentoCosto[], repartos: RepartoDocumento[]): ParteDocumento[] {
  return documentos.flatMap((d) => partesDocumento(d, repartos));
}

/**
 * Documentos "como cuentan": cada factura repartida se reemplaza por sus partes (una copia por intervención,
 * con el monto de su parte; la parte "Fuera de Fachadas" no aparece). Sirve para que todos los cálculos que
 * ya existen (costos por intervención, por tipo, por proveedor, reportes) usen los repartos sin cambiarlos.
 * No usar para mostrar, editar ni borrar documentos: las copias tienen ids "<id>#<n>".
 */
export function documentosEfectivos(documentos: DocumentoCosto[], repartos: RepartoDocumento[]): DocumentoCosto[] {
  if (!repartos.length) return documentos;
  return documentos.flatMap((d) =>
    partesDocumento(d, repartos).flatMap((p) => {
      if (!p.repartido) return [d];
      if (!p.intervencionId) return [];
      return [{ ...d, id: `${d.id}#${p.numeroParte}`, intervencionId: p.intervencionId, valorNeto: p.monto }];
    }),
  );
}

/** Cuánto falta (o sobra, negativo) para que el reparto cuadre con el neto. null si no tiene reparto o cuadra. */
export function repartoNoCuadra(documento: DocumentoCosto, repartos: RepartoDocumento[]): number | null {
  const propios = repartos.filter((r) => r.documentoId === documento.id);
  if (!propios.length) return null;
  const falta = documento.valorNeto - propios.reduce((s, r) => s + r.montoNeto, 0);
  return falta === 0 ? null : falta;
}

/** "Repartida: F-12 $149.662 · F-14 $149.661 · Fuera de Fachadas $…" para mostrar bajo el documento. */
export function textoRepartoDocumento(
  documento: DocumentoCosto,
  repartos: RepartoDocumento[],
  codigoDe: (intervencionId: string) => string,
): string | null {
  const partes = partesDocumento(documento, repartos);
  if (!partes[0]?.repartido) return null;
  return `Repartida: ${partes
    .map((p) => `${p.intervencionId ? codigoDe(p.intervencionId) : "Fuera de Fachadas"} ${formatoPesos(p.monto)}`)
    .join(" · ")}`;
}

/** Partes de facturas subidas en OTRA intervención que le tocan a esta. */
export function partesRecibidas(
  intervencionId: string,
  documentos: DocumentoCosto[],
  repartos: RepartoDocumento[],
): ParteDocumento[] {
  return todasLasPartes(documentos, repartos).filter(
    (p) => p.repartido && p.intervencionId === intervencionId && p.documento.intervencionId !== intervencionId,
  );
}

export type AvisoBorrarIntervencion = {
  /** Si viene, no se puede borrar (se explica por qué y qué hacer). */
  bloqueo: string | null;
  /** Se puede borrar, pero hay que avisar lo que se pierde. */
  advertencia: string | null;
  /** Documentos propios con reparto: sus partes se quitan antes de borrar la intervención. */
  documentosConReparto: string[];
};

/**
 * Antes de borrar una intervención:
 *   - Si recibe parte de una factura subida en otra intervención, o tiene horas de remuneración, no se puede:
 *     la base lo impide para que ninguna factura ni mes quede descuadrado sin aviso.
 *   - Si sus propias facturas están repartidas con otras intervenciones, se avisa que esas partes se pierden.
 */
export function avisoBorrarIntervencion(
  intervencionId: string,
  documentos: DocumentoCosto[],
  repartos: RepartoDocumento[],
  horas: HorasIntervencion[],
  remuneraciones: RemuneracionMes[],
  codigoDe: (intervencionId: string) => string,
): AvisoBorrarIntervencion {
  const recibidas = partesRecibidas(intervencionId, documentos, repartos);
  const conHoras = horas.filter((h) => h.intervencionId === intervencionId);
  const motivos: string[] = [];
  for (const p of recibidas) {
    motivos.push(
      `recibe ${formatoPesos(p.monto)} de la factura N° ${p.documento.numero?.trim() || "s/N°"} (subida en ${codigoDe(p.documento.intervencionId)})`,
    );
  }
  for (const h of conHoras) {
    const mes = remuneraciones.find((r) => r.id === h.remuneracionId)?.mes;
    motivos.push(`tiene ${h.horas} h de una liquidación de sueldo${mes ? ` de ${textoMes(mes)}` : ""}`);
  }
  const bloqueo = motivos.length
    ? `No se puede borrar esta intervención: ${motivos.join("; ")}. Primero quítala de ahí (Costos › «Facturas y repartos» o «Remuneración Bodetek») y vuelve a intentarlo.`
    : null;

  const propios = documentos.filter((d) => d.intervencionId === intervencionId && repartos.some((r) => r.documentoId === d.id));
  const conOtras = propios.filter((d) => repartos.some((r) => r.documentoId === d.id && r.intervencionId !== intervencionId));
  const advertencia = conOtras.length
    ? `Ojo: ${conOtras
        .map((d) => {
          const otras = [
            ...new Set(
              repartos
                .filter((r) => r.documentoId === d.id && r.intervencionId && r.intervencionId !== intervencionId)
                .map((r) => codigoDe(r.intervencionId as string)),
            ),
          ];
          return `la factura N° ${d.numero?.trim() || "s/N°"} está repartida con ${otras.length ? otras.join(", ") : "fuera de Fachadas"}`;
        })
        .join("; ")}. Al borrar la intervención se borra la factura y esas partes dejan de sumar allá.`
    : null;
  return { bloqueo, advertencia, documentosConReparto: propios.map((d) => d.id) };
}

/** Divide un neto en partes iguales; el resto de la división va a las primeras (igual que Lluvias). */
export function repartirEntero(total: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(total / n);
  const resto = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0));
}

export function repartoEnPartesIguales(
  neto: number,
  destinos: Pick<LineaReparto, "intervencionId" | "detalleFuera">[],
): LineaReparto[] {
  const montos = repartirEntero(neto, destinos.length);
  return destinos.map((d, i) => ({ intervencionId: d.intervencionId, detalleFuera: d.detalleFuera, montoNeto: montos[i] ?? 0 }));
}

export type EstadoRepartoDocumento = {
  asignado: number;
  /** Positivo: falta repartir. Negativo: se repartió de más. */
  falta: number;
  cuadra: boolean;
};

export function estadoRepartoDocumento(neto: number, lineas: Pick<LineaReparto, "montoNeto">[]): EstadoRepartoDocumento {
  const asignado = lineas.reduce((s, l) => s + (Number.isFinite(l.montoNeto) ? l.montoNeto : 0), 0);
  const falta = neto - asignado;
  return { asignado, falta, cuadra: falta === 0 };
}

/** true si hay 2 o más partes y difieren a lo más en $1 (el resto de la división). */
export function sonPartesIguales(lineas: Pick<LineaReparto, "montoNeto">[]): boolean {
  if (lineas.length < 2) return false;
  const montos = lineas.map((l) => l.montoNeto);
  return Math.max(...montos) - Math.min(...montos) <= 1;
}

/** Lo que impide guardar un reparto. Vacío = se puede guardar. */
export function erroresReparto(documento: Pick<DocumentoCosto, "tipo" | "valorNeto">, lineas: LineaReparto[]): string[] {
  const out: string[] = [];
  if (!esRepartible(documento)) out.push("Solo se reparten facturas y boletas.");
  if (lineas.length < 2) out.push("Elige al menos dos destinos (o deja la factura sin repartir).");
  if (!lineas.some((l) => l.intervencionId)) out.push("Al menos una parte debe ir a una intervención de Fachadas.");
  const ids = lineas.map((l) => l.intervencionId).filter(Boolean);
  if (new Set(ids).size !== ids.length) out.push("Una intervención aparece dos veces.");
  const fuera = lineas.filter((l) => !l.intervencionId);
  if (fuera.length > 1) out.push("Solo puede haber una parte «Fuera de Fachadas».");
  if (fuera.some((l) => !l.detalleFuera?.trim())) out.push("Escribe a qué fue la parte «Fuera de Fachadas».");
  if (lineas.some((l) => !Number.isInteger(l.montoNeto) || l.montoNeto < 0)) {
    out.push("Los montos deben ser pesos enteros, sin negativos.");
  }
  const { falta } = estadoRepartoDocumento(documento.valorNeto, lineas);
  if (falta > 0) out.push(`Falta repartir ${formatoPesos(falta)}.`);
  if (falta < 0) out.push(`Se repartió ${formatoPesos(-falta)} de más.`);
  return out;
}

/** "Parte 1 de 3 · factura total $448.984" para mostrar en la intervención. */
export function textoParte(p: ParteDocumento): string | null {
  if (!p.repartido) return null;
  return `Parte ${p.numeroParte} de ${p.totalPartes} · total ${formatoPesos(p.documento.valorNeto)}`;
}

// ---------------------------------------------------------------------------------------------
// Posibles facturas repetidas (divididas a mano antes de existir el reparto)
// ---------------------------------------------------------------------------------------------

export type PosibleRepetida = {
  numero: string;
  proveedorId: string | null;
  documentos: DocumentoCosto[];
  intervencionIds: string[];
  suma: number;
};

function normalizarNumero(numero: string): string {
  return numero
    .toLowerCase()
    .replace(/n[°º.]?\s*/g, "")
    .replace(/[\s.\-]/g, "")
    .replace(/^0+(?=\d)/, "");
}

/**
 * Facturas o boletas con el mismo N° y proveedor en varias intervenciones, sin reparto.
 * Solo es un aviso: puede ser una factura que Pablo dividió a mano (está bien) o una subida dos veces.
 */
export function posiblesRepetidas(documentos: DocumentoCosto[], repartos: RepartoDocumento[]): PosibleRepetida[] {
  const conReparto = new Set(repartos.map((r) => r.documentoId));
  const grupos = new Map<string, DocumentoCosto[]>();
  for (const d of documentos) {
    if (!esFacturaOBoleta(d) || conReparto.has(d.id) || !d.numero?.trim()) continue;
    const clave = `${d.proveedorId ?? ""}|${normalizarNumero(d.numero)}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), d]);
  }
  const out: PosibleRepetida[] = [];
  for (const docs of grupos.values()) {
    const intervencionIds = [...new Set(docs.map((d) => d.intervencionId))];
    if (intervencionIds.length < 2) continue;
    out.push({
      numero: docs[0].numero!.trim(),
      proveedorId: docs[0].proveedorId,
      documentos: docs,
      intervencionIds,
      suma: docs.reduce((s, d) => s + montoValido(d.valorNeto), 0),
    });
  }
  return out.sort((a, b) => a.numero.localeCompare(b.numero, "es", { numeric: true }));
}

// ---------------------------------------------------------------------------------------------
// m² y valor m²
// ---------------------------------------------------------------------------------------------

export type OrigenM2 = "trabajados" | "medidos" | "estimados";

export const ORIGEN_M2_LABEL: Record<OrigenM2, string> = {
  trabajados: "m² trabajados",
  medidos: "m² medidos de la fachada",
  estimados: "m² estimados de la fachada",
};

export function m2Intervencion(
  intervencion: Pick<IntervencionDemo, "m2Trabajados">,
  fachada: Pick<FachadaVista, "m2Estimado" | "m2Medido"> | undefined,
): { m2: number | null; origen: OrigenM2 | null } {
  if (intervencion.m2Trabajados != null && intervencion.m2Trabajados > 0) {
    return { m2: intervencion.m2Trabajados, origen: "trabajados" };
  }
  if (!fachada) return { m2: null, origen: null };
  const m2 = m2Fachada(fachada);
  if (!(m2 > 0)) return { m2: null, origen: null };
  return { m2, origen: m2EsEstimado(fachada) ? "estimados" : "medidos" };
}

/** Cotizaciones de mano de obra (sin hojalatería) no rechazadas de la intervención. */
export function cotizacionServicio(
  intervencionId: string,
  documentos: DocumentoCosto[],
): { neto: number; numeros: string[]; documentos: DocumentoCosto[] } {
  const docs = documentos.filter(
    (d) =>
      d.intervencionId === intervencionId &&
      d.tipo === "cotizacion" &&
      d.estado !== "rechazada" &&
      grupoDocumento(d) === "mano_obra",
  );
  return {
    neto: docs.reduce((s, d) => s + montoValido(d.valorNeto), 0),
    numeros: docs.map((d) => d.numero?.trim() || "s/N°"),
    documentos: docs,
  };
}

/** Cotización ÷ m², redondeado al peso. null si falta alguno de los dos. */
export function valorM2(cotizacion: number, m2: number | null): number | null {
  if (!(cotizacion > 0) || m2 == null || !(m2 > 0)) return null;
  return Math.round(cotizacion / m2);
}

/** Lee m² escritos a mano: "361,5", "148.71" o vacío (= usar los de la fachada). */
export function leerM2(texto: string): { ok: true; valor: number | null } | { ok: false; mensaje: string } {
  const limpio = texto.trim().replace(/\s|m²|m2/gi, "");
  if (!limpio) return { ok: true, valor: null };
  const normal = limpio.includes(",") ? limpio.replace(/\./g, "").replace(",", ".") : limpio;
  if (!/^\d+(\.\d+)?$/.test(normal)) return { ok: false, mensaje: "Escribe los m² como número, por ejemplo 361,5." };
  const valor = Math.round(Number(normal) * 100) / 100;
  if (!(valor > 0)) return { ok: false, mensaje: "Los m² deben ser mayores que 0." };
  if (valor > 100_000) return { ok: false, mensaje: "Esos m² son demasiados." };
  return { ok: true, valor };
}

// ---------------------------------------------------------------------------------------------
// Remuneración del personal Bodetek
// ---------------------------------------------------------------------------------------------

/**
 * Liquidación de sueldo de un maestro en un mes (fachada_liquidaciones; pedido de Cristóbal, 2026-12-15).
 * Antes era la remuneración total del mes (fachada_remuneraciones): esas filas se copiaron como
 * liquidaciones del maestro "Personal Bodetek (remuneración mensual antigua)", con el mismo monto y horas.
 */
export type RemuneracionMes = {
  id: string;
  /** "2026-11" */
  mes: string;
  /** Monto de la liquidación (pesos). */
  montoTotal: number;
  /** Horas totales trabajadas por el maestro en el mes. */
  horasTotales: number;
  nota: string | null;
  /** Maestro de la liquidación (fachada_maestros). Vacío solo en datos antiguos o de prueba. */
  maestroId?: string | null;
  /** PDF de la liquidación en el almacenamiento privado (bucket fachadas-liquidaciones). */
  archivoPath?: string | null;
  archivoNombre?: string | null;
};

/** Maestro de Bodetek (fachada_maestros). */
export type Maestro = {
  id: string;
  nombre: string;
  activo: boolean;
};

/** Nombre del "maestro" con que se copió la remuneración mensual antigua (total del mes de todo el personal). */
export const MAESTRO_REMUNERACION_ANTIGUA = "Personal Bodetek (remuneración mensual antigua)";

/** Horas de un maestro en una intervención, según su liquidación (fachada_liquidacion_horas). */
export type HorasIntervencion = {
  id: string;
  /** Liquidación (antes: remuneración del mes). */
  remuneracionId: string;
  intervencionId: string;
  horas: number;
};

/** Pesos por hora, sin redondear (para no acumular errores). null sin horas. */
export function valorHora(r: Pick<RemuneracionMes, "montoTotal" | "horasTotales">): number | null {
  if (!(r.horasTotales > 0) || !(r.montoTotal >= 0)) return null;
  return r.montoTotal / r.horasTotales;
}

/** horas × valor hora, redondeado al peso. */
export function montoPorHoras(r: Pick<RemuneracionMes, "montoTotal" | "horasTotales">, horas: number): number {
  const vh = valorHora(r);
  if (vh == null || !(horas > 0)) return 0;
  return Math.round(horas * vh);
}

export type ResumenRemuneracion = {
  remuneracion: RemuneracionMes;
  valorHora: number | null;
  horasAsignadas: number;
  montoAsignado: number;
  /** % de la remuneración del mes que va a Fachadas (un decimal). */
  porcentaje: number;
  /** Se asignaron más horas que las trabajadas en el mes. */
  excede: boolean;
  filas: { horas: HorasIntervencion; monto: number }[];
};

export function resumenRemuneracion(r: RemuneracionMes, horas: HorasIntervencion[]): ResumenRemuneracion {
  const propias = horas.filter((h) => h.remuneracionId === r.id);
  const filas = propias.map((h) => ({ horas: h, monto: montoPorHoras(r, h.horas) }));
  const horasAsignadas = Math.round(propias.reduce((s, h) => s + h.horas, 0) * 100) / 100;
  const montoAsignado = filas.reduce((s, f) => s + f.monto, 0);
  const vh = valorHora(r);
  return {
    remuneracion: r,
    valorHora: vh == null ? null : Math.round(vh),
    horasAsignadas,
    montoAsignado,
    porcentaje: r.montoTotal > 0 ? Math.round((montoAsignado / r.montoTotal) * 1000) / 10 : 0,
    excede: horasAsignadas > r.horasTotales,
    filas,
  };
}

/** Remuneración asignada a cada intervención (suma de todas las liquidaciones). */
export function remuneracionPorIntervencion(
  remuneraciones: RemuneracionMes[],
  horas: HorasIntervencion[],
): Map<string, number> {
  const porId = new Map(remuneraciones.map((r) => [r.id, r]));
  const out = new Map<string, number>();
  for (const h of horas) {
    const r = porId.get(h.remuneracionId);
    if (!r) continue;
    out.set(h.intervencionId, (out.get(h.intervencionId) ?? 0) + montoPorHoras(r, h.horas));
  }
  return out;
}

const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Lo que impide guardar una liquidación (maestro, mes, monto y horas del mes). */
export function erroresLiquidacion(
  input: Pick<RemuneracionMes, "mes" | "montoTotal" | "horasTotales"> & { maestroId: string | null },
  otras: Pick<RemuneracionMes, "id" | "mes" | "maestroId">[] = [],
  id?: string,
): string[] {
  const out: string[] = [];
  if (!input.maestroId) out.push("Elige el maestro.");
  if (!MES_RE.test(input.mes)) out.push("Elige el mes.");
  else if (input.maestroId && otras.some((o) => o.mes === input.mes && o.maestroId === input.maestroId && o.id !== id)) {
    out.push("Ese maestro ya tiene liquidación en ese mes.");
  }
  if (!Number.isInteger(input.montoTotal) || !(input.montoTotal > 0)) out.push("Escribe el monto de la liquidación.");
  if (!(input.horasTotales > 0)) out.push("Escribe las horas totales trabajadas en el mes.");
  return out;
}

/** Lo que impide guardar un maestro. */
export function erroresMaestro(nombre: string, otros: Pick<Maestro, "id" | "nombre">[] = [], id?: string): string[] {
  const n = nombre.trim();
  if (!n) return ["Escribe el nombre del maestro."];
  if (n.length > 120) return ["El nombre es muy largo (máximo 120 letras)."];
  const clave = (x: string) => x.trim().toLocaleLowerCase("es");
  if (otros.some((o) => clave(o.nombre) === clave(n) && o.id !== id)) return ["Ya hay un maestro con ese nombre."];
  return [];
}

/** Meses ("2026-11") que cubre una intervención, de su inicio a su término (o solo el de inicio). */
export function mesesIntervencion(i: Pick<IntervencionDemo, "fechaInicio" | "fechaTermino">): string[] {
  const desde = i.fechaInicio.slice(0, 7);
  const hasta = (i.fechaTermino ?? i.fechaInicio).slice(0, 7);
  const out: string[] = [];
  let [a, m] = desde.split("-").map(Number);
  for (let n = 0; n < 36; n++) {
    const mes = `${a}-${String(m).padStart(2, "0")}`;
    if (mes > hasta) break;
    out.push(mes);
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return out.length ? out : [desde];
}

/** Una línea del detalle real: maestro, mes, horas y monto. */
export type DetalleRemuneracion = {
  liquidacionId: string;
  maestro: string;
  mes: string;
  horas: number;
  monto: number;
};

export function nombreMaestro(maestros: Pick<Maestro, "id" | "nombre">[], id: string | null | undefined): string {
  return maestros.find((m) => m.id === id)?.nombre ?? "Personal Bodetek";
}

/** De qué liquidaciones sale la remuneración real de una intervención. */
export function detalleRemuneracion(
  intervencionId: string,
  liquidaciones: RemuneracionMes[],
  horas: HorasIntervencion[],
  maestros: Pick<Maestro, "id" | "nombre">[] = [],
): DetalleRemuneracion[] {
  const porId = new Map(liquidaciones.map((l) => [l.id, l]));
  const out: DetalleRemuneracion[] = [];
  for (const h of horas) {
    if (h.intervencionId !== intervencionId) continue;
    const l = porId.get(h.remuneracionId);
    if (!l) continue;
    out.push({
      liquidacionId: l.id,
      maestro: nombreMaestro(maestros, l.maestroId),
      mes: l.mes,
      horas: h.horas,
      monto: montoPorHoras(l, h.horas),
    });
  }
  return out.sort((a, b) => a.mes.localeCompare(b.mes) || a.maestro.localeCompare(b.maestro, "es"));
}

/**
 * "Revisar si faltan horas" para una intervención que ya tiene horas de alguna liquidación (pedido de Cristóbal):
 *   - algún mes del trabajo no tiene horas de ningún maestro, o
 *   - (Maestros Bodetek) lo real es menor que la mano de obra escrita a mano: puede faltar algún maestro.
 * null si no tiene horas o no hay nada que revisar.
 */
export function avisoFaltanHoras(
  i: Pick<IntervencionDemo, "id" | "ejecutor" | "costoManoObra" | "fechaInicio" | "fechaTermino">,
  liquidaciones: RemuneracionMes[],
  horas: HorasIntervencion[],
  maestros: Pick<Maestro, "id" | "nombre">[] = [],
): string | null {
  const detalle = detalleRemuneracion(i.id, liquidaciones, horas, maestros);
  if (!detalle.length) return null;
  const motivos: string[] = [];
  const conHoras = new Set(detalle.map((d) => d.mes));
  const sinHoras = mesesIntervencion(i).filter((m) => !conHoras.has(m));
  if (sinHoras.length) motivos.push(`sin horas en ${sinHoras.map(textoMes).join(", ")}`);
  const real = detalle.reduce((s, d) => s + d.monto, 0);
  const escrito = i.costoManoObra || 0;
  if (esDeMaestrosBodetek(i) && escrito > real) {
    const nombres = [...new Set(detalle.map((d) => d.maestro))];
    motivos.push(
      `hay horas de ${nombres.join(", ")} (${formatoPesos(real)}), menos que lo escrito a mano (${formatoPesos(escrito)})`,
    );
  }
  return motivos.length ? `Revisar si faltan horas: ${motivos.join("; ")}.` : null;
}

/**
 * Meses que tienen a la vez la remuneración mensual antigua (todo el personal) y liquidaciones por maestro:
 * se estaría contando dos veces.
 */
export function mesesContadosDosVeces(liquidaciones: RemuneracionMes[], maestros: Pick<Maestro, "id" | "nombre">[]): string[] {
  const antigua = new Set(maestros.filter((m) => m.nombre === MAESTRO_REMUNERACION_ANTIGUA).map((m) => m.id));
  const conAntigua = new Set(liquidaciones.filter((l) => l.maestroId && antigua.has(l.maestroId)).map((l) => l.mes));
  const conMaestros = new Set(liquidaciones.filter((l) => !l.maestroId || !antigua.has(l.maestroId)).map((l) => l.mes));
  return [...conAntigua].filter((m) => conMaestros.has(m)).sort();
}

/** Intervenciones de Maestros Bodetek sin horas de ninguna liquidación (su remuneración es el estimado escrito a mano). */
export function maestrosSinHoras(intervenciones: IntervencionDemo[], horas: HorasIntervencion[]): IntervencionDemo[] {
  const conHoras = new Set(horas.map((h) => h.intervencionId));
  return intervenciones.filter((i) => esDeMaestrosBodetek(i) && !conHoras.has(i.id));
}

export function erroresRemuneracion(
  input: Pick<RemuneracionMes, "mes" | "montoTotal" | "horasTotales">,
  otras: Pick<RemuneracionMes, "id" | "mes">[] = [],
  id?: string,
): string[] {
  const out: string[] = [];
  if (!MES_RE.test(input.mes)) out.push("Elige el mes.");
  else if (otras.some((o) => o.mes === input.mes && o.id !== id)) out.push("Ese mes ya tiene remuneración ingresada.");
  if (!Number.isInteger(input.montoTotal) || !(input.montoTotal > 0)) out.push("Escribe la remuneración total del mes.");
  if (!(input.horasTotales > 0)) out.push("Escribe las horas totales trabajadas en el mes.");
  return out;
}

/** Lo que impide guardar las horas de un mes. */
export function erroresHoras(
  r: Pick<RemuneracionMes, "horasTotales">,
  lineas: Pick<HorasIntervencion, "intervencionId" | "horas">[],
): string[] {
  const out: string[] = [];
  if (lineas.some((l) => !(l.horas > 0))) out.push("Las horas deben ser mayores que 0.");
  const ids = lineas.map((l) => l.intervencionId);
  if (new Set(ids).size !== ids.length) out.push("Una intervención aparece dos veces.");
  const suma = lineas.reduce((s, l) => s + (l.horas > 0 ? l.horas : 0), 0);
  if (suma > r.horasTotales) out.push("Asignaste más horas que las trabajadas en el mes.");
  return out;
}

/** "Noviembre 2026" */
export function textoMes(mes: string): string {
  const nombres = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
  ];
  const [a, m] = mes.split("-").map(Number);
  return `${nombres[(m ?? 1) - 1] ?? ""} ${a}`;
}

// ---------------------------------------------------------------------------------------------
// Costo de una intervención
// ---------------------------------------------------------------------------------------------

export type CostoPlanilla = {
  /** "facturas": tiene al menos una factura o boleta (propia o repartida). "estimado": lo escrito a mano. */
  fuente: "facturas" | "estimado";
  /** Proveedores - Mano de obra (sin hojalatería). */
  manoObra: number;
  /** Materiales (sin hojalatería). */
  materiales: number;
  /** Todo lo de hojalatería (servicio y materiales). 0 si es estimado. */
  hojalateria: number;
  /** Remuneración asignada (0 si no se puede ver): real por horas o estimada (Maestros Bodetek). */
  remuneracion: number;
  remuneracionOrigen: RemuneracionIntervencion["origen"];
  /** "Revisar si faltan horas: …" (solo con remuneración real). */
  remuneracionAviso: string | null;
  total: number;
};

export function costoPlanilla(
  intervencion: Pick<IntervencionDemo, "id" | "ejecutor" | "costoManoObra" | "costoMateriales">,
  partes: ParteDocumento[],
  rem: RemuneracionIntervencion,
): CostoPlanilla {
  const remuneracion = rem.monto;
  const remuneracionOrigen = rem.origen;
  const remuneracionAviso = rem.aviso ?? null;
  const mias = partes.filter((p) => p.intervencionId === intervencion.id && esFacturaOBoleta(p.documento));
  if (mias.length) {
    const de = (g: GrupoCosto) => mias.filter((p) => grupoDocumento(p.documento) === g).reduce((s, p) => s + p.monto, 0);
    const manoObra = de("mano_obra");
    const materiales = de("materiales");
    const hojalateria = de("hojalateria");
    return {
      fuente: "facturas",
      manoObra,
      materiales,
      hojalateria,
      remuneracion,
      remuneracionOrigen,
      remuneracionAviso,
      total: manoObra + materiales + hojalateria + remuneracion,
    };
  }
  // Sin facturas ni boletas: lo escrito a mano (no tiene hojalatería aparte). La mano de obra de
  // Maestros Bodetek no va aquí: ya viene en `rem` como remuneración estimada.
  const manoObra = manoObraEscritaProveedores(intervencion);
  const materiales = intervencion.costoMateriales || 0;
  return {
    fuente: "estimado",
    manoObra,
    materiales,
    hojalateria: 0,
    remuneracion,
    remuneracionOrigen,
    remuneracionAviso,
    total: manoObra + materiales + remuneracion,
  };
}

// ---------------------------------------------------------------------------------------------
// Datos, indicadores y listados (SERVICIO, SUMINISTRO, RESUMEN)
// ---------------------------------------------------------------------------------------------

export type DatosCostos = {
  fachadas: FachadaVista[];
  intervenciones: IntervencionDemo[];
  documentosCosto: DocumentoCosto[];
  repartos: RepartoDocumento[];
  /** Liquidaciones y sus horas. Vacíos para quien no es Gerente General ni Administrador (la base no se los entrega). */
  remuneraciones: RemuneracionMes[];
  horas: HorasIntervencion[];
  /** Maestros de las liquidaciones (solo Gerente General y Administrador). */
  maestros?: Maestro[];
};

export type OpcionesCostos = {
  desde: string;
  hasta: string;
  hoy: string;
  /** Gerente General y Administrador. */
  verRemuneracion: boolean;
  nombreProveedor: (id: string | null) => string | null;
};

export function puedeVerRemuneracion(rol: string | null | undefined): boolean {
  return rol === "admin" || rol === "pablo";
}

export type IndicadoresCostos = {
  intervenciones: number;
  /** Suma de las 4 categorías (la remuneración solo si se puede ver). */
  costoTotal: number;
  /** Proveedores - Mano de obra (sin hojalatería). */
  manoObra: number;
  /** Materiales (sin hojalatería). */
  materiales: number;
  /** Hojalatería: servicio y materiales. */
  hojalateria: number;
  /** null para quien no puede verla: el total entonces no la incluye. */
  remuneracion: number | null;
  /** Parte del total que sale de lo escrito a mano (intervenciones sin facturas y remuneración estimada). */
  estimado: number;
  /** Parte de la remuneración que es estimada (mano de obra escrita a mano de Maestros Bodetek). null si no se ve. */
  remuneracionEstimada: number | null;
  /** Costo total ÷ m² de las fachadas con intervenciones terminadas en el período. */
  costoPorM2: number | null;
};

type Contexto = {
  partes: ParteDocumento[];
  rem: OpcionesRemuneracion;
  fachadaPorCodigo: Map<string, FachadaVista>;
};

/**
 * Remuneración real por intervención (solo si se puede ver) para la regla de Maestros Bodetek, con el aviso
 * "Revisar si faltan horas" de las que tienen horas.
 */
export function opcionesRemuneracion(
  datos: {
    remuneraciones?: RemuneracionMes[];
    horas?: HorasIntervencion[];
    intervenciones?: IntervencionDemo[];
    maestros?: Pick<Maestro, "id" | "nombre">[];
  },
  ver: boolean,
): OpcionesRemuneracion {
  if (!ver) return { ver, real: new Map() };
  const liquidaciones = datos.remuneraciones ?? [];
  const horas = datos.horas ?? [];
  const real = remuneracionPorIntervencion(liquidaciones, horas);
  const avisos = new Map<string, string>();
  const detalles = new Map<string, string>();
  for (const i of datos.intervenciones ?? []) {
    if (!real.has(i.id)) continue;
    const aviso = avisoFaltanHoras(i, liquidaciones, horas, datos.maestros ?? []);
    if (aviso) avisos.set(i.id, aviso);
    const detalle = textoDetalleRemuneracion(detalleRemuneracion(i.id, liquidaciones, horas, datos.maestros ?? []));
    if (detalle) detalles.set(i.id, detalle);
  }
  return { ver, real, avisos, detalles };
}

const horasCortas = (h: number) => new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 }).format(h);

/** "Juan Soto 12 h (Noviembre 2026) · Pedro Díaz 8 h (Noviembre 2026)". */
export function textoDetalleRemuneracion(detalle: DetalleRemuneracion[]): string {
  return detalle.map((d) => `${d.maestro} ${horasCortas(d.horas)} h (${textoMes(d.mes)})`).join(" · ");
}

function contexto(datos: DatosCostos, op: Pick<OpcionesCostos, "verRemuneracion">): Contexto {
  return {
    partes: todasLasPartes(datos.documentosCosto, datos.repartos),
    rem: opcionesRemuneracion(datos, op.verRemuneracion),
    fachadaPorCodigo: new Map(datos.fachadas.map((f) => [f.codigo, f])),
  };
}

export function indicadoresCostos(datos: DatosCostos, op: OpcionesCostos): IndicadoresCostos {
  const ctx = contexto(datos, op);
  const terminadas = datos.intervenciones.filter((i) => terminadaEnPeriodo(i, op.desde, op.hasta, op.hoy));
  let manoObra = 0;
  let materiales = 0;
  let hojalateria = 0;
  let remuneracion = 0;
  let estimado = 0;
  let remuneracionEstimada = 0;
  for (const i of terminadas) {
    const c = costoPlanilla(i, ctx.partes, remuneracionIntervencion(i, ctx.rem));
    manoObra += c.manoObra;
    materiales += c.materiales;
    hojalateria += c.hojalateria;
    remuneracion += c.remuneracion;
    if (c.fuente === "estimado") estimado += c.manoObra + c.materiales;
    if (c.remuneracionOrigen === "estimado") {
      estimado += c.remuneracion;
      remuneracionEstimada += c.remuneracion;
    }
  }
  const costoTotal = manoObra + materiales + hojalateria + (op.verRemuneracion ? remuneracion : 0);
  const codigos = new Set(terminadas.map((i) => i.codigo));
  const m2 = datos.fachadas.filter((f) => codigos.has(f.codigo)).reduce((s, f) => s + m2Fachada(f), 0);
  return {
    intervenciones: terminadas.length,
    costoTotal,
    manoObra,
    materiales,
    hojalateria,
    remuneracion: op.verRemuneracion ? remuneracion : null,
    estimado,
    remuneracionEstimada: op.verRemuneracion ? remuneracionEstimada : null,
    costoPorM2: m2 > 0 && costoTotal > 0 ? Math.round(costoTotal / m2) : null,
  };
}

/** Columnas comunes de las tres hojas. */
export type BaseFila = {
  item: number;
  intervencionId: string;
  codigo: string;
  fachada: string;
  /** Empresas usuarias de la fachada (lo que Pablo escribe como "ID FACHADA"). */
  empresa: string;
  orientacion: string;
  fechaInicio: string;
  /** null si no ha terminado (ver estadoTexto). */
  fechaTermino: string | null;
  /** Fecha de término, "EN PROCESO" o "PROGRAMADA". */
  terminoTexto: string;
};

export type FilaServicio = BaseFila & {
  m2: number | null;
  m2Origen: OrigenM2 | null;
  proveedor: string;
  cotizacionNumero: string | null;
  cotizacionNeto: number | null;
  valorM2: number | null;
  /** null = factura pendiente. */
  facturaNumero: string | null;
  facturaNeto: number | null;
  /** "Parte 1 de 3 · total $448.984" si la factura está repartida. */
  parte: string | null;
  observaciones: string;
  /** Primera fila de la intervención (para agrupar visualmente, como las celdas combinadas de Pablo). */
  primera: boolean;
};

export type FilaSuministro = BaseFila & {
  proveedor: string;
  detalle: string;
  facturaNumero: string | null;
  valorNeto: number | null;
  parte: string | null;
  /** Total de suministros de la intervención (columna "TOTAL SUMINISTROS"). */
  totalSuministros: number;
  primera: boolean;
};

/** Hoja HOJALATERÍA: todos los documentos de hojalatería (servicio y materiales). */
export type FilaHojalateria = BaseFila & {
  proveedor: string;
  detalle: string;
  /** Factura o boleta. */
  documento: string;
  facturaNumero: string | null;
  valorNeto: number;
  parte: string | null;
  /** "Servicio", "Materiales" o "Sin indicar". */
  tipo: string;
  /** Total de hojalatería de la intervención. */
  totalHojalateria: number;
  primera: boolean;
};

export type FilaResumen = BaseFila & {
  manoObra: number;
  materiales: number;
  hojalateria: number;
  /** null para quien no puede verla. */
  remuneracion: number | null;
  total: number;
  fuente: CostoPlanilla["fuente"];
  /** Origen de la remuneración: "real" (horas), "estimado" (escrito a mano, Maestros Bodetek) o null. */
  remuneracionOrigen: CostoPlanilla["remuneracionOrigen"];
  /** "Revisar si faltan horas: …" (solo quien ve la remuneración). */
  remuneracionAviso: string | null;
  /** Terminada en el período: suma en los indicadores. Si no, está en proceso o programada. */
  terminada: boolean;
};

export type TotalesResumen = {
  manoObra: number;
  materiales: number;
  hojalateria: number;
  remuneracion: number;
  total: number;
  filas: number;
};

/** Totales del RESUMEN separados: lo terminado (= tarjetas) y lo en proceso o programado (no suma en ellas). */
export function totalesResumen(filas: FilaResumen[]): { terminados: TotalesResumen; enProceso: TotalesResumen } {
  const vacio = (): TotalesResumen => ({ manoObra: 0, materiales: 0, hojalateria: 0, remuneracion: 0, total: 0, filas: 0 });
  const terminados = vacio();
  const enProceso = vacio();
  for (const f of filas) {
    const t = f.terminada ? terminados : enProceso;
    t.manoObra += f.manoObra;
    t.materiales += f.materiales;
    t.hojalateria += f.hojalateria;
    t.remuneracion += f.remuneracion ?? 0;
    t.total += f.total;
    t.filas += 1;
  }
  return { terminados, enProceso };
}

export type ListadosCostos = {
  servicio: FilaServicio[];
  suministro: FilaSuministro[];
  hojalateria: FilaHojalateria[];
  resumen: FilaResumen[];
};

/**
 * Intervenciones de los listados, ordenadas por fecha de inicio (como el ÍTEM de Pablo):
 *   - las TERMINADAS en el período (las mismas que suman en los indicadores), y
 *   - las que siguen en proceso o están programadas y empiezan en el período ("EN PROCESO" / "PROGRAMADA").
 */
export function intervencionesDelListado(
  intervenciones: IntervencionDemo[],
  desde: string,
  hasta: string,
  hoy: string,
): IntervencionDemo[] {
  return intervenciones
    .filter((i) => {
      if (estadoIntervencionDemo(i, hoy) === "terminada") return terminadaEnPeriodo(i, desde, hasta, hoy);
      return i.fechaInicio >= desde && i.fechaInicio <= hasta;
    })
    .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio) || a.codigo.localeCompare(b.codigo) || a.id.localeCompare(b.id));
}

function terminoTexto(i: IntervencionDemo, hoy: string): { fecha: string | null; texto: string } {
  const estado = estadoIntervencionDemo(i, hoy);
  if (estado === "terminada") return { fecha: i.fechaTermino ?? i.fechaInicio, texto: i.fechaTermino ?? i.fechaInicio };
  if (estado === "programada") return { fecha: null, texto: "PROGRAMADA" };
  return { fecha: null, texto: "EN PROCESO" };
}

function porFecha(a: ParteDocumento, b: ParteDocumento): number {
  return (a.documento.fecha ?? "").localeCompare(b.documento.fecha ?? "") || a.documento.id.localeCompare(b.documento.id);
}

export function listadosCostos(datos: DatosCostos, op: OpcionesCostos): ListadosCostos {
  const ctx = contexto(datos, op);
  const lista = intervencionesDelListado(datos.intervenciones, op.desde, op.hasta, op.hoy);
  const servicio: FilaServicio[] = [];
  const suministro: FilaSuministro[] = [];
  const hojalateria: FilaHojalateria[] = [];
  const resumen: FilaResumen[] = [];

  lista.forEach((i, idx) => {
    const fachada = ctx.fachadaPorCodigo.get(i.codigo);
    const termino = terminoTexto(i, op.hoy);
    const base: BaseFila = {
      item: idx + 1,
      intervencionId: i.id,
      codigo: i.codigo,
      fachada: fachada ? nombreFachada(fachada) : i.codigo,
      empresa: fachada ? textoEmpresas(fachada) : "",
      orientacion: fachada ? textoOrientacion(fachada) : "",
      fechaInicio: i.fechaInicio,
      fechaTermino: termino.fecha,
      terminoTexto: termino.texto,
    };
    const mias = ctx.partes.filter((p) => p.intervencionId === i.id && esFacturaOBoleta(p.documento)).sort(porFecha);

    // SERVICIO
    const { m2, origen } = m2Intervencion(i, fachada);
    const cot = cotizacionServicio(i.id, datos.documentosCosto);
    const facturasServicio = mias.filter((p) => grupoDocumento(p.documento) === "mano_obra");
    const proveedorIntervencion =
      op.nombreProveedor(i.proveedorId ?? null) ??
      op.nombreProveedor(cot.documentos[0]?.proveedorId ?? null) ??
      op.nombreProveedor(i.proveedorHojalateriaId ?? null) ??
      "";
    const comunServicio = {
      ...base,
      m2,
      m2Origen: origen,
      cotizacionNumero: cot.documentos.length ? cot.numeros.join(", ") : null,
      cotizacionNeto: cot.documentos.length ? cot.neto : null,
      valorM2: valorM2(cot.neto, m2),
    };
    if (facturasServicio.length) {
      facturasServicio.forEach((p, n) => {
        servicio.push({
          ...comunServicio,
          proveedor: op.nombreProveedor(p.documento.proveedorId) ?? proveedorIntervencion,
          facturaNumero: p.documento.numero?.trim() || "s/N°",
          facturaNeto: p.monto,
          parte: textoParte(p),
          observaciones: [p.documento.nota?.trim(), n === 0 ? i.nota?.trim() : ""].filter(Boolean).join(" · "),
          primera: n === 0,
        });
      });
    } else if (!esDeMaestrosBodetek(i) || cot.documentos.length) {
      // Maestros Bodetek sin facturas ni cotización de contratistas no va en esta hoja (es Remuneración Bodetek).
      servicio.push({
        ...comunServicio,
        proveedor: proveedorIntervencion,
        facturaNumero: null,
        facturaNeto: null,
        parte: null,
        observaciones: i.nota?.trim() ?? "",
        primera: true,
      });
    }

    // SUMINISTRO
    const facturasMateriales = mias.filter((p) => grupoDocumento(p.documento) === "materiales");
    const totalSuministros = facturasMateriales.reduce((s, p) => s + p.monto, 0);
    if (facturasMateriales.length) {
      facturasMateriales.forEach((p, n) => {
        suministro.push({
          ...base,
          proveedor: op.nombreProveedor(p.documento.proveedorId) ?? "",
          detalle: p.documento.nota?.trim() || p.documento.nombre,
          facturaNumero: p.documento.numero?.trim() || "s/N°",
          valorNeto: p.monto,
          parte: textoParte(p),
          totalSuministros,
          primera: n === 0,
        });
      });
    } else {
      suministro.push({ ...base, proveedor: "", detalle: "", facturaNumero: null, valorNeto: null, parte: null, totalSuministros: 0, primera: true });
    }

    // HOJALATERÍA: solo las intervenciones que tienen documentos de hojalatería.
    const facturasHoja = mias.filter((p) => grupoDocumento(p.documento) === "hojalateria");
    const totalHojalateria = facturasHoja.reduce((s, p) => s + p.monto, 0);
    facturasHoja.forEach((p, n) => {
      hojalateria.push({
        ...base,
        proveedor:
          op.nombreProveedor(p.documento.proveedorId) ?? op.nombreProveedor(i.proveedorHojalateriaId ?? null) ?? "",
        detalle: p.documento.nota?.trim() || p.documento.nombre,
        documento: p.documento.tipo === "boleta" ? "Boleta" : "Factura",
        facturaNumero: p.documento.numero?.trim() || "s/N°",
        valorNeto: p.monto,
        parte: textoParte(p),
        tipo:
          p.documento.hojalateriaTipo === "materiales"
            ? "Materiales"
            : p.documento.hojalateriaTipo === "servicio"
              ? "Servicio"
              : "Sin indicar",
        totalHojalateria,
        primera: n === 0,
      });
    });

    // RESUMEN
    const c = costoPlanilla(i, ctx.partes, remuneracionIntervencion(i, ctx.rem));
    resumen.push({
      ...base,
      manoObra: c.manoObra,
      materiales: c.materiales,
      hojalateria: c.hojalateria,
      remuneracion: op.verRemuneracion ? c.remuneracion : null,
      total: c.total,
      fuente: c.fuente,
      remuneracionOrigen: op.verRemuneracion ? c.remuneracionOrigen : null,
      remuneracionAviso: op.verRemuneracion ? c.remuneracionAviso : null,
      terminada: termino.fecha != null,
    });
  });

  return { servicio, suministro, hojalateria, resumen };
}

// ---------------------------------------------------------------------------------------------
// Excel: mismas columnas que las hojas de Pablo
// ---------------------------------------------------------------------------------------------

export type CeldaExcel = string | number | null;

export const COLUMNAS_SERVICIO = [
  "ITEM", "ID FACHADA", "EMPRESA", "ORIENTACION", "M2", "FECHA INICIO", "FECHA TERMINO", "PROVEEDOR",
  "COTIZACION N°", "PRECIO NETO COTIZACION", "VALOR M2", "N° FACTURA", "PRECIO NETO FACTURA", "OBSERVACIONES",
] as const;

export const COLUMNAS_SUMINISTRO = [
  "ITEM", "ID FACHADA", "EMPRESA", "ORIENTACION", "FECHA INICIO", "FECHA TERMINO", "TOTAL SUMINISTROS",
  "PROVEEDOR", "DETALLE", "FACTURA N°", "VALOR NETO",
] as const;

export const COLUMNAS_HOJALATERIA = [
  "ITEM", "ID FACHADA", "EMPRESA", "ORIENTACION", "FECHA INICIO", "FECHA TERMINO", "TOTAL HOJALATERIA",
  "PROVEEDOR", "DETALLE", "DOCUMENTO", "N°", "VALOR NETO", "SERVICIO O MATERIALES",
] as const;

export function columnasResumen(verRemuneracion: boolean): string[] {
  return [
    "ITEM", "ID FACHADA", "EMPRESA", "ORIENTACION", "FECHA INICIO", "FECHA TERMINO",
    "PROVEEDORES - MANO DE OBRA", "MATERIALES", "HOJALATERIA", ...(verRemuneracion ? ["REMUNERACION BODETEK"] : []), "RESUMEN COSTOS",
  ];
}

function idFachada(f: BaseFila): string {
  return `${f.codigo} · ${f.fachada}`;
}

export function filaServicioExcel(f: FilaServicio): CeldaExcel[] {
  const obs = [f.parte, f.observaciones].filter(Boolean).join(" · ");
  return [
    f.item, idFachada(f), f.empresa, f.orientacion, f.m2, f.fechaInicio, f.terminoTexto, f.proveedor,
    f.cotizacionNumero ?? "PENDIENTE", f.cotizacionNeto, f.valorM2, f.facturaNumero ?? "PENDIENTE", f.facturaNeto, obs,
  ];
}

export function filaSuministroExcel(f: FilaSuministro): CeldaExcel[] {
  const detalle = [f.detalle, f.parte].filter(Boolean).join(" · ");
  return [
    f.item, idFachada(f), f.empresa, f.orientacion, f.fechaInicio, f.terminoTexto, f.totalSuministros,
    f.proveedor, detalle, f.facturaNumero, f.valorNeto,
  ];
}

export function filaHojalateriaExcel(f: FilaHojalateria): CeldaExcel[] {
  const detalle = [f.detalle, f.parte].filter(Boolean).join(" · ");
  return [
    f.item, idFachada(f), f.empresa, f.orientacion, f.fechaInicio, f.terminoTexto, f.totalHojalateria,
    f.proveedor, detalle, f.documento, f.facturaNumero, f.valorNeto, f.tipo,
  ];
}

export function filaResumenExcel(f: FilaResumen): CeldaExcel[] {
  return [
    f.item, idFachada(f), f.empresa, f.orientacion, f.fechaInicio, f.terminoTexto,
    f.manoObra, f.materiales, f.hojalateria, ...(f.remuneracion != null ? [f.remuneracion] : []), f.total,
  ];
}
