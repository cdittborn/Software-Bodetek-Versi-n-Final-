"use client";

import type { GastoContingencia } from "@/lib/contingencias/gastos";
import { aplicarLecturaFactura } from "@/lib/contingencias/lecturaFactura";
import type { DatosDocumento } from "@/lib/contingencias/leerDocumento";
import { cn } from "@/lib/utils";

export type LecturaAdjunta = {
  gasto: GastoContingencia;
  archivo: string;
  /** null: no se pudo leer. undefined: no es PDF (no se intenta leer). */
  lectura: DatosDocumento | null | undefined;
};

/** Resultado de leer la factura recién adjuntada: qué se leyó, qué se completó y qué no calza. */
export function LecturaFacturaAdjunta({ datos, onCerrar }: { datos: LecturaAdjunta; onCerrar: () => void }) {
  const { gasto, archivo, lectura } = datos;
  const r = lectura ? aplicarLecturaFactura(gasto, lectura) : null;
  const diferencias = r ? r.filas.filter((f) => !f.coincide).length : 0;

  return (
    <div role="status" className="rounded-xl border border-sky-300 bg-sky-50 p-4 text-sm text-sky-950">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            Factura adjunta a &ldquo;{gasto.empresa}&rdquo;
          </p>
          <p className="truncate text-xs text-sky-900">{archivo}</p>
        </div>
        <button
          type="button"
          aria-label="Cerrar"
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-lg hover:bg-sky-100"
          onClick={onCerrar}
        >
          ×
        </button>
      </div>

      {lectura === undefined ? (
        <p className="mt-2">Es una imagen: los datos solo se leen de facturas en PDF.</p>
      ) : !r ? (
        <p className="mt-2">
          No pudimos leer datos de este PDF (puede ser un escaneo o una foto). Quedó adjunta igual; revisa los datos a
          mano.
        </p>
      ) : (
        <>
          <p className="mt-2">
            {diferencias === 0
              ? "Leímos la factura y coincide con lo registrado."
              : `Leímos la factura: ${diferencias} dato${diferencias === 1 ? "" : "s"} no coincide${diferencias === 1 ? "" : "n"} con lo registrado. Revísalo.`}
            {r.completados.length ? ` Se completó: ${r.completados.join(" y ")}.` : ""}
          </p>
          <div className="mt-3 overflow-x-auto rounded-lg border border-sky-200 bg-white">
            <table className="w-full min-w-[360px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Dato</th>
                  <th className="px-3 py-2 font-medium">En la factura</th>
                  <th className="px-3 py-2 font-medium">Registrado</th>
                </tr>
              </thead>
              <tbody>
                {r.filas.map((f) => (
                  <tr key={f.campo} className={cn("border-t border-zinc-100", !f.coincide && "bg-amber-50")}>
                    <td className="px-3 py-2">{f.campo}</td>
                    <td className="px-3 py-2 tabular-nums">{f.factura}</td>
                    <td className={cn("px-3 py-2 tabular-nums", !f.coincide && "font-semibold text-amber-900")}>
                      {f.registrado}
                      {!f.coincide ? " · no coincide" : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
