"use client";

import { useState } from "react";
import { FormularioCotizacion, type CotizacionNueva } from "@/components/contingencias/FormularioCotizacion";
import {
  ESTADO_COTIZACION_LABEL,
  ESTADOS_COTIZACION,
  avanceCotizacion,
  type Cotizacion,
  type EstadoCotizacion,
} from "@/lib/contingencias/cotizaciones";
import { TIPO_GASTO_LABEL, type GastoContingencia, type OpcionDestino } from "@/lib/contingencias/gastos";
import { formatFechaCl, formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

const ORDEN: Record<EstadoCotizacion, number> = { pendiente: 0, aprobada: 1, rechazada: 2 };
const CHIP: Record<EstadoCotizacion, string> = {
  pendiente: "bg-amber-100 text-amber-900",
  aprobada: "bg-emerald-100 text-emerald-900",
  rechazada: "bg-zinc-200 text-zinc-700",
};
const VISIBLES = 6;

type Props = {
  cotizaciones: Cotizacion[];
  gastos: GastoContingencia[];
  destinos: OpcionDestino[];
  onAgregar?: (c: CotizacionNueva, pdf: File | null) => void | Promise<void>;
  onCambiarEstado?: (id: string, estado: EstadoCotizacion) => void;
  textoGuardar?: string;
};

/** Cotizaciones del evento: cuánto se cotizó, cuánto se ha facturado y cuánto falta. */
export function CotizacionesGastos({ cotizaciones, gastos, destinos, onAgregar, onCambiarEstado, textoGuardar }: Props) {
  const [creando, setCreando] = useState(false);
  const [todas, setTodas] = useState(false);
  const ordenadas = [...cotizaciones].sort(
    (a, b) => ORDEN[a.estado] - ORDEN[b.estado] || a.empresa.localeCompare(b.empresa, "es"),
  );
  const visibles = todas ? ordenadas : ordenadas.slice(0, VISIBLES);
  const aprobadas = cotizaciones.filter((c) => c.estado === "aprobada").map((c) => ({ c, a: avanceCotizacion(c, gastos) }));
  const cotizado = aprobadas.reduce((s, x) => s + x.c.montoNeto, 0);
  const facturado = aprobadas.reduce((s, x) => s + x.a.facturado, 0);
  const falta = aprobadas.reduce((s, x) => s + x.a.falta, 0);

  return (
    <section aria-labelledby="cotizaciones-titulo" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="cotizaciones-titulo" className="text-lg font-semibold">
            Cotizaciones
          </h2>
          <p className="text-sm text-muted-foreground">
            {cotizaciones.length} cotizaciones · aprobadas: {formatMontoClp(cotizado)} cotizado,{" "}
            {formatMontoClp(facturado)} facturado,{" "}
            <span className={falta > 0 ? "font-medium text-[#a4131f]" : undefined}>{formatMontoClp(falta)} por facturar</span>{" "}
            (neto)
          </p>
        </div>
        {onAgregar && !creando ? (
          <button
            type="button"
            onClick={() => setCreando(true)}
            className="min-h-[48px] w-full rounded-md border-2 border-[#c8102e] bg-white px-4 text-sm font-medium text-[#c8102e] hover:bg-[#fdeced] sm:w-auto"
          >
            + Agregar cotización
          </button>
        ) : null}
      </div>

      {creando && onAgregar ? (
        <FormularioCotizacion
          destinos={destinos}
          textoGuardar={textoGuardar}
          onCancelar={() => setCreando(false)}
          onGuardar={async (c, pdf) => {
            await onAgregar(c, pdf);
            setCreando(false);
          }}
        />
      ) : null}

      {cotizaciones.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Aún no hay cotizaciones.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {visibles.map((c) => (
            <TarjetaCotizacion key={c.id} c={c} gastos={gastos} onCambiarEstado={onCambiarEstado} />
          ))}
        </ul>
      )}
      {ordenadas.length > VISIBLES ? (
        <button
          type="button"
          onClick={() => setTodas((v) => !v)}
          className="min-h-[44px] w-full rounded-md border border-zinc-300 bg-white px-4 text-sm font-medium hover:bg-zinc-50 sm:w-fit"
        >
          {todas ? "Ver menos" : `Ver las ${ordenadas.length} cotizaciones`}
        </button>
      ) : null}
    </section>
  );
}

function TarjetaCotizacion({
  c,
  gastos,
  onCambiarEstado,
}: {
  c: Cotizacion;
  gastos: GastoContingencia[];
  onCambiarEstado?: (id: string, estado: EstadoCotizacion) => void;
}) {
  const a = avanceCotizacion(c, gastos);
  const bodegas = c.bodegas.map((b) => b.destino);
  return (
    <li className={cn("flex flex-col gap-3 rounded-xl border bg-white p-4", c.estado === "rechazada" ? "border-zinc-200 opacity-75" : "border-zinc-200")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{c.empresa}</p>
          <p className="text-xs text-muted-foreground">
            {c.numero ? `N° ${c.numero}` : "Sin N°"} · {TIPO_GASTO_LABEL[c.tipo]}
            {c.fecha ? ` · ${formatFechaCl(c.fecha)}` : ""} ·{" "}
            {c.pdfUrl ? (
              <a href={c.pdfUrl} target="_blank" rel="noreferrer" className="font-medium text-zinc-900 underline">
                Ver PDF
              </a>
            ) : c.tienePdf ? (
              "con PDF"
            ) : (
              "sin PDF"
            )}
          </p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", CHIP[c.estado])}>
          {ESTADO_COTIZACION_LABEL[c.estado]}
        </span>
      </div>

      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Cotizado</dt>
          <dd className="font-semibold tabular-nums">{formatMontoClp(c.montoNeto)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Facturado</dt>
          <dd className="font-semibold tabular-nums">{formatMontoClp(a.facturado)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{a.deMas > 0 ? "De más" : "Falta"}</dt>
          <dd className={cn("font-semibold tabular-nums", a.deMas > 0 ? "text-amber-800" : a.falta > 0 ? "text-[#a4131f]" : "text-emerald-700")}>
            {formatMontoClp(a.deMas > 0 ? a.deMas : a.falta)}
          </dd>
        </div>
      </dl>
      <div className="h-2 overflow-hidden rounded-full bg-zinc-100" aria-hidden>
        <div className={cn("h-full", a.deMas > 0 ? "bg-amber-500" : "bg-emerald-600")} style={{ width: `${a.porcentaje}%` }} />
      </div>

      {a.facturas.length ? (
        <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
          {a.facturas.map((f) => (
            <li key={f.id} className="flex justify-between gap-2">
              <span className="min-w-0 truncate">
                {f.cuota ? `Cuota ${f.cuota.numero} de ${f.cuota.de} · ` : ""}
                {f.numeroDocumento ? `Factura N° ${f.numeroDocumento}` : "Factura sin N°"}
                {f.tieneDocumentoAdjunto ? "" : " (sin PDF)"}
              </span>
              <span className="shrink-0 tabular-nums">{formatMontoClp(f.valorNeto)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">Sin facturas todavía.</p>
      )}

      {bodegas.length ? (
        <p className="text-xs text-muted-foreground">
          Bodegas: {bodegas.slice(0, 3).join(", ")}
          {bodegas.length > 3 ? ` +${bodegas.length - 3} más` : ""}
        </p>
      ) : null}

      {onCambiarEstado ? (
        <div role="group" aria-label={`Estado de la cotización de ${c.empresa}`} className="grid grid-cols-3 gap-1">
          {ESTADOS_COTIZACION.map((e) => (
            <button
              key={e}
              type="button"
              aria-pressed={c.estado === e}
              onClick={() => onCambiarEstado(c.id, e)}
              className={cn(
                "min-h-[44px] rounded-md border px-1 text-xs font-medium",
                c.estado === e ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white hover:bg-zinc-50",
              )}
            >
              {ESTADO_COTIZACION_LABEL[e]}
            </button>
          ))}
        </div>
      ) : null}
    </li>
  );
}
