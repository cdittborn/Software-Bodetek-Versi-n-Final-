/**
 * Pórtico de entrada (Trabajos › Imagen › Pórtico de entrada): reglas puras, sin base ni pantalla.
 *
 * Sección propia (no es una "fachada especial"): sus trabajos, costos y calendario no se mezclan
 * con Fachadas. Reutiliza solo ayudas genéricas de Fachadas (fechas y formato de montos), sin cambiarlas.
 *
 * Reglas (mismas ideas que Fachadas):
 *  - Solo los trabajos TERMINADOS suman al costo real. Los programados y en curso muestran "costo estimado".
 *  - Costo real de un trabajo = facturas + boletas + mano de obra anotada (Maestros Bodetek).
 *    Las cotizaciones solo sirven para el costo estimado.
 *  - Un trabajo que no está terminado y ya pasó su fecha de término (o de inicio, si no tiene término) está "atrasado".
 *  - La próxima mantención de cada tipo = último trabajo terminado de ese tipo + su frecuencia en meses.
 *    El calendario muestra solo lo que una persona programó y lo ya hecho (no inventa fechas).
 */

import { formatoFecha, formatoPesos, sumarDias } from "@/lib/fachadas/vista/logica";

export { formatoFecha, formatoPesos, sumarDias };

// ---------------------------------------------------------------------------------------------
// Catálogos
// ---------------------------------------------------------------------------------------------

export const TIPOS_PORTICO = ["limpieza", "pintura", "iluminacion", "porton", "reparacion"] as const;
export type TipoPortico = (typeof TIPOS_PORTICO)[number];

export const TIPO_PORTICO_LABEL: Record<TipoPortico, string> = {
  limpieza: "Limpieza",
  pintura: "Pintura",
  iluminacion: "Revisión de iluminación",
  porton: "Mantención del portón",
  reparacion: "Reparación",
};

/** Frecuencias propuestas (meses). `null` = sin frecuencia: solo cuando se necesita. Se editan en la ficha. */
export const FRECUENCIA_INICIAL: Record<TipoPortico, number | null> = {
  limpieza: 6,
  pintura: 24,
  iluminacion: 12,
  porton: 6,
  reparacion: null,
};

export const PARTES_PORTICO = ["estructura", "letrero", "iluminacion", "porton", "terminaciones", "otro"] as const;
export type PartePortico = (typeof PARTES_PORTICO)[number];

export const PARTE_PORTICO_LABEL: Record<PartePortico, string> = {
  estructura: "Estructura",
  letrero: "Letrero / logo",
  iluminacion: "Iluminación",
  porton: "Portón / barrera",
  terminaciones: "Pintura y terminaciones",
  otro: "Otro",
};

export type EstadoIntervencionPortico = "programada" | "en_ejecucion" | "terminada";

export const ESTADO_PORTICO_LABEL: Record<EstadoIntervencionPortico, string> = {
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

// ---------------------------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------------------------

export type Portico = {
  nombre: string;
  ubicacion: string;
  medidas: string;
  materiales: string;
  /** AAAA-MM-DD o null si no se sabe. */
  fechaInstalacion: string | null;
  notas: string;
  frecuencias: Record<TipoPortico, number | null>;
};

export type IntervencionPortico = {
  id: string;
  tipos: TipoPortico[];
  partes: PartePortico[];
  fechaInicio: string;
  fechaTermino: string | null;
  estado: EstadoIntervencionPortico;
  ejecutor: Ejecutor;
  /** Nombre del proveedor (de la lista de proveedores) cuando lo hizo un proveedor externo. */
  proveedor: string | null;
  /** Quiénes trabajaron, cuando lo hicieron los Maestros Bodetek (texto libre). */
  maestros: string | null;
  /** Mano de obra de los Maestros Bodetek, anotada a mano (pesos, neto). */
  manoObra: number | null;
  /** Costo estimado cuando aún no hay cotización (pesos, neto). */
  costoEstimado: number | null;
  descripcion: string;
};

export type DocumentoPortico = {
  id: string;
  intervencionId: string;
  tipo: TipoDocumento;
  numero: string;
  fecha: string;
  /** Monto neto (sin IVA), como en Fachadas. */
  monto: number;
  nota: string;
  archivoNombre: string | null;
  archivoUrl: string | null;
};

export type MomentoFoto = "antes" | "despues";

export const MOMENTO_LABEL: Record<MomentoFoto, string> = { antes: "Antes", despues: "Después" };

export type FotoPortico = {
  id: string;
  intervencionId: string;
  momento: MomentoFoto;
  /** Miniatura (o la foto, si no hay miniatura). */
  src: string;
  /** Foto completa para verla en grande. */
  srcGrande?: string | null;
  nombre: string;
};

// ---------------------------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------------------------

/** Suma meses a una fecha AAAA-MM-DD; si el día no existe en el mes de destino, usa el último día. */
export function sumarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  const indice = a * 12 + (m - 1) + meses;
  const anio = Math.floor(indice / 12);
  const mes = (indice % 12) + 1;
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${anio}-${String(mes).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
}

/** Días entre dos fechas AAAA-MM-DD (b − a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Fecha en que termina (o debería terminar) el trabajo. */
export function finIntervencion(i: Pick<IntervencionPortico, "fechaInicio" | "fechaTermino">): string {
  return i.fechaTermino && i.fechaTermino >= i.fechaInicio ? i.fechaTermino : i.fechaInicio;
}

// ---------------------------------------------------------------------------------------------
// Situación de un trabajo
// ---------------------------------------------------------------------------------------------

export type SituacionPortico = "programada" | "en_curso" | "atrasada" | "terminada";

export const SITUACION_LABEL: Record<SituacionPortico, string> = {
  programada: "Programada",
  en_curso: "En curso",
  atrasada: "Atrasada",
  terminada: "Terminada",
};

export function situacionIntervencion(
  i: Pick<IntervencionPortico, "estado" | "fechaInicio" | "fechaTermino">,
  hoy: string,
): SituacionPortico {
  if (i.estado === "terminada") return "terminada";
  if (finIntervencion(i) < hoy) return "atrasada";
  if (i.estado === "en_ejecucion" || i.fechaInicio <= hoy) return "en_curso";
  return "programada";
}

// ---------------------------------------------------------------------------------------------
// Costos
// ---------------------------------------------------------------------------------------------

export type CostoIntervencion = {
  /** Facturas + boletas + mano de obra anotada. Solo cuenta en los totales si el trabajo está terminado. */
  real: number;
  /** Cotizaciones (o el costo estimado anotado si no hay cotización). */
  estimado: number;
  /** Terminado sin factura ni boleta ni mano de obra: falta respaldo. */
  faltaRespaldo: boolean;
};

export function costoIntervencion(i: IntervencionPortico, documentos: DocumentoPortico[]): CostoIntervencion {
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

export type ResumenCostos = {
  total: number;
  /** Trabajos terminados que suman al total. */
  terminados: number;
  /** Costo estimado de lo programado o en curso (no suma al total). */
  estimadoPendiente: number;
  porAnio: { anio: number; monto: number }[];
  porTipo: { tipo: TipoPortico; monto: number }[];
  porParte: { parte: PartePortico; monto: number }[];
  porEjecutor: { ejecutor: Ejecutor; monto: number }[];
  terminadosSinRespaldo: number;
};

/**
 * Totales del pórtico. Un trabajo con varios tipos o varias partes reparte su costo en partes iguales
 * entre ellos, para que cada desglose sume exactamente el total.
 */
export function resumenCostos(intervenciones: IntervencionPortico[], documentos: DocumentoPortico[]): ResumenCostos {
  const porAnio = new Map<number, number>();
  const porTipo = new Map<TipoPortico, number>();
  const porParte = new Map<PartePortico, number>();
  const porEjecutor = new Map<Ejecutor, number>();
  let total = 0;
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
    porAnio.set(anio, (porAnio.get(anio) ?? 0) + costo.real);
    porEjecutor.set(i.ejecutor, (porEjecutor.get(i.ejecutor) ?? 0) + costo.real);
    repartir(costo.real, i.tipos, porTipo);
    repartir(costo.real, i.partes.length ? i.partes : (["otro"] as PartePortico[]), porParte);
  }

  return {
    total,
    terminados,
    estimadoPendiente,
    porAnio: [...porAnio].map(([anio, monto]) => ({ anio, monto })).sort((a, b) => b.anio - a.anio),
    porTipo: TIPOS_PORTICO.filter((t) => porTipo.has(t)).map((tipo) => ({ tipo, monto: porTipo.get(tipo) ?? 0 })),
    porParte: PARTES_PORTICO.filter((p) => porParte.has(p)).map((parte) => ({ parte, monto: porParte.get(parte) ?? 0 })),
    porEjecutor: (["maestros", "proveedor"] as const)
      .filter((e) => porEjecutor.has(e))
      .map((ejecutor) => ({ ejecutor, monto: porEjecutor.get(ejecutor) ?? 0 })),
    terminadosSinRespaldo,
  };
}

/** Reparte en partes iguales en pesos enteros; el resto de la división va a los primeros para que sume exacto. */
function repartir<K>(monto: number, claves: readonly K[], destino: Map<K, number>) {
  if (claves.length === 0) return;
  const base = Math.floor(monto / claves.length);
  let resto = monto - base * claves.length;
  for (const k of claves) {
    const extra = resto > 0 ? 1 : 0;
    resto -= extra;
    destino.set(k, (destino.get(k) ?? 0) + base + extra);
  }
}

// ---------------------------------------------------------------------------------------------
// Próximas mantenciones
// ---------------------------------------------------------------------------------------------

export const DIAS_PRONTO = 30;

export type EstadoMantencion =
  | "sin_frecuencia" // solo cuando se necesita
  | "sin_registro" // nunca se ha hecho: falta programar la primera
  | "vencida" // la próxima fecha ya pasó y no hay nada programado
  | "pronto" // vence dentro de 30 días y no hay nada programado
  | "al_dia"
  | "programada"; // ya hay un trabajo pendiente de ese tipo

export type ProximaMantencion = {
  tipo: TipoPortico;
  frecuenciaMeses: number | null;
  /** Fecha del último trabajo terminado de este tipo. */
  ultima: string | null;
  /** Última + frecuencia. null si no hay frecuencia o nunca se ha hecho. */
  proxima: string | null;
  /** El trabajo pendiente (programado, en curso o atrasado) de este tipo más cercano, si existe. */
  pendiente: IntervencionPortico | null;
  estado: EstadoMantencion;
};

export function proximasMantenciones(
  portico: Pick<Portico, "frecuencias">,
  intervenciones: IntervencionPortico[],
  hoy: string,
): ProximaMantencion[] {
  return TIPOS_PORTICO.map((tipo) => {
    const frecuenciaMeses = portico.frecuencias[tipo];
    const delTipo = intervenciones.filter((i) => i.tipos.includes(tipo));
    const ultima =
      delTipo
        .filter((i) => i.estado === "terminada")
        .map(finIntervencion)
        .sort()
        .at(-1) ?? null;
    const pendiente =
      delTipo.filter((i) => i.estado !== "terminada").sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))[0] ??
      null;
    const proxima = frecuenciaMeses && ultima ? sumarMeses(ultima, frecuenciaMeses) : null;

    let estado: EstadoMantencion;
    if (pendiente) estado = "programada";
    else if (!frecuenciaMeses) estado = "sin_frecuencia";
    else if (!proxima) estado = "sin_registro";
    else if (proxima < hoy) estado = "vencida";
    else if (diasEntre(hoy, proxima) <= DIAS_PRONTO) estado = "pronto";
    else estado = "al_dia";

    return { tipo, frecuenciaMeses, ultima, proxima, pendiente, estado };
  });
}

/** Fecha que se propone al apretar "Programar": la próxima calculada, o hoy si ya venció o nunca se hizo. */
export function fechaSugerida(m: ProximaMantencion, hoy: string): string {
  return m.proxima && m.proxima > hoy ? m.proxima : hoy;
}

// ---------------------------------------------------------------------------------------------
// Calendario (Mes, Lista y Año), como en Fachadas
// ---------------------------------------------------------------------------------------------

export type EventoPortico = {
  id: string;
  intervencionId: string;
  tipo: TipoPortico;
  desde: string;
  hasta: string;
  situacion: SituacionPortico;
};

/** Una barra por tipo de trabajo. Un trabajo en curso sin término se muestra hasta hoy. */
export function eventosPortico(intervenciones: IntervencionPortico[], hoy: string): EventoPortico[] {
  const eventos: EventoPortico[] = [];
  for (const i of intervenciones) {
    const situacion = situacionIntervencion(i, hoy);
    const hasta = i.fechaTermino ?? (situacion === "en_curso" && i.fechaInicio < hoy ? hoy : i.fechaInicio);
    for (const tipo of i.tipos) {
      eventos.push({
        id: `${i.id}-${tipo}`,
        intervencionId: i.id,
        tipo,
        desde: i.fechaInicio,
        hasta: hasta < i.fechaInicio ? i.fechaInicio : hasta,
        situacion,
      });
    }
  }
  return eventos.sort((a, b) => a.desde.localeCompare(b.desde) || b.hasta.localeCompare(a.hasta) || a.id.localeCompare(b.id));
}

export const COLOR_TIPO_PORTICO: Record<TipoPortico, { fondo: string; borde: string; texto: string }> = {
  limpieza: { fondo: "#CCFBF1", borde: "#0D9488", texto: "#134E4A" },
  pintura: { fondo: "#EDE9FE", borde: "#7C3AED", texto: "#4C1D95" },
  iluminacion: { fondo: "#FEF9C3", borde: "#CA8A04", texto: "#713F12" },
  porton: { fondo: "#DBEAFE", borde: "#2563EB", texto: "#1E3A8A" },
  reparacion: { fondo: "#FFEDD5", borde: "#EA580C", texto: "#7C2D12" },
};

export const DIAS_LISTA = 30;

export function eventosDelDia(eventos: EventoPortico[], dia: string): EventoPortico[] {
  return eventos.filter((e) => e.desde <= dia && dia <= e.hasta);
}

/** Atrasados primero; luego lo en curso y lo que empieza en los próximos 30 días. */
export function proximosDias(eventos: EventoPortico[], hoy: string, dias = DIAS_LISTA): EventoPortico[] {
  const limite = sumarDias(hoy, dias);
  const atrasadas = eventos.filter((e) => e.situacion === "atrasada");
  const proximas = eventos.filter(
    (e) => (e.situacion === "programada" || e.situacion === "en_curso") && e.hasta >= hoy && e.desde <= limite,
  );
  return [...atrasadas, ...proximas];
}

export function eventosDelMes(eventos: EventoPortico[], anio: number, mes: number): EventoPortico[] {
  const m = String(mes).padStart(2, "0");
  const desde = `${anio}-${m}-01`;
  const hasta = `${anio}-${m}-${String(new Date(Date.UTC(anio, mes, 0)).getUTCDate()).padStart(2, "0")}`;
  return eventos.filter((e) => e.desde <= hasta && e.hasta >= desde);
}

export type MarcaDiaPortico = { tipo: TipoPortico; situacion: "atrasada" | "vigente" | "terminada" };

const ORDEN_MARCA: Record<MarcaDiaPortico["situacion"], number> = { atrasada: 0, vigente: 1, terminada: 2 };

export function marcasDelDia(eventos: EventoPortico[], dia: string): MarcaDiaPortico[] {
  const vistas = new Map<string, MarcaDiaPortico>();
  for (const e of eventosDelDia(eventos, dia)) {
    const situacion: MarcaDiaPortico["situacion"] =
      e.situacion === "atrasada" ? "atrasada" : e.situacion === "terminada" ? "terminada" : "vigente";
    vistas.set(`${e.tipo}-${situacion}`, { tipo: e.tipo, situacion });
  }
  return [...vistas.values()].sort(
    (a, b) => ORDEN_MARCA[a.situacion] - ORDEN_MARCA[b.situacion] || TIPOS_PORTICO.indexOf(a.tipo) - TIPOS_PORTICO.indexOf(b.tipo),
  );
}

const PRIORIDAD: Record<SituacionPortico, number> = { atrasada: 0, en_curso: 1, programada: 2, terminada: 3 };

export type SegmentoSemanaPortico = {
  evento: EventoPortico;
  colInicio: number;
  colFin: number;
  carril: number;
  continuaAntes: boolean;
  continuaDespues: boolean;
};

/** Reparte las barras de una semana en carriles (igual que el calendario de Fachadas). */
export function segmentosSemana(
  semana: (string | null)[],
  eventos: EventoPortico[],
  maxCarriles: number,
): { segmentos: SegmentoSemanaPortico[]; ocultosPorDia: number[] } {
  const segmentos: SegmentoSemanaPortico[] = [];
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
// Textos y fotos
// ---------------------------------------------------------------------------------------------

export function textoTipos(tipos: TipoPortico[]): string {
  return tipos.map((t) => TIPO_PORTICO_LABEL[t]).join(" + ") || "Trabajo";
}

export function textoPartes(partes: PartePortico[]): string {
  return partes.map((p) => PARTE_PORTICO_LABEL[p]).join(", ") || "Sin parte indicada";
}

export function textoFechas(i: Pick<IntervencionPortico, "fechaInicio" | "fechaTermino">): string {
  const fin = finIntervencion(i);
  return fin === i.fechaInicio ? formatoFecha(i.fechaInicio) : `${formatoFecha(i.fechaInicio)} al ${formatoFecha(fin)}`;
}

/** Historial: lo más nuevo primero. Filtra por parte si se indica. */
export function historial(intervenciones: IntervencionPortico[], parte: PartePortico | null = null): IntervencionPortico[] {
  return intervenciones
    .filter((i) => !parte || i.partes.includes(parte))
    .sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio) || b.id.localeCompare(a.id));
}

/** Mueve una foto un lugar a la izquierda (-1) o derecha (+1) dentro de su grupo (Antes o Después). */
export function moverFoto(fotos: FotoPortico[], id: string, delta: -1 | 1): FotoPortico[] {
  const foto = fotos.find((f) => f.id === id);
  if (!foto) return fotos;
  const grupo = fotos.filter((f) => f.intervencionId === foto.intervencionId && f.momento === foto.momento);
  const pos = grupo.findIndex((f) => f.id === id);
  const destino = grupo[pos + delta];
  if (!destino) return fotos;
  const a = fotos.indexOf(foto);
  const b = fotos.indexOf(destino);
  const copia = [...fotos];
  copia[a] = destino;
  copia[b] = foto;
  return copia;
}

/** Pasa una foto de Antes a Después (o al revés); queda al final del otro grupo. */
export function cambiarMomento(fotos: FotoPortico[], id: string): FotoPortico[] {
  const foto = fotos.find((f) => f.id === id);
  if (!foto) return fotos;
  const otro: MomentoFoto = foto.momento === "antes" ? "despues" : "antes";
  return [...fotos.filter((f) => f.id !== id), { ...foto, momento: otro }];
}
