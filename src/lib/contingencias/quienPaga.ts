/**
 * PROPUESTA (pendiente de aprobación de Cristóbal): "¿Quién paga?" por gasto.
 *
 * Para quitarla sin borrar nada: poner FUNCION_QUIEN_PAGA = false.
 * Para borrarla del todo: eliminar este archivo, quienPaga.test.ts,
 * src/components/contingencias/{ResumenQuienPaga,SelectorQuienPaga}.tsx
 * y las líneas marcadas con "quienPaga" en FormularioGasto, DetalleGastos,
 * FichaContingencia, gastos.ts (campo opcional) y la demo.
 */
import type { GastoContingencia } from "@/lib/contingencias/gastos";

/** Interruptor de la propuesta. */
export const FUNCION_QUIEN_PAGA = true;

export type Pagador = "seguro" | "bodetek" | "arrendatario" | "por_definir";

export const PAGADORES: Pagador[] = ["seguro", "bodetek", "arrendatario", "por_definir"];

export const PAGADOR_LABEL: Record<Pagador, string> = {
  seguro: "Seguro",
  bodetek: "Bodetek",
  arrendatario: "Arrendatario",
  por_definir: "Por definir",
};

/** Sin dato = "Por definir" (es el valor por defecto de todos los gastos). */
export function pagadorDe(g: Pick<GastoContingencia, "quienPaga">): Pagador {
  return g.quienPaga ?? "por_definir";
}

export type FilaPagador = { pagador: Pagador; label: string; neto: number; total: number; n: number; porcentaje: number };

export type ResumenPagadores = {
  filas: FilaPagador[];
  /** Neto de los gastos marcados "Seguro": lo que se espera recuperar. */
  recuperarSeguro: { neto: number; total: number; n: number };
  /** Cuántos gastos faltan por definir. */
  porDefinir: number;
  netoTotal: number;
};

export function resumenPagadores(gastos: GastoContingencia[]): ResumenPagadores {
  const acc = new Map<Pagador, { neto: number; total: number; n: number }>(
    PAGADORES.map((p) => [p, { neto: 0, total: 0, n: 0 }]),
  );
  let netoTotal = 0;
  for (const g of gastos) {
    const a = acc.get(pagadorDe(g))!;
    a.neto += g.valorNeto;
    a.total += g.valorTotal;
    a.n += 1;
    netoTotal += g.valorNeto;
  }
  const filas = PAGADORES.map((p) => {
    const a = acc.get(p)!;
    return {
      pagador: p,
      label: PAGADOR_LABEL[p],
      ...a,
      porcentaje: netoTotal > 0 ? Math.round((a.neto / netoTotal) * 1000) / 10 : 0,
    };
  });
  return {
    filas,
    recuperarSeguro: { ...acc.get("seguro")! },
    porDefinir: acc.get("por_definir")!.n,
    netoTotal,
  };
}
