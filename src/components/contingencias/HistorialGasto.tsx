"use client";

import { useState } from "react";
import { FilePlus2, History, Paperclip, PencilLine, Trash2 } from "lucide-react";
import {
  fechaHoraChile,
  ordenarHistorial,
  tituloEntrada,
  type AccionHistorial,
  type EntradaHistorial,
} from "@/lib/contingencias/historial";

const ICONO: Record<AccionHistorial, typeof PencilLine> = {
  creado: FilePlus2,
  editado: PencilLine,
  archivo: Paperclip,
  eliminado: Trash2,
};

const VISIBLES = 3;

/** Historial del gasto: quién lo creó o editó, cuándo y qué cambió. */
export function HistorialGasto({ historial }: { historial: EntradaHistorial[] }) {
  const [todo, setTodo] = useState(false);
  const ordenado = ordenarHistorial(historial);
  const lista = todo ? ordenado : ordenado.slice(0, VISIBLES);

  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <History aria-hidden className="size-3.5" />
        Historial de cambios
      </p>
      <ol className="flex flex-col">
        {lista.map((e, i) => {
          const Icono = ICONO[e.accion];
          return (
            <li key={e.id} className="relative flex gap-3 pb-3 last:pb-0">
              {i < lista.length - 1 ? (
                <span aria-hidden className="absolute top-6 bottom-0 left-[11px] w-px bg-zinc-200" />
              ) : null}
              <span className="z-10 flex size-6 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white">
                <Icono aria-hidden className="size-3.5 text-zinc-600" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="font-medium">{tituloEntrada(e)}</span>
                  <time dateTime={e.fecha} className="text-xs tabular-nums text-muted-foreground">
                    {fechaHoraChile(e.fecha)}
                  </time>
                </p>
                {e.nota ? <p className="text-xs text-muted-foreground">{e.nota}</p> : null}
                {e.cambios.length > 0 ? (
                  <ul className="mt-1 flex flex-col gap-0.5">
                    {e.cambios.map((c, j) => (
                      <li key={j} className="text-xs break-words">
                        <span className="font-medium">{c.campo}:</span>{" "}
                        <span className="text-muted-foreground line-through decoration-zinc-400">{c.antes}</span>
                        {" → "}
                        <span className="font-medium text-zinc-900">{c.despues}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {ordenado.length > VISIBLES ? (
        <button
          type="button"
          onClick={() => setTodo((v) => !v)}
          className="inline-flex min-h-[44px] w-fit items-center text-sm font-medium text-zinc-700 underline underline-offset-2"
        >
          {todo ? "Ver menos" : `Ver todo el historial (${ordenado.length})`}
        </button>
      ) : null}
    </div>
  );
}
