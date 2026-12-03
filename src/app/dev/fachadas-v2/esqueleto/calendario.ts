/**
 * "Próximas intervenciones": eventos del calendario de Fachadas (demo).
 *
 * Dos clases de evento:
 *  - "intervencion": la programó una persona (programada o en curso). Color lleno.
 *  - "vencimiento": lo calcula el sistema (próxima limpieza, reparación o pintura). Borde punteado.
 */

import type { FachadaDelPlano } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import {
  estadoIntervencionDemo,
  vencimientosDemo,
  type EvaluacionDemo,
  type IntervencionDemo,
  type TipoDemo,
} from "@/app/dev/fachadas-v2/esqueleto/logica";

export type ClaseEvento = "intervencion" | "vencimiento";

/** en_curso / programada para intervenciones; vencido / vence_pronto / al_dia para vencimientos. */
export type SituacionEvento = "en_curso" | "programada" | "vencido" | "vence_pronto" | "al_dia";

export type EventoCalendario = {
  id: string;
  codigo: string;
  tipo: TipoDemo;
  clase: ClaseEvento;
  desde: string;
  hasta: string;
  situacion: SituacionEvento;
};

export const COLOR_TIPO: Record<TipoDemo, { fuerte: string; suave: string }> = {
  limpieza: { fuerte: "#0F766E", suave: "#E6F6F4" },
  reparacion: { fuerte: "#B45309", suave: "#FEF3E2" },
  pintura: { fuerte: "#6D28D9", suave: "#F1EBFD" },
  hojalateria: { fuerte: "#4B5563", suave: "#F1F2F4" },
};

export const DIAS_LISTA = 30;

export function sumarDias(iso: string, dias: number): string {
  const fecha = new Date(`${iso}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

export function eventosCalendario(
  fachadas: FachadaDelPlano[],
  intervenciones: IntervencionDemo[],
  evaluaciones: Record<string, EvaluacionDemo>,
  hoy: string,
): EventoCalendario[] {
  const eventos: EventoCalendario[] = [];
  for (const i of intervenciones) {
    const estado = estadoIntervencionDemo(i, hoy);
    if (estado === "terminada") continue;
    // Sin término: en curso se muestra hasta hoy; programada, solo el día de inicio.
    const hasta = i.fechaTermino ?? (estado === "en_ejecucion" ? hoy : i.fechaInicio);
    for (const tipo of i.tipos) {
      eventos.push({
        id: `${i.id}-${tipo}`,
        codigo: i.codigo,
        tipo,
        clase: "intervencion",
        desde: i.fechaInicio,
        hasta: hasta < i.fechaInicio ? i.fechaInicio : hasta,
        situacion: estado === "en_ejecucion" ? "en_curso" : "programada",
      });
    }
  }
  for (const f of fachadas) {
    const propias = intervenciones.filter((i) => i.codigo === f.codigo);
    for (const v of vencimientosDemo(f, propias, evaluaciones[f.codigo] ?? null, hoy)) {
      // Sin fecha = nunca se hizo: la fachada ya aparece como "Requiere trabajo".
      if (!v.proximaFecha) continue;
      eventos.push({
        id: `venc-${f.codigo}-${v.tipo}`,
        codigo: f.codigo,
        tipo: v.tipo,
        clase: "vencimiento",
        desde: v.proximaFecha,
        hasta: v.proximaFecha,
        situacion: v.estado,
      });
    }
  }
  return eventos.sort((a, b) => a.desde.localeCompare(b.desde) || a.codigo.localeCompare(b.codigo));
}

export function eventosDelDia(eventos: EventoCalendario[], dia: string): EventoCalendario[] {
  return eventos.filter((e) => e.desde <= dia && dia <= e.hasta);
}

/**
 * Lo que está en curso o empieza dentro de los próximos 30 días, por fecha.
 * Los vencidos no entran (pueden ser muchos): la lista los resume con `contarVencidos`.
 */
export function proximosDias(
  eventos: EventoCalendario[],
  hoy: string,
  dias = DIAS_LISTA,
): EventoCalendario[] {
  const limite = sumarDias(hoy, dias);
  return eventos.filter((e) => e.situacion !== "vencido" && e.hasta >= hoy && e.desde <= limite);
}

export function contarVencidos(eventos: EventoCalendario[]): number {
  return eventos.filter((e) => e.situacion === "vencido").length;
}

export function destacado(e: EventoCalendario): boolean {
  return e.situacion === "en_curso" || e.situacion === "vence_pronto" || e.situacion === "vencido";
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
        tipos: ["limpieza"],
        fechaInicio: d(-40),
        fechaTermino: d(-38),
        ejecutor: "maestros_bodetek",
        costoManoObra: 180_000,
        costoMateriales: 45_000,
        nota: "Ejemplo: hidrolavado terminado.",
      },
      {
        codigo: "F-12",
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
        tipos: ["reparacion", "hojalateria"],
        fechaInicio: d(15),
        fechaTermino: d(17),
        ejecutor: "proveedor_externo",
        costoManoObra: 900_000,
        costoMateriales: 300_000,
        nota: "Ejemplo: reparación y hojalatería programadas.",
      },
    ],
    evaluaciones: {
      // Limpieza semestral que vence en ~12 días: aparece con borde punteado.
      "F-02": {
        fecha: d(-1),
        ultimaLimpieza: sumarDias(d(12), -182),
        ultimaReparacion: d(-60),
        ultimaPintura: d(-60),
      },
    },
  };
}
