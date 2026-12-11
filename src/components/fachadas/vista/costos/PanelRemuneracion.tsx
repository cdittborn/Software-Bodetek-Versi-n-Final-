"use client";

/**
 * Remuneración del personal Bodetek destinada a Fachadas (solo Gerente General y Administrador).
 * Por mes: remuneración total y horas totales → valor hora. Por intervención: horas aproximadas
 * → monto asignado = horas × valor hora.
 */

import { useState } from "react";
import { leerCantidad, leerPesos } from "@/lib/fachadas/vista/costos";
import { formatoPesos } from "@/lib/fachadas/vista/logica";
import {
  erroresHoras,
  erroresRemuneracion,
  montoPorHoras,
  resumenRemuneracion,
  textoMes,
  type HorasIntervencion,
  type RemuneracionMes,
} from "@/lib/fachadas/vista/planillaCostos";
import type { OpcionIntervencion } from "@/components/fachadas/vista/costos/EditorReparto";

const INPUT = "h-10 rounded-md border border-neutral-300 bg-white px-2 text-sm";
const horasTexto = (h: number) => new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 }).format(h);

export type DatosMes = Pick<RemuneracionMes, "mes" | "montoTotal" | "horasTotales" | "nota">;

function FormularioMes({
  inicial,
  otras,
  id,
  onGuardar,
  onCancelar,
}: {
  inicial: DatosMes;
  otras: RemuneracionMes[];
  id?: string;
  onGuardar: (d: DatosMes) => void | Promise<void>;
  onCancelar: () => void;
}) {
  const [mes, setMes] = useState(inicial.mes);
  const [monto, setMonto] = useState(inicial.montoTotal ? new Intl.NumberFormat("es-CL").format(inicial.montoTotal) : "");
  const [horas, setHoras] = useState(inicial.horasTotales ? horasTexto(inicial.horasTotales) : "");
  const [nota, setNota] = useState(inicial.nota ?? "");
  const [errores, setErrores] = useState<string[]>([]);

  return (
    <form
      className="grid gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        const m = leerPesos(monto);
        const h = leerCantidad(horas || "0");
        const datos = { mes, montoTotal: m.ok ? m.valor : 0, horasTotales: h.ok ? h.valor : 0, nota: nota.trim() || null };
        const errs = erroresRemuneracion(datos, otras, id);
        setErrores(errs);
        if (!errs.length) onGuardar(datos);
      }}
    >
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Mes</span>
        <input type="month" className={`${INPUT} w-full`} value={mes} onChange={(e) => setMes(e.target.value)} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Remuneración total del personal ($)</span>
        <input inputMode="numeric" className={`${INPUT} w-full`} placeholder="4.000.000" value={monto} onChange={(e) => setMonto(e.target.value)} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Horas totales trabajadas en el mes</span>
        <input inputMode="decimal" className={`${INPUT} w-full`} placeholder="720" value={horas} onChange={(e) => setHoras(e.target.value)} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Nota (opcional)</span>
        <input className={`${INPUT} w-full`} placeholder="Ej.: 2 maestros" value={nota} onChange={(e) => setNota(e.target.value)} />
      </label>
      {errores.length ? (
        <ul className="list-disc pl-5 text-sm text-red-700 sm:col-span-2 lg:col-span-4">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <button type="submit" className="min-h-10 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white">
          Guardar mes
        </button>
        <button type="button" onClick={onCancelar} className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm">
          Cancelar
        </button>
      </div>
    </form>
  );
}

function HorasDelMes({
  remuneracion,
  horas,
  opciones,
  onGuardar,
  onCancelar,
}: {
  remuneracion: RemuneracionMes;
  horas: HorasIntervencion[];
  opciones: OpcionIntervencion[];
  onGuardar: (lineas: { intervencionId: string; horas: number }[]) => void | Promise<void>;
  onCancelar: () => void;
}) {
  const [filas, setFilas] = useState(() =>
    horas.map((h) => ({ intervencionId: h.intervencionId, texto: horasTexto(h.horas) })),
  );
  const [errores, setErrores] = useState<string[]>([]);
  const lineas = filas.map((f) => {
    const h = leerCantidad(f.texto);
    return { intervencionId: f.intervencionId, horas: h.ok ? h.valor : 0 };
  });
  const elegidas = new Set(filas.map((f) => f.intervencionId));
  const suma = lineas.reduce((s, l) => s + l.horas, 0);

  return (
    <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
      <ul className="space-y-2">
        {filas.map((f, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Intervención ${i + 1}`}
              className={`${INPUT} min-w-64 flex-1`}
              value={f.intervencionId}
              onChange={(e) => setFilas((a) => a.map((x, j) => (j === i ? { ...x, intervencionId: e.target.value } : x)))}
            >
              {opciones
                .filter((o) => o.id === f.intervencionId || !elegidas.has(o.id))
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.etiqueta}
                  </option>
                ))}
            </select>
            <input
              aria-label={`Horas ${i + 1}`}
              inputMode="decimal"
              className={`${INPUT} w-24 text-right`}
              value={f.texto}
              onChange={(e) => setFilas((a) => a.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))}
            />
            <span className="w-28 text-right text-sm tabular-nums text-neutral-700">
              {formatoPesos(montoPorHoras(remuneracion, lineas[i]?.horas ?? 0))}
            </span>
            <button
              type="button"
              aria-label={`Quitar ${i + 1}`}
              onClick={() => setFilas((a) => a.filter((_, j) => j !== i))}
              className="size-10 rounded-md border border-neutral-300 text-neutral-600"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-neutral-600">
        {horasTexto(suma)} de {horasTexto(remuneracion.horasTotales)} horas del mes
      </p>
      {errores.length ? (
        <ul className="mt-1 list-disc pl-5 text-sm text-red-700">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={elegidas.size >= opciones.length}
          onClick={() => {
            const libre = opciones.find((o) => !elegidas.has(o.id));
            if (libre) setFilas((a) => [...a, { intervencionId: libre.id, texto: "" }]);
          }}
          className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm disabled:opacity-40"
        >
          + Intervención
        </button>
        <button
          type="button"
          onClick={() => {
            const sinTexto = filas.some((f) => !leerCantidad(f.texto).ok);
            const errs = [...(sinTexto ? ["Escribe las horas de cada intervención (ej. 16 o 7,5)."] : []), ...erroresHoras(remuneracion, lineas)];
            setErrores([...new Set(errs)]);
            if (!errs.length) onGuardar(lineas);
          }}
          className="min-h-10 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white"
        >
          Guardar horas
        </button>
        <button type="button" onClick={onCancelar} className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm">
          Cancelar
        </button>
      </div>
    </div>
  );
}

export function PanelRemuneracion({
  remuneraciones,
  horas,
  opciones,
  etiquetaIntervencion,
  onGuardarMes,
  onGuardarHoras,
  soloLectura = false,
}: {
  remuneraciones: RemuneracionMes[];
  horas: HorasIntervencion[];
  opciones: OpcionIntervencion[];
  etiquetaIntervencion: (id: string) => string;
  /** Devuelve true si se guardó (entonces se cierra el formulario). */
  onGuardarMes: (datos: DatosMes, id?: string) => Promise<boolean>;
  onGuardarHoras: (remuneracionId: string, lineas: { intervencionId: string; horas: number }[]) => Promise<boolean>;
  soloLectura?: boolean;
}) {
  const [nuevo, setNuevo] = useState(false);
  const [editandoMes, setEditandoMes] = useState<string | null>(null);
  const [editandoHoras, setEditandoHoras] = useState<string | null>(null);
  const ordenadas = [...remuneraciones].sort((a, b) => b.mes.localeCompare(a.mes));

  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">
        <p className="font-medium">Cómo se calcula</p>
        <p>
          Valor hora = remuneración total del mes ÷ horas totales trabajadas en el mes. A cada intervención le toca
          <strong> horas × valor hora</strong>. Solo las horas en fachadas van a Fachadas. Solo lo ven el Gerente
          General y el Administrador.
        </p>
      </div>

      {nuevo ? (
        <FormularioMes
          inicial={{ mes: "", montoTotal: 0, horasTotales: 0, nota: null }}
          otras={remuneraciones}
          onGuardar={async (d) => {
            if (await onGuardarMes(d)) setNuevo(false);
          }}
          onCancelar={() => setNuevo(false)}
        />
      ) : soloLectura ? null : (
        <button type="button" onClick={() => setNuevo(true)} className="min-h-10 rounded-md border border-neutral-300 bg-white px-3 text-sm font-medium">
          + Agregar mes
        </button>
      )}

      {ordenadas.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#e6e3de] px-3 py-6 text-center text-sm text-neutral-500">
          Aún no hay remuneraciones ingresadas.
        </p>
      ) : null}

      {ordenadas.map((r) => {
        const res = resumenRemuneracion(r, horas);
        return (
          <article key={r.id} className="rounded-xl border border-[#e6e3de] bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold">{textoMes(r.mes)}</h3>
                <p className="text-sm text-neutral-600">
                  {formatoPesos(r.montoTotal)} · {horasTexto(r.horasTotales)} h · valor hora{" "}
                  <strong>{res.valorHora != null ? formatoPesos(res.valorHora) : "—"}</strong>
                  {r.nota ? ` · ${r.nota}` : ""}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-neutral-500">Asignado a Fachadas</p>
                <p className="text-xl font-semibold tabular-nums">{formatoPesos(res.montoAsignado)}</p>
                <p className={`text-xs ${res.excede ? "font-semibold text-red-700" : "text-neutral-500"}`}>
                  {horasTexto(res.horasAsignadas)} h · {res.porcentaje}% del mes
                  {res.excede ? " · más horas que las del mes" : ""}
                </p>
              </div>
            </div>

            {editandoMes === r.id ? (
              <div className="mt-3">
                <FormularioMes
                  inicial={r}
                  otras={remuneraciones}
                  id={r.id}
                  onGuardar={async (d) => {
                    if (await onGuardarMes(d, r.id)) setEditandoMes(null);
                  }}
                  onCancelar={() => setEditandoMes(null)}
                />
              </div>
            ) : null}

            {editandoHoras === r.id ? (
              <HorasDelMes
                remuneracion={r}
                horas={res.filas.map((f) => f.horas)}
                opciones={opciones}
                onGuardar={async (lineas) => {
                  if (await onGuardarHoras(r.id, lineas)) setEditandoHoras(null);
                }}
                onCancelar={() => setEditandoHoras(null)}
              />
            ) : res.filas.length ? (
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-neutral-500">
                    <th className="border-b border-neutral-200 py-1.5">Intervención</th>
                    <th className="border-b border-neutral-200 py-1.5 text-right">Horas</th>
                    <th className="border-b border-neutral-200 py-1.5 text-right">Monto asignado</th>
                  </tr>
                </thead>
                <tbody>
                  {res.filas.map((f) => (
                    <tr key={f.horas.id}>
                      <td className="border-b border-neutral-100 py-1.5">{etiquetaIntervencion(f.horas.intervencionId)}</td>
                      <td className="border-b border-neutral-100 py-1.5 text-right tabular-nums">{horasTexto(f.horas.horas)}</td>
                      <td className="border-b border-neutral-100 py-1.5 text-right tabular-nums">{formatoPesos(f.monto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="mt-3 text-sm text-neutral-500">Sin horas asignadas a intervenciones.</p>
            )}

            {!soloLectura && editandoHoras !== r.id && editandoMes !== r.id ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setEditandoHoras(r.id)}
                  className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm"
                >
                  Horas por intervención
                </button>
                <button
                  type="button"
                  onClick={() => setEditandoMes(r.id)}
                  className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm"
                >
                  Editar mes
                </button>
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
