/**
 * Reportes de Imagen › Fachadas: el general (para Cristóbal y el directorio) y el de cada fachada.
 * Todo se calcula con los mismos datos y reglas de la pantalla (fase 2):
 *   - El costo sale de facturas y boletas; si una intervención no tiene, se usa lo escrito a mano (estimado).
 *   - Maestros Bodetek: su mano de obra va como "Remuneración Bodetek" (real por horas, o lo escrito a mano
 *     como estimado) y solo la ven Gerente General y Administrador (parámetro `rem`).
 *   - Una intervención cuenta en un período si TERMINÓ dentro de él.
 *   - Costos por tipo de trabajo: una fila por combinación ("Limpieza + Pintura"), sin repartir montos.
 *     Hojalatería con sus propios documentos va en su fila "Hojalatería".
 * Período: por año calendario (enero a diciembre), últimos 12 meses o desde/hasta.
 */

import { documentosEfectivos } from "@/lib/fachadas/vista/planillaCostos";
import type { EstadoPlano } from "@/lib/fachadas/plano";
import {
  bloqueCosto,
  costosIntervencion,
  REMUNERACION_OCULTA,
  tieneBloqueHojalateria,
  type BloqueCosto,
  type OpcionesRemuneracion,
  type CostosIntervencion,
  type DocumentoCosto,
  type PinturaUsada,
} from "@/lib/fachadas/vista/costos";
import {
  estadoFachadaDemo,
  estadoIntervencionDemo,
  finIntervencion,
  m2Fachada,
  nombreFachada,
  proximaMasCercana,
  proximasFachada,
  TIPO_DEMO_LABEL,
  TIPOS_DEMO,
  type ArchivoDemo,
  type EvaluacionDemo,
  type FachadaVista,
  type IntervencionDemo,
  type ProximaVista,
  type TipoDemo,
} from "@/lib/fachadas/vista/logica";
import type { DatosFachadasVista } from "@/lib/fachadas/vista/real";

// ---------------------------------------------------------------------------------------------
// Período
// ---------------------------------------------------------------------------------------------

/**
 * Período del reporte. Los arreglos son puntuales durante todo el año (no hay temporadas):
 *   - anio: 1 ene a 31 dic de ese año ("Este año" por defecto, "Año anterior").
 *   - ultimos12: de hoy hacia atrás 12 meses (se fija al leerlo, con la fecha de hoy).
 *   - rango: desde/hasta a elección.
 */
export type PeriodoReporte =
  | { tipo: "anio"; anio: number }
  | { tipo: "ultimos12"; desde: string; hasta: string }
  | { tipo: "rango"; desde: string; hasta: string };

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function anioDe(fecha: string): number {
  return Number(fecha.slice(0, 4));
}

/** Los últimos 12 meses hasta hoy: del día siguiente a hoy de hace un año, hasta hoy. */
export function ultimos12Meses(hoy: string): PeriodoReporte {
  const [a, m, d] = hoy.split("-").map(Number);
  // Mismo día de hace un año (29 feb → 28 feb) y desde el día siguiente.
  const diaHaceUnAnio = Math.min(d, new Date(Date.UTC(a - 1, m, 0)).getUTCDate());
  const desde = new Date(Date.UTC(a - 1, m - 1, diaHaceUnAnio + 1)).toISOString().slice(0, 10);
  return { tipo: "ultimos12", desde, hasta: hoy };
}

export function rangoPeriodo(p: PeriodoReporte): { desde: string; hasta: string } {
  if (p.tipo === "anio") return { desde: `${p.anio}-01-01`, hasta: `${p.anio}-12-31` };
  return p.desde <= p.hasta ? { desde: p.desde, hasta: p.hasta } : { desde: p.hasta, hasta: p.desde };
}

function fechaCorta(iso: string): string {
  const [a, m, d] = iso.split("-").map(Number);
  return `${d} ${MESES[m - 1] ?? ""} ${a}`;
}

export function textoPeriodo(p: PeriodoReporte): string {
  const r = rangoPeriodo(p);
  const fechas = `${fechaCorta(r.desde)} – ${fechaCorta(r.hasta)}`;
  if (p.tipo === "anio") return `Año ${p.anio} (${fechas})`;
  if (p.tipo === "ultimos12") return `Últimos 12 meses (${fechas})`;
  return fechas;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Lee el período de la dirección: ?anio=2026, ?periodo=12m o ?desde=…&hasta=….
 * Sin nada (o con un link antiguo de "temporada"): este año.
 */
export function leerPeriodo(
  params: { anio?: string | string[]; periodo?: string | string[]; desde?: string | string[]; hasta?: string | string[] },
  hoy: string,
): PeriodoReporte {
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const desde = uno(params.desde);
  const hasta = uno(params.hasta);
  if (desde && hasta && ISO.test(desde) && ISO.test(hasta)) return { tipo: "rango", ...rangoPeriodo({ tipo: "rango", desde, hasta }) };
  if (uno(params.periodo) === "12m") return ultimos12Meses(hoy);
  const a = Number(uno(params.anio));
  if (Number.isInteger(a) && a >= 2000 && a <= 2100) return { tipo: "anio", anio: a };
  return { tipo: "anio", anio: anioDe(hoy) };
}

export function periodoAParams(p: PeriodoReporte): string {
  if (p.tipo === "anio") return `anio=${p.anio}`;
  if (p.tipo === "ultimos12") return "periodo=12m";
  return `desde=${p.desde}&hasta=${p.hasta}`;
}

/** Pestaña del Reporte de Fachadas: general (el de siempre) o gerencial. */
export type VistaReporte = "general" | "gerencial";

/** ?vista=gerencial abre la pestaña gerencial; cualquier otra cosa, la general. */
export function leerVista(params: { vista?: string | string[] }): VistaReporte {
  const v = Array.isArray(params.vista) ? params.vista[0] : params.vista;
  return v === "gerencial" ? "gerencial" : "general";
}

/** Terminada y con su fecha de término dentro del período. */
export function terminadaEnPeriodo(i: IntervencionDemo, desde: string, hasta: string, hoy: string): boolean {
  if (estadoIntervencionDemo(i, hoy) !== "terminada") return false;
  const fin = finIntervencion(i);
  return fin >= desde && fin <= hasta;
}

/**
 * "Fachadas trabajadas en el período": fachadas DISTINTAS con al menos una intervención terminada en el
 * período (una fachada con dos trabajos cuenta una vez), y la suma de sus m².
 * No confundir con "Fachadas al día hoy" (estado de hoy: al día o en ejecución, no depende del período).
 */
export function fachadasTrabajadasEnPeriodo(
  fachadas: FachadaVista[],
  intervenciones: IntervencionDemo[],
  desde: string,
  hasta: string,
  hoy: string,
): { fachadas: number; m2: number; m2Total: number; codigos: Set<string> } {
  const codigos = new Set(intervenciones.filter((i) => terminadaEnPeriodo(i, desde, hasta, hoy)).map((i) => i.codigo));
  const trabajadas = fachadas.filter((f) => codigos.has(f.codigo));
  return {
    fachadas: trabajadas.length,
    m2: trabajadas.reduce((s, f) => s + m2Fachada(f), 0),
    m2Total: fachadas.reduce((s, f) => s + m2Fachada(f), 0),
    codigos,
  };
}

// ---------------------------------------------------------------------------------------------
// Reporte general
// ---------------------------------------------------------------------------------------------

export type FilaCosto = {
  nombre: string;
  intervenciones: number;
  /** De facturas y boletas. */
  facturado: number;
  /** Escrito a mano (intervenciones sin facturas ni boletas). */
  estimado: number;
  total: number;
};

export type FilaProxima = { codigo: string; nombre: string; proxima: ProximaVista };

export type FilaResumen = {
  fachada: FachadaVista;
  estado: EstadoPlano;
  m2: number;
  ultima: { fecha: string; tipos: TipoDemo[] } | null;
  /** Costo de lo terminado en el período (null si no hubo). */
  costoPeriodo: number | null;
  costoEstimado: boolean;
  proxima: ProximaVista | null;
};

export type ReporteGeneral = {
  desde: string;
  hasta: string;
  indicadores: {
    fachadasIntervenidas: number;
    totalFachadas: number;
    intervenciones: number;
    m2Intervenidos: number;
    costoTotal: number;
    /** Parte del costo total que es estimada (sin facturas ni boletas). */
    costoEstimado: number;
    costoPorM2: number | null;
  };
  estadosPorCodigo: Record<string, EstadoPlano>;
  porTipo: FilaCosto[];
  porProveedor: FilaCosto[];
  proximas: FilaProxima[];
  resumen: FilaResumen[];
};

/** "Limpieza + Pintura" en el orden de siempre. */
export function nombreCombinacion(tipos: TipoDemo[]): string {
  const orden = TIPOS_DEMO.filter((t) => tipos.includes(t));
  return orden.length ? orden.map((t) => TIPO_DEMO_LABEL[t]).join(" + ") : "Sin tipo";
}

type Acumulador = Map<string, { intervenciones: Set<string>; facturado: number; estimado: number }>;

function sumar(acc: Acumulador, nombre: string, intervencionId: string, monto: number, estimado: boolean) {
  const fila = acc.get(nombre) ?? { intervenciones: new Set<string>(), facturado: 0, estimado: 0 };
  fila.intervenciones.add(intervencionId);
  if (estimado) fila.estimado += monto;
  else fila.facturado += monto;
  acc.set(nombre, fila);
}

function aFilas(acc: Acumulador): FilaCosto[] {
  return [...acc.entries()]
    .map(([nombre, f]) => ({
      nombre,
      intervenciones: f.intervenciones.size,
      facturado: f.facturado,
      estimado: f.estimado,
      total: f.facturado + f.estimado,
    }))
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
}

export const SIN_PROVEEDOR = "Sin proveedor";

/**
 * Costos por combinación de trabajos.
 *   Con facturas o boletas: lo de mano de obra y materiales va a la combinación de limpieza / reparación /
 *   pintura de la intervención; lo de hojalatería, a "Hojalatería".
 *   Sin facturas ni boletas: todo lo escrito a mano va a la combinación completa, como estimado.
 */
export function costosPorTipo(
  intervenciones: IntervencionDemo[],
  documentos: DocumentoCosto[],
  rem: OpcionesRemuneracion = REMUNERACION_OCULTA,
): FilaCosto[] {
  const acc: Acumulador = new Map();
  for (const i of intervenciones) {
    const c = costosIntervencion(i, documentos, rem);
    if (c.fuente === "estimado") {
      const remReal = c.remuneracionOrigen === "real" ? c.remuneracion : 0;
      if (remReal) sumar(acc, nombreCombinacion(i.tipos), i.id, remReal, false);
      sumar(acc, nombreCombinacion(i.tipos), i.id, c.total - remReal, true);
      continue;
    }
    const remEstimada = c.remuneracionOrigen === "estimado" ? c.remuneracion : 0;
    const principal = c.manoObra + c.materiales + c.remuneracion - remEstimada;
    if (remEstimada) {
      const sinHojaEst = i.tipos.filter((t) => t !== "hojalateria");
      sumar(acc, sinHojaEst.length ? nombreCombinacion(sinHojaEst) : nombreCombinacion(i.tipos), i.id, remEstimada, true);
    }
    const sinHoja = i.tipos.filter((t) => t !== "hojalateria");
    if (principal > 0 || c.hojalateria === 0) {
      sumar(acc, sinHoja.length ? nombreCombinacion(sinHoja) : nombreCombinacion(i.tipos), i.id, principal, false);
    }
    if (c.hojalateria > 0) sumar(acc, TIPO_DEMO_LABEL.hojalateria, i.id, c.hojalateria, false);
  }
  return aFilas(acc);
}

export const FILA_MAESTROS_BODETEK = "Maestros Bodetek (remuneración)";

/**
 * Costos por proveedor.
 *   Facturas y boletas: al proveedor del documento; si no tiene, al proveedor de su bloque.
 *   Intervenciones sin facturas ni boletas: lo escrito a mano, al proveedor de la intervención (estimado).
 *   Remuneración Bodetek (solo quien puede verla): en su propia fila, nunca en un proveedor.
 */
export function costosPorProveedor(
  intervenciones: IntervencionDemo[],
  documentos: DocumentoCosto[],
  nombreProveedor: (id: string | null) => string | null,
  rem: OpcionesRemuneracion = REMUNERACION_OCULTA,
): FilaCosto[] {
  const acc: Acumulador = new Map();
  const nombre = (id: string | null) => nombreProveedor(id) ?? SIN_PROVEEDOR;
  for (const i of intervenciones) {
    const c = costosIntervencion(i, documentos, rem);
    if (c.remuneracion > 0) {
      sumar(acc, FILA_MAESTROS_BODETEK, i.id, c.remuneracion, c.remuneracionOrigen === "estimado");
    }
    if (c.fuente === "estimado") {
      const sinRem = c.total - c.remuneracion;
      if (sinRem > 0) sumar(acc, nombre(i.proveedorId ?? null), i.id, sinRem, true);
      continue;
    }
    for (const d of documentos) {
      if (d.intervencionId !== i.id || (d.tipo !== "factura" && d.tipo !== "boleta")) continue;
      const delBloque = d.categoria === "hojalateria" ? (i.proveedorHojalateriaId ?? null) : (i.proveedorId ?? null);
      sumar(acc, nombre(d.proveedorId ?? delBloque), i.id, d.valorNeto, false);
    }
  }
  return aFilas(acc);
}

function ordenProximas(a: ProximaVista, b: ProximaVista): number {
  const peso = (p: ProximaVista) => (p.estado === "vencido" ? 0 : 1);
  return peso(a) - peso(b) || (a.proximaFecha ?? "").localeCompare(b.proximaFecha ?? "");
}

export function reporteGeneral(
  datos: Pick<DatosFachadasVista, "fachadas" | "intervenciones" | "evaluaciones" | "documentosCosto" | "repartos">,
  periodo: PeriodoReporte,
  hoy: string,
  nombreProveedor: (id: string | null) => string | null,
  rem: OpcionesRemuneracion = REMUNERACION_OCULTA,
): ReporteGeneral {
  const { desde, hasta } = rangoPeriodo(periodo);
  const { fachadas, intervenciones, evaluaciones } = datos;
  // Facturas repartidas: cada intervención cuenta solo su parte.
  const documentosCosto = documentosEfectivos(datos.documentosCosto, datos.repartos ?? []);
  const enPeriodo = intervenciones.filter((i) => terminadaEnPeriodo(i, desde, hasta, hoy));

  const costoPorCodigo = new Map<string, { total: number; estimado: boolean }>();
  let costoTotal = 0;
  let costoEstimado = 0;
  for (const i of enPeriodo) {
    const c: CostosIntervencion = costosIntervencion(i, documentosCosto, rem);
    costoTotal += c.total;
    const estimadoInt =
      (c.fuente === "estimado" ? c.total - (c.remuneracionOrigen === "real" ? c.remuneracion : 0) : 0) +
      (c.fuente === "facturas" && c.remuneracionOrigen === "estimado" ? c.remuneracion : 0);
    costoEstimado += estimadoInt;
    const previo = costoPorCodigo.get(i.codigo) ?? { total: 0, estimado: false };
    costoPorCodigo.set(i.codigo, { total: previo.total + c.total, estimado: previo.estimado || estimadoInt > 0 });
  }
  const intervenidas = fachadas.filter((f) => costoPorCodigo.has(f.codigo));
  const m2Intervenidos = intervenidas.reduce((s, f) => s + m2Fachada(f), 0);

  const estadosPorCodigo: Record<string, EstadoPlano> = {};
  const proximas: FilaProxima[] = [];
  const resumen: FilaResumen[] = [];
  for (const f of fachadas) {
    const propias = intervenciones.filter((i) => i.codigo === f.codigo);
    const evaluacion: EvaluacionDemo | null = evaluaciones[f.codigo] ?? null;
    const estado = estadoFachadaDemo(f, propias, evaluacion, hoy);
    estadosPorCodigo[f.codigo] = estado;
    const lista = proximasFachada(f, propias, evaluacion, hoy);
    for (const p of lista) {
      if (p.estado === "vencido" || p.estado === "vence_pronto") {
        proximas.push({ codigo: f.codigo, nombre: nombreFachada(f), proxima: p });
      }
    }
    const terminadas = propias
      .filter((i) => estadoIntervencionDemo(i, hoy) === "terminada")
      .sort((a, b) => finIntervencion(b).localeCompare(finIntervencion(a)));
    const costo = costoPorCodigo.get(f.codigo);
    resumen.push({
      fachada: f,
      estado,
      m2: m2Fachada(f),
      ultima: terminadas[0] ? { fecha: finIntervencion(terminadas[0]), tipos: terminadas[0].tipos } : null,
      costoPeriodo: costo ? costo.total : null,
      costoEstimado: costo?.estimado ?? false,
      proxima: proximaMasCercana(lista),
    });
  }
  proximas.sort((a, b) => ordenProximas(a.proxima, b.proxima) || a.codigo.localeCompare(b.codigo));
  resumen.sort((a, b) => a.fachada.codigo.localeCompare(b.fachada.codigo, "es", { numeric: true }));

  return {
    desde,
    hasta,
    indicadores: {
      fachadasIntervenidas: intervenidas.length,
      totalFachadas: fachadas.length,
      intervenciones: enPeriodo.length,
      m2Intervenidos,
      costoTotal,
      costoEstimado,
      costoPorM2: m2Intervenidos > 0 && costoTotal > 0 ? Math.round(costoTotal / m2Intervenidos) : null,
    },
    estadosPorCodigo,
    porTipo: costosPorTipo(enPeriodo, documentosCosto, rem),
    porProveedor: costosPorProveedor(enPeriodo, documentosCosto, nombreProveedor, rem),
    proximas,
    resumen,
  };
}

// ---------------------------------------------------------------------------------------------
// Reporte por fachada
// ---------------------------------------------------------------------------------------------

export type IntervencionReporte = {
  intervencion: IntervencionDemo;
  estado: ReturnType<typeof estadoIntervencionDemo>;
  costos: CostosIntervencion;
  bloques: (BloqueCosto & { nombreProveedor: string | null })[];
  pinturas: PinturaUsada[];
};

export type ReporteFachada = {
  fachada: FachadaVista;
  estado: EstadoPlano;
  evaluacion: EvaluacionDemo | null;
  antes: ArchivoDemo[];
  despues: ArchivoDemo[];
  intervenciones: IntervencionReporte[];
  /** Suma de lo terminado (facturas o estimado). */
  costoTerminadas: number;
  proximas: ProximaVista[];
};

export function reporteFachada(
  datos: Pick<
    DatosFachadasVista,
    "fachadas" | "intervenciones" | "evaluaciones" | "documentosCosto" | "archivos" | "pinturas" | "repartos"
  >,
  codigo: string,
  hoy: string,
  nombreProveedor: (id: string | null) => string | null,
  rem: OpcionesRemuneracion = REMUNERACION_OCULTA,
): ReporteFachada | null {
  const fachada = datos.fachadas.find((f) => f.codigo === codigo);
  if (!fachada) return null;
  const propias = datos.intervenciones
    .filter((i) => i.codigo === codigo)
    .sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
  const evaluacion = datos.evaluaciones[codigo] ?? null;
  const intervenciones: IntervencionReporte[] = propias.map((i) => {
    const docs = documentosEfectivos(datos.documentosCosto, datos.repartos ?? []).filter((d) => d.intervencionId === i.id);
    const bloques: IntervencionReporte["bloques"] = [
      { ...bloqueCosto("principal", docs, i.proveedorId ?? null), nombreProveedor: nombreProveedor(i.proveedorId ?? null) },
    ];
    if (tieneBloqueHojalateria(i, docs)) {
      const id = i.proveedorHojalateriaId ?? null;
      bloques.push({ ...bloqueCosto("hojalateria", docs, id), nombreProveedor: nombreProveedor(id) });
    }
    return {
      intervencion: i,
      estado: estadoIntervencionDemo(i, hoy),
      costos: costosIntervencion(i, docs, rem),
      bloques,
      pinturas: datos.pinturas.filter((p) => p.intervencionId === i.id),
    };
  });
  const archivos = datos.archivos.filter((a) => a.codigo === codigo);
  return {
    fachada,
    estado: estadoFachadaDemo(fachada, propias, evaluacion, hoy),
    evaluacion,
    antes: archivos.filter((a) => a.momento === "antes"),
    despues: archivos.filter((a) => a.momento === "despues"),
    intervenciones,
    costoTerminadas: intervenciones.filter((r) => r.estado === "terminada").reduce((s, r) => s + r.costos.total, 0),
    proximas: proximasFachada(fachada, propias, evaluacion, hoy),
  };
}

/** Nombre del archivo PDF: sin tildes ni espacios. */
export function nombreArchivoPdf(base: string): string {
  const limpio = base
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `${limpio || "reporte"}.pdf`;
}
