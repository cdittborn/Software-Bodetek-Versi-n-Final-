/**
 * Jardines y Banderas (Trabajos › Imagen): reglas puras, sin base ni pantalla.
 *
 * Mismas reglas que el Pórtico de entrada (se reutilizan sus ayudas de fechas sin cambiarlas), pero con
 * varios jardines o banderas:
 *  - Solo los trabajos TERMINADOS suman al costo real (facturas + boletas + mano de obra anotada).
 *    Las cotizaciones solo cuentan como costo estimado. Todo en montos netos.
 *  - Un trabajo puede cubrir varios jardines (o banderas) y tener varios tipos: su costo se reparte en
 *    partes iguales entre ellos, para que cada desglose sume exactamente el total.
 *  - Un trabajo que no está terminado y ya pasó su fecha está "atrasado".
 *  - Una sola frecuencia por sección y tipo de trabajo. La próxima mantención de cada jardín (o bandera) y
 *    tipo = su último trabajo terminado de ese tipo + la frecuencia. El calendario no inventa fechas.
 */

import { diasEntre, finIntervencion, formatoFecha, formatoPesos, situacionIntervencion, sumarDias, sumarMeses } from "@/lib/portico/logica";
import type { ConfigSeccion } from "@/lib/secciones-imagen/config";

export { diasEntre, finIntervencion, formatoFecha, formatoPesos, sumarDias, sumarMeses };

// ---------------------------------------------------------------------------------------------
// Catálogos comunes
// ---------------------------------------------------------------------------------------------

export type EstadoIntervencion = "programada" | "en_ejecucion" | "terminada";

export const ESTADO_LABEL: Record<EstadoIntervencion, string> = {
  programada: "Programada",
  en_ejecucion: "En curso",
  terminada: "Terminada",
};

export type Ejecutor = "maestros" | "proveedor";

export const EJECUTOR_LABEL: Record<Ejecutor, string> = {
  maestros: "Maestros Bodetek",
  proveedor: "Proveedor externo",
};

export const TIPOS_DOCUMENTO = ["cotizacion", "factura", "boleta"] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

export const TIPO_DOCUMENTO_LABEL: Record<TipoDocumento, string> = {
  cotizacion: "Cotización",
  factura: "Factura",
  boleta: "Boleta",
};

export type MomentoFoto = "antes" | "despues";

export const MOMENTO_LABEL: Record<MomentoFoto, string> = { antes: "Antes", despues: "Después" };

// ---------------------------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------------------------

/** Rectángulo en el plano del centro (coordenadas del plano, 1594 × 945). */
export type Rect = { x: number; y: number; ancho: number; alto: number };

export type ValorCampo = string | number | boolean | null;

/** Un jardín o una bandera. */
export type Elemento = {
  id: string;
  codigo: string;
  nombre: string;
  ubicacion: string;
  notas: string;
  orden: number;
  /** Datos propios de la sección (m², vegetación, mástil…), por nombre de columna. */
  datos: Record<string, ValorCampo>;
  /** Las banderas retiradas no piden mantención. Los jardines siempre están activos. */
  activo: boolean;
  /** Dónde está en el plano (solo Jardines). null = aún no se marca en el plano. */
  forma: Rect | null;
};

export type Frecuencias = Record<string, number | null>;

export type Intervencion = {
  id: string;
  tipos: string[];
  /** Jardines (o banderas) que cubre el trabajo. */
  elementoIds: string[];
  fechaInicio: string;
  fechaTermino: string | null;
  estado: EstadoIntervencion;
  ejecutor: Ejecutor;
  proveedor: string | null;
  maestros: string | null;
  manoObra: number | null;
  costoEstimado: number | null;
  descripcion: string;
};

export type Documento = {
  id: string;
  intervencionId: string;
  tipo: TipoDocumento;
  numero: string;
  fecha: string;
  monto: number;
  nota: string;
  archivoNombre: string | null;
  archivoUrl: string | null;
};

export type Foto = {
  id: string;
  intervencionId: string;
  momento: MomentoFoto;
  src: string;
  srcGrande?: string | null;
  nombre: string;
};

// ---------------------------------------------------------------------------------------------
// Situación de un trabajo (misma regla que el Pórtico)
// ---------------------------------------------------------------------------------------------

export type Situacion = "programada" | "en_curso" | "atrasada" | "terminada";

export const SITUACION_LABEL: Record<Situacion, string> = {
  programada: "Programada",
  en_curso: "En curso",
  atrasada: "Atrasada",
  terminada: "Terminada",
};

export function situacion(i: Pick<Intervencion, "estado" | "fechaInicio" | "fechaTermino">, hoy: string): Situacion {
  return situacionIntervencion(i, hoy);
}

// ---------------------------------------------------------------------------------------------
// Costos
// ---------------------------------------------------------------------------------------------

export type Costo = { real: number; estimado: number; faltaRespaldo: boolean };

export function costoIntervencion(i: Intervencion, documentos: Documento[]): Costo {
  const docs = documentos.filter((d) => d.intervencionId === i.id);
  const pagado = docs.filter((d) => d.tipo !== "cotizacion").reduce((s, d) => s + d.monto, 0);
  const manoObra = i.ejecutor === "maestros" ? (i.manoObra ?? 0) : 0;
  const cotizado = docs.filter((d) => d.tipo === "cotizacion").reduce((s, d) => s + d.monto, 0);
  const real = pagado + manoObra;
  return {
    real,
    estimado: cotizado > 0 ? cotizado : (i.costoEstimado ?? 0),
    faltaRespaldo: i.estado === "terminada" && real === 0,
  };
}

/** Reparte en partes iguales en pesos enteros; el resto va a los primeros para que sume exacto. */
export function repartir<K>(monto: number, claves: readonly K[], destino: Map<K, number>) {
  if (claves.length === 0) return;
  const base = Math.floor(monto / claves.length);
  let resto = monto - base * claves.length;
  for (const k of claves) {
    const extra = resto > 0 ? 1 : 0;
    resto -= extra;
    destino.set(k, (destino.get(k) ?? 0) + base + extra);
  }
}

export type ResumenCostos = {
  total: number;
  /** Lo gastado en trabajos terminados este año (según su fecha de término). */
  totalAnio: number;
  terminados: number;
  estimadoPendiente: number;
  porAnio: { anio: number; monto: number }[];
  porTipo: { tipo: string; monto: number }[];
  porEjecutor: { ejecutor: Ejecutor; monto: number }[];
  /** Por jardín o bandera (id → monto). */
  porElemento: Map<string, number>;
  terminadosSinRespaldo: number;
};

export function resumenCostos(
  config: Pick<ConfigSeccion, "tipos">,
  intervenciones: Intervencion[],
  documentos: Documento[],
  hoy: string,
): ResumenCostos {
  const porAnio = new Map<number, number>();
  const porTipo = new Map<string, number>();
  const porEjecutor = new Map<Ejecutor, number>();
  const porElemento = new Map<string, number>();
  const anioActual = Number(hoy.slice(0, 4));
  let total = 0;
  let totalAnio = 0;
  let terminados = 0;
  let estimadoPendiente = 0;
  let terminadosSinRespaldo = 0;

  for (const i of intervenciones) {
    const costo = costoIntervencion(i, documentos);
    if (i.estado !== "terminada") {
      estimadoPendiente += costo.estimado;
      continue;
    }
    terminados += 1;
    if (costo.faltaRespaldo) terminadosSinRespaldo += 1;
    if (costo.real === 0) continue;
    total += costo.real;
    const anio = Number(finIntervencion(i).slice(0, 4));
    if (anio === anioActual) totalAnio += costo.real;
    porAnio.set(anio, (porAnio.get(anio) ?? 0) + costo.real);
    porEjecutor.set(i.ejecutor, (porEjecutor.get(i.ejecutor) ?? 0) + costo.real);
    repartir(costo.real, i.tipos, porTipo);
    repartir(costo.real, i.elementoIds, porElemento);
  }

  return {
    total,
    totalAnio,
    terminados,
    estimadoPendiente,
    porAnio: [...porAnio].map(([anio, monto]) => ({ anio, monto })).sort((a, b) => b.anio - a.anio),
    porTipo: config.tipos.filter((t) => porTipo.has(t)).map((tipo) => ({ tipo, monto: porTipo.get(tipo) ?? 0 })),
    porEjecutor: (["maestros", "proveedor"] as const)
      .filter((e) => porEjecutor.has(e))
      .map((ejecutor) => ({ ejecutor, monto: porEjecutor.get(ejecutor) ?? 0 })),
    porElemento,
    terminadosSinRespaldo,
  };
}

// ---------------------------------------------------------------------------------------------
// Próximas mantenciones (por jardín o bandera y tipo de trabajo)
// ---------------------------------------------------------------------------------------------

export const DIAS_PRONTO = 30;

export type EstadoMantencion = "sin_frecuencia" | "sin_registro" | "vencida" | "pronto" | "al_dia" | "programada";

export type Mantencion = {
  elementoId: string;
  tipo: string;
  frecuenciaMeses: number | null;
  ultima: string | null;
  proxima: string | null;
  pendiente: Intervencion | null;
  estado: EstadoMantencion;
};

export function mantencionesDe(
  config: Pick<ConfigSeccion, "tipos">,
  elemento: Pick<Elemento, "id">,
  frecuencias: Frecuencias,
  intervenciones: Intervencion[],
  hoy: string,
): Mantencion[] {
  const suyas = intervenciones.filter((i) => i.elementoIds.includes(elemento.id));
  return config.tipos.map((tipo) => {
    const frecuenciaMeses = frecuencias[tipo] ?? null;
    const delTipo = suyas.filter((i) => i.tipos.includes(tipo));
    const ultima =
      delTipo
        .filter((i) => i.estado === "terminada")
        .map(finIntervencion)
        .sort()
        .at(-1) ?? null;
    const pendiente =
      delTipo.filter((i) => i.estado !== "terminada").sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))[0] ?? null;
    const proxima = frecuenciaMeses && ultima ? sumarMeses(ultima, frecuenciaMeses) : null;

    let estado: EstadoMantencion;
    if (pendiente) estado = "programada";
    else if (!frecuenciaMeses) estado = "sin_frecuencia";
    else if (!proxima) estado = "sin_registro";
    else if (proxima < hoy) estado = "vencida";
    else if (diasEntre(hoy, proxima) <= DIAS_PRONTO) estado = "pronto";
    else estado = "al_dia";

    return { elementoId: elemento.id, tipo, frecuenciaMeses, ultima, proxima, pendiente, estado };
  });
}

/** Todas las mantenciones de los jardines (o banderas) en uso. */
export function mantencionesSeccion(
  config: Pick<ConfigSeccion, "tipos">,
  elementos: Elemento[],
  frecuencias: Frecuencias,
  intervenciones: Intervencion[],
  hoy: string,
): Mantencion[] {
  return elementos.filter((e) => e.activo).flatMap((e) => mantencionesDe(config, e, frecuencias, intervenciones, hoy));
}

/** Fecha que se propone al apretar "Programar": la próxima calculada, o hoy si ya venció o nunca se hizo. */
export function fechaSugerida(m: Pick<Mantencion, "proxima">, hoy: string): string {
  return m.proxima && m.proxima > hoy ? m.proxima : hoy;
}

/** Estado del jardín (o bandera) para pintarlo: lo más urgente de sus trabajos y mantenciones. */
export type EstadoElemento = "atrasado" | "vencida" | "pronto" | "al_dia" | "sin_registro" | "retirado";

export const ESTADO_ELEMENTO_LABEL: Record<EstadoElemento, string> = {
  atrasado: "Trabajo atrasado",
  vencida: "Mantención vencida",
  pronto: "Mantención pronto",
  al_dia: "Al día",
  sin_registro: "Sin registros",
  retirado: "Retirada",
};

export function estadoElemento(
  config: Pick<ConfigSeccion, "tipos">,
  elemento: Elemento,
  frecuencias: Frecuencias,
  intervenciones: Intervencion[],
  hoy: string,
): EstadoElemento {
  if (!elemento.activo) return "retirado";
  const suyas = intervenciones.filter((i) => i.elementoIds.includes(elemento.id));
  if (suyas.some((i) => situacion(i, hoy) === "atrasada")) return "atrasado";
  const m = mantencionesDe(config, elemento, frecuencias, intervenciones, hoy);
  if (m.some((x) => x.estado === "vencida")) return "vencida";
  if (m.some((x) => x.estado === "pronto")) return "pronto";
  if (suyas.some((i) => i.estado === "terminada") || m.some((x) => x.estado === "programada")) return "al_dia";
  return "sin_registro";
}

// ---------------------------------------------------------------------------------------------
// Indicadores de la sección
// ---------------------------------------------------------------------------------------------

export type Indicadores = {
  elementos: number;
  enUso: number;
  totalGastado: number;
  gastadoAnio: number;
  estimadoPendiente: number;
  trabajosAtrasados: number;
  /** Mantenciones (jardín/bandera × tipo) vencidas y sin nada programado. */
  mantencionesVencidas: number;
  /** Trabajos programados o en curso en los próximos 30 días + mantenciones que vencen en 30 días. */
  proximas30: number;
  /** Jardines: gasto total de los jardines con m² ÷ sus m². null si no hay m² anotados. */
  gastoPorM2: number | null;
  /** Banderas: cuántos cambios de bandera terminados este año (una bandera = un cambio). */
  cambiosAnio: number | null;
  /** Banderas: la bandera en uso con el cambio más antiguo (o sin cambio registrado). */
  cambioMasAntiguo: { elementoId: string; dias: number | null } | null;
};

export function indicadores(
  config: ConfigSeccion,
  elementos: Elemento[],
  frecuencias: Frecuencias,
  intervenciones: Intervencion[],
  documentos: Documento[],
  hoy: string,
): Indicadores {
  const resumen = resumenCostos(config, intervenciones, documentos, hoy);
  const mantenciones = mantencionesSeccion(config, elementos, frecuencias, intervenciones, hoy);
  const limite = sumarDias(hoy, DIAS_PRONTO);
  const programadas30 = intervenciones.filter((i) => {
    const s = situacion(i, hoy);
    return (s === "programada" || s === "en_curso") && i.fechaInicio <= limite;
  }).length;

  let gastoPorM2: number | null = null;
  if (config.campos.some((c) => c.tipo === "m2")) {
    const columna = config.campos.find((c) => c.tipo === "m2")!.columna;
    const conM2 = elementos.filter((e) => typeof e.datos[columna] === "number" && (e.datos[columna] as number) > 0);
    const m2 = conM2.reduce((s, e) => s + (e.datos[columna] as number), 0);
    const gasto = conM2.reduce((s, e) => s + (resumen.porElemento.get(e.id) ?? 0), 0);
    gastoPorM2 = m2 > 0 ? Math.round(gasto / m2) : null;
  }

  let cambiosAnio: number | null = null;
  let cambioMasAntiguo: Indicadores["cambioMasAntiguo"] = null;
  if (config.tipoCambio) {
    const tipo = config.tipoCambio;
    const anio = hoy.slice(0, 4);
    cambiosAnio = intervenciones
      .filter((i) => i.estado === "terminada" && i.tipos.includes(tipo) && finIntervencion(i).slice(0, 4) === anio)
      .reduce((s, i) => s + i.elementoIds.length, 0);
    for (const e of elementos.filter((x) => x.activo)) {
      const ultima =
        intervenciones
          .filter((i) => i.estado === "terminada" && i.tipos.includes(tipo) && i.elementoIds.includes(e.id))
          .map(finIntervencion)
          .sort()
          .at(-1) ?? null;
      const dias = ultima ? diasEntre(ultima, hoy) : null;
      const actual = cambioMasAntiguo;
      if (!actual || (actual.dias != null && (dias == null || dias > actual.dias))) {
        cambioMasAntiguo = { elementoId: e.id, dias };
      }
    }
  }

  return {
    elementos: elementos.length,
    enUso: elementos.filter((e) => e.activo).length,
    totalGastado: resumen.total,
    gastadoAnio: resumen.totalAnio,
    estimadoPendiente: resumen.estimadoPendiente,
    trabajosAtrasados: intervenciones.filter((i) => situacion(i, hoy) === "atrasada").length,
    mantencionesVencidas: mantenciones.filter((m) => m.estado === "vencida").length,
    proximas30: programadas30 + mantenciones.filter((m) => m.estado === "pronto").length,
    gastoPorM2,
    cambiosAnio,
    cambioMasAntiguo,
  };
}

// ---------------------------------------------------------------------------------------------
// Calendario (Mes, Lista y Año), igual que el Pórtico
// ---------------------------------------------------------------------------------------------

export type Evento = {
  id: string;
  intervencionId: string;
  tipo: string;
  /** Códigos de los jardines o banderas (J-01, J-02). */
  donde: string;
  desde: string;
  hasta: string;
  situacion: Situacion;
};

export function eventosSeccion(intervenciones: Intervencion[], elementos: Elemento[], hoy: string): Evento[] {
  const eventos: Evento[] = [];
  for (const i of intervenciones) {
    const s = situacion(i, hoy);
    const hasta = i.fechaTermino ?? (s === "en_curso" && i.fechaInicio < hoy ? hoy : i.fechaInicio);
    const donde = textoCodigos(elementos, i.elementoIds);
    for (const tipo of i.tipos) {
      eventos.push({
        id: `${i.id}-${tipo}`,
        intervencionId: i.id,
        tipo,
        donde,
        desde: i.fechaInicio,
        hasta: hasta < i.fechaInicio ? i.fechaInicio : hasta,
        situacion: s,
      });
    }
  }
  return eventos.sort((a, b) => a.desde.localeCompare(b.desde) || b.hasta.localeCompare(a.hasta) || a.id.localeCompare(b.id));
}

export const DIAS_LISTA = 30;

export function eventosDelDia(eventos: Evento[], dia: string): Evento[] {
  return eventos.filter((e) => e.desde <= dia && dia <= e.hasta);
}

export function proximosDias(eventos: Evento[], hoy: string, dias = DIAS_LISTA): Evento[] {
  const limite = sumarDias(hoy, dias);
  const atrasadas = eventos.filter((e) => e.situacion === "atrasada");
  const proximas = eventos.filter(
    (e) => (e.situacion === "programada" || e.situacion === "en_curso") && e.hasta >= hoy && e.desde <= limite,
  );
  return [...atrasadas, ...proximas];
}

export function eventosDelMes(eventos: Evento[], anio: number, mes: number): Evento[] {
  const m = String(mes).padStart(2, "0");
  const desde = `${anio}-${m}-01`;
  const hasta = `${anio}-${m}-${String(new Date(Date.UTC(anio, mes, 0)).getUTCDate()).padStart(2, "0")}`;
  return eventos.filter((e) => e.desde <= hasta && e.hasta >= desde);
}

export type MarcaDia = { tipo: string; situacion: "atrasada" | "vigente" | "terminada" };

const ORDEN_MARCA: Record<MarcaDia["situacion"], number> = { atrasada: 0, vigente: 1, terminada: 2 };

export function marcasDelDia(tipos: readonly string[], eventos: Evento[], dia: string): MarcaDia[] {
  const vistas = new Map<string, MarcaDia>();
  for (const e of eventosDelDia(eventos, dia)) {
    const s: MarcaDia["situacion"] = e.situacion === "atrasada" ? "atrasada" : e.situacion === "terminada" ? "terminada" : "vigente";
    vistas.set(`${e.tipo}-${s}`, { tipo: e.tipo, situacion: s });
  }
  return [...vistas.values()].sort(
    (a, b) => ORDEN_MARCA[a.situacion] - ORDEN_MARCA[b.situacion] || tipos.indexOf(a.tipo) - tipos.indexOf(b.tipo),
  );
}

const PRIORIDAD: Record<Situacion, number> = { atrasada: 0, en_curso: 1, programada: 2, terminada: 3 };

export type SegmentoSemana = {
  evento: Evento;
  colInicio: number;
  colFin: number;
  carril: number;
  continuaAntes: boolean;
  continuaDespues: boolean;
};

export function segmentosSemana(
  semana: (string | null)[],
  eventos: Evento[],
  maxCarriles: number,
): { segmentos: SegmentoSemana[]; ocultosPorDia: number[] } {
  const segmentos: SegmentoSemana[] = [];
  const ocultosPorDia = Array(7).fill(0) as number[];
  const ocupado: boolean[][] = [];
  const ordenados = [...eventos].sort(
    (a, b) => PRIORIDAD[a.situacion] - PRIORIDAD[b.situacion] || a.desde.localeCompare(b.desde) || b.hasta.localeCompare(a.hasta),
  );
  for (const evento of ordenados) {
    let colInicio = -1;
    let colFin = -1;
    semana.forEach((dia, col) => {
      if (!dia || dia < evento.desde || dia > evento.hasta) return;
      if (colInicio < 0) colInicio = col;
      colFin = col;
    });
    if (colInicio < 0) continue;
    const libre = (fila: boolean[]) => fila.slice(colInicio, colFin + 1).every((x) => !x);
    let carril = ocupado.findIndex(libre);
    if (carril < 0) carril = ocupado.length;
    if (carril >= maxCarriles) {
      for (let col = colInicio; col <= colFin; col += 1) ocultosPorDia[col] += 1;
      continue;
    }
    ocupado[carril] ??= Array(7).fill(false);
    for (let col = colInicio; col <= colFin; col += 1) ocupado[carril][col] = true;
    segmentos.push({
      evento,
      colInicio,
      colFin,
      carril,
      continuaAntes: evento.desde < (semana[colInicio] as string),
      continuaDespues: evento.hasta > (semana[colFin] as string),
    });
  }
  return { segmentos, ocultosPorDia };
}

// ---------------------------------------------------------------------------------------------
// Textos, códigos y fotos
// ---------------------------------------------------------------------------------------------

export function textoTipos(config: Pick<ConfigSeccion, "tipoLabel">, tipos: string[]): string {
  return tipos.map((t) => config.tipoLabel[t] ?? t).join(" + ") || "Trabajo";
}

/** "J-01, J-02" en el orden de la lista de jardines. */
export function textoCodigos(elementos: Elemento[], ids: string[]): string {
  const codigos = elementos.filter((e) => ids.includes(e.id)).map((e) => e.codigo);
  return codigos.join(", ") || "—";
}

export function textoFechas(i: Pick<Intervencion, "fechaInicio" | "fechaTermino">): string {
  const fin = finIntervencion(i);
  return fin === i.fechaInicio ? formatoFecha(i.fechaInicio) : `${formatoFecha(i.fechaInicio)} al ${formatoFecha(fin)}`;
}

/** Lo más nuevo primero. Filtra por jardín (o bandera) si se indica. */
export function historial(intervenciones: Intervencion[], elementoId: string | null = null): Intervencion[] {
  return intervenciones
    .filter((i) => !elementoId || i.elementoIds.includes(elementoId))
    .sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio) || b.id.localeCompare(a.id));
}

/** Próximo código libre: J-01, J-02… (sigue después del número más alto). */
export function siguienteCodigo(prefijo: string, existentes: string[]): string {
  const re = new RegExp(`^${prefijo}-(\\d+)$`, "i");
  const max = existentes.reduce((m, c) => {
    const x = re.exec(c.trim());
    return x ? Math.max(m, Number(x[1])) : m;
  }, 0);
  return `${prefijo}-${String(max + 1).padStart(2, "0")}`;
}

/** Foto actual: la última foto "Después" del trabajo terminado más reciente que la tenga. */
export function fotoActual(elementoId: string | null, intervenciones: Intervencion[], fotos: Foto[]): Foto | null {
  const terminadas = historial(intervenciones, elementoId).filter((i) => i.estado === "terminada");
  for (const i of terminadas) {
    const f = fotos.filter((x) => x.intervencionId === i.id && x.momento === "despues").at(-1);
    if (f) return f;
  }
  return null;
}

/** Ordena los jardines o banderas como se muestran: por orden y luego por código. */
export function ordenarElementos(elementos: Elemento[]): Elemento[] {
  return [...elementos].sort(
    (a, b) => a.orden - b.orden || a.codigo.localeCompare(b.codigo, "es", { numeric: true }) || a.id.localeCompare(b.id),
  );
}

// ---------------------------------------------------------------------------------------------
// Datos de los formularios
// ---------------------------------------------------------------------------------------------

export type DatosIntervencion = Omit<Intervencion, "id">;
export type DatosDocumento = Pick<Documento, "tipo" | "numero" | "fecha" | "monto" | "nota">;
export type DatosElemento = Pick<Elemento, "codigo" | "nombre" | "ubicacion" | "notas" | "datos">;

/** Código limpio: sin espacios de más y en mayúsculas ("j-3 " → "J-3"). */
export function limpiarCodigo(codigo: string): string {
  return codigo.trim().replace(/\s+/g, "").toUpperCase();
}

// ---------------------------------------------------------------------------------------------
// Costos de un jardín o bandera (su parte de cada trabajo)
// ---------------------------------------------------------------------------------------------

export type CostosElemento = {
  total: number;
  totalAnio: number;
  estimadoPendiente: number;
  porTipo: { tipo: string; monto: number }[];
};

/** La parte que le toca a un jardín (o bandera) de cada trabajo que lo cubre, en partes iguales. */
export function parteDe(monto: number, elementoIds: string[], elementoId: string): number {
  const mapa = new Map<string, number>();
  repartir(monto, elementoIds, mapa);
  return mapa.get(elementoId) ?? 0;
}

export function costosDeElemento(
  config: Pick<ConfigSeccion, "tipos">,
  elementoId: string,
  intervenciones: Intervencion[],
  documentos: Documento[],
  hoy: string,
): CostosElemento {
  const anio = hoy.slice(0, 4);
  const porTipo = new Map<string, number>();
  let total = 0;
  let totalAnio = 0;
  let estimadoPendiente = 0;
  for (const i of intervenciones.filter((x) => x.elementoIds.includes(elementoId))) {
    const costo = costoIntervencion(i, documentos);
    if (i.estado !== "terminada") {
      estimadoPendiente += parteDe(costo.estimado, i.elementoIds, elementoId);
      continue;
    }
    const parte = parteDe(costo.real, i.elementoIds, elementoId);
    if (parte === 0) continue;
    total += parte;
    if (finIntervencion(i).slice(0, 4) === anio) totalAnio += parte;
    repartir(parte, i.tipos, porTipo);
  }
  return {
    total,
    totalAnio,
    estimadoPendiente,
    porTipo: config.tipos.filter((t) => porTipo.has(t)).map((tipo) => ({ tipo, monto: porTipo.get(tipo) ?? 0 })),
  };
}
