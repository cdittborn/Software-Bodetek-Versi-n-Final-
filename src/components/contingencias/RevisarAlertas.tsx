"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import type { Alerta, TipoAlerta } from "@/lib/contingencias/alertas";
import type { GastoContingencia } from "@/lib/contingencias/gastos";
import { formatMontoClp } from "@/lib/trabajos";

const TITULO: Record<TipoAlerta, string> = {
  cotizacion_con_iva: "Cotización con IVA",
  pagos_vs_cotizacion: "Pagos vs cotización",
  cuota_incompleta: "Cuota final incompleta",
  bodega_no_repartida: "Bodega fuera del reparto",
  boleta_con_iva: "Boleta con IVA",
  empresa_parecida: "Empresa parecida",
  factura_repetida: "Factura registrada dos veces",
};

type Props = {
  alertas: Alerta[];
  gastos: GastoContingencia[];
  onVerGasto: (gastoId: string) => void;
};

/** Sección "Revisar": todas las alertas pendientes de la contingencia. */
export function RevisarAlertas({ alertas, gastos, onVerGasto }: Props) {
  const porId = new Map(gastos.map((g) => [g.id, g]));

  return (
    <section aria-labelledby="revisar-titulo" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="revisar-titulo" className="flex items-center gap-2 text-base font-semibold">
          Revisar
          {alertas.length > 0 ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
              {alertas.length}
            </span>
          ) : null}
        </h2>
        <p className="text-xs text-muted-foreground">Avisos automáticos: no impiden guardar</p>
      </div>

      {alertas.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CircleCheck aria-hidden className="size-4" />
          No hay alertas pendientes en esta contingencia.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {alertas.map((a) => (
            <li
              key={a.clave}
              className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-2 text-sm text-amber-950">
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-700" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{TITULO[a.tipo]}</p>
                  <p>{a.mensaje}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 sm:shrink-0 sm:justify-end">
                {a.gastoIds.map((id) => {
                  const g = porId.get(id);
                  if (!g) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onVerGasto(id)}
                      className="inline-flex min-h-[44px] items-center rounded-md border border-amber-300 bg-white px-3 text-xs font-medium text-amber-950 hover:bg-amber-100"
                    >
                      Ver {g.empresa}
                      {g.cuota ? ` (cuota ${g.cuota.numero})` : ""} · {formatMontoClp(g.valorNeto)}
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
