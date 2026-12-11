"use client";

/**
 * Costos de Fachadas con la metodología de la planilla de Pablo: indicadores y las hojas
 * SERVICIO, SUMINISTRO y RESUMEN en pantalla (mismas columnas; listas para el Excel).
 * Solo presentación: los cálculos están en lib/fachadas/vista/planillaCostos.ts.
 */

import type { ReactNode } from "react";
import { formatoFecha, formatoM2, formatoPesos } from "@/lib/fachadas/vista/logica";
import {
  ORIGEN_M2_LABEL,
  type FilaResumen,
  type FilaServicio,
  type FilaSuministro,
  totalesResumen,
  type IndicadoresCostos,
  type TotalesResumen,
} from "@/lib/fachadas/vista/planillaCostos";

const TABLA = "w-full min-w-[900px] text-left text-sm";
const TH = "border-b border-neutral-200 bg-neutral-50 px-2 py-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-600";
const TD = "border-b border-neutral-100 px-2 py-2 align-top";
const NUM = "text-right tabular-nums";

function Tarjeta({ titulo, valor, detalle, destacada }: { titulo: string; valor: string; detalle?: ReactNode; destacada?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${destacada ? "border-neutral-900 bg-neutral-900 text-white" : "border-[#e6e3de] bg-white"}`}>
      <p className={`text-xs font-medium uppercase tracking-wide ${destacada ? "text-neutral-300" : "text-neutral-500"}`}>{titulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{valor}</p>
      {detalle ? <p className={`mt-1 text-xs ${destacada ? "text-neutral-300" : "text-neutral-500"}`}>{detalle}</p> : null}
    </div>
  );
}

/** Costo total, Proveedores, Materiales y Remuneración (esta última solo para Gerente General y Administrador). */
export function IndicadoresCostosVista({ ind, mostrarCostoM2 = false }: { ind: IndicadoresCostos; mostrarCostoM2?: boolean }) {
  const verRem = ind.remuneracion != null;
  const columnas = (verRem ? 4 : 3) + (mostrarCostoM2 ? 1 : 0);
  return (
    <div className={`grid grid-cols-2 gap-3 ${columnas === 5 ? "lg:grid-cols-5" : columnas === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
      <Tarjeta
        destacada
        titulo="Costo total"
        valor={formatoPesos(ind.costoTotal)}
        detalle={
          verRem
            ? "Proveedores + materiales + remuneración"
            : "Proveedores + materiales (sin remuneración del personal)"
        }
      />
      <Tarjeta titulo="Costo proveedores" valor={formatoPesos(ind.proveedores)} detalle="Servicios y hojalatería" />
      <Tarjeta
        titulo="Costo materiales"
        valor={formatoPesos(ind.materiales)}
        detalle={ind.estimado ? `Incluye ${formatoPesos(ind.estimado)} estimado (sin facturas)` : "Según facturas y repartos"}
      />
      {verRem ? (
        <Tarjeta
          titulo="Remuneración personal Bodetek"
          valor={formatoPesos(ind.remuneracion ?? 0)}
          detalle="Horas en fachadas × valor hora"
        />
      ) : null}
      {mostrarCostoM2 ? (
        <Tarjeta
          titulo="Costo por m²"
          valor={ind.costoPorM2 != null ? formatoPesos(ind.costoPorM2) : "Sin dato"}
          detalle="Costo total ÷ m² de las fachadas con trabajos terminados"
        />
      ) : null}
    </div>
  );
}

function Pendiente() {
  return <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">PENDIENTE</span>;
}

function Termino({ texto, fecha }: { texto: string; fecha: string | null }) {
  if (fecha) return <>{formatoFecha(fecha)}</>;
  return <span className="text-[11px] font-semibold text-blue-700">{texto}</span>;
}

function Fachada({ f }: { f: { codigo: string; fachada: string; empresa: string } }) {
  return (
    <>
      <span className="font-semibold">{f.codigo}</span> <span className="text-neutral-600">{f.fachada}</span>
      {f.empresa ? <span className="block text-xs text-neutral-500">{f.empresa}</span> : null}
    </>
  );
}

function Contenedor({ children, vacio }: { children: ReactNode; vacio: boolean }) {
  if (vacio) {
    return (
      <p className="rounded-lg border border-dashed border-[#e6e3de] px-3 py-6 text-center text-sm text-neutral-500">
        No hay intervenciones que empiecen o terminen en el período.
      </p>
    );
  }
  return <div className="overflow-x-auto rounded-lg border border-neutral-200">{children}</div>;
}

/** Hoja SERVICIO: una fila por factura de servicio (las de 50% van en filas seguidas). */
export function TablaServicio({
  filas,
  onCambiarM2,
}: {
  filas: FilaServicio[];
  /** Si viene, muestra "Cambiar" en los m² (m² trabajados). */
  onCambiarM2?: (intervencionId: string) => void;
}) {
  return (
    <Contenedor vacio={!filas.length}>
      <table className={TABLA}>
        <thead>
          <tr>
            <th className={TH}>Ítem</th>
            <th className={TH}>ID fachada</th>
            <th className={TH}>Orientación</th>
            <th className={`${TH} text-right`}>m²</th>
            <th className={TH}>Inicio</th>
            <th className={TH}>Término</th>
            <th className={TH}>Proveedor</th>
            <th className={TH}>Cotización N°</th>
            <th className={`${TH} text-right`}>Neto cotización</th>
            <th className={`${TH} text-right`}>Valor m²</th>
            <th className={TH}>N° factura</th>
            <th className={`${TH} text-right`}>Neto factura</th>
            <th className={TH}>Observaciones</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={`${f.intervencionId}-${i}`} className={f.primera ? "" : "bg-neutral-50/60"}>
              {f.primera ? (
                <>
                  <td className={`${TD} ${NUM}`}>{f.item}</td>
                  <td className={TD}>
                    <Fachada f={f} />
                  </td>
                  <td className={TD}>{f.orientacion || "—"}</td>
                  <td className={`${TD} ${NUM}`}>
                    {f.m2 != null ? formatoM2(f.m2) : "—"}
                    {f.m2Origen ? (
                      <span
                        className={`block text-[11px] ${f.m2Origen === "trabajados" ? "text-blue-700" : f.m2Origen === "estimados" ? "text-amber-800" : "text-neutral-500"}`}
                      >
                        {f.m2Origen === "trabajados" ? "trabajados" : f.m2Origen === "estimados" ? "est. fachada" : "fachada"}
                      </span>
                    ) : null}
                    {onCambiarM2 ? (
                      <button
                        type="button"
                        onClick={() => onCambiarM2(f.intervencionId)}
                        className="mt-0.5 text-[11px] font-medium text-neutral-700 underline"
                        title={f.m2Origen ? ORIGEN_M2_LABEL[f.m2Origen] : undefined}
                      >
                        Cambiar
                      </button>
                    ) : null}
                  </td>
                  <td className={TD}>{formatoFecha(f.fechaInicio)}</td>
                  <td className={TD}>
                    <Termino texto={f.terminoTexto} fecha={f.fechaTermino} />
                  </td>
                </>
              ) : (
                <td className={TD} colSpan={6} aria-label={`Otra factura de ${f.codigo}`} />
              )}
              <td className={TD}>{f.proveedor || "—"}</td>
              <td className={TD}>{f.cotizacionNumero ?? <Pendiente />}</td>
              <td className={`${TD} ${NUM}`}>{f.cotizacionNeto != null ? formatoPesos(f.cotizacionNeto) : "—"}</td>
              <td className={`${TD} ${NUM}`}>{f.valorM2 != null ? formatoPesos(f.valorM2) : "—"}</td>
              <td className={TD}>{f.facturaNumero ?? <Pendiente />}</td>
              <td className={`${TD} ${NUM}`}>{f.facturaNeto != null ? formatoPesos(f.facturaNeto) : "—"}</td>
              <td className={`${TD} max-w-72 text-xs text-neutral-600`}>
                {f.parte ? <span className="block font-medium text-violet-800">{f.parte}</span> : null}
                {f.observaciones}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Contenedor>
  );
}

/** Hoja SUMINISTRO: una fila por factura de materiales (o por su parte, si está repartida). */
export function TablaSuministro({ filas }: { filas: FilaSuministro[] }) {
  return (
    <Contenedor vacio={!filas.length}>
      <table className={TABLA}>
        <thead>
          <tr>
            <th className={TH}>Ítem</th>
            <th className={TH}>ID fachada</th>
            <th className={TH}>Orientación</th>
            <th className={TH}>Inicio</th>
            <th className={TH}>Término</th>
            <th className={`${TH} text-right`}>Total suministros</th>
            <th className={TH}>Proveedor</th>
            <th className={TH}>Detalle</th>
            <th className={TH}>Factura N°</th>
            <th className={`${TH} text-right`}>Valor neto</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={`${f.intervencionId}-${i}`} className={f.primera ? "" : "bg-neutral-50/60"}>
              {f.primera ? (
                <>
                  <td className={`${TD} ${NUM}`}>{f.item}</td>
                  <td className={TD}>
                    <Fachada f={f} />
                  </td>
                  <td className={TD}>{f.orientacion || "—"}</td>
                  <td className={TD}>{formatoFecha(f.fechaInicio)}</td>
                  <td className={TD}>
                    <Termino texto={f.terminoTexto} fecha={f.fechaTermino} />
                  </td>
                  <td className={`${TD} ${NUM} font-semibold`}>{f.totalSuministros ? formatoPesos(f.totalSuministros) : "—"}</td>
                </>
              ) : (
                <td className={TD} colSpan={6} aria-label={`Otra factura de ${f.codigo}`} />
              )}
              <td className={TD}>{f.proveedor || "—"}</td>
              <td className={`${TD} max-w-80 text-xs text-neutral-700`}>
                {f.detalle || (f.facturaNumero == null ? <span className="text-neutral-400">Sin facturas de materiales</span> : "—")}
                {f.parte ? <span className="block font-medium text-violet-800">{f.parte}</span> : null}
              </td>
              <td className={TD}>{f.facturaNumero ?? "—"}</td>
              <td className={`${TD} ${NUM}`}>{f.valorNeto != null ? formatoPesos(f.valorNeto) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Contenedor>
  );
}

/** Hoja RESUMEN: costo de cada trabajo = proveedores + materiales (+ remuneración). */
export function TablaResumen({ filas, verRemuneracion }: { filas: FilaResumen[]; verRemuneracion: boolean }) {
  const { terminados, enProceso } = totalesResumen(filas);
  const filaTotal = (titulo: string, nota: string, t: TotalesResumen, clase: string) => (
    <tr className={clase}>
      <td className={TD} colSpan={5}>
        {titulo} <span className="font-normal text-neutral-500">· {nota}</span>
      </td>
      <td className={`${TD} ${NUM}`}>{formatoPesos(t.proveedores)}</td>
      <td className={`${TD} ${NUM}`}>{formatoPesos(t.materiales)}</td>
      {verRemuneracion ? <td className={`${TD} ${NUM}`}>{formatoPesos(t.remuneracion)}</td> : null}
      <td className={`${TD} ${NUM}`}>{formatoPesos(t.total)}</td>
    </tr>
  );
  return (
    <Contenedor vacio={!filas.length}>
      <table className={TABLA}>
        <thead>
          <tr>
            <th className={TH}>Ítem</th>
            <th className={TH}>ID fachada</th>
            <th className={TH}>Orientación</th>
            <th className={TH}>Inicio</th>
            <th className={TH}>Término</th>
            <th className={`${TH} text-right`}>Proveedores</th>
            <th className={`${TH} text-right`}>Materiales</th>
            {verRemuneracion ? <th className={`${TH} text-right`}>Remuneración</th> : null}
            <th className={`${TH} text-right`}>Resumen costos</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.intervencionId} className={f.terminada ? "" : "text-neutral-500"}>
              <td className={`${TD} ${NUM}`}>{f.item}</td>
              <td className={TD}>
                <Fachada f={f} />
              </td>
              <td className={TD}>{f.orientacion || "—"}</td>
              <td className={TD}>{formatoFecha(f.fechaInicio)}</td>
              <td className={TD}>
                <Termino texto={f.terminoTexto} fecha={f.fechaTermino} />
              </td>
              <td className={`${TD} ${NUM}`}>{formatoPesos(f.proveedores)}</td>
              <td className={`${TD} ${NUM}`}>{formatoPesos(f.materiales)}</td>
              {verRemuneracion ? <td className={`${TD} ${NUM}`}>{formatoPesos(f.remuneracion ?? 0)}</td> : null}
              <td className={`${TD} ${NUM} font-semibold`}>
                {formatoPesos(f.total)}
                {f.fuente === "estimado" && f.total > 0 ? (
                  <span className="block text-[11px] font-normal text-amber-800">estimado</span>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {filaTotal(
            `Terminados (${terminados.filas})`,
            "es lo que suman las tarjetas",
            terminados,
            "bg-neutral-900 font-semibold text-white [&>td]:border-neutral-700",
          )}
          {enProceso.filas
            ? filaTotal(
                `En proceso / programados (${enProceso.filas})`,
                "costo hasta ahora o estimado; no suma en las tarjetas",
                enProceso,
                "font-medium text-neutral-600",
              )
            : null}
        </tfoot>
      </table>
    </Contenedor>
  );
}
