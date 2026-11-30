"use client";

import Link from "next/link";
import {
  contarGastosConFaltantes,
  resumenContingencia,
  type Contingencia,
} from "@/lib/contingencias/gastos";
import { formatFechaCl, formatMontoClp } from "@/lib/trabajos";

type Props = {
  /** Nombre de la subcategoría (Lluvias, Robos…). */
  subcategoria: string;
  contingencias: Contingencia[];
  hrefFicha: (id: string) => string;
  accion?: React.ReactNode;
};

/** Contingencias de una subcategoría, de la más reciente a la más antigua. */
export function ContingenciasListado({ subcategoria, contingencias, hrefFicha, accion }: Props) {
  const ordenadas = [...contingencias].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Contingencias</p>
          <h1 className="text-xl font-semibold md:text-2xl">{subcategoria}</h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Gastos de eventos excepcionales, separados de los trabajos normales. Sirven de
            referencia para la próxima vez.
          </p>
        </div>
        {accion}
      </header>

      {ordenadas.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Aún no hay contingencias en {subcategoria}.
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {ordenadas.map((c) => {
            const r = resumenContingencia(c.gastos);
            const faltantes = contarGastosConFaltantes(c.gastos);
            return (
              <li key={c.id}>
                <Link
                  href={hrefFicha(c.id)}
                  className="flex h-full flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-400"
                >
                  <div>
                    <p className="text-base font-semibold">{c.nombre}</p>
                    <p className="text-xs text-muted-foreground">
                      Desde el {formatFechaCl(c.fechaInicio)}
                      {c.fechaFin && c.fechaFin !== c.fechaInicio ? ` al ${formatFechaCl(c.fechaFin)}` : ""}
                      {c.evento ? ` · Evento: ${c.evento.nombre}` : ""}
                    </p>
                  </div>
                  <div className="mt-auto flex items-end justify-between gap-2">
                    <div>
                      <p className="text-2xl font-semibold tabular-nums">{formatMontoClp(r.neto)}</p>
                      <p className="text-xs text-muted-foreground">
                        neto · {r.n} gasto{r.n === 1 ? "" : "s"}
                      </p>
                    </div>
                    {faltantes > 0 ? (
                      <span className="text-xs font-medium text-[#a4131f]">
                        {faltantes} por completar
                      </span>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
