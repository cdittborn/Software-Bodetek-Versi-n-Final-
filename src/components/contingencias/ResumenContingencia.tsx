"use client";

import {
  type ResumenContingencia as Resumen,
  type TipoGasto,
} from "@/lib/contingencias/gastos";
import { formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

type Props = {
  resumen: Resumen;
  conFaltantes: number;
  onVerTipo: (tipo: TipoGasto) => void;
};

/** Bloque 1: resumen total (neto, IVA, total) y una fila por tipo de gasto. */
export function ResumenContingencia({ resumen, conFaltantes, onVerTipo }: Props) {
  const maxNeto = Math.max(0, ...resumen.porTipo.map((t) => t.neto));

  return (
    <section aria-labelledby="resumen-titulo" className="flex flex-col gap-3">
      <h2 id="resumen-titulo" className="text-base font-semibold">
        Resumen total
      </h2>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tarjeta
          titulo="Total neto"
          valor={formatMontoClp(resumen.neto)}
          hint={`${resumen.n} gasto${resumen.n === 1 ? "" : "s"} · sin IVA`}
          oscura
        />
        <Tarjeta titulo="IVA" valor={formatMontoClp(resumen.iva)} hint="las boletas no llevan IVA" />
        <Tarjeta
          titulo="Total con IVA"
          valor={formatMontoClp(resumen.total)}
          hint="lo efectivamente pagado"
        />
        <Tarjeta
          titulo="Por completar"
          valor={String(conFaltantes)}
          hint={`gasto${conFaltantes === 1 ? "" : "s"} con datos faltantes`}
          alerta={conFaltantes > 0}
        />
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white">
        <div className="hidden grid-cols-[1fr_8rem_7rem_8rem] gap-3 border-b border-zinc-200 px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
          <span>Tipo de gasto</span>
          <span className="text-right">Neto</span>
          <span className="text-right">IVA</span>
          <span className="text-right">Total</span>
        </div>
        <ul>
          {resumen.porTipo.map((t) => {
            const pct = resumen.neto > 0 ? Math.round((t.neto / resumen.neto) * 100) : 0;
            return (
              <li key={t.tipo} className="border-b border-zinc-100 last:border-b-0">
                <button
                  type="button"
                  onClick={() => onVerTipo(t.tipo)}
                  className="grid min-h-[44px] w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-zinc-50 md:grid-cols-[1fr_8rem_7rem_8rem]"
                >
                  <span className="min-w-0">
                    <span className="flex items-baseline gap-2">
                      <span className="font-medium">{t.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {t.n} · {pct}%
                      </span>
                    </span>
                    <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                      <span
                        className="block h-full rounded-full bg-[#c8102e]"
                        style={{ width: maxNeto > 0 ? `${(t.neto / maxNeto) * 100}%` : "0%" }}
                      />
                    </span>
                  </span>
                  <span className="text-right font-semibold tabular-nums">
                    {formatMontoClp(t.neto)}
                    <span className="block text-xs font-normal text-muted-foreground md:hidden">
                      con IVA {formatMontoClp(t.total)}
                    </span>
                  </span>
                  <span className="hidden text-right tabular-nums text-muted-foreground md:block">
                    {formatMontoClp(t.iva)}
                  </span>
                  <span className="hidden text-right tabular-nums md:block">
                    {formatMontoClp(t.total)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Tarjeta({
  titulo,
  valor,
  hint,
  oscura,
  alerta,
}: {
  titulo: string;
  valor: string;
  hint: string;
  oscura?: boolean;
  alerta?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border p-4",
        oscura ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white",
      )}
    >
      <p className={cn("text-xs font-medium", oscura ? "text-zinc-300" : "text-muted-foreground")}>
        {titulo}
      </p>
      <p
        className={cn(
          "mt-1 text-xl font-semibold tabular-nums md:text-2xl",
          alerta && "text-[#c8102e]",
        )}
      >
        {valor}
      </p>
      <p className={cn("mt-0.5 text-xs", oscura ? "text-zinc-400" : "text-muted-foreground")}>
        {hint}
      </p>
    </div>
  );
}
