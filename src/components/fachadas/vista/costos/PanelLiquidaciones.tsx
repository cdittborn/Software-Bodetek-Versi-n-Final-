"use client";

/**
 * Remuneración Bodetek con las liquidaciones de sueldo de cada maestro (pedido de Cristóbal, 2026-12-15).
 * Solo Gerente General y Administrador.
 *   1. Maestros: la lista de nombres.
 *   2. Liquidación por maestro y mes: monto, horas totales trabajadas en el mes y el PDF (privado).
 *   3. Horas de ese maestro en cada intervención → monto = (liquidación ÷ horas del mes) × horas.
 * Una intervención de Maestros Bodetek sin horas usa lo escrito a mano como estimado.
 */

import { useMemo, useRef, useState } from "react";
import { leerCantidad, leerPesos } from "@/lib/fachadas/vista/costos";
import { formatoPesos, type IntervencionDemo } from "@/lib/fachadas/vista/logica";
import {
  avisoFaltanHoras,
  erroresHoras,
  erroresLiquidacion,
  erroresMaestro,
  maestrosSinHoras,
  MAESTRO_REMUNERACION_ANTIGUA,
  mesesContadosDosVeces,
  montoPorHoras,
  nombreMaestro,
  resumenRemuneracion,
  textoMes,
  type HorasIntervencion,
  type Maestro,
  type RemuneracionMes,
} from "@/lib/fachadas/vista/planillaCostos";
import type { OpcionIntervencion } from "@/components/fachadas/vista/costos/EditorReparto";
import type { DatosLiquidacion } from "@/lib/fachadas/vista/guardarReal";

const INPUT = "h-10 rounded-md border border-neutral-300 bg-white px-2 text-sm";
const BOTON = "min-h-10 rounded-md border border-neutral-300 bg-white px-3 text-sm";
const horasTexto = (h: number) => new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 }).format(h);

export type AccionesLiquidaciones = {
  /** Cada una devuelve true si se guardó (entonces se cierra el formulario). */
  guardarMaestro: (nombre: string, id?: string) => Promise<boolean>;
  activarMaestro: (id: string, activo: boolean) => Promise<boolean>;
  guardarLiquidacion: (datos: DatosLiquidacion, archivo: File | null, id?: string, archivoAnterior?: string | null) => Promise<boolean>;
  borrarLiquidacion?: (liquidacion: RemuneracionMes) => Promise<boolean>;
  guardarHoras: (liquidacionId: string, lineas: { intervencionId: string; horas: number }[]) => Promise<boolean>;
};

function Maestros({
  maestros,
  acciones,
}: {
  maestros: Maestro[];
  acciones?: AccionesLiquidaciones;
}) {
  const [nombre, setNombre] = useState("");
  const [editando, setEditando] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<string[]>([]);

  async function guardar(texto: string, id?: string) {
    const errs = erroresMaestro(texto, maestros, id);
    setErrores(errs);
    if (errs.length || !acciones) return;
    if (await acciones.guardarMaestro(texto.trim(), id)) {
      setNombre("");
      setEditando(null);
    }
  }

  return (
    <section className="rounded-xl border border-[#e6e3de] bg-white p-4">
      <h3 className="text-base font-semibold">Maestros</h3>
      {maestros.length === 0 ? <p className="mt-1 text-sm text-neutral-500">Aún no hay maestros. Agrega el primero.</p> : null}
      <ul className="mt-2 flex flex-wrap gap-2">
        {maestros.map((m) =>
          editando?.id === m.id ? (
            <li key={m.id} className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Nombre del maestro"
                className={INPUT}
                value={editando.nombre}
                onChange={(e) => setEditando({ id: m.id, nombre: e.target.value })}
              />
              <button type="button" className={BOTON} onClick={() => void guardar(editando.nombre, m.id)}>
                Guardar
              </button>
              <button type="button" className={BOTON} onClick={() => setEditando(null)}>
                Cancelar
              </button>
            </li>
          ) : (
            <li
              key={m.id}
              className={`flex items-center gap-1 rounded-full border px-3 py-1 text-sm ${m.activo ? "border-neutral-300 bg-white" : "border-dashed border-neutral-300 bg-neutral-50 text-neutral-500"}`}
            >
              {m.nombre}
              {m.activo ? null : <span className="text-xs">(inactivo)</span>}
              {acciones ? (
                <>
                  <button type="button" className="ml-1 text-xs text-neutral-500 underline" onClick={() => setEditando({ id: m.id, nombre: m.nombre })}>
                    renombrar
                  </button>
                  <button type="button" className="text-xs text-neutral-500 underline" onClick={() => void acciones.activarMaestro(m.id, !m.activo)}>
                    {m.activo ? "desactivar" : "activar"}
                  </button>
                </>
              ) : null}
            </li>
          ),
        )}
      </ul>
      {acciones ? (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar(nombre);
          }}
        >
          <input aria-label="Nombre del maestro nuevo" className={`${INPUT} min-w-56`} placeholder="Nombre del maestro" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <button type="submit" className={BOTON}>
            + Agregar maestro
          </button>
        </form>
      ) : null}
      {errores.length ? <p className="mt-2 text-sm text-red-700">{errores.join(" ")}</p> : null}
    </section>
  );
}

type DatosFormulario = Omit<DatosLiquidacion, "maestroId"> & { maestroId: string | null };

function FormularioLiquidacion({
  inicial,
  maestros,
  otras,
  id,
  archivoActual,
  onGuardar,
  onCancelar,
}: {
  inicial: DatosFormulario;
  maestros: Maestro[];
  otras: RemuneracionMes[];
  id?: string;
  archivoActual?: string | null;
  onGuardar: (d: DatosLiquidacion, archivo: File | null) => void | Promise<void>;
  onCancelar: () => void;
}) {
  const [maestroId, setMaestroId] = useState(inicial.maestroId ?? "");
  const [mes, setMes] = useState(inicial.mes);
  const [monto, setMonto] = useState(inicial.montoTotal ? new Intl.NumberFormat("es-CL").format(inicial.montoTotal) : "");
  const [horas, setHoras] = useState(inicial.horasTotales ? horasTexto(inicial.horasTotales) : "");
  const [nota, setNota] = useState(inicial.nota ?? "");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errores, setErrores] = useState<string[]>([]);
  const elegibles = maestros.filter((m) => m.activo || m.id === inicial.maestroId);

  return (
    <form
      className="grid gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        const m = leerPesos(monto);
        const h = leerCantidad(horas || "0");
        const datos = {
          maestroId: maestroId || null,
          mes,
          montoTotal: m.ok ? m.valor : 0,
          horasTotales: h.ok ? h.valor : 0,
          nota: nota.trim() || null,
        };
        const errs = erroresLiquidacion(datos, otras, id);
        setErrores(errs);
        if (!errs.length && datos.maestroId) onGuardar({ ...datos, maestroId: datos.maestroId }, archivo);
      }}
    >
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Maestro</span>
        <select className={`${INPUT} w-full`} value={maestroId} onChange={(e) => setMaestroId(e.target.value)}>
          <option value="">Elegir…</option>
          {elegibles.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Mes</span>
        <input type="month" className={`${INPUT} w-full`} value={mes} onChange={(e) => setMes(e.target.value)} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Monto de la liquidación ($)</span>
        <input inputMode="numeric" className={`${INPUT} w-full`} placeholder="950.000" value={monto} onChange={(e) => setMonto(e.target.value)} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Horas totales trabajadas en el mes</span>
        <input inputMode="decimal" className={`${INPUT} w-full`} placeholder="180" value={horas} onChange={(e) => setHoras(e.target.value)} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">PDF de la liquidación{archivoActual ? " (reemplazar)" : ""}</span>
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="block w-full text-sm"
          onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
        />
        {archivoActual ? <span className="mt-1 block text-xs text-neutral-500">Actual: {archivoActual}</span> : null}
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Nota (opcional)</span>
        <input className={`${INPUT} w-full`} value={nota} onChange={(e) => setNota(e.target.value)} />
      </label>
      {errores.length ? (
        <ul className="list-disc pl-5 text-sm text-red-700 sm:col-span-2 lg:col-span-3">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
        <button type="submit" className="min-h-10 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white">
          Guardar liquidación
        </button>
        <button type="button" onClick={onCancelar} className={BOTON}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function HorasLiquidacion({
  liquidacion,
  horas,
  opciones,
  onGuardar,
  onCancelar,
}: {
  liquidacion: RemuneracionMes;
  horas: HorasIntervencion[];
  opciones: OpcionIntervencion[];
  onGuardar: (lineas: { intervencionId: string; horas: number }[]) => void | Promise<void>;
  onCancelar: () => void;
}) {
  const [filas, setFilas] = useState(() => horas.map((h) => ({ intervencionId: h.intervencionId, texto: horasTexto(h.horas) })));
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
              {formatoPesos(montoPorHoras(liquidacion, lineas[i]?.horas ?? 0))}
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
        {horasTexto(suma)} de {horasTexto(liquidacion.horasTotales)} horas del mes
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
          className={`${BOTON} disabled:opacity-40`}
        >
          + Intervención
        </button>
        <button
          type="button"
          onClick={() => {
            const sinTexto = filas.some((f) => !leerCantidad(f.texto).ok);
            const errs = [...(sinTexto ? ["Escribe las horas de cada intervención (ej. 16 o 7,5)."] : []), ...erroresHoras(liquidacion, lineas)];
            setErrores([...new Set(errs)]);
            if (!errs.length) onGuardar(lineas);
          }}
          className="min-h-10 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white"
        >
          Guardar horas
        </button>
        <button type="button" onClick={onCancelar} className={BOTON}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

export function PanelLiquidaciones({
  liquidaciones,
  horas,
  maestros,
  intervenciones,
  opciones,
  etiquetaIntervencion,
  disponible,
  acciones,
  onAbrirPdf,
}: {
  liquidaciones: RemuneracionMes[];
  horas: HorasIntervencion[];
  maestros: Maestro[];
  intervenciones: IntervencionDemo[];
  opciones: OpcionIntervencion[];
  etiquetaIntervencion: (id: string) => string;
  /** false: falta el SQL de liquidaciones (se muestra la remuneración mensual antigua, solo lectura). */
  disponible: boolean;
  /** Sin esto, solo se muestra. */
  acciones?: AccionesLiquidaciones;
  /** Enlace temporal al PDF privado. */
  onAbrirPdf?: (path: string) => Promise<string>;
}) {
  const [nuevo, setNuevo] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [editandoHoras, setEditandoHoras] = useState<string | null>(null);
  const [errorPdf, setErrorPdf] = useState<string | null>(null);
  const abriendo = useRef(false);

  // Intervenciones de Maestros Bodetek primero (son las que llevan horas).
  const opcionesOrdenadas = useMemo(() => {
    const maestrosIds = new Set(intervenciones.filter((i) => i.ejecutor === "maestros_bodetek").map((i) => i.id));
    return [
      ...opciones.filter((o) => maestrosIds.has(o.id)).map((o) => ({ ...o, etiqueta: `${o.etiqueta} · Maestros Bodetek` })),
      ...opciones.filter((o) => !maestrosIds.has(o.id)),
    ];
  }, [opciones, intervenciones]);

  const ordenadas = [...liquidaciones].sort(
    (a, b) => b.mes.localeCompare(a.mes) || nombreMaestro(maestros, a.maestroId).localeCompare(nombreMaestro(maestros, b.maestroId), "es"),
  );
  const dobles = mesesContadosDosVeces(liquidaciones, maestros);
  const sinHoras = maestrosSinHoras(intervenciones, horas).filter((i) => (i.costoManoObra || 0) > 0);
  const revisar = intervenciones
    .map((i) => ({ i, aviso: avisoFaltanHoras(i, liquidaciones, horas, maestros) }))
    .filter((x): x is { i: IntervencionDemo; aviso: string } => x.aviso != null);

  async function abrirPdf(path: string) {
    if (!onAbrirPdf || abriendo.current) return;
    abriendo.current = true;
    setErrorPdf(null);
    // Se abre la pestaña antes de esperar (si no, el navegador la bloquea).
    const ventana = window.open("", "_blank");
    try {
      const url = await onAbrirPdf(path);
      if (ventana) ventana.location.href = url;
      else window.location.assign(url);
    } catch (e) {
      ventana?.close();
      setErrorPdf(e instanceof Error ? e.message : "No se pudo abrir el PDF.");
    } finally {
      abriendo.current = false;
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">
        <p className="font-medium">Cómo se calcula</p>
        <p>
          Por cada maestro y mes: valor hora = liquidación ÷ horas totales trabajadas en el mes. A cada intervención le toca
          <strong> valor hora × horas del maestro en ella</strong>, y se suma en Remuneración Bodetek. Si una intervención de
          Maestros Bodetek no tiene horas, se usa la mano de obra escrita a mano como <strong>estimado</strong>. Solo lo ven el
          Gerente General y el Administrador.
        </p>
      </div>

      {!disponible ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Las liquidaciones por maestro se activan cuando se aplique el SQL de liquidaciones. Mientras, se muestra la remuneración
          mensual que ya estaba ingresada (solo lectura).
        </p>
      ) : null}

      {dobles.length ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {dobles.map(textoMes).join(", ")}: hay remuneración mensual antigua («{MAESTRO_REMUNERACION_ANTIGUA}») y también
          liquidaciones por maestro. Se están contando las dos: borra una de las dos para ese mes.
        </p>
      ) : null}

      {revisar.length ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-medium">Revisar si faltan horas ({revisar.length})</p>
          <ul className="mt-1 list-disc pl-5">
            {revisar.map(({ i, aviso }) => (
              <li key={i.id}>
                {etiquetaIntervencion(i.id)}: {aviso.replace(/^Revisar si faltan horas: /, "")}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {sinHoras.length ? (
        <details className="rounded-lg border border-[#e6e3de] bg-white px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium">
            Maestros Bodetek sin horas: se usa lo escrito a mano como estimado ({sinHoras.length})
          </summary>
          <ul className="mt-2 space-y-1">
            {sinHoras.map((i) => (
              <li key={i.id} className="flex flex-wrap justify-between gap-2">
                <span>{etiquetaIntervencion(i.id)}</span>
                <span className="tabular-nums">{formatoPesos(i.costoManoObra)} estimado</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {disponible ? <Maestros maestros={maestros} acciones={acciones} /> : null}

      {disponible && acciones ? (
        nuevo ? (
          <FormularioLiquidacion
            inicial={{ maestroId: null, mes: "", montoTotal: 0, horasTotales: 0, nota: null }}
            maestros={maestros}
            otras={liquidaciones}
            onGuardar={async (d, archivo) => {
              if (await acciones.guardarLiquidacion(d, archivo)) setNuevo(false);
            }}
            onCancelar={() => setNuevo(false)}
          />
        ) : (
          <button type="button" onClick={() => setNuevo(true)} disabled={!maestros.some((m) => m.activo)} className={`${BOTON} font-medium disabled:opacity-40`}>
            + Agregar liquidación
          </button>
        )
      ) : null}

      {errorPdf ? <p className="text-sm text-red-700">{errorPdf}</p> : null}

      {ordenadas.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#e6e3de] px-3 py-6 text-center text-sm text-neutral-500">
          Aún no hay liquidaciones ingresadas.
        </p>
      ) : null}

      {ordenadas.map((l) => {
        const res = resumenRemuneracion(l, horas);
        const nombre = nombreMaestro(maestros, l.maestroId);
        return (
          <article key={l.id} className="rounded-xl border border-[#e6e3de] bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold">
                  {nombre} · {textoMes(l.mes)}
                </h3>
                <p className="text-sm text-neutral-600">
                  Liquidación {formatoPesos(l.montoTotal)} · {horasTexto(l.horasTotales)} h · valor hora{" "}
                  <strong>{res.valorHora != null ? formatoPesos(res.valorHora) : "—"}</strong>
                  {l.nota ? ` · ${l.nota}` : ""}
                </p>
                {l.archivoPath ? (
                  <button type="button" className="mt-1 text-sm font-medium text-blue-700 underline" onClick={() => void abrirPdf(l.archivoPath!)}>
                    Ver PDF{l.archivoNombre ? ` (${l.archivoNombre})` : ""}
                  </button>
                ) : disponible ? (
                  <p className="mt-1 text-xs text-amber-800">Sin PDF adjunto.</p>
                ) : null}
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-neutral-500">Asignado a Fachadas</p>
                <p className="text-xl font-semibold tabular-nums">{formatoPesos(res.montoAsignado)}</p>
                <p className={`text-xs ${res.excede ? "font-semibold text-red-700" : "text-neutral-500"}`}>
                  {horasTexto(res.horasAsignadas)} h · {res.porcentaje}% de la liquidación
                  {res.excede ? " · más horas que las del mes" : ""}
                </p>
              </div>
            </div>

            {editando === l.id && acciones ? (
              <div className="mt-3">
                <FormularioLiquidacion
                  inicial={{ ...l, maestroId: l.maestroId ?? null }}
                  maestros={maestros}
                  otras={liquidaciones}
                  id={l.id}
                  archivoActual={l.archivoNombre}
                  onGuardar={async (d, archivo) => {
                    if (await acciones.guardarLiquidacion(d, archivo, l.id, l.archivoPath)) setEditando(null);
                  }}
                  onCancelar={() => setEditando(null)}
                />
              </div>
            ) : null}

            {editandoHoras === l.id && acciones ? (
              <HorasLiquidacion
                liquidacion={l}
                horas={res.filas.map((f) => f.horas)}
                opciones={opcionesOrdenadas}
                onGuardar={async (lineas) => {
                  if (await acciones.guardarHoras(l.id, lineas)) setEditandoHoras(null);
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

            {disponible && acciones && editandoHoras !== l.id && editando !== l.id ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => setEditandoHoras(l.id)} className={BOTON}>
                  Horas por intervención
                </button>
                <button type="button" onClick={() => setEditando(l.id)} className={BOTON}>
                  Editar liquidación
                </button>
                {acciones.borrarLiquidacion ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`¿Borrar la liquidación de ${nombre} de ${textoMes(l.mes)}, sus horas y su PDF?`)) {
                        void acciones.borrarLiquidacion?.(l);
                      }
                    }}
                    className={`${BOTON} text-red-700`}
                  >
                    Borrar
                  </button>
                ) : null}
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
