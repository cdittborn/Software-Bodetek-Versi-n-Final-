/**
 * "Próximas intervenciones" (demo): el calendario muestra solo lo que agendaron personas
 * y lo que ya se hizo. El sistema no inventa fechas (no hay vencimientos calculados).
 *
 *  - programada / en_curso: agendado, con fondo pastel del tipo.
 *  - atrasada: agendado, ya pasó su fecha y nadie lo marcó como hecho → borde rojo.
 *  - terminada: trabajo hecho, en gris claro y tachado.
 */

import {
  estadoIntervencionDemo,
  sumarDias,
  TIPOS_DEMO,
  type EvaluacionDemo,
  type IntervencionDemo,
  type TipoDemo,
} from "@/lib/fachadas/vista/logica";

export { sumarDias };

export type SituacionEvento = "programada" | "en_curso" | "atrasada" | "terminada";

export type EventoCalendario = {
  id: string;
  codigo: string;
  tipo: TipoDemo;
  desde: string;
  hasta: string;
  situacion: SituacionEvento;
};

/** Fondo pastel, borde y texto oscuro del mismo tono. */
export const COLOR_TIPO: Record<TipoDemo, { fondo: string; borde: string; texto: string }> = {
  limpieza: { fondo: "#CCFBF1", borde: "#0D9488", texto: "#134E4A" },
  reparacion: { fondo: "#FEF3C7", borde: "#D97706", texto: "#78350F" },
  pintura: { fondo: "#EDE9FE", borde: "#7C3AED", texto: "#4C1D95" },
  hojalateria: { fondo: "#F1F5F9", borde: "#64748B", texto: "#1E293B" },
};

export const COLOR_TERMINADA = { fondo: "#F3F4F6", borde: "#D1D5DB", texto: "#9CA3AF" };
export const COLOR_ATRASADA = "#DC2626";

export const DIAS_LISTA = 30;

export function eventosCalendario(intervenciones: IntervencionDemo[], hoy: string): EventoCalendario[] {
  const eventos: EventoCalendario[] = [];
  for (const i of intervenciones) {
    const estado = estadoIntervencionDemo(i, hoy);
    // Un trabajo en curso sin término se muestra hasta hoy.
    const hasta = i.fechaTermino ?? (estado === "en_ejecucion" ? hoy : i.fechaInicio);
    const situacion: SituacionEvento = estado === "en_ejecucion" ? "en_curso" : estado;
    for (const tipo of i.tipos) {
      eventos.push({
        id: `${i.id}-${tipo}`,
        codigo: i.codigo,
        tipo,
        desde: i.fechaInicio,
        hasta: hasta < i.fechaInicio ? i.fechaInicio : hasta,
        situacion,
      });
    }
  }
  return eventos.sort(
    (a, b) => a.desde.localeCompare(b.desde) || b.hasta.localeCompare(a.hasta) || a.codigo.localeCompare(b.codigo),
  );
}

export function eventosDelDia(eventos: EventoCalendario[], dia: string): EventoCalendario[] {
  return eventos.filter((e) => e.desde <= dia && dia <= e.hasta);
}

/** Atrasadas primero; luego lo en curso y lo que empieza en los próximos 30 días, por fecha. */
export function proximosDias(eventos: EventoCalendario[], hoy: string, dias = DIAS_LISTA): EventoCalendario[] {
  const limite = sumarDias(hoy, dias);
  const atrasadas = eventos.filter((e) => e.situacion === "atrasada");
  const proximas = eventos.filter(
    (e) => (e.situacion === "programada" || e.situacion === "en_curso") && e.hasta >= hoy && e.desde <= limite,
  );
  return [...atrasadas, ...proximas];
}

export function destacado(e: EventoCalendario): boolean {
  return e.situacion === "en_curso" || e.situacion === "atrasada";
}

/** Semanas (lunes a domingo) del mes; los días de otros meses quedan en null. */
export function semanasDelMes(anio: number, mes: number): (string | null)[][] {
  const primero = new Date(Date.UTC(anio, mes - 1, 1));
  const diasMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const huecoInicial = (primero.getUTCDay() + 6) % 7;
  const celdas: (string | null)[] = Array(huecoInicial).fill(null);
  for (let d = 1; d <= diasMes; d += 1) {
    celdas.push(`${anio}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  while (celdas.length % 7 !== 0) celdas.push(null);
  const semanas: (string | null)[][] = [];
  for (let i = 0; i < celdas.length; i += 7) semanas.push(celdas.slice(i, i + 7));
  return semanas;
}

export function moverMes(anio: number, mes: number, delta: number): { anio: number; mes: number } {
  const indice = anio * 12 + (mes - 1) + delta;
  return { anio: Math.floor(indice / 12), mes: (indice % 12) + 1 };
}

const PRIORIDAD: Record<SituacionEvento, number> = { atrasada: 0, en_curso: 1, programada: 2, terminada: 3 };

/** Un trozo de barra dentro de una semana (columnas 0 a 6) en un carril (fila). */
export type SegmentoSemana = {
  evento: EventoCalendario;
  colInicio: number;
  colFin: number;
  carril: number;
  continuaAntes: boolean;
  continuaDespues: boolean;
};

/**
 * Reparte las barras de una semana en carriles, como Google Calendar.
 * Lo que no cabe en `maxCarriles` se cuenta por día en `ocultosPorDia`.
 */
export function segmentosSemana(
  semana: (string | null)[],
  eventos: EventoCalendario[],
  maxCarriles: number,
): { segmentos: SegmentoSemana[]; ocultosPorDia: number[] } {
  const segmentos: SegmentoSemana[] = [];
  const ocultosPorDia = Array(7).fill(0) as number[];
  const ocupado: boolean[][] = [];
  // Si no cabe todo, primero lo que importa: atrasadas, en curso, programadas; al final las terminadas.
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

/** Intervenciones de prueba para "Cargar ejemplo", con fechas relativas a hoy. */
export function ejemploDemo(hoy: string): {
  intervenciones: Omit<IntervencionDemo, "id">[];
  evaluaciones: Record<string, EvaluacionDemo>;
} {
  const d = (n: number) => sumarDias(hoy, n);
  return {
    intervenciones: [
      {
        codigo: "F-23",
        origen: "registrada",
        hecha: false,
        tipos: ["limpieza"],
        fechaInicio: d(-12),
        fechaTermino: d(-10),
        ejecutor: "maestros_bodetek",
        costoManoObra: 180_000,
        costoMateriales: 45_000,
        nota: "Ejemplo: hidrolavado terminado.",
      },
      {
        codigo: "F-12",
        origen: "registrada",
        hecha: false,
        tipos: ["reparacion"],
        fechaInicio: d(-2),
        fechaTermino: d(2),
        ejecutor: "maestros_bodetek",
        costoManoObra: 250_000,
        costoMateriales: 90_000,
        nota: "Ejemplo: reparación de grietas en curso.",
      },
      {
        codigo: "F-05",
        origen: "programada",
        hecha: false,
        tipos: ["pintura"],
        fechaInicio: d(6),
        fechaTermino: d(10),
        ejecutor: "proveedor_externo",
        costoManoObra: 1_400_000,
        costoMateriales: 520_000,
        nota: "Ejemplo: pintura programada.",
      },
      {
        codigo: "F-40",
        origen: "programada",
        hecha: false,
        tipos: ["reparacion", "hojalateria"],
        fechaInicio: d(15),
        fechaTermino: d(17),
        ejecutor: "proveedor_externo",
        costoManoObra: 900_000,
        costoMateriales: 300_000,
        nota: "Ejemplo: reparación y hojalatería programadas.",
      },
    ],
    evaluaciones: {},
  };
}

// ---------------------------------------------------------------------------------------------
// Vista "Año": 12 mini calendarios con puntitos de color por día.
// ---------------------------------------------------------------------------------------------

/** Un puntito del día: el color del tipo; atrasada en rojo; terminada en gris. */
export type MarcaDia = { tipo: TipoDemo; situacion: "atrasada" | "vigente" | "terminada" };

const ORDEN_MARCA: Record<MarcaDia["situacion"], number> = { atrasada: 0, vigente: 1, terminada: 2 };

/** Puntitos de un día (sin repetir tipo + situación): primero lo atrasado, luego lo vigente y al final lo terminado. */
export function marcasDelDia(eventos: EventoCalendario[], dia: string): MarcaDia[] {
  const vistas = new Map<string, MarcaDia>();
  for (const e of eventosDelDia(eventos, dia)) {
    const situacion: MarcaDia["situacion"] =
      e.situacion === "atrasada" ? "atrasada" : e.situacion === "terminada" ? "terminada" : "vigente";
    vistas.set(`${e.tipo}-${situacion}`, { tipo: e.tipo, situacion });
  }
  return [...vistas.values()].sort(
    (a, b) => ORDEN_MARCA[a.situacion] - ORDEN_MARCA[b.situacion] || TIPOS_DEMO.indexOf(a.tipo) - TIPOS_DEMO.indexOf(b.tipo),
  );
}

/** Trabajos (barras) que tocan algún día del mes. */
export function eventosDelMes(eventos: EventoCalendario[], anio: number, mes: number): EventoCalendario[] {
  const m = String(mes).padStart(2, "0");
  const desde = `${anio}-${m}-01`;
  const hasta = `${anio}-${m}-${String(new Date(Date.UTC(anio, mes, 0)).getUTCDate()).padStart(2, "0")}`;
  return eventos.filter((e) => e.desde <= hasta && e.hasta >= desde);
}
