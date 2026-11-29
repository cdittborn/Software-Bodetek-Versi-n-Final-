"use client";

/** quienPaga (propuesta, ver src/lib/contingencias/quienPaga.ts). */
import { ShieldCheck } from "lucide-react";
import type { GastoContingencia } from "@/lib/contingencias/gastos";
import { resumenPagadores, type Pagador } from "@/lib/contingencias/quienPaga";
import { formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

const BARRA: Record<Pagador, string> = {
  seguro: "bg-sky-700",
  bodetek: "bg-zinc-900",
  arrendatario: "bg-violet-700",
  por_definir: "bg-zinc-400",
};

/** Resumen "¿Quién paga?": cuánto corresponde a cada uno y cuánto se espera recuperar del seguro. */
export function ResumenQuienPaga({ gastos }: { gastos: GastoContingencia[] }) {
  const r = resumenPagadores(gastos);

  return (
    <section aria-labelledby="quien-paga-titulo" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="quien-paga-titulo" className="text-base font-semibold">
          ¿Quién paga?
          <span className="ml-2 rounded-full bg-sky-50 px-2 py-0.5 align-middle text-xs font-semibold text-sky-900">
            Propuesta
          </span>
        </h2>
        <p className="text-xs text-muted-foreground">Se elige en el detalle de cada gasto · montos netos</p>
      </div>

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sky-950">
          <p className="flex items-center gap-2 text-xs font-medium">
            <ShieldCheck aria-hidden className="size-4" />
            Se espera recuperar del seguro
          </p>
          <p className="text-2xl font-semibold tabular-nums">{formatMontoClp(r.recuperarSeguro.neto)}</p>
          <p className="text-xs">
            {r.recuperarSeguro.n} gasto{r.recuperarSeguro.n === 1 ? "" : "s"} · {formatMontoClp(r.recuperarSeguro.total)} con IVA
          </p>
          {r.porDefinir > 0 ? (
            <p className="rounded-md bg-white/70 px-2 py-1 text-xs">
              Faltan {r.porDefinir} gasto{r.porDefinir === 1 ? "" : "s"} por definir: el monto del seguro puede subir.
            </p>
          ) : null}
        </div>

        <ul className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4">
          {r.filas.map((f) => (
            <li key={f.pagador} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium">
                  {f.label}
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                    {f.n} gasto{f.n === 1 ? "" : "s"} · {f.porcentaje.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%
                  </span>
                </span>
                <span className={cn("shrink-0 font-semibold tabular-nums", f.neto === 0 && "text-zinc-300")}>
                  {formatMontoClp(f.neto)}
                </span>
              </div>
              <span className="block h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                <span
                  className={cn("block h-full rounded-full", BARRA[f.pagador])}
                  style={{ width: `${Math.min(100, f.porcentaje)}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
