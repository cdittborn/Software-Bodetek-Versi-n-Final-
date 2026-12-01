"use client";

import {
  TIPO_GASTO_LABEL,
  type TipoGasto,
  type TotalPorBodega as Datos,
} from "@/lib/contingencias/gastos";
import { formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

/** El personal no se reparte por bodega: solo aparece en "Sin repartir". */
const TIPOS_REPARTIBLES: TipoGasto[] = ["contratista", "insumo", "servicio"];

/** Bloque 3: total neto por bodega, de mayor a menor. */
export function TotalPorBodega({ datos }: { datos: Datos }) {
  const max = Math.max(0, ...datos.filas.map((f) => f.total));
  const sumaFilas = datos.filas.reduce((s, f) => s + f.total, 0);

  return (
    <section aria-labelledby="bodegas-titulo" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="bodegas-titulo" className="text-base font-semibold">
          Total por bodega
        </h2>
        <p className="text-xs text-muted-foreground">Montos netos, sin IVA</p>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white">
        <div className="hidden grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_7.5rem_8.5rem] gap-3 border-b border-zinc-200 px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
          <span>Bodega o espacio</span>
          {TIPOS_REPARTIBLES.map((t) => (
            <span key={t} className="text-right">
              {TIPO_GASTO_LABEL[t]}
            </span>
          ))}
          <span className="text-right">Total</span>
        </div>

        <ul>
          {datos.filas.map((f) => (
            <li
              key={f.clave}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-zinc-100 px-4 py-3 md:grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_7.5rem_8.5rem]"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{f.destino}</span>
                  {!f.esRecinto ? (
                    <span className="rounded bg-sky-50 px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-sky-900">
                      Sin recinto
                    </span>
                  ) : null}
                </div>
                <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                  <span
                    className={cn("block h-full rounded-full", f.esRecinto ? "bg-[#c8102e]" : "bg-sky-600")}
                    style={{ width: max > 0 ? `${(f.total / max) * 100}%` : "0%" }}
                  />
                </span>
                <p className="mt-1 text-xs text-muted-foreground md:hidden">
                  {TIPOS_REPARTIBLES.filter((t) => f.porTipo[t] > 0)
                    .map((t) => `${TIPO_GASTO_LABEL[t]} ${formatMontoClp(f.porTipo[t])}`)
                    .join(" · ")}
                </p>
              </div>
              {TIPOS_REPARTIBLES.map((t) => (
                <span
                  key={t}
                  className={cn(
                    "hidden text-right tabular-nums md:block",
                    f.porTipo[t] === 0 && "text-zinc-300",
                  )}
                >
                  {formatMontoClp(f.porTipo[t])}
                </span>
              ))}
              <span className="text-right font-semibold tabular-nums">{formatMontoClp(f.total)}</span>
            </li>
          ))}

          {datos.sinRepartir.total !== 0 ? (
            <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-zinc-100 bg-zinc-50 px-4 py-3 md:grid-cols-[minmax(0,1fr)_8.5rem]">
              <div>
                <p className="font-medium">Sin repartir</p>
                <p className="text-xs text-muted-foreground">
                  {(Object.keys(datos.sinRepartir.porTipo) as TipoGasto[])
                    .filter((t) => datos.sinRepartir.porTipo[t] !== 0)
                    .map((t) => `${TIPO_GASTO_LABEL[t]} ${formatMontoClp(datos.sinRepartir.porTipo[t])}`)
                    .join(" · ")}
                  {" — "}gastos que no se asignan a una bodega
                </p>
              </div>
              <span className="text-right font-semibold tabular-nums">
                {formatMontoClp(datos.sinRepartir.total)}
              </span>
            </li>
          ) : null}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-xl bg-zinc-900 px-4 py-3 text-white">
          <span className="text-sm">
            {datos.filas.length} destinos {formatMontoClp(sumaFilas)}
            {datos.sinRepartir.total !== 0
              ? ` + sin repartir ${formatMontoClp(datos.sinRepartir.total)}`
              : ""}
          </span>
          <span className="font-semibold tabular-nums">
            Total neto {formatMontoClp(datos.totalGeneral)}
          </span>
        </div>
      </div>
    </section>
  );
}
