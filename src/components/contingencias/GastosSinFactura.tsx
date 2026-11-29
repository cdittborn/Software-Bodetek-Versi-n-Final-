"use client";

import { useState } from "react";
import { ChevronDown, CircleCheck, FileWarning } from "lucide-react";
import { BotonAdjuntar, type OnAdjuntar } from "@/components/contingencias/DetalleGastos";
import { textoCuota } from "@/lib/contingencias/alertas";
import {
  TIPO_GASTO_LABEL,
  gastosSinFactura,
  type GastoContingencia,
} from "@/lib/contingencias/gastos";
import { formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

type Props = {
  gastos: GastoContingencia[];
  /** Si no viene (sin permiso de edición), la lista se muestra sin botones. */
  onAdjuntar?: OnAdjuntar;
  onVerGasto: (gastoId: string) => void;
};

/** Contador "X gastos sin factura" con la lista para adjuntarlas. */
export function GastosSinFactura({ gastos, onAdjuntar, onVerGasto }: Props) {
  const [abierto, setAbierto] = useState(false);
  const pendientes = gastosSinFactura(gastos);
  const n = pendientes.length;

  if (n === 0) {
    return (
      <p className="flex w-fit items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
        <CircleCheck aria-hidden className="size-4" />
        Todos los gastos tienen factura
      </p>
    );
  }

  const montoPendiente = pendientes.reduce((s, g) => s + g.valorTotal, 0);

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls="lista-sin-factura"
        onClick={() => setAbierto((v) => !v)}
        className={cn(
          "flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-2 text-left text-sm font-semibold sm:w-fit sm:rounded-full",
          "border-[#f2c3c8] bg-[#fdeced] text-[#a4131f] hover:bg-[#fbdde0]",
        )}
      >
        <span className="flex min-w-0 items-start gap-2 sm:items-center">
          <FileWarning aria-hidden className="mt-0.5 size-4 shrink-0 sm:mt-0" />
          {/* Celular: cantidad arriba y monto abajo. Computador: todo en una línea. */}
          <span className="flex flex-col sm:flex-row sm:items-center sm:gap-1.5">
            <span>
              {n} gasto{n === 1 ? "" : "s"} sin factura
            </span>
            <span className="font-normal text-[#a4131f]/80">
              <span className="hidden sm:inline">· </span>
              {formatMontoClp(montoPendiente)} con IVA
            </span>
          </span>
        </span>
        <ChevronDown aria-hidden className={cn("size-4 shrink-0 transition-transform", abierto && "rotate-180")} />
      </button>

      {abierto ? (
        <div id="lista-sin-factura" className="rounded-xl border border-[#f2c3c8] bg-white">
          <p className="border-b border-zinc-100 px-4 py-2 text-xs text-muted-foreground">
            Al adjuntar la factura, el gasto sale de esta lista.
          </p>
          <ul className="flex max-h-[28rem] flex-col divide-y divide-zinc-100 overflow-y-auto">
            {pendientes.map((g) => (
              <li
                key={g.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-semibold">{g.empresa}</p>
                  <p className="line-clamp-1 text-xs text-muted-foreground">
                    {TIPO_GASTO_LABEL[g.tipo]}
                    {g.cuota ? ` · ${textoCuota(g.cuota)}` : ""}
                    {g.numeroDocumento ? ` · N° ${g.numeroDocumento}` : ""}
                    {g.detalle ? ` · ${g.detalle}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  <span className="mr-1 text-sm tabular-nums">
                    <span className="font-semibold">{formatMontoClp(g.valorTotal)}</span>
                    <span className="ml-1 text-xs text-muted-foreground">con IVA</span>
                  </span>
                  {/* Celular: los dos botones lado a lado y del mismo ancho, bajo el monto. */}
                  <div
                    className={cn(
                      "grid w-full gap-2 sm:flex sm:w-auto",
                      onAdjuntar ? "grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" : "grid-cols-1",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onVerGasto(g.id)}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-50"
                    >
                      Ver
                    </button>
                    {onAdjuntar ? (
                      <BotonAdjuntar
                        texto={g.tipoDocumento === "boleta_honorarios" ? "Adjuntar boleta" : "Adjuntar factura"}
                        onElegir={(archivo) => onAdjuntar(g.id, "documento", archivo)}
                      />
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
