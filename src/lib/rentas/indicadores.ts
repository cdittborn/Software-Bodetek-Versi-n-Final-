/**
 * Indicadores del historial mensual por local (las hojas mensuales del Excel), como las láminas 3 a 11 de
 * la presentación al Directorio: renta de cada mes, alza entre dos meses, ritmo anterior, de dónde viene
 * el alza y los cambios de arrendatario.
 */

import { mesesEntre, redondear } from "@/lib/rentas/logica";
import type { FilaHistorial } from "@/lib/rentas/tipos";

/** El patio de containers no cuenta para "100% de ocupación" (como en la presentación). */
export const UNIDAD_PATIO = "Patio 2 (containers)";
/** Mes con que se compara por defecto (inicio de la gestión actual). */
export const MES_INICIO_GESTION = "2024-09";
/** Desde cuándo se mide el "ritmo anterior" por defecto (como la lámina 4). */
export const MES_RITMO_ANTERIOR = "2020-03";
/** Hasta este % de alza con el mismo arrendatario es reajuste del contrato; más que eso, renegociación. */
export const TOPE_REAJUSTE = 0.075;
/** En una renegociación, esta parte se cuenta como el reajuste que igual correspondía por contrato. */
export const REAJUSTE_BASE = 0.05;

export type ResumenMes = {
  mes: string;
  rentaUf: number;
  /** Locales vacíos ese mes (sin contar el patio). */
  vacantes: number;
  /** Todos los locales arrendados (sin contar el patio). */
  completo: boolean;
  arrendados: number;
};

export function serieMensual(historial: FilaHistorial[]): ResumenMes[] {
  const porMes = new Map<string, FilaHistorial[]>();
  for (const f of historial) {
    const lista = porMes.get(f.mes) ?? [];
    lista.push(f);
    porMes.set(f.mes, lista);
  }
  return [...porMes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, filas]) => {
      const vacantes = filas.filter((f) => f.vacante && f.unidad !== UNIDAD_PATIO).length;
      return {
        mes,
        rentaUf: redondear(
          filas.reduce((t, f) => t + (f.vacante ? 0 : f.rentaUf), 0),
          4,
        ),
        vacantes,
        completo: vacantes === 0,
        arrendados: filas.filter((f) => !f.vacante).length,
      };
    });
}

/** El mes pedido o, si no hay hoja de ese mes, el anterior más cercano que sí tenga. */
export function mesDisponible(serie: ResumenMes[], mes: string): ResumenMes | null {
  let elegido: ResumenMes | null = null;
  for (const r of serie) {
    if (r.mes <= mes) elegido = r;
    else break;
  }
  return elegido;
}

export type Alza = {
  desde: ResumenMes;
  hasta: ResumenMes;
  difUf: number;
  pct: number;
  meses: number;
  /** Alza anual equivalente (compuesta). */
  pctAnual: number;
  /** Más ingreso al año con la misma ocupación. */
  difAnualUf: number;
};

export function alzaEntre(desde: ResumenMes, hasta: ResumenMes): Alza {
  const difUf = redondear(hasta.rentaUf - desde.rentaUf, 4);
  const pct = desde.rentaUf > 0 ? difUf / desde.rentaUf : 0;
  const meses = mesesEntre(desde.mes, hasta.mes);
  const pctAnual = meses > 0 && desde.rentaUf > 0 ? (hasta.rentaUf / desde.rentaUf) ** (12 / meses) - 1 : 0;
  return { desde, hasta, difUf, pct, meses, pctAnual, difAnualUf: redondear(difUf * 12, 2) };
}

/** Años que habría tomado subir `pct` al ritmo anual `ritmo`. */
export function aniosParaLograr(pct: number, ritmo: number): number | null {
  if (ritmo <= 0 || pct <= 0) return null;
  return Math.log(1 + pct) / Math.log(1 + ritmo);
}

/**
 * Cuánto tomó antes subir lo mismo: el último mes con todos los locales arrendados (antes de `inicio`)
 * cuya renta era `pct` o más menor que la de `inicio`. null si en el historial nunca pasó.
 */
export function tiempoAntesParaSubir(serie: ResumenMes[], inicio: ResumenMes, pct: number): Alza | null {
  for (let i = serie.length - 1; i >= 0; i--) {
    const r = serie[i]!;
    if (r.mes >= inicio.mes || !r.completo || r.rentaUf <= 0) continue;
    if (inicio.rentaUf / r.rentaUf - 1 >= pct) return alzaEntre(r, inicio);
  }
  return null;
}

// ---------- local por local ----------

export type TipoCambio = "reajuste" | "renegociacion" | "nuevo_arrendatario" | "vacancia";

export const TIPO_CAMBIO_LABEL: Record<TipoCambio, string> = {
  reajuste: "Reajuste del contrato",
  renegociacion: "Renegociación",
  nuevo_arrendatario: "Nuevo arrendatario",
  vacancia: "Local vacío",
};

type Paso = { mes: string; fila: FilaHistorial | null };

/** Para cada local, una fila por cada mes de la serie (null si ese mes no aparece: se toma como vacío). */
function pasosPorUnidad(historial: FilaHistorial[], meses: string[]): Map<string, Paso[]> {
  const indice = new Map<string, Map<string, FilaHistorial>>();
  for (const f of historial) {
    const m = indice.get(f.unidad) ?? new Map<string, FilaHistorial>();
    m.set(f.mes, f);
    indice.set(f.unidad, m);
  }
  const salida = new Map<string, Paso[]>();
  for (const [unidad, m] of indice) {
    salida.set(
      unidad,
      meses.map((mes) => ({ mes, fila: m.get(mes) ?? null })),
    );
  }
  return salida;
}

/** El local tiene arrendatario y renta ese mes. */
function ocupada(p: Paso): FilaHistorial | null {
  return p.fila && !p.fila.vacante && p.fila.rentaUf > 0 ? p.fila : null;
}

/** Entra otro arrendatario (o firma un contrato nuevo después de una renta estimada, como la mitad de la Bodega 2). */
function esOtroArrendatario(antes: FilaHistorial | null, ahora: FilaHistorial): boolean {
  return !antes || ahora.clave !== antes.clave || (antes.estimado && !ahora.estimado);
}

export type OrigenAlza = { tipo: TipoCambio; uf: number; cantidad: number };

/**
 * "De dónde viene el alza" entre dos meses. Local por local, cada cambio de renta se clasifica:
 * - mismo arrendatario y hasta 7,5%: reajuste del contrato;
 * - mismo arrendatario y más de 7,5%: el 5% cuenta como reajuste y el resto como renegociación;
 * - otro arrendatario (o un contrato nuevo después de una fila estimada): nuevo arrendatario, comparando con
 *   la renta del anterior aunque haya meses vacíos entremedio;
 * - el local queda vacío y nadie entra antes de `hasta`: local vacío.
 * La suma de todo calza con la diferencia de renta entre los dos meses.
 */
export function origenAlza(historial: FilaHistorial[], desdeMes: string, hastaMes: string): OrigenAlza[] {
  const meses = [...new Set(historial.map((f) => f.mes))].filter((m) => m >= desdeMes && m <= hastaMes).sort();
  const totales: Record<TipoCambio, { uf: number; cantidad: number }> = {
    reajuste: { uf: 0, cantidad: 0 },
    renegociacion: { uf: 0, cantidad: 0 },
    nuevo_arrendatario: { uf: 0, cantidad: 0 },
    vacancia: { uf: 0, cantidad: 0 },
  };
  for (const pasos of pasosPorUnidad(historial, meses).values()) {
    // Último arrendatario que ocupó el local (dentro del período) y su renta.
    let ultimo: FilaHistorial | null = ocupada(pasos[0]!);
    let rentaActual = ultimo?.rentaUf ?? 0;
    for (let i = 1; i < pasos.length; i++) {
      const fila = ocupada(pasos[i]!);
      if (!fila) {
        if (rentaActual > 0) {
          // Se vació: si después entra otro antes de `hasta`, la baja es parte de ese cambio.
          const vuelve = pasos.slice(i + 1).map(ocupada).find((f) => f !== null) ?? null;
          const tipo: TipoCambio = !vuelve
            ? "vacancia"
            : esOtroArrendatario(ultimo, vuelve)
              ? "nuevo_arrendatario"
              : "renegociacion";
          totales[tipo].uf -= rentaActual;
          if (tipo === "vacancia") totales.vacancia.cantidad += 1;
          rentaActual = 0;
        }
        continue;
      }
      if (esOtroArrendatario(ultimo, fila)) {
        totales.nuevo_arrendatario.uf += fila.rentaUf - rentaActual;
        totales.nuevo_arrendatario.cantidad += 1;
      } else if (rentaActual === 0) {
        // Volvió el mismo arrendatario después de meses vacío: se compara con lo que pagaba antes.
        const pct = fila.rentaUf / ultimo!.rentaUf - 1;
        sumarCambioMismoArrendatario(totales, ultimo!.rentaUf, pct, fila.rentaUf);
        totales.renegociacion.uf += ultimo!.rentaUf;
      } else if (Math.abs(fila.rentaUf - rentaActual) > 0.0001) {
        sumarCambioMismoArrendatario(totales, rentaActual, fila.rentaUf / rentaActual - 1, fila.rentaUf);
      }
      ultimo = fila;
      rentaActual = fila.rentaUf;
    }
  }
  return (Object.keys(totales) as TipoCambio[])
    .map((tipo) => ({ tipo, uf: redondear(totales[tipo].uf, 4), cantidad: totales[tipo].cantidad }))
    .filter((o) => o.cantidad > 0 || Math.abs(o.uf) > 0.0001);
}

function sumarCambioMismoArrendatario(
  totales: Record<TipoCambio, { uf: number; cantidad: number }>,
  antes: number,
  pct: number,
  despues: number,
) {
  const dif = despues - antes;
  if (pct > TOPE_REAJUSTE) {
    // El 5% que igual correspondía por contrato va a "reajuste" (sin contarlo como otro reajuste).
    const base = antes * REAJUSTE_BASE;
    totales.reajuste.uf += base;
    totales.renegociacion.uf += dif - base;
    totales.renegociacion.cantidad += 1;
  } else if (pct > 0) {
    totales.reajuste.uf += dif;
    totales.reajuste.cantidad += 1;
  } else {
    // Bajó la renta con el mismo arrendatario: es una renegociación a la baja.
    totales.renegociacion.uf += dif;
    totales.renegociacion.cantidad += 1;
  }
}

export function mediana(valores: number[]): number {
  if (valores.length === 0) return 0;
  const v = [...valores].sort((a, b) => a - b);
  const mitad = Math.floor(v.length / 2);
  return v.length % 2 ? v[mitad]! : (v[mitad - 1]! + v[mitad]!) / 2;
}

export type CambioArrendatario = {
  mes: string;
  unidad: string;
  anterior: string;
  nuevo: string;
  rentaAnterior: number;
  rentaNueva: number;
  alzaUf: number;
  alzaPct: number;
  /** Meses sin arrendatario entre uno y otro. */
  mesesVacio: number;
  /** La renta anterior es estimada (ej. la mitad de la Bodega 2). */
  anteriorEstimada: boolean;
};

/**
 * Todos los cambios de arrendatario del historial (local por local), comparando la última renta del anterior
 * con la primera del nuevo. Los meses vacíos se cuentan desde el último mes en que estuvo el anterior (aunque
 * ese mes no tenga renta anotada).
 */
export function cambiosDeArrendatario(historial: FilaHistorial[]): CambioArrendatario[] {
  const meses = [...new Set(historial.map((f) => f.mes))].sort();
  const salida: CambioArrendatario[] = [];
  for (const [unidad, pasos] of pasosPorUnidad(historial, meses)) {
    let ultimo: FilaHistorial | null = null;
    let ultimoMes = "";
    for (const p of pasos) {
      if (p.fila && !p.fila.vacante && ultimo && p.fila.clave === ultimo.clave) ultimoMes = p.mes;
      const fila = ocupada(p);
      if (!fila) continue;
      if (ultimo && fila.clave !== ultimo.clave) {
        const alzaUf = redondear(fila.rentaUf - ultimo.rentaUf, 4);
        salida.push({
          mes: fila.mes,
          unidad,
          anterior: ultimo.arrendatario,
          nuevo: fila.arrendatario,
          rentaAnterior: ultimo.rentaUf,
          rentaNueva: fila.rentaUf,
          alzaUf,
          alzaPct: alzaUf / ultimo.rentaUf,
          mesesVacio: Math.max(0, mesesEntre(ultimoMes || ultimo.mes, fila.mes) - 1),
          anteriorEstimada: ultimo.estimado,
        });
      }
      ultimo = fila;
      ultimoMes = fila.mes;
    }
  }
  return salida.sort((a, b) => a.mes.localeCompare(b.mes) || a.unidad.localeCompare(b.unidad));
}

export type ResumenCambios = {
  cantidad: number;
  medianaPct: number;
  totalUf: number;
  subieron: number;
  vacioPromedio: number;
};

export function resumirCambios(cambios: CambioArrendatario[]): ResumenCambios {
  return {
    cantidad: cambios.length,
    medianaPct: mediana(cambios.map((c) => c.alzaPct)),
    totalUf: redondear(cambios.reduce((t, c) => t + c.alzaUf, 0), 4),
    subieron: cambios.filter((c) => c.alzaUf > 0.0001).length,
    vacioPromedio: cambios.length ? cambios.reduce((t, c) => t + c.mesesVacio, 0) / cambios.length : 0,
  };
}

/** Cambios hacia atrás, año por año (como la lámina 8). */
export function cambiosPorAnio(cambios: CambioArrendatario[]): ({ anio: string } & ResumenCambios)[] {
  const anios = [...new Set(cambios.map((c) => c.mes.slice(0, 4)))].sort();
  return anios.map((anio) => ({ anio, ...resumirCambios(cambios.filter((c) => c.mes.startsWith(anio))) }));
}
