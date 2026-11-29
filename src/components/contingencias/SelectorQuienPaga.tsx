"use client";

/** quienPaga (propuesta, ver src/lib/contingencias/quienPaga.ts). */
import { PAGADOR_LABEL, PAGADORES, type Pagador } from "@/lib/contingencias/quienPaga";
import { cn } from "@/lib/utils";

const COLOR: Record<Pagador, string> = {
  seguro: "border-sky-700 bg-sky-700 text-white",
  bodetek: "border-zinc-900 bg-zinc-900 text-white",
  arrendatario: "border-violet-700 bg-violet-700 text-white",
  por_definir: "border-zinc-400 bg-zinc-200 text-zinc-800",
};

export function SelectorQuienPaga({
  valor,
  onCambiar,
  etiqueta = "¿Quién paga?",
}: {
  valor: Pagador;
  onCambiar: (p: Pagador) => void;
  etiqueta?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{etiqueta}</legend>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {PAGADORES.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={valor === p}
            onClick={() => onCambiar(p)}
            className={cn(
              "min-h-[44px] rounded-md border px-2 text-sm font-medium",
              valor === p ? COLOR[p] : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50",
            )}
          >
            {PAGADOR_LABEL[p]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
