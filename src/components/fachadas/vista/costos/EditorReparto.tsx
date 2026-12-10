"use client";

/**
 * Repartir una factura o boleta entre varias intervenciones (como Contingencias › Lluvias):
 * partes iguales o montos a mano, y una parte opcional "Fuera de Fachadas" que no suma.
 */

import { useState } from "react";
import { leerPesos, type DocumentoCosto } from "@/lib/fachadas/vista/costos";
import { formatoPesos } from "@/lib/fachadas/vista/logica";
import {
  erroresReparto,
  estadoRepartoDocumento,
  repartoEnPartesIguales,
  sonPartesIguales,
  type LineaReparto,
} from "@/lib/fachadas/vista/planillaCostos";

export type OpcionIntervencion = { id: string; etiqueta: string };

type Fila = { intervencionId: string | null; detalleFuera: string; texto: string };

const INPUT = "h-10 rounded-md border border-neutral-300 bg-white px-2 text-sm";

function aFilas(lineas: LineaReparto[]): Fila[] {
  return lineas.map((l) => ({
    intervencionId: l.intervencionId,
    detalleFuera: l.detalleFuera ?? "",
    texto: new Intl.NumberFormat("es-CL").format(l.montoNeto),
  }));
}

function aLineas(filas: Fila[]): LineaReparto[] {
  return filas.map((f) => {
    const leido = leerPesos(f.texto);
    return {
      intervencionId: f.intervencionId,
      detalleFuera: f.intervencionId ? null : f.detalleFuera,
      montoNeto: leido.ok ? leido.valor : Number.NaN,
    };
  });
}

export function EditorReparto({
  documento,
  proveedor,
  opciones,
  iniciales,
  onGuardar,
  onQuitar,
  onCerrar,
}: {
  documento: DocumentoCosto;
  proveedor: string;
  /** Intervenciones a las que se puede repartir. */
  opciones: OpcionIntervencion[];
  /** Reparto actual (vacío = sin repartir). */
  iniciales: LineaReparto[];
  onGuardar: (lineas: LineaReparto[]) => void;
  /** Deja la factura sin repartir (100% a su intervención). */
  onQuitar?: () => void;
  onCerrar: () => void;
}) {
  const [filas, setFilas] = useState<Fila[]>(() =>
    iniciales.length
      ? aFilas(iniciales)
      : [{ intervencionId: documento.intervencionId, detalleFuera: "", texto: new Intl.NumberFormat("es-CL").format(documento.valorNeto) }],
  );
  const [intentado, setIntentado] = useState(false);

  const lineas = aLineas(filas);
  const estado = estadoRepartoDocumento(documento.valorNeto, lineas.map((l) => ({ montoNeto: Number.isFinite(l.montoNeto) ? l.montoNeto : 0 })));
  const errores = erroresReparto(documento, lineas);
  const elegidas = new Set(filas.map((f) => f.intervencionId).filter(Boolean));
  const hayFuera = filas.some((f) => !f.intervencionId);

  function partesIguales() {
    const iguales = repartoEnPartesIguales(
      documento.valorNeto,
      filas.map((f) => ({ intervencionId: f.intervencionId, detalleFuera: f.detalleFuera })),
    );
    setFilas((actuales) => actuales.map((f, i) => ({ ...f, texto: new Intl.NumberFormat("es-CL").format(iguales[i]?.montoNeto ?? 0) })));
  }

  function cambiar(i: number, cambio: Partial<Fila>) {
    setFilas((actuales) => actuales.map((f, j) => (j === i ? { ...f, ...cambio } : f)));
  }

  return (
    <section aria-label="Repartir factura" className="rounded-xl border-2 border-violet-300 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">
            Repartir factura N° {documento.numero ?? "s/N°"} · {formatoPesos(documento.valorNeto)} neto
          </h3>
          <p className="text-sm text-neutral-600">
            {proveedor}
            {documento.nota ? ` · ${documento.nota}` : ""}
          </p>
        </div>
        <button type="button" onClick={onCerrar} className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm">
          Cerrar
        </button>
      </div>

      <ul className="mt-3 space-y-2">
        {filas.map((f, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            {f.intervencionId !== null ? (
              <select
                aria-label={`Destino ${i + 1}`}
                className={`${INPUT} min-w-64 flex-1`}
                value={f.intervencionId}
                onChange={(e) => cambiar(i, { intervencionId: e.target.value })}
              >
                {opciones
                  .filter((o) => o.id === f.intervencionId || !elegidas.has(o.id))
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.etiqueta}
                    </option>
                  ))}
              </select>
            ) : (
              <span className="flex min-w-64 flex-1 items-center gap-2">
                <span className="shrink-0 rounded bg-neutral-100 px-2 py-1 text-xs font-semibold text-neutral-700">Fuera de Fachadas</span>
                <input
                  aria-label="A qué fue la parte de fuera de Fachadas"
                  className={`${INPUT} flex-1`}
                  placeholder="Ej.: garita principal y muro perimetral"
                  value={f.detalleFuera}
                  onChange={(e) => cambiar(i, { detalleFuera: e.target.value })}
                />
              </span>
            )}
            <span className="flex items-center gap-1">
              <span className="text-sm text-neutral-500">$</span>
              <input
                aria-label={`Monto neto destino ${i + 1}`}
                inputMode="numeric"
                className={`${INPUT} w-32 text-right tabular-nums`}
                value={f.texto}
                onChange={(e) => cambiar(i, { texto: e.target.value })}
              />
            </span>
            <button
              type="button"
              aria-label={`Quitar destino ${i + 1}`}
              disabled={filas.length <= 1}
              onClick={() => setFilas((actuales) => actuales.filter((_, j) => j !== i))}
              className="size-10 rounded-md border border-neutral-300 text-neutral-600 disabled:opacity-40"
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={elegidas.size >= opciones.length}
          onClick={() => {
            const libre = opciones.find((o) => !elegidas.has(o.id));
            if (libre) setFilas((a) => [...a, { intervencionId: libre.id, detalleFuera: "", texto: "0" }]);
          }}
          className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm disabled:opacity-40"
        >
          + Otra intervención
        </button>
        <button
          type="button"
          disabled={hayFuera}
          onClick={() => setFilas((a) => [...a, { intervencionId: null, detalleFuera: "", texto: "0" }])}
          className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm disabled:opacity-40"
        >
          + Parte fuera de Fachadas
        </button>
        <button
          type="button"
          disabled={filas.length < 2}
          onClick={partesIguales}
          className="min-h-10 rounded-md border border-violet-400 bg-violet-50 px-3 text-sm font-medium text-violet-900 disabled:opacity-40"
        >
          Partes iguales
        </button>
      </div>

      <p
        aria-live="polite"
        className={`mt-3 rounded-md px-3 py-2 text-sm font-medium ${
          estado.cuadra ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"
        }`}
      >
        Repartido {formatoPesos(estado.asignado)} de {formatoPesos(documento.valorNeto)} ·{" "}
        {estado.cuadra
          ? `Cuadra${sonPartesIguales(lineas) ? " (partes iguales)" : ""}`
          : estado.falta > 0
            ? `Falta repartir ${formatoPesos(estado.falta)}`
            : `Se repartió ${formatoPesos(-estado.falta)} de más`}
      </p>

      {intentado && errores.length ? (
        <ul className="mt-2 list-disc pl-5 text-sm text-red-700">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {onQuitar && iniciales.length ? (
          <button type="button" onClick={onQuitar} className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm">
            Dejar sin repartir
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            setIntentado(true);
            if (!errores.length) onGuardar(lineas);
          }}
          className="min-h-10 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white"
        >
          Guardar reparto
        </button>
      </div>
    </section>
  );
}
