"use client";

import { useMemo, useState } from "react";
import { EditorReparto, type OpcionIntervencion } from "@/components/fachadas/vista/costos/EditorReparto";
import { PanelRemuneracion } from "@/components/fachadas/vista/costos/PanelRemuneracion";
import {
  IndicadoresCostosVista,
  TablaResumen,
  TablaServicio,
  TablaSuministro,
} from "@/components/fachadas/vista/costos/TablasCostos";
import { datosDemoCostos, HOY_DEMO, PROVEEDORES_DEMO } from "@/app/dev/fachadas-costos/datos";
import { esFacturaOBoleta } from "@/lib/fachadas/vista/costos";
import { etiquetaRol } from "@/lib/menu";
import { formatoFecha, formatoPesos, nombreFachada } from "@/lib/fachadas/vista/logica";
import {
  indicadoresCostos,
  leerM2,
  listadosCostos,
  partesDocumento,
  posiblesRepetidas,
  puedeVerRemuneracion,
  type DatosCostos,
  type LineaReparto,
} from "@/lib/fachadas/vista/planillaCostos";
import { anioDe, rangoPeriodo, textoPeriodo, ultimos12Meses, type PeriodoReporte } from "@/lib/fachadas/vista/reportes";

type Pestana = "resumen" | "servicio" | "suministro" | "facturas" | "remuneracion";
const ROLES = ["admin", "pablo", "asistente"] as const;

const nombreProveedor = (id: string | null) => PROVEEDORES_DEMO.find((p) => p.id === id)?.nombre ?? null;

let siguienteId = 1000;
const nuevoId = (prefijo: string) => `${prefijo}${(siguienteId += 1)}`;

export function DemoCostos() {
  const [datos, setDatos] = useState<DatosCostos>(datosDemoCostos);
  const [rol, setRol] = useState<(typeof ROLES)[number]>("pablo");
  const [periodo, setPeriodo] = useState<PeriodoReporte>({ tipo: "anio", anio: anioDe(HOY_DEMO) });
  const [pestana, setPestana] = useState<Pestana>("resumen");
  const [repartiendo, setRepartiendo] = useState<string | null>(null);
  const [editandoM2, setEditandoM2] = useState<{ id: string; texto: string; error: string | null } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const verRemuneracion = puedeVerRemuneracion(rol);
  // Como en la base: sin permiso, la remuneración ni siquiera llega a la pantalla.
  const datosVisibles = useMemo(
    () => (verRemuneracion ? datos : { ...datos, remuneraciones: [], horas: [] }),
    [datos, verRemuneracion],
  );
  const { desde, hasta } = rangoPeriodo(periodo);
  const op = { desde, hasta, hoy: HOY_DEMO, verRemuneracion, nombreProveedor };
  const ind = indicadoresCostos(datosVisibles, op);
  const listados = listadosCostos(datosVisibles, op);
  const repetidas = posiblesRepetidas(datos.documentosCosto, datos.repartos);
  const pestanaActual: Pestana = pestana === "remuneracion" && !verRemuneracion ? "resumen" : pestana;

  const fachadaPorCodigo = useMemo(() => new Map(datos.fachadas.map((f) => [f.codigo, f])), [datos.fachadas]);
  const etiqueta = (id: string) => {
    const i = datos.intervenciones.find((x) => x.id === id);
    if (!i) return id;
    const f = fachadaPorCodigo.get(i.codigo);
    return `${i.codigo} · ${f ? nombreFachada(f) : ""} · desde ${formatoFecha(i.fechaInicio)}`;
  };
  const opciones: OpcionIntervencion[] = [...datos.intervenciones]
    .sort((a, b) => a.codigo.localeCompare(b.codigo) || a.fechaInicio.localeCompare(b.fechaInicio))
    .map((i) => ({ id: i.id, etiqueta: etiqueta(i.id) }));

  const facturas = datos.documentosCosto
    .filter(esFacturaOBoleta)
    .sort((a, b) => (a.fecha ?? "").localeCompare(b.fecha ?? "") || a.id.localeCompare(b.id));
  const docRepartiendo = datos.documentosCosto.find((d) => d.id === repartiendo) ?? null;

  function avisar(texto: string) {
    setAviso(texto);
    window.setTimeout(() => setAviso((a) => (a === texto ? null : a)), 3500);
  }

  function guardarReparto(documentoId: string, lineas: LineaReparto[]) {
    setDatos((d) => ({
      ...d,
      repartos: [
        ...d.repartos.filter((r) => r.documentoId !== documentoId),
        ...lineas.map((l) => ({ ...l, id: nuevoId("r"), documentoId })),
      ],
    }));
    setRepartiendo(null);
    avisar("Reparto guardado (solo en esta demo).");
  }

  const PESTANAS: { id: Pestana; texto: string }[] = [
    { id: "resumen", texto: "Resumen" },
    { id: "servicio", texto: "Servicio" },
    { id: "suministro", texto: "Suministro" },
    { id: "facturas", texto: "Facturas y repartos" },
    ...(verRemuneracion ? [{ id: "remuneracion" as const, texto: "Remuneración personal" }] : []),
  ];

  const anio = anioDe(HOY_DEMO);
  const opcionPeriodo = periodo.tipo === "ultimos12" ? "12m" : periodo.tipo === "anio" && periodo.anio === anio - 1 ? "anterior" : "este";

  return (
    <main className="fachadas-scope min-h-dvh w-full min-w-0 bg-[#f6f7f8] text-neutral-900">
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          <strong>Demo con datos inventados</strong> (imitan la planilla de Pablo). Nada se guarda en la base: al recargar
          la página vuelve todo a como estaba. Hoy en la demo: {formatoFecha(HOY_DEMO)}.
        </p>

        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-neutral-500">Imagen › Fachadas</p>
            <h1 className="text-2xl font-semibold">Costos de Fachadas</h1>
            <p className="mt-1 text-sm text-neutral-600">{textoPeriodo(periodo)}</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Período</span>
              <select
                className="h-11 rounded-md border border-neutral-300 bg-white px-3 text-sm"
                value={opcionPeriodo}
                onChange={(e) => {
                  const v = e.target.value;
                  setPeriodo(v === "12m" ? ultimos12Meses(HOY_DEMO) : { tipo: "anio", anio: v === "anterior" ? anio - 1 : anio });
                }}
              >
                <option value="este">Este año ({anio})</option>
                <option value="anterior">Año anterior ({anio - 1})</option>
                <option value="12m">Últimos 12 meses</option>
              </select>
            </label>
            <div role="group" aria-label="Ver la demo como" className="text-sm">
              <span className="mb-1 block font-medium">Ver como (demo)</span>
              <div className="flex rounded-md border border-neutral-300 bg-white p-0.5">
                {ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={rol === r}
                    onClick={() => setRol(r)}
                    className={`min-h-10 rounded px-3 text-sm ${rol === r ? "bg-neutral-900 text-white" : ""}`}
                  >
                    {etiquetaRol(r)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </header>

        <IndicadoresCostosVista ind={ind} />
        <p className="text-xs text-neutral-500">
          Los indicadores cuentan las {ind.intervenciones} intervenciones que terminaron en el período (igual que el
          reporte). Las listas de abajo también muestran las que siguen en proceso o están programadas.
        </p>

        {repetidas.length ? (
          <section aria-label="Posibles facturas repetidas" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-semibold">Revisar: posibles facturas repetidas</p>
            <p className="mt-0.5">
              Estas facturas tienen el mismo N° y proveedor en varias intervenciones, sin reparto. Si se dividió a mano,
              está bien; si se subió el monto completo dos veces, conviene dejar una y repartirla. El sistema no cambia nada solo.
            </p>
            <ul className="mt-2 list-disc pl-5">
              {repetidas.map((r) => (
                <li key={`${r.proveedorId}-${r.numero}`}>
                  Factura N° {r.numero} · {nombreProveedor(r.proveedorId) ?? "sin proveedor"} · en{" "}
                  {r.intervencionIds.map((id) => datos.intervenciones.find((i) => i.id === id)?.codigo ?? id).join(", ")} · suma{" "}
                  {formatoPesos(r.suma)}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <nav aria-label="Hojas" className="flex flex-wrap gap-1 border-b border-neutral-200">
          {PESTANAS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={pestanaActual === p.id}
              onClick={() => setPestana(p.id)}
              className={`-mb-px min-h-11 rounded-t-md border px-4 text-sm ${
                pestanaActual === p.id ? "border-neutral-200 border-b-white bg-white font-semibold" : "border-transparent text-neutral-600"
              }`}
            >
              {p.texto}
            </button>
          ))}
        </nav>

        {aviso ? (
          <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {aviso}
          </p>
        ) : null}

        {pestanaActual === "resumen" ? (
          <section className="space-y-2">
            <p className="text-sm text-neutral-600">Como la hoja RESUMEN: costo de cada trabajo = proveedores + materiales{verRemuneracion ? " + remuneración" : ""}.</p>
            <TablaResumen filas={listados.resumen} verRemuneracion={verRemuneracion} />
          </section>
        ) : null}

        {pestanaActual === "servicio" ? (
          <section className="space-y-2">
            <p className="text-sm text-neutral-600">
              Como la hoja SERVICIO: una fila por factura (las de 50% van seguidas). Valor m² = cotización ÷ m². Hojalatería
              cuenta como proveedor.
            </p>
            {editandoM2 ? (
              <form
                className="flex flex-wrap items-end gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const r = leerM2(editandoM2.texto);
                  if (!r.ok) {
                    setEditandoM2({ ...editandoM2, error: r.mensaje });
                    return;
                  }
                  setDatos((d) => ({
                    ...d,
                    intervenciones: d.intervenciones.map((i) => (i.id === editandoM2.id ? { ...i, m2Trabajados: r.valor } : i)),
                  }));
                  setEditandoM2(null);
                  avisar("m² guardados (solo en esta demo).");
                }}
              >
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">m² trabajados de {etiqueta(editandoM2.id)}</span>
                  <input
                    autoFocus
                    inputMode="decimal"
                    className="h-10 w-40 rounded-md border border-neutral-300 bg-white px-2 text-sm"
                    value={editandoM2.texto}
                    placeholder="Vacío = m² de la fachada"
                    onChange={(e) => setEditandoM2({ ...editandoM2, texto: e.target.value, error: null })}
                  />
                </label>
                <button type="submit" className="min-h-10 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white">
                  Guardar
                </button>
                <button type="button" onClick={() => setEditandoM2(null)} className="min-h-10 rounded-md border border-neutral-300 bg-white px-3 text-sm">
                  Cancelar
                </button>
                <p className="w-full text-xs text-blue-900">
                  Opcional. Si el trabajo no cubrió toda la fachada o sumó varias superficies (ej. 112 + 112 + 100 + 15 + 15 + 7,5).
                  Si queda vacío se usan los m² de la fachada.
                </p>
                {editandoM2.error ? <p className="w-full text-sm text-red-700">{editandoM2.error}</p> : null}
              </form>
            ) : null}
            <TablaServicio
              filas={listados.servicio}
              onCambiarM2={(id) => {
                const i = datos.intervenciones.find((x) => x.id === id);
                setEditandoM2({
                  id,
                  texto: i?.m2Trabajados ? new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 }).format(i.m2Trabajados) : "",
                  error: null,
                });
              }}
            />
          </section>
        ) : null}

        {pestanaActual === "suministro" ? (
          <section className="space-y-2">
            <p className="text-sm text-neutral-600">
              Como la hoja SUMINISTRO, pero una fila por factura (más cómodo para el Excel). Las facturas repartidas muestran
              qué parte le toca a cada trabajo.
            </p>
            <TablaSuministro filas={listados.suministro} />
          </section>
        ) : null}

        {pestanaActual === "facturas" ? (
          <section className="space-y-3">
            <p className="text-sm text-neutral-600">
              Todas las facturas y boletas. Una factura sin reparto cuenta 100% para la intervención donde se subió. Para
              dividirla (ej. pinturas para tres fachadas), usa <strong>Repartir</strong>.
            </p>
            {docRepartiendo ? (
              <EditorReparto
                key={docRepartiendo.id}
                documento={docRepartiendo}
                proveedor={nombreProveedor(docRepartiendo.proveedorId) ?? "Sin proveedor"}
                opciones={opciones}
                iniciales={datos.repartos
                  .filter((r) => r.documentoId === docRepartiendo.id)
                  .map((r) => ({ intervencionId: r.intervencionId, detalleFuera: r.detalleFuera, montoNeto: r.montoNeto }))}
                onGuardar={(lineas) => guardarReparto(docRepartiendo.id, lineas)}
                onQuitar={() => {
                  setDatos((d) => ({ ...d, repartos: d.repartos.filter((r) => r.documentoId !== docRepartiendo.id) }));
                  setRepartiendo(null);
                  avisar("La factura quedó sin repartir (100% a su intervención).");
                }}
                onCerrar={() => setRepartiendo(null)}
              />
            ) : null}
            <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-neutral-600">
                    <th className="border-b border-neutral-200 bg-neutral-50 px-2 py-2">N°</th>
                    <th className="border-b border-neutral-200 bg-neutral-50 px-2 py-2">Tipo</th>
                    <th className="border-b border-neutral-200 bg-neutral-50 px-2 py-2">Proveedor</th>
                    <th className="border-b border-neutral-200 bg-neutral-50 px-2 py-2">Subida en</th>
                    <th className="border-b border-neutral-200 bg-neutral-50 px-2 py-2 text-right">Neto</th>
                    <th className="border-b border-neutral-200 bg-neutral-50 px-2 py-2">Reparto</th>
                    <th className="border-b border-neutral-200 bg-neutral-50 px-2 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {facturas.map((d) => {
                    const partes = partesDocumento(d, datos.repartos);
                    const repartida = partes[0]?.repartido;
                    const intervencion = datos.intervenciones.find((i) => i.id === d.intervencionId);
                    return (
                      <tr key={d.id} className={repartiendo === d.id ? "bg-violet-50" : ""}>
                        <td className="border-b border-neutral-100 px-2 py-2 font-medium">{d.numero ?? "s/N°"}</td>
                        <td className="border-b border-neutral-100 px-2 py-2">
                          {d.categoria === "materiales" ? "Materiales" : d.categoria === "hojalateria" ? "Hojalatería" : "Servicio"}
                        </td>
                        <td className="border-b border-neutral-100 px-2 py-2">{nombreProveedor(d.proveedorId) ?? "—"}</td>
                        <td className="border-b border-neutral-100 px-2 py-2">{intervencion?.codigo ?? "—"}</td>
                        <td className="border-b border-neutral-100 px-2 py-2 text-right tabular-nums">{formatoPesos(d.valorNeto)}</td>
                        <td className="border-b border-neutral-100 px-2 py-2 text-xs">
                          {repartida ? (
                            <ul>
                              {partes.map((p, k) => (
                                <li key={k}>
                                  {p.intervencionId
                                    ? (datos.intervenciones.find((i) => i.id === p.intervencionId)?.codigo ?? "")
                                    : `Fuera de Fachadas (${p.detalleFuera})`}
                                  : {formatoPesos(p.monto)}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-neutral-500">Sin repartir (100% a {intervencion?.codigo})</span>
                          )}
                        </td>
                        <td className="border-b border-neutral-100 px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setRepartiendo(d.id)}
                            className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm"
                          >
                            {repartida ? "Editar reparto" : "Repartir"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {pestanaActual === "remuneracion" ? (
          <PanelRemuneracion
            remuneraciones={datos.remuneraciones}
            horas={datos.horas}
            opciones={opciones}
            etiquetaIntervencion={etiqueta}
            onGuardarMes={(m, id) => {
              setDatos((d) => ({
                ...d,
                remuneraciones: id
                  ? d.remuneraciones.map((r) => (r.id === id ? { ...r, ...m } : r))
                  : [...d.remuneraciones, { ...m, id: nuevoId("rm") }],
              }));
              avisar("Mes guardado (solo en esta demo).");
            }}
            onGuardarHoras={(remuneracionId, lineas) => {
              setDatos((d) => ({
                ...d,
                horas: [
                  ...d.horas.filter((h) => h.remuneracionId !== remuneracionId),
                  ...lineas.map((l) => ({ ...l, id: nuevoId("h"), remuneracionId })),
                ],
              }));
              avisar("Horas guardadas (solo en esta demo).");
            }}
          />
        ) : null}
      </div>
    </main>
  );
}
