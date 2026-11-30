"use client";

import { Fragment, useState } from "react";
import { ChevronDown, TriangleAlert } from "lucide-react";
import { EtiquetaFaltaBadge } from "@/components/emergencias/evento-consolidado/ui/EtiquetaFaltaBadge";
import {
  TIPO_DOCUMENTO_LABEL,
  TIPO_GASTO_LABEL,
  TIPOS_GASTO,
  detalleReparto,
  nombresReparto,
  type GastoContingencia,
  type TipoGasto,
} from "@/lib/contingencias/gastos";
import { alertasDeGasto, textoCuota, type Alerta } from "@/lib/contingencias/alertas";
import type { DatosDocumento } from "@/lib/contingencias/leerDocumento";
// quienPaga (propuesta)
import { SelectorQuienPaga } from "@/components/contingencias/SelectorQuienPaga";
import { HistorialGasto } from "@/components/contingencias/HistorialGasto";
import { FUNCION_QUIEN_PAGA, pagadorDe, type Pagador } from "@/lib/contingencias/quienPaga";
import { formatFechaCl, formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

export type TipoAdjunto = "documento" | "cotizacion";

/** Se llama al elegir un PDF para un gasto ya registrado (ej. la factura que llegó después). */
/** `lectura`: datos leídos de la factura en PDF (null si no se pudo leer; undefined si no se intentó). */
export type OnAdjuntar = (
  gastoId: string,
  tipo: TipoAdjunto,
  archivo: File,
  lectura?: DatosDocumento | null,
) => void | Promise<void>;

type Props = {
  gastos: GastoContingencia[];
  tipo: TipoGasto;
  onCambiarTipo: (tipo: TipoGasto) => void;
  onAdjuntar?: OnAdjuntar;
  /** Alertas de la contingencia (se muestran en la fila y en el panel). */
  alertas?: Alerta[];
  /** Gasto abierto, si lo controla la ficha (para "Ver gasto" desde Revisar). */
  abierto?: string | null;
  onAbrir?: (gastoId: string | null) => void;
  /** quienPaga (propuesta): si viene, el panel permite elegir quién paga. */
  onCambiarPagador?: (gastoId: string, pagador: Pagador) => void;
};

/** Bloque 2: detalle por tipo de gasto, con pestañas. Cada fila se abre para ver su detalle. */
export function DetalleGastos({
  gastos,
  tipo,
  onCambiarTipo,
  onAdjuntar,
  alertas = [],
  abierto: abiertoControlado,
  onAbrir,
  onCambiarPagador,
}: Props) {
  const [abiertoLocal, setAbiertoLocal] = useState<string | null>(null);
  const abierto = abiertoControlado !== undefined ? abiertoControlado : abiertoLocal;
  const setAbierto = (v: string | null | ((actual: string | null) => string | null)) => {
    const nuevo = typeof v === "function" ? v(abierto) : v;
    if (onAbrir) onAbrir(nuevo);
    else setAbiertoLocal(nuevo);
  };
  const delTipo = gastos.filter((g) => g.tipo === tipo);
  const totales = delTipo.reduce(
    (acc, g) => ({
      neto: acc.neto + g.valorNeto,
      iva: acc.iva + g.valorIva,
      total: acc.total + g.valorTotal,
    }),
    { neto: 0, iva: 0, total: 0 },
  );
  const conDocumento = tipo !== "personal";
  const conCotizacion = tipo === "contratista";
  const columnas = 6 + (conDocumento ? 1 : 0) + (conCotizacion ? 1 : 0);

  function alternar(id: string) {
    setAbierto((actual) => (actual === id ? null : id));
  }

  return (
    <section id="detalle-gastos" aria-labelledby="detalle-titulo" className="flex scroll-mt-4 flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="detalle-titulo" className="text-base font-semibold">
          Detalle por tipo de gasto
        </h2>
        <p className="text-xs text-muted-foreground">Toca un gasto para ver su reparto y documentos</p>
      </div>

      <div role="tablist" aria-label="Tipo de gasto" className="flex flex-wrap gap-2">
        {TIPOS_GASTO.map((t) => {
          const n = gastos.filter((g) => g.tipo === t).length;
          const activo = t === tipo;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={activo}
              onClick={() => {
                setAbierto(null);
                onCambiarTipo(t);
              }}
              className={cn(
                "min-h-[44px] rounded-full border px-4 text-sm font-medium",
                activo
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50",
              )}
            >
              {TIPO_GASTO_LABEL[t]} <span className="opacity-70">({n})</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white" role="tabpanel">
        {delTipo.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">No hay gastos de este tipo.</p>
        ) : (
          <>
            {/* Escritorio: tabla */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-xs text-muted-foreground">
                    <th className="w-10 px-2 py-2" aria-label="Abrir detalle" />
                    <th className="px-3 py-2 font-medium">{tipo === "personal" ? "Persona" : "Empresa y detalle"}</th>
                    <th className="px-3 py-2 font-medium">Fecha</th>
                    {conDocumento ? <th className="px-3 py-2 font-medium">Documento</th> : null}
                    {conCotizacion ? <th className="px-3 py-2 font-medium">Cotización</th> : null}
                    <th className="px-3 py-2 text-right font-medium">Neto</th>
                    <th className="px-3 py-2 text-right font-medium">Total</th>
                    <th className="px-4 py-2 font-medium">Reparto</th>
                  </tr>
                </thead>
                <tbody>
                  {delTipo.map((g) => {
                    const esAbierto = abierto === g.id;
                    const idPanel = `gasto-panel-${g.id}`;
                    return (
                      <Fragment key={g.id}>
                        <tr
                          id={`gasto-fila-${g.id}`}
                          onClick={() => alternar(g.id)}
                          className={cn(
                            "cursor-pointer border-b border-zinc-100 align-top hover:bg-zinc-50",
                            esAbierto && "border-b-0 bg-zinc-50",
                          )}
                        >
                          <td className="px-2 py-2">
                            <BotonAbrir
                              abierto={esAbierto}
                              controla={idPanel}
                              etiqueta={g.empresa}
                              onClick={() => alternar(g.id)}
                            />
                          </td>
                          <td className="max-w-[18rem] px-3 py-3">
                            <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                              {g.empresa}
                              <MarcaAlertas n={alertasDeGasto(alertas, g.id).length} />
                            </p>
                            <p className="line-clamp-2 text-xs text-muted-foreground">
                              {g.cuota ? <span className="font-medium text-zinc-700">{textoCuota(g.cuota)} · </span> : null}
                              {g.detalle}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            {g.fecha ? formatFechaCl(g.fecha) : <span className="text-zinc-400">Sin fecha</span>}
                          </td>
                          {conDocumento ? (
                            <td className="px-3 py-3">
                              <DocumentoCompacto g={g} />
                            </td>
                          ) : null}
                          {conCotizacion ? (
                            <td className="px-3 py-3">
                              {g.numeroCotizacion?.trim() ? <span>N° {g.numeroCotizacion}</span> : <EtiquetaFaltaBadge className="text-xs" />}
                            </td>
                          ) : null}
                          <td className="px-3 py-3 text-right tabular-nums">{formatMontoClp(g.valorNeto)}</td>
                          <td className="px-3 py-3 text-right font-medium tabular-nums">{formatMontoClp(g.valorTotal)}</td>
                          <td className="px-4 py-3">
                            <NombresReparto g={g} />
                          </td>
                        </tr>
                        {esAbierto ? (
                          <tr className="border-b border-zinc-200 bg-zinc-50">
                            <td colSpan={columnas} className="px-4 pb-4">
                              <PanelGasto id={idPanel} g={g} onAdjuntar={onAdjuntar} alertas={alertasDeGasto(alertas, g.id)} onCambiarPagador={onCambiarPagador} />
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold">
                    <td className="px-4 py-2" colSpan={columnas - 3}>
                      Total {TIPO_GASTO_LABEL[tipo].toLowerCase()} · {delTipo.length}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMontoClp(totales.neto)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMontoClp(totales.total)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Celular: tarjetas */}
            <ul className="flex flex-col divide-y divide-zinc-100 md:hidden">
              {delTipo.map((g) => {
                const esAbierto = abierto === g.id;
                const idPanel = `gasto-panel-m-${g.id}`;
                return (
                  <li key={g.id} id={`gasto-fila-m-${g.id}`} className={cn(esAbierto && "bg-zinc-50")}>
                    <button
                      type="button"
                      aria-expanded={esAbierto}
                      aria-controls={idPanel}
                      onClick={() => alternar(g.id)}
                      className="flex w-full items-start justify-between gap-3 p-4 text-left"
                    >
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                          {g.empresa}
                          <MarcaAlertas n={alertasDeGasto(alertas, g.id).length} />
                        </span>
                        <span className="line-clamp-2 block text-xs text-muted-foreground">
                          {g.cuota ? <span className="font-medium text-zinc-700">{textoCuota(g.cuota)} · </span> : null}
                          {g.detalle}
                        </span>
                        <span className="mt-2 block">
                          <NombresReparto g={g} />
                        </span>
                      </span>
                      <span className="flex shrink-0 items-start gap-2">
                        <span className="text-right font-semibold tabular-nums">
                          {formatMontoClp(g.valorNeto)}
                          <span className="block text-xs font-normal text-muted-foreground">
                            {g.fecha ? formatFechaCl(g.fecha) : "Sin fecha"}
                          </span>
                        </span>
                        <ChevronDown
                          aria-hidden
                          className={cn("mt-0.5 size-5 text-zinc-500 transition-transform", esAbierto && "rotate-180")}
                        />
                      </span>
                    </button>
                    {esAbierto ? (
                      <div className="px-4 pb-4">
                        <PanelGasto id={idPanel} g={g} onAdjuntar={onAdjuntar} alertas={alertasDeGasto(alertas, g.id)} onCambiarPagador={onCambiarPagador} />
                      </div>
                    ) : null}
                  </li>
                );
              })}
              <li className="flex items-center justify-between bg-zinc-50 p-4 font-semibold">
                <span>Total · {delTipo.length}</span>
                <span className="tabular-nums">{formatMontoClp(totales.neto)} neto</span>
              </li>
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

function BotonAbrir({
  abierto,
  controla,
  etiqueta,
  onClick,
}: {
  abierto: boolean;
  controla: string;
  etiqueta: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={abierto}
      aria-controls={controla}
      aria-label={`${abierto ? "Cerrar" : "Ver"} detalle de ${etiqueta}`}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="flex size-11 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-200"
    >
      <ChevronDown aria-hidden className={cn("size-5 transition-transform", abierto && "rotate-180")} />
    </button>
  );
}

/** Columna Reparto: solo nombres, los 2 primeros y "+N más". */
function NombresReparto({ g }: { g: GastoContingencia }) {
  if (g.repartos.length === 0) {
    return (
      <span className="inline-flex rounded-md bg-zinc-100 px-1.5 py-0.5 text-xs font-medium text-zinc-600">
        Sin repartir
      </span>
    );
  }
  const { visibles, resto } = nombresReparto(g.repartos);
  return (
    <span className="flex flex-wrap gap-1">
      {visibles.map((nombre, i) => (
        <span
          key={`${nombre}-${i}`}
          className={cn(
            "max-w-[11rem] truncate rounded-md px-1.5 py-0.5 text-xs font-medium",
            g.repartos[i]?.recintoId ? "bg-zinc-100" : "bg-sky-50 text-sky-900",
          )}
        >
          {nombre}
        </span>
      ))}
      {resto > 0 ? (
        <span className="rounded-md border border-zinc-200 px-1.5 py-0.5 text-xs font-medium text-zinc-600">
          +{resto} más
        </span>
      ) : null}
    </span>
  );
}

/** Columna Documento en la tabla: número y si tiene PDF. */
function DocumentoCompacto({ g }: { g: GastoContingencia }) {
  return (
    <div className="flex flex-col gap-0.5">
      {g.numeroDocumento?.trim() ? <span>N° {g.numeroDocumento}</span> : <EtiquetaFaltaBadge className="w-fit text-xs" />}
      <span className={cn("text-xs", g.tieneDocumentoAdjunto ? "text-emerald-700" : "font-medium text-[#a4131f]")}>
        {g.tieneDocumentoAdjunto ? "PDF adjunto" : "Sin PDF"}
      </span>
    </div>
  );
}

/** Panel que se abre bajo la fila: reparto por bodega y documentos. */
function MarcaAlertas({ n }: { n: number }) {
  if (n === 0) return null;
  return (
    <span
      title={`${n} alerta${n === 1 ? "" : "s"} para revisar`}
      className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-900"
    >
      <TriangleAlert aria-hidden className="size-3" />
      {n}
      <span className="sr-only"> alerta{n === 1 ? "" : "s"} para revisar</span>
    </span>
  );
}

function PanelGasto({
  id,
  g,
  onAdjuntar,
  alertas,
  onCambiarPagador,
}: {
  id: string;
  g: GastoContingencia;
  onAdjuntar?: OnAdjuntar;
  alertas: Alerta[];
  onCambiarPagador?: (gastoId: string, pagador: Pagador) => void;
}) {
  const d = detalleReparto(g.valorNeto, g.repartos);
  const conDocumento = g.tipo !== "personal";
  const conCotizacion = g.tipo === "contratista";

  return (
    <div
      id={id}
      className="grid gap-4 rounded-lg border border-zinc-200 bg-white p-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      {alertas.length > 0 ? (
        <ul className="flex flex-col gap-1.5 md:col-span-2">
          {alertas.map((a) => (
            <li
              key={a.clave}
              className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
            >
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>{a.mensaje}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            Detalle{g.cuota ? ` · ${textoCuota(g.cuota)}` : ""}
          </p>
          <p className="text-sm">{g.detalle || "—"}</p>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            Neto {formatMontoClp(g.valorNeto)} · IVA {formatMontoClp(g.valorIva)} · Total{" "}
            {formatMontoClp(g.valorTotal)}
          </p>
          {g.notasCorreccion?.length ? (
            <ul className="mt-2 flex flex-col gap-1">
              {g.notasCorreccion.map((n, i) => (
                <li key={i} className="rounded-md bg-violet-50 px-2 py-1 text-xs text-violet-900">
                  {n}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">Reparto por bodega (neto)</p>
            {d.filas.length > 0 ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  d.partesIguales ? "bg-emerald-50 text-emerald-800" : "bg-zinc-100 text-zinc-700",
                )}
              >
                {d.partesIguales
                  ? `Partes iguales entre ${d.filas.length}`
                  : d.filas.length === 1
                    ? "Un solo destino"
                    : "Montos distintos"}
              </span>
            ) : null}
          </div>
          {d.filas.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {g.tipo === "personal"
                ? "El personal no se reparte por bodega."
                : "Este gasto no tiene reparto por bodega."}
            </p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {d.filas.map((f, i) => (
                <li key={`${f.destino}-${i}`} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">
                      {f.destino}
                      {!f.esRecinto ? <span className="ml-1 text-xs text-sky-800">(sin recinto)</span> : null}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      <span className="font-medium">{formatMontoClp(f.monto)}</span>{" "}
                      <span className="text-xs text-muted-foreground">
                        {f.porcentaje.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%
                      </span>
                    </span>
                  </div>
                  <span className="block h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                    <span
                      className={cn("block h-full rounded-full", f.esRecinto ? "bg-[#c8102e]" : "bg-sky-600")}
                      style={{ width: `${Math.min(100, Math.max(0, f.porcentaje))}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {d.filas.length > 0 && d.falta !== 0 ? (
            <p className="mt-2 rounded-md bg-[#fdeced] px-2 py-1 text-xs font-medium text-[#a4131f]">
              {d.falta > 0
                ? `Falta repartir ${formatMontoClp(d.falta)}`
                : `Se repartió ${formatMontoClp(-d.falta)} de más`}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <p className="text-xs font-medium text-muted-foreground">Documentos</p>
        {conDocumento ? (
          <TarjetaDocumento
            titulo={TIPO_DOCUMENTO_LABEL[g.tipoDocumento]}
            numero={g.numeroDocumento}
            adjunto={g.tieneDocumentoAdjunto}
            url={g.documentoUrl}
            textoAdjuntar={g.tipoDocumento === "boleta_honorarios" ? "Adjuntar boleta" : "Adjuntar factura"}
            onElegir={onAdjuntar ? (f) => onAdjuntar(g.id, "documento", f) : undefined}
          />
        ) : (
          <p className="text-sm text-muted-foreground">El costo de personal no lleva factura.</p>
        )}
        {conCotizacion ? (
          <TarjetaDocumento
            titulo="Cotización"
            numero={g.numeroCotizacion}
            monto={g.montoCotizacion}
            adjunto={g.tieneCotizacionAdjunta}
            url={g.cotizacionUrl}
            textoAdjuntar="Adjuntar cotización"
            onElegir={onAdjuntar ? (f) => onAdjuntar(g.id, "cotizacion", f) : undefined}
          />
        ) : null}
      </div>
      {FUNCION_QUIEN_PAGA && onCambiarPagador ? (
        <div className="border-t border-zinc-100 pt-3 md:col-span-2">
          <SelectorQuienPaga valor={pagadorDe(g)} onCambiar={(p) => onCambiarPagador(g.id, p)} />
        </div>
      ) : null}
      {g.historial?.length ? (
        <div className="border-t border-zinc-100 pt-3 md:col-span-2">
          <HistorialGasto historial={g.historial} />
        </div>
      ) : null}
    </div>
  );
}

function TarjetaDocumento({
  titulo,
  numero,
  monto,
  adjunto,
  url,
  textoAdjuntar,
  onElegir,
}: {
  titulo: string;
  numero: string | null;
  monto?: number | null;
  adjunto: boolean;
  url?: string | null;
  textoAdjuntar: string;
  onElegir?: (archivo: File) => void | Promise<void>;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-zinc-200 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">{titulo}</p>
          <p className="text-xs text-muted-foreground">
            {numero?.trim() ? `N° ${numero}` : "Sin número"}
            {monto != null ? ` · ${formatMontoClp(monto)} neto` : ""}
          </p>
        </div>
        {!numero?.trim() ? <EtiquetaFaltaBadge className="text-xs" /> : null}
      </div>
      {adjunto ? (
        url ? (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-emerald-300 bg-emerald-50 px-3 text-sm font-medium text-emerald-800 hover:bg-emerald-100 sm:w-fit"
          >
            Ver PDF
          </a>
        ) : (
          <span className="text-sm font-medium text-emerald-700">PDF adjunto</span>
        )
      ) : onElegir ? (
        <BotonAdjuntar texto={textoAdjuntar} onElegir={onElegir} />
      ) : (
        <span className="text-sm font-medium text-[#a4131f]">Sin PDF</span>
      )}
    </div>
  );
}

/** Botón para subir un PDF (o foto) a un gasto ya registrado. */
export function BotonAdjuntar({
  texto,
  onElegir,
}: {
  texto: string;
  onElegir: (archivo: File) => void | Promise<void>;
}) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <label
        className={cn(
          "inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1 rounded-md border border-dashed border-[#c8102e] px-3 text-sm font-medium text-[#a4131f] hover:bg-[#fdeced] sm:w-fit",
          subiendo && "pointer-events-none opacity-60",
        )}
      >
        <input
          type="file"
          accept="application/pdf,image/*"
          className="sr-only"
          disabled={subiendo}
          onChange={async (e) => {
            const archivo = e.target.files?.[0];
            e.target.value = "";
            if (!archivo) return;
            setError(null);
            setSubiendo(true);
            try {
              await onElegir(archivo);
            } catch (err) {
              setError(err instanceof Error ? err.message : "No se pudo subir el archivo");
            } finally {
              setSubiendo(false);
            }
          }}
        />
        {subiendo ? "Subiendo…" : `+ ${texto}`}
      </label>
      {error ? <span className="text-xs text-[#a4131f]">{error}</span> : null}
    </div>
  );
}
