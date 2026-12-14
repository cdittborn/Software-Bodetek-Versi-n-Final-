/**
 * Reglas de la vista de Fachadas (Imagen › Fachadas). Las usan la pantalla real y la demo /dev.
 *
 * El estado de cada fachada NO se elige a mano: sale de sus intervenciones, con la regla de
 * vencimientos del módulo (`estadoCalculadoFachada`), más "Sin evaluar" y la regla de 30 días.
 *
 * Hojalatería es el cuarto tipo de trabajo. Su frecuencia es opcional (fase 2) y no va al calendario.
 */

import {
  addMonthsIso,
  estadoCalculadoFachada,
  estadoVencimientoFecha,
  etiquetaChipVencimiento,
  frecuenciaDeTipo,
  proximasPorTipo,
  type FachadaIndicadores,
  type IntervencionIndicadores,
  type ProximaTipoFachada,
  type TipoIntervencionFachada,
} from "@/lib/fachadas/indicadores";
import type { EstadoIntervencionFachada } from "@/lib/fachadas/estado";
import type { EstadoPlano } from "@/lib/fachadas/plano";
import {
  costosIntervencion,
  REMUNERACION_OCULTA,
  type DocumentoCosto,
  type OpcionesRemuneracion,
} from "@/lib/fachadas/vista/costos";

export type TipoFachadaPlano = "Exterior" | "Interior";

/** Una fachada del plano, con sus datos para la vista. */
export type FachadaVista = {
  /** Id en la base (null en la demo). */
  id?: string | null;
  codigo: string;
  idPlano: string;
  sitio: number;
  unidad: string;
  numero: number;
  tipo: TipoFachadaPlano;
  hacia: string;
  /** m² estimados del plano (largo × alto supuesto). */
  m2Estimado: number;
  /** m² medidos (fachadas.superficie_m2). Si existen, mandan sobre los estimados. */
  m2Medido?: number | null;
  /** Frecuencias en meses (0 o vacío = las de siempre: 6, 24 y 24). */
  frecuencias?: { limpieza: number; reparacion: number; pintura: number; hojalateria?: number | null };
  /** Norte, sur, oriente o poniente (fachadas.orientacion). Vacío = sin dato. */
  orientacion?: Orientacion | null;
  /** Da a un andén (fachadas.da_a_anden). */
  daAAnden?: boolean;
  /** Bodegas o locales de la fachada, con su empresa usuaria (recintos.arrendatario_actual). */
  empresas?: EmpresaUsuaria[];
  /** Nombre que se ve ("Local 1 · Oriente"), ya distinguido de los repetidos. Lo pone `asignarTitulos`. */
  titulo?: string;
};

export const ORIENTACIONES = ["norte", "sur", "oriente", "poniente"] as const;
export type Orientacion = (typeof ORIENTACIONES)[number];

export const ORIENTACION_LABEL: Record<Orientacion, string> = {
  norte: "Norte",
  sur: "Sur",
  oriente: "Oriente",
  poniente: "Poniente",
};

export function esOrientacion(valor: unknown): valor is Orientacion {
  return typeof valor === "string" && (ORIENTACIONES as readonly string[]).includes(valor);
}

/** Una bodega o local (Recintos) y su empresa usuaria. Null = sin dato en Recintos. */
export type EmpresaUsuaria = {
  recintoId: string;
  recinto: string;
  empresa: string | null;
};

/** "Norte · da a un andén", "Da a un andén", "Norte" o "" si no hay nada. */
export function textoOrientacion(fachada: Pick<FachadaVista, "orientacion" | "daAAnden">): string {
  const partes: string[] = [];
  if (fachada.orientacion) partes.push(ORIENTACION_LABEL[fachada.orientacion]);
  if (fachada.daAAnden) partes.push(partes.length ? "da a un andén" : "Da a un andén");
  return partes.join(" · ");
}

/** Empresas usuarias sin repetir, en el orden de sus recintos ("" si ninguna tiene dato). */
export function textoEmpresas(fachada: Pick<FachadaVista, "empresas">): string {
  const nombres: string[] = [];
  for (const e of fachada.empresas ?? []) {
    const nombre = e.empresa?.trim();
    if (nombre && !nombres.includes(nombre)) nombres.push(nombre);
  }
  return nombres.join(", ");
}

/** Para la tabla y el plano: la primera empresa y "+N" si hay más ("" si ninguna tiene dato). */
export function empresaCorta(fachada: Pick<FachadaVista, "empresas">): string {
  const todas = textoEmpresas(fachada);
  if (!todas) return "";
  const nombres = todas.split(", ");
  return nombres.length > 1 ? `${nombres[0]} +${nombres.length - 1}` : nombres[0];
}

/**
 * Lee los m² reales escritos a mano. "" = sin medida (vuelve al estimado).
 * Acepta coma o punto decimal y puntos de miles ("1.250,5").
 */
export function leerM2(texto: string): { ok: true; valor: number | null } | { ok: false; mensaje: string } {
  const limpio = texto.trim().replace(/\s|m²|m2/gi, "");
  if (!limpio) return { ok: true, valor: null };
  // En Chile el punto separa miles: "1.250" son 1250 m². Con coma, la coma es el decimal.
  const soloMiles = /^\d{1,3}(\.\d{3})+$/.test(limpio);
  const normal =
    limpio.includes(",") || soloMiles ? limpio.replace(/\./g, "").replace(",", ".") : limpio;
  if (!/^\d+(\.\d+)?$/.test(normal)) return { ok: false, mensaje: "Escribe los m² como un número, por ejemplo 280 o 280,5." };
  const valor = Math.round(Number(normal) * 100) / 100;
  if (!(valor > 0)) return { ok: false, mensaje: "Los m² deben ser mayores que 0." };
  if (valor >= 1e10) return { ok: false, mensaje: "Ese número de m² es demasiado grande." };
  return { ok: true, valor };
}

/** Alias usado por la demo. */
type FachadaDelPlano = FachadaVista;

export function m2Fachada(fachada: Pick<FachadaVista, "m2Estimado" | "m2Medido">): number {
  return fachada.m2Medido != null && fachada.m2Medido > 0 ? fachada.m2Medido : fachada.m2Estimado;
}

export function m2EsEstimado(fachada: Pick<FachadaVista, "m2Medido">): boolean {
  return !(fachada.m2Medido != null && fachada.m2Medido > 0);
}

export const TIPOS_DEMO = ["limpieza", "reparacion", "pintura", "hojalateria"] as const;
export type TipoDemo = (typeof TIPOS_DEMO)[number];

export const TIPO_DEMO_LABEL: Record<TipoDemo, string> = {
  limpieza: "Limpieza",
  reparacion: "Reparación",
  pintura: "Pintura",
  hojalateria: "Hojalatería",
};

export const EJECUTORES_DEMO = ["maestros_bodetek", "proveedor_externo"] as const;
export type EjecutorDemo = (typeof EJECUTORES_DEMO)[number];

export const EJECUTOR_DEMO_LABEL: Record<EjecutorDemo, string> = {
  maestros_bodetek: "Maestros Bodetek",
  proveedor_externo: "Proveedor externo",
};

/**
 * "registrada": trabajo real, anotado con "Registrar intervención".
 * "programada": trabajo agendado con "Programar intervención"; queda pendiente hasta que se marca como hecho.
 */
export type OrigenIntervencion = "registrada" | "programada";

export type IntervencionDemo = {
  id: string;
  codigo: string;
  origen: OrigenIntervencion;
  /** Solo aplica a las programadas: true cuando alguien la marcó como hecha. */
  hecha: boolean;
  tipos: TipoDemo[];
  fechaInicio: string;
  fechaTermino: string | null;
  ejecutor: EjecutorDemo;
  /** Mano de obra escrita a mano. 0 si está oculta (ver costoManoObraOculto). */
  costoManoObra: number;
  /**
   * La base no entrega el monto: mano de obra de Maestros Bodetek para quien no es Gerente General ni
   * Administrador (función fachada_mano_obra_visible). Al editar, no se envía para no borrarlo.
   */
  costoManoObraOculto?: boolean;
  /** Hay monto escrito a mano aunque esté oculto (para no marcar el trabajo como "sin costos"). */
  tieneManoObraEscrita?: boolean;
  costoMateriales: number;
  nota: string;
  /** Proveedor del bloque "Limpieza / reparación / pintura" (fachada_intervenciones.proveedor_id). */
  proveedorId?: string | null;
  /** Proveedor del bloque "Hojalatería" (fachada_hojalateria.proveedor_id). */
  proveedorHojalateriaId?: string | null;
  /**
   * m² trabajados (opcional, fachada_intervenciones.m2_trabajados). Si el trabajo no cubrió la fachada
   * entera o sumó varias superficies. Vacío = los m² de la fachada.
   */
  m2Trabajados?: number | null;
};

/** "Marcar como evaluada": fecha de la revisión y, si se saben, los últimos trabajos previos. */
export type EvaluacionDemo = {
  fecha: string;
  ultimaLimpieza: string | null;
  ultimaReparacion: string | null;
  ultimaPintura: string | null;
};

export type MomentoArchivo = "antes" | "despues";

export type ArchivoDemo = {
  id: string;
  codigo: string;
  momento: MomentoArchivo;
  nombre: string;
  url: string;
  esVideo: boolean;
};

export type DocumentoDemo = {
  id: string;
  codigo: string;
  nombre: string;
  url: string;
  fecha: string;
  /** Por ejemplo "Factura · Mano de obra · Pintura del 3 dic 2026". */
  detalle?: string;
  /** Nota libre del documento. */
  nota?: string | null;
};

export type EstadoIntervencionDemo = "programada" | "en_ejecucion" | "terminada" | "atrasada";

export const ESTADO_INTERVENCION_DEMO_LABEL: Record<EstadoIntervencionDemo, string> = {
  programada: "Programada",
  en_ejecucion: "En ejecución",
  terminada: "Terminada",
  atrasada: "Atrasada",
};

/** Una fachada pasa a "Programada" solo si lo próximo agendado empieza dentro de estos días. */
export const DIAS_PROGRAMADA = 30;

export function sumarDias(iso: string, dias: number): string {
  const fecha = new Date(`${iso}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

export function finIntervencion(intervencion: Pick<IntervencionDemo, "fechaInicio" | "fechaTermino">): string {
  return intervencion.fechaTermino ?? intervencion.fechaInicio;
}

/**
 * Programada pendiente: atrasada si ya pasó su fecha y nadie la marcó como hecha.
 * Registrada (o programada ya hecha): terminada si tiene término; si no, en ejecución.
 */
export function estadoIntervencionDemo(
  intervencion: Pick<IntervencionDemo, "fechaInicio" | "fechaTermino" | "origen" | "hecha">,
  hoy: string,
): EstadoIntervencionDemo {
  if (intervencion.origen === "programada") {
    // Marcada como hecha: terminada, sin importar las fechas (en la base, estado = terminada).
    if (intervencion.hecha) return "terminada";
    if (finIntervencion(intervencion) < hoy) return "atrasada";
    return intervencion.fechaInicio <= hoy ? "en_ejecucion" : "programada";
  }
  if (intervencion.fechaInicio > hoy) return "programada";
  if (intervencion.fechaTermino && intervencion.fechaTermino <= hoy) return "terminada";
  return "en_ejecucion";
}

function estadoParaIndicadores(estado: EstadoIntervencionDemo): EstadoIntervencionFachada {
  return estado === "atrasada" ? "programada" : estado;
}

function diasCalendario(inicio: string, termino: string | null): number {
  if (!termino) return 1;
  const a = Date.parse(`${inicio}T00:00:00Z`);
  const b = Date.parse(`${termino}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 1;
  return Math.round((b - a) / 86_400_000) + 1;
}

function esTipoReal(tipo: TipoDemo): tipo is TipoIntervencionFachada {
  return tipo !== "hojalateria";
}

export function aIntervencionIndicadores(
  intervencion: IntervencionDemo,
  hoy: string,
): IntervencionIndicadores {
  const dias = diasCalendario(intervencion.fechaInicio, intervencion.fechaTermino);
  return {
    id: intervencion.id,
    fachadaId: intervencion.codigo,
    estado: estadoParaIndicadores(estadoIntervencionDemo(intervencion, hoy)),
    ejecutadoPor: intervencion.ejecutor,
    requiereHojalateria: intervencion.tipos.includes("hojalateria"),
    sinMateriales: intervencion.costoMateriales <= 0,
    fechaInicio: intervencion.fechaInicio,
    fechaTermino: intervencion.fechaTermino,
    altoMSnapshot: null,
    anchoMSnapshot: null,
    superficieM2Snapshot: null,
    tipos: intervencion.tipos.filter(esTipoReal).map((tipo) => ({ tipo, dias })),
    cotizaciones: [],
    hojalaterias: [],
    materiales: [],
  };
}

export function aFachadaIndicadores(
  fachada: FachadaDelPlano,
  evaluacion: EvaluacionDemo | null,
): FachadaIndicadores {
  return {
    id: fachada.codigo,
    nombre: nombreFachada(fachada),
    recintoId: null,
    superficieM2: m2Fachada(fachada),
    frecuenciaLimpiezaMeses: fachada.frecuencias?.limpieza ?? 0,
    frecuenciaReparacionMeses: fachada.frecuencias?.reparacion ?? 0,
    frecuenciaPinturaMeses: fachada.frecuencias?.pintura ?? 0,
    ultimaLimpiezaFecha: evaluacion?.ultimaLimpieza ?? null,
    ultimaReparacionFecha: evaluacion?.ultimaReparacion ?? null,
    ultimaPinturaFecha: evaluacion?.ultimaPintura ?? null,
  };
}

/**
 * Nombre que se ve: unidad y orientación ("Local 1 · Oriente"). Sin orientación, "Local 1 · Fachada 1".
 * El código (F-01…F-69) va aparte y no cambia.
 */
export function nombreFachada(fachada: FachadaDelPlano): string {
  return fachada.titulo ?? tituloBase(fachada);
}

function tituloBase(fachada: Pick<FachadaVista, "unidad" | "numero" | "orientacion">): string {
  return fachada.orientacion
    ? `${fachada.unidad} · ${ORIENTACION_LABEL[fachada.orientacion]}`
    : `${fachada.unidad} · Fachada ${fachada.numero}`;
}

/**
 * Pone el título a cada fachada y distingue los que se repiten:
 *  1. Misma unidad en distinto sitio: "· Sitio 1" / "· Sitio 2".
 *  2. Misma unidad y orientación, y solo algunas dan a un andén: esas llevan "· andén".
 *  3. Si aún se repiten, se numeran por código: "Poniente 1", "Poniente 2".
 */
export function asignarTitulos<T extends FachadaVista>(fachadas: T[]): T[] {
  const agrupar = <K>(lista: T[], clave: (f: T) => K): T[][] => {
    const grupos = new Map<K, T[]>();
    for (const f of lista) grupos.set(clave(f), [...(grupos.get(clave(f)) ?? []), f]);
    return [...grupos.values()];
  };
  const conSitio = new Set<T>();
  const conAnden = new Set<T>();
  const numero = new Map<T, number>();

  for (const grupo of agrupar(fachadas, tituloBase)) {
    if (grupo.length < 2) continue;
    if (new Set(grupo.map((f) => f.sitio)).size > 1) for (const f of grupo) conSitio.add(f);
    for (const mismoSitio of agrupar(grupo, (f) => f.sitio)) {
      if (mismoSitio.length < 2) continue;
      const mezcla = mismoSitio.some((f) => f.daAAnden) && mismoSitio.some((f) => !f.daAAnden);
      if (mezcla) for (const f of mismoSitio) if (f.daAAnden) conAnden.add(f);
      for (const iguales of agrupar(mismoSitio, (f) => mezcla && f.daAAnden === true)) {
        if (iguales.length < 2) continue;
        [...iguales].sort((a, b) => a.codigo.localeCompare(b.codigo)).forEach((f, i) => numero.set(f, i + 1));
      }
    }
  }

  return fachadas.map((f) => {
    let titulo = tituloBase(f);
    if (numero.has(f)) titulo += ` ${numero.get(f)}`;
    if (conAnden.has(f)) titulo += " · andén";
    if (conSitio.has(f)) titulo += ` · Sitio ${f.sitio}`;
    return { ...f, titulo };
  });
}

/**
 * Estado automático de la fachada:
 *  1. Sin evaluar: nunca se evaluó y no tiene intervenciones.
 *  2. En ejecución: hay un trabajo en curso.
 *  3. Programada: lo próximo agendado empieza en 30 días o menos.
 *  4. Si no, Al día o Requiere trabajo según lo TERMINADO (misma regla de vencimientos del módulo).
 *     Algo agendado a más de 30 días no cambia el estado.
 */
export function estadoFachadaDemo(
  fachada: FachadaDelPlano,
  intervenciones: IntervencionDemo[],
  evaluacion: EvaluacionDemo | null,
  hoy: string,
): EstadoPlano {
  const propias = intervenciones.filter((i) => i.codigo === fachada.codigo);
  if (!evaluacion && propias.length === 0) return "sin_evaluar";
  const estados = propias.map((i) => estadoIntervencionDemo(i, hoy));
  if (estados.includes("en_ejecucion")) return "en_ejecucion";
  const limite = sumarDias(hoy, DIAS_PROGRAMADA);
  if (propias.some((i, k) => estados[k] === "programada" && i.fechaInicio <= limite)) return "programada";
  const terminadas = propias.filter((_, k) => estados[k] === "terminada");
  return estadoCalculadoFachada(
    aFachadaIndicadores(fachada, evaluacion),
    terminadas.map((i) => aIntervencionIndicadores(i, hoy)),
    hoy,
  );
}

/** Vencimientos por tipo. Vacío mientras la fachada está sin evaluar. */
export function vencimientosDemo(
  fachada: FachadaDelPlano,
  intervenciones: IntervencionDemo[],
  evaluacion: EvaluacionDemo | null,
  hoy: string,
): ProximaTipoFachada[] {
  const propias = intervenciones.filter((i) => i.codigo === fachada.codigo);
  if (!evaluacion && propias.length === 0) return [];
  return proximasPorTipo(
    aFachadaIndicadores(fachada, evaluacion),
    propias.map((i) => aIntervencionIndicadores(i, hoy)),
    hoy,
  );
}

export type EstadoProxima = "vencido" | "vence_pronto" | "al_dia" | "sin_dato";

/** Próxima intervención de un tipo de trabajo, para la ficha y la tabla. */
export type ProximaVista = {
  tipo: TipoDemo;
  /** Meses entre trabajos. Null solo en hojalatería sin frecuencia escrita. */
  frecuenciaMeses: number | null;
  ultimaFecha: string | null;
  proximaFecha: string | null;
  estado: EstadoProxima;
  diasHasta: number | null;
};

/**
 * Próxima limpieza, reparación, pintura y hojalatería.
 *   Limpieza, reparación y pintura: la regla de vencimientos del módulo (último trabajo terminado
 *   o la fecha anotada al evaluar, más la frecuencia). Sin evaluar y sin intervenciones: sin dato.
 *   Hojalatería: último trabajo terminado que la incluya, más su frecuencia. Sin frecuencia escrita
 *   o sin trabajos de hojalatería: sin dato (no se inventa una fecha).
 * No va al calendario.
 */
export function proximasFachada(
  fachada: FachadaDelPlano,
  intervenciones: IntervencionDemo[],
  evaluacion: EvaluacionDemo | null,
  hoy: string,
): ProximaVista[] {
  const indicadores = aFachadaIndicadores(fachada, evaluacion);
  const calculadas = vencimientosDemo(fachada, intervenciones, evaluacion, hoy);
  const tres: ProximaVista[] = (["limpieza", "reparacion", "pintura"] as const).map((tipo) => {
    const v = calculadas.find((c) => c.tipo === tipo);
    const frecuenciaMeses = frecuenciaDeTipo(indicadores, tipo);
    if (!v) return { tipo, frecuenciaMeses, ultimaFecha: null, proximaFecha: null, estado: "sin_dato", diasHasta: null };
    return { tipo, frecuenciaMeses, ultimaFecha: v.ultimaFecha, proximaFecha: v.proximaFecha, estado: v.estado, diasHasta: v.diasHasta };
  });

  const frecuenciaHoja = fachada.frecuencias?.hojalateria ?? null;
  const ultimaHoja =
    intervenciones
      .filter(
        (i) =>
          i.codigo === fachada.codigo &&
          i.tipos.includes("hojalateria") &&
          estadoIntervencionDemo(i, hoy) === "terminada",
      )
      .map((i) => finIntervencion(i))
      .sort()
      .at(-1) ?? null;
  let hojalateria: ProximaVista = {
    tipo: "hojalateria",
    frecuenciaMeses: frecuenciaHoja && frecuenciaHoja > 0 ? frecuenciaHoja : null,
    ultimaFecha: ultimaHoja,
    proximaFecha: null,
    estado: "sin_dato",
    diasHasta: null,
  };
  if (hojalateria.frecuenciaMeses && ultimaHoja) {
    const proximaFecha = addMonthsIso(ultimaHoja, hojalateria.frecuenciaMeses);
    const { estado, diasHasta } = estadoVencimientoFecha(proximaFecha, hoy);
    hojalateria = { ...hojalateria, proximaFecha, estado, diasHasta };
  }
  return [...tres, hojalateria];
}

/** Texto del estado de una próxima intervención. */
export function textoProxima(p: ProximaVista): string {
  if (p.estado === "sin_dato") {
    if (p.tipo !== "hojalateria") return "Sin evaluar";
    return p.frecuenciaMeses ? "Sin trabajos de hojalatería" : "Sin frecuencia";
  }
  return etiquetaChipVencimiento({ estado: p.estado, proximaFecha: p.proximaFecha, diasHasta: p.diasHasta });
}

/**
 * La más urgente, para la tabla: primero las vencidas (las nunca realizadas antes que las con fecha,
 * y entre estas la más antigua); si no hay vencidas, la próxima fecha más cercana. Null si no hay dato.
 */
export function proximaMasCercana(lista: ProximaVista[]): ProximaVista | null {
  const conDato = lista.filter((p) => p.estado !== "sin_dato");
  const clave = (p: ProximaVista) => p.proximaFecha ?? "";
  const vencidas = conDato.filter((p) => p.estado === "vencido").sort((a, b) => clave(a).localeCompare(clave(b)));
  if (vencidas.length) return vencidas[0];
  const futuras = conDato.filter((p) => p.proximaFecha).sort((a, b) => clave(a).localeCompare(clave(b)));
  return futuras[0] ?? null;
}

export type IndicadoresDemo = {
  intervenidas: number;
  totalFachadas: number;
  m2Intervenidos: number;
  m2Total: number;
  costoTotal: number;
  costoMateriales: number;
  costoPorM2: number | null;
};

/**
 * Intervenida = "Al día" o "En ejecución" (misma definición que el módulo real).
 * Los costos suman SOLO las intervenciones terminadas. Las programadas o en ejecución
 * tienen un costo estimado, que no entra en los indicadores.
 */
export function indicadoresDemo(
  fachadas: FachadaDelPlano[],
  intervenciones: IntervencionDemo[],
  evaluaciones: Record<string, EvaluacionDemo>,
  hoy: string,
  /** Con documentos: el costo sale de facturas y boletas; sin ellas, de lo escrito a mano. */
  documentos: DocumentoCosto[] = [],
  /** Remuneración Bodetek (Maestros Bodetek): solo suma para Gerente General y Administrador. */
  rem: OpcionesRemuneracion = REMUNERACION_OCULTA,
): IndicadoresDemo {
  let intervenidas = 0;
  let m2Intervenidos = 0;
  let m2Total = 0;
  for (const fachada of fachadas) {
    m2Total += m2Fachada(fachada);
    const estado = estadoFachadaDemo(fachada, intervenciones, evaluaciones[fachada.codigo] ?? null, hoy);
    if (estado === "al_dia" || estado === "en_ejecucion") {
      intervenidas += 1;
      m2Intervenidos += m2Fachada(fachada);
    }
  }
  let costoTotal = 0;
  let costoMateriales = 0;
  const conTerminadas = new Set<string>();
  for (const intervencion of intervenciones) {
    if (!costoEsReal(intervencion, hoy)) continue;
    const costos = costosIntervencion(intervencion, documentos, rem);
    costoTotal += costos.total;
    costoMateriales += costos.materiales;
    conTerminadas.add(intervencion.codigo);
  }
  // Costo por m²: lo gastado dividido por los m² de las fachadas donde se gastó.
  const m2ConCosto = fachadas
    .filter((f) => conTerminadas.has(f.codigo))
    .reduce((suma, f) => suma + m2Fachada(f), 0);
  return {
    intervenidas,
    totalFachadas: fachadas.length,
    m2Intervenidos,
    m2Total,
    costoTotal,
    costoMateriales,
    costoPorM2: m2ConCosto > 0 ? Math.round(costoTotal / m2ConCosto) : null,
  };
}

/** El costo es real solo cuando la intervención terminó; antes es un estimado. */
export function costoEsReal(
  intervencion: Pick<IntervencionDemo, "fechaInicio" | "fechaTermino" | "origen" | "hecha">,
  hoy: string,
): boolean {
  return estadoIntervencionDemo(intervencion, hoy) === "terminada";
}

export type FiltroTipo = "todas" | "Exterior" | "Interior";

/** Filtro de la tabla por orientación: un punto cardinal, "anden" o "sin_dato". */
export type FiltroOrientacion = "todas" | Orientacion | "anden" | "sin_dato";

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function filtrarFachadas(
  fachadas: FachadaDelPlano[],
  busqueda: string,
  filtro: FiltroTipo,
  orientacion: FiltroOrientacion = "todas",
): FachadaDelPlano[] {
  const q = normalizar(busqueda.trim());
  return fachadas.filter((fachada) => {
    if (filtro !== "todas" && fachada.tipo !== filtro) return false;
    if (orientacion === "anden" && !fachada.daAAnden) return false;
    if (orientacion === "sin_dato" && fachada.orientacion) return false;
    if (esOrientacion(orientacion) && fachada.orientacion !== orientacion) return false;
    if (!q) return true;
    const texto = normalizar(
      `${fachada.codigo} ${nombreFachada(fachada)} ${fachada.unidad} fachada ${fachada.numero} ${fachada.hacia} ${fachada.tipo} ` +
        `${textoOrientacion(fachada)} ${fachada.daAAnden ? "anden" : ""} ${textoEmpresas(fachada)}`,
    );
    return texto.includes(q);
  });
}

export function validarIntervencion(datos: {
  tipos: TipoDemo[];
  fechaInicio: string;
  fechaTermino: string | null;
  costoManoObra: number;
  costoMateriales: number;
}): string | null {
  if (datos.tipos.length === 0) return "Elige al menos un tipo de trabajo.";
  if (!datos.fechaInicio) return "Falta la fecha de inicio.";
  if (datos.fechaTermino && datos.fechaTermino < datos.fechaInicio) {
    return "La fecha de término no puede ser anterior a la de inicio.";
  }
  if (!Number.isFinite(datos.costoManoObra) || datos.costoManoObra < 0) {
    return "El costo de mano de obra no es válido.";
  }
  if (!Number.isFinite(datos.costoMateriales) || datos.costoMateriales < 0) {
    return "El costo de materiales no es válido.";
  }
  return null;
}

export function formatoPesos(valor: number): string {
  return `$${new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(valor)}`;
}

export function formatoM2(valor: number): string {
  return `${new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(valor)} m²`;
}

export function formatoFecha(iso: string | null): string {
  if (!iso) return "—";
  const [a, m, d] = iso.split("-").map(Number);
  if (!a || !m || !d) return iso;
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${d} ${meses[m - 1]} ${a}`;
}
