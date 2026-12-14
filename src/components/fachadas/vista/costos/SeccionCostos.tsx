"use client";

/**
 * Sección "Costos" de Imagen › Fachadas (metodología de la planilla de Pablo):
 * período, indicadores (total, proveedores, materiales, remuneración, costo por m²) y las pestañas
 * Resumen / Proveedores - Mano de obra / Materiales / Hojalatería / Facturas y repartos / Remuneración Bodetek.
 * La usan la vista real y la demo (/dev/fachadas-costos). Sin `acciones`, solo muestra.
 */

import { useMemo, useState } from "react";
import { EditorReparto, type OpcionIntervencion } from "@/components/fachadas/vista/costos/EditorReparto";
import { PanelLiquidaciones } from "@/components/fachadas/vista/costos/PanelLiquidaciones";
import type { DatosLiquidacion } from "@/lib/fachadas/vista/guardarReal";
import type { RemuneracionMes } from "@/lib/fachadas/vista/planillaCostos";
import {
  IndicadoresCostosVista,
  TablaResumen,
  TablaHojalateria,
  TablaServicio,
  TablaSuministro,
} from "@/components/fachadas/vista/costos/TablasCostos";
import { esFacturaOBoleta, textoHojalateriaTipo } from "@/lib/fachadas/vista/costos";
import { formatoFecha, formatoPesos, nombreFachada } from "@/lib/fachadas/vista/logica";
import {
  indicadoresCostos,
  leerM2,
  listadosCostos,
  partesDocumento,
  posiblesRepetidas,
  repartoNoCuadra,
  GRUPO_COSTO_LABEL,
  REMUNERACION_LABEL,
  type DatosCostos,
  type LineaReparto,
} from "@/lib/fachadas/vista/planillaCostos";
import { anioDe, rangoPeriodo, textoPeriodo, ultimos12Meses, type PeriodoReporte } from "@/lib/fachadas/vista/reportes";
import { textoError } from "@/lib/fachadas/errorConexion";

/** "servicio" = Proveedores - Mano de obra; "suministro" = Materiales (se mantienen los nombres de los links). */
export type Pestana = "resumen" | "servicio" | "suministro" | "hojalateria" | "facturas" | "remuneracion";

export type AccionesCostos = {
  guardarReparto: (documentoId: string, lineas: LineaReparto[]) => Promise<void>;
  quitarReparto: (documentoId: string) => Promise<void>;
  guardarM2: (intervencionId: string, m2: number | null) => Promise<void>;
  /** Liquidaciones por maestro (Gerente General y Administrador). */
  guardarMaestro: (nombre: string, id?: string) => Promise<void>;
  activarMaestro: (id: string, activo: boolean) => Promise<void>;
  guardarLiquidacion: (datos: DatosLiquidacion, archivo: File | null, id?: string, archivoAnterior?: string | null) => Promise<void>;
  borrarLiquidacion: (liquidacion: RemuneracionMes) => Promise<void>;
  guardarHoras: (liquidacionId: string, lineas: { intervencionId: string; horas: number }[]) => Promise<void>;
  /** Enlace temporal al PDF privado de una liquidación. */
  abrirPdf: (path: string) => Promise<string>;
};

const SELECT = "h-11 rounded-md border border-neutral-300 bg-white px-3 text-sm";

export function SeccionCostos({
  datos,
  hoy,
  verRemuneracion,
  puedeEditar,
  puedeBorrar,
  nombreProveedor,
  acciones,
  pestanaInicial = null,
  aviso: avisoExterno,
  onDescargarExcel,
  liquidacionesDisponible = false,
}: {
  /** Botón "Descargar Excel" con el período elegido. */
  onDescargarExcel?: (periodo: PeriodoReporte) => Promise<void>;
  /** Para quien no ve la remuneración, remuneraciones y horas vienen vacías (la base no las entrega). */
  datos: DatosCostos;
  hoy: string;
  /** Gerente General y Administrador. */
  verRemuneracion: boolean;
  /** Repartir facturas y cambiar m² trabajados. */
  puedeEditar: boolean;
  /** Dejar una factura sin repartir o quitar destinos (Gerente General y Administrador). */
  puedeBorrar: boolean;
  nombreProveedor: (id: string | null) => string | null;
  /** Sin esto, solo se muestra (sin botones para guardar). */
  acciones?: AccionesCostos;
  /** Pestaña abierta al entrar; null = ninguna (solo las tarjetas). */
  pestanaInicial?: Pestana | null;
  /** Mensaje extra arriba (ej. "SQL sin aplicar"). */
  aviso?: string | null;
  /** true si están las tablas de liquidaciones (SQL 20261215120000). */
  liquidacionesDisponible?: boolean;
}) {
  const anio = anioDe(hoy);
  const [periodo, setPeriodo] = useState<PeriodoReporte>({ tipo: "anio", anio });
  const [rango, setRango] = useState({ desde: `${anio}-01-01`, hasta: hoy });
  const [modoRango, setModoRango] = useState(false);
  const [pestana, setPestana] = useState<Pestana | null>(pestanaInicial);
  const [repartiendo, setRepartiendo] = useState<string | null>(null);
  const [editandoM2, setEditandoM2] = useState<{ id: string; texto: string; error: string | null } | null>(null);
  const [buscar, setBuscar] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [preparandoExcel, setPreparandoExcel] = useState(false);
  const [errorExcel, setErrorExcel] = useState<string | null>(null);

  async function descargarExcel() {
    if (!onDescargarExcel) return;
    setErrorExcel(null);
    setPreparandoExcel(true);
    try {
      await onDescargarExcel(periodo);
    } catch (e) {
      setErrorExcel(e instanceof Error ? `No se pudo generar el Excel: ${e.message}` : "No se pudo generar el Excel.");
    } finally {
      setPreparandoExcel(false);
    }
  }

  const { desde, hasta } = rangoPeriodo(periodo);
  const op = { desde, hasta, hoy, verRemuneracion, nombreProveedor };
  const ind = useMemo(() => indicadoresCostos(datos, op), [datos, desde, hasta, hoy, verRemuneracion, nombreProveedor]); // eslint-disable-line react-hooks/exhaustive-deps
  const listados = useMemo(() => listadosCostos(datos, op), [datos, desde, hasta, hoy, verRemuneracion, nombreProveedor]); // eslint-disable-line react-hooks/exhaustive-deps
  const repetidas = useMemo(() => posiblesRepetidas(datos.documentosCosto, datos.repartos), [datos.documentosCosto, datos.repartos]);
  const pestanaActual: Pestana | null = pestana === "remuneracion" && !verRemuneracion ? null : pestana;

  const fachadaPorCodigo = useMemo(() => new Map(datos.fachadas.map((f) => [f.codigo, f])), [datos.fachadas]);
  const intervencionPorId = useMemo(() => new Map(datos.intervenciones.map((i) => [i.id, i])), [datos.intervenciones]);
  const codigoDe = (id: string) => intervencionPorId.get(id)?.codigo ?? "?";
  const etiqueta = (id: string) => {
    const i = intervencionPorId.get(id);
    if (!i) return "Intervención";
    const f = fachadaPorCodigo.get(i.codigo);
    return `${i.codigo} · ${f ? nombreFachada(f) : ""} · desde ${formatoFecha(i.fechaInicio)}`;
  };
  const opciones: OpcionIntervencion[] = useMemo(
    () =>
      [...datos.intervenciones]
        .sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true }) || b.fechaInicio.localeCompare(a.fechaInicio))
        .map((i) => ({ id: i.id, etiqueta: etiqueta(i.id) })),
    [datos.intervenciones, fachadaPorCodigo], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Facturas y boletas de las intervenciones del listado (o todas si se busca por N°).
  const enListado = new Set(listados.resumen.map((f) => f.intervencionId));
  const textoBuscar = buscar.trim().toLowerCase();
  const facturas = datos.documentosCosto
    .filter(esFacturaOBoleta)
    .filter((d) =>
      textoBuscar
        ? (d.numero ?? "").toLowerCase().includes(textoBuscar) ||
          (nombreProveedor(d.proveedorId) ?? "").toLowerCase().includes(textoBuscar)
        : enListado.has(d.intervencionId) || partesDocumento(d, datos.repartos).some((p) => p.intervencionId && enListado.has(p.intervencionId)),
    )
    .sort((a, b) => (a.fecha ?? "").localeCompare(b.fecha ?? "") || a.id.localeCompare(b.id));
  const descuadradas = datos.documentosCosto.filter((d) => repartoNoCuadra(d, datos.repartos) != null);
  // Hojalatería sin indicar si es servicio o materiales (es solo un dato: igual suma en Hojalatería).
  const hojaSinIndicar = datos.documentosCosto
    .filter((d) => d.categoria === "hojalateria" && d.hojalateriaTipo == null)
    .sort((a, b) => codigoDe(a.intervencionId).localeCompare(codigoDe(b.intervencionId), "es", { numeric: true }) || (a.fecha ?? "").localeCompare(b.fecha ?? ""));
  const docRepartiendo = datos.documentosCosto.find((d) => d.id === repartiendo) ?? null;

  async function ejecutar(accion: () => Promise<void>, aviso: string, alTerminar?: () => void): Promise<boolean> {
    setError(null);
    setOk(null);
    setOcupado(true);
    try {
      await accion();
      alTerminar?.();
      setOk(aviso);
      return true;
    } catch (e) {
      setError(textoError(e, "No se pudo guardar."));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const PESTANAS: { id: Pestana; texto: string }[] = [
    { id: "resumen", texto: "Resumen" },
    { id: "servicio", texto: GRUPO_COSTO_LABEL.mano_obra },
    { id: "suministro", texto: GRUPO_COSTO_LABEL.materiales },
    { id: "hojalateria", texto: GRUPO_COSTO_LABEL.hojalateria },
    { id: "facturas", texto: "Facturas y repartos" },
    ...(verRemuneracion ? [{ id: "remuneracion" as const, texto: REMUNERACION_LABEL }] : []),
  ];

  const opcionPeriodo = modoRango
    ? "rango"
    : periodo.tipo === "ultimos12"
      ? "12m"
      : periodo.tipo === "anio" && periodo.anio === anio - 1
        ? "anterior"
        : periodo.tipo === "anio" && periodo.anio === anio
          ? "este"
          : "rango";

  return (
    <section aria-label="Costos" className="space-y-3 rounded-xl border border-[#e6e3de] bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Costos</h2>
          <p className="text-sm text-neutral-600">{textoPeriodo(periodo)}</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Período</span>
            <select
              className={SELECT}
              value={opcionPeriodo}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "rango") {
                  setModoRango(true);
                  return;
                }
                setModoRango(false);
                setPeriodo(v === "12m" ? ultimos12Meses(hoy) : { tipo: "anio", anio: v === "anterior" ? anio - 1 : anio });
              }}
            >
              <option value="este">Este año ({anio})</option>
              <option value="anterior">Año anterior ({anio - 1})</option>
              <option value="12m">Últimos 12 meses</option>
              <option value="rango">Desde / hasta…</option>
            </select>
          </label>
          {modoRango ? (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (rango.desde && rango.hasta) setPeriodo({ tipo: "rango", ...rango });
              }}
            >
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Desde</span>
                <input type="date" className={SELECT} value={rango.desde} onChange={(e) => setRango((r) => ({ ...r, desde: e.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Hasta</span>
                <input type="date" className={SELECT} value={rango.hasta} onChange={(e) => setRango((r) => ({ ...r, hasta: e.target.value }))} />
              </label>
              <button type="submit" className="min-h-11 rounded-md border border-neutral-300 px-4 text-sm">
                Aplicar
              </button>
            </form>
          ) : null}
          {onDescargarExcel ? (
            <button
              type="button"
              onClick={() => void descargarExcel()}
              disabled={preparandoExcel}
              className="min-h-11 rounded-md bg-[#1d6f42] px-4 text-sm font-medium text-white disabled:opacity-60"
            >
              {preparandoExcel ? "Preparando…" : "Descargar Excel"}
            </button>
          ) : null}
        </div>
      </div>
      {errorExcel ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {errorExcel}
        </p>
      ) : null}

      {avisoExterno ? (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">{avisoExterno}</p>
      ) : null}

      <IndicadoresCostosVista ind={ind} mostrarCostoM2 />
      <p className="text-xs text-neutral-500">
        Las tarjetas suman las {ind.intervenciones} intervenciones que terminaron en el período. El costo sale de facturas y
        boletas (con sus repartos); si una intervención no tiene, se usa lo escrito a mano (estimado).
      </p>

      {repetidas.length ? (
        <details className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <summary className="cursor-pointer font-semibold">
            Revisar: {repetidas.length} posible{repetidas.length === 1 ? "" : "s"} factura{repetidas.length === 1 ? "" : "s"} repetida
            {repetidas.length === 1 ? "" : "s"}
          </summary>
          <p className="mt-1">
            Mismo N° y proveedor en varias intervenciones, sin reparto. Si se dividió a mano, está bien; si se subió el monto
            completo dos veces, conviene dejar una sola y repartirla. El sistema no cambia nada solo.
          </p>
          <ul className="mt-2 list-disc pl-5">
            {repetidas.map((r) => (
              <li key={`${r.proveedorId}-${r.numero}`}>
                Factura N° {r.numero} · {nombreProveedor(r.proveedorId) ?? "sin proveedor"} · en{" "}
                {r.intervencionIds.map(codigoDe).join(", ")} · suma {formatoPesos(r.suma)}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {hojaSinIndicar.length ? (
        <details className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
          <summary className="cursor-pointer font-semibold">
            {hojaSinIndicar.length} documento{hojaSinIndicar.length === 1 ? "" : "s"} de hojalatería sin indicar si{" "}
            {hojaSinIndicar.length === 1 ? "es" : "son"} servicio o materiales
          </summary>
          <p className="mt-1">
            Suman igual en Hojalatería; el dato solo dice qué fue. Si alguno es de materiales (planchas de zinc, zincalum,
            PV4…), ábrelo en la ficha de su fachada › «Editar» y marca «Materiales».
          </p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-sky-900">
                  <th className="px-2 py-1">Fachada</th>
                  <th className="px-2 py-1">Proveedor</th>
                  <th className="px-2 py-1">Documento</th>
                  <th className="px-2 py-1">Fecha</th>
                  <th className="px-2 py-1 text-right">Monto neto</th>
                </tr>
              </thead>
              <tbody>
                {hojaSinIndicar.map((d) => (
                  <tr key={d.id} className="border-t border-sky-100">
                    <td className="px-2 py-1 font-medium">{codigoDe(d.intervencionId)}</td>
                    <td className="px-2 py-1">{nombreProveedor(d.proveedorId) ?? "—"}</td>
                    <td className="px-2 py-1">
                      {d.tipo === "cotizacion" ? "Cotización" : d.tipo === "boleta" ? "Boleta" : "Factura"} N° {d.numero ?? "s/N°"}
                    </td>
                    <td className="px-2 py-1">{formatoFecha(d.fecha)}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{formatoPesos(d.valorNeto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}

      {descuadradas.length ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {descuadradas.length === 1 ? "Una factura repartida no cuadra" : `${descuadradas.length} facturas repartidas no cuadran`} con
          su neto (N° {descuadradas.map((d) => d.numero ?? "s/N°").join(", ")}). Revísalas en «Facturas y repartos».
        </p>
      ) : null}

      <nav aria-label="Hojas de costos" className="flex flex-wrap gap-1 border-b border-neutral-200">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={pestanaActual === p.id}
            onClick={() => setPestana((actual) => (actual === p.id ? null : p.id))}
            className={`-mb-px min-h-11 rounded-t-md border px-4 text-sm ${
              pestanaActual === p.id ? "border-neutral-200 border-b-white bg-white font-semibold" : "border-transparent text-neutral-600"
            }`}
          >
            {p.texto}
          </button>
        ))}
      </nav>
      {pestanaActual == null ? (
        <p className="text-xs text-neutral-500">Elige una pestaña para ver el detalle (como las hojas de la planilla de Pablo).</p>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {ok && !error ? (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {ok}
        </p>
      ) : null}

      {pestanaActual === "resumen" ? (
        <div className="space-y-2">
          <p className="text-sm text-neutral-600">
            Como la hoja RESUMEN: costo de cada trabajo = mano de obra + materiales + hojalatería
            {verRemuneracion ? " + remuneración Bodetek" : ""}.
          </p>
          <TablaResumen filas={listados.resumen} verRemuneracion={verRemuneracion} />
        </div>
      ) : null}

      {pestanaActual === "servicio" ? (
        <div className="space-y-2">
          <p className="text-sm text-neutral-600">
            Como la hoja SERVICIO: mano de obra de contratistas, sin hojalatería. Una fila por factura (las de 50% van
            seguidas). Valor m² = cotización de mano de obra ÷ m².
          </p>
          {editandoM2 && acciones ? (
            <form
              className="flex flex-wrap items-end gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                const r = leerM2(editandoM2.texto);
                if (!r.ok) {
                  setEditandoM2({ ...editandoM2, error: r.mensaje });
                  return;
                }
                void ejecutar(() => acciones.guardarM2(editandoM2.id, r.valor), "m² guardados.", () => setEditandoM2(null));
              }}
            >
              <label className="block text-sm">
                <span className="mb-1 block font-medium">m² trabajados de {etiqueta(editandoM2.id)}</span>
                <input
                  autoFocus
                  inputMode="decimal"
                  className="h-10 w-48 rounded-md border border-neutral-300 bg-white px-2 text-sm"
                  value={editandoM2.texto}
                  placeholder="Vacío = m² de la fachada"
                  onChange={(e) => setEditandoM2({ ...editandoM2, texto: e.target.value, error: null })}
                />
              </label>
              <button type="submit" disabled={ocupado} className="min-h-10 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white disabled:opacity-50">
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
            onCambiarM2={
              acciones && puedeEditar
                ? (id) => {
                    const i = intervencionPorId.get(id);
                    setEditandoM2({
                      id,
                      texto: i?.m2Trabajados ? new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 }).format(i.m2Trabajados) : "",
                      error: null,
                    });
                  }
                : undefined
            }
          />
        </div>
      ) : null}

      {pestanaActual === "suministro" ? (
        <div className="space-y-2">
          <p className="text-sm text-neutral-600">
            Como la hoja SUMINISTRO: materiales, sin hojalatería. Una fila por factura (más cómodo para el Excel). Las facturas
            repartidas muestran qué parte le toca a cada trabajo.
          </p>
          <TablaSuministro filas={listados.suministro} />
        </div>
      ) : null}

      {pestanaActual === "hojalateria" ? (
        <div className="space-y-2">
          <p className="text-sm text-neutral-600">
            Todos los documentos de hojalatería, sean servicio o materiales (planchas, zincalum, PV4…). Una fila por factura o
            boleta; solo los trabajos que tienen hojalatería.
          </p>
          <TablaHojalateria filas={listados.hojalateria} />
        </div>
      ) : null}

      {pestanaActual === "facturas" ? (
        <div className="space-y-3">
          <p className="text-sm text-neutral-600">
            Facturas y boletas de los trabajos del período. Una factura sin reparto cuenta 100% para la intervención donde se
            subió. Para dividirla (ej. pinturas para tres fachadas), usa <strong>Repartir</strong>.
          </p>
          <label className="block max-w-sm text-sm">
            <span className="mb-1 block font-medium">Buscar factura (N° o proveedor, en todos los períodos)</span>
            <input className="h-10 w-full rounded-md border border-neutral-300 px-2 text-sm" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          </label>
          {docRepartiendo && acciones ? (
            <EditorReparto
              key={docRepartiendo.id}
              documento={docRepartiendo}
              proveedor={nombreProveedor(docRepartiendo.proveedorId) ?? "Sin proveedor"}
              opciones={opciones}
              iniciales={datos.repartos
                .filter((r) => r.documentoId === docRepartiendo.id)
                .map((r) => ({ intervencionId: r.intervencionId, detalleFuera: r.detalleFuera, montoNeto: r.montoNeto }))}
              onGuardar={(lineas) =>
                void ejecutar(() => acciones.guardarReparto(docRepartiendo.id, lineas), "Reparto guardado.", () => setRepartiendo(null))
              }
              onQuitar={
                puedeBorrar
                  ? () => {
                      if (!window.confirm("¿Dejar esta factura sin repartir? Volverá a contar 100% para la intervención donde se subió.")) return;
                      void ejecutar(
                        () => acciones.quitarReparto(docRepartiendo.id),
                        "La factura quedó sin repartir (100% a su intervención).",
                        () => setRepartiendo(null),
                      );
                    }
                  : undefined
              }
              onCerrar={() => setRepartiendo(null)}
            />
          ) : null}
          {facturas.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#e6e3de] px-3 py-6 text-center text-sm text-neutral-500">
              No hay facturas ni boletas {textoBuscar ? "que coincidan" : "en los trabajos del período"}.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-neutral-600">
                    {["N°", "Tipo", "Proveedor", "Subida en", "Fecha", "Neto", "Reparto", ""].map((t, i) => (
                      <th key={i} className={`border-b border-neutral-200 bg-neutral-50 px-2 py-2 ${t === "Neto" ? "text-right" : ""}`}>
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {facturas.map((d) => {
                    const partes = partesDocumento(d, datos.repartos);
                    const repartida = partes[0]?.repartido;
                    const falta = repartoNoCuadra(d, datos.repartos);
                    return (
                      <tr key={d.id} className={repartiendo === d.id ? "bg-violet-50" : ""}>
                        <td className="border-b border-neutral-100 px-2 py-2 font-medium">{d.numero ?? "s/N°"}</td>
                        <td className="border-b border-neutral-100 px-2 py-2">
                          {d.categoria === "materiales"
                            ? "Materiales"
                            : d.categoria === "hojalateria"
                              ? `Hojalatería · ${textoHojalateriaTipo(d)}`
                              : "Servicio"}
                          {d.tipo === "boleta" ? " (boleta)" : ""}
                        </td>
                        <td className="border-b border-neutral-100 px-2 py-2">{nombreProveedor(d.proveedorId) ?? "—"}</td>
                        <td className="border-b border-neutral-100 px-2 py-2">{codigoDe(d.intervencionId)}</td>
                        <td className="border-b border-neutral-100 px-2 py-2">{formatoFecha(d.fecha)}</td>
                        <td className="border-b border-neutral-100 px-2 py-2 text-right tabular-nums">{formatoPesos(d.valorNeto)}</td>
                        <td className="border-b border-neutral-100 px-2 py-2 text-xs">
                          {repartida ? (
                            <ul>
                              {partes.map((p, k) => (
                                <li key={k}>
                                  {p.intervencionId ? codigoDe(p.intervencionId) : `Fuera de Fachadas (${p.detalleFuera})`}:{" "}
                                  {formatoPesos(p.monto)}
                                </li>
                              ))}
                              {falta != null ? (
                                <li className="font-semibold text-red-700">
                                  No cuadra: {falta > 0 ? `falta ${formatoPesos(falta)}` : `sobra ${formatoPesos(-falta)}`}
                                </li>
                              ) : null}
                            </ul>
                          ) : (
                            <span className="text-neutral-500">Sin repartir (100% a {codigoDe(d.intervencionId)})</span>
                          )}
                        </td>
                        <td className="border-b border-neutral-100 px-2 py-2 text-right">
                          {acciones && puedeEditar ? (
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() => {
                                setError(null);
                                setOk(null);
                                setRepartiendo(d.id);
                              }}
                              className="min-h-10 rounded-md border border-neutral-300 px-3 text-sm disabled:opacity-50"
                            >
                              {repartida ? "Editar reparto" : "Repartir"}
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {pestanaActual === "remuneracion" ? (
        <PanelLiquidaciones
          liquidaciones={datos.remuneraciones}
          horas={datos.horas}
          maestros={datos.maestros ?? []}
          intervenciones={datos.intervenciones}
          opciones={opciones}
          etiquetaIntervencion={etiqueta}
          disponible={liquidacionesDisponible}
          onAbrirPdf={acciones?.abrirPdf}
          acciones={
            acciones && liquidacionesDisponible
              ? {
                  guardarMaestro: (nombre, id) => ejecutar(() => acciones.guardarMaestro(nombre, id), "Maestro guardado."),
                  activarMaestro: (id, activo) =>
                    ejecutar(() => acciones.activarMaestro(id, activo), activo ? "Maestro activado." : "Maestro desactivado."),
                  guardarLiquidacion: (d, archivo, id, anterior) =>
                    ejecutar(() => acciones.guardarLiquidacion(d, archivo, id, anterior), "Liquidación guardada."),
                  borrarLiquidacion: puedeBorrar
                    ? (l) => ejecutar(() => acciones.borrarLiquidacion(l), "Liquidación borrada.")
                    : undefined,
                  guardarHoras: (liquidacionId, lineas) =>
                    ejecutar(() => acciones.guardarHoras(liquidacionId, lineas), "Horas guardadas."),
                }
              : undefined
          }
        />
      ) : null}
    </section>
  );
}
