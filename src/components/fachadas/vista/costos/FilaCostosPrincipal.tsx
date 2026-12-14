"use client";

/**
 * Fila compacta "Costos [año]" de la vista principal de Fachadas: Costo total, las 4 categorías
 * (Remuneración Bodetek solo para Gerente General y Administrador) y Costo por m², con un selector de
 * período simple y "Ver detalle →" a la página Costos. Se pliega (▾/▸) y recuerda si quedó abierta
 * en este navegador (abierta por defecto). Solo muestra: los cálculos son los de la página Costos.
 */

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { formatoPesos } from "@/lib/fachadas/vista/logica";
import {
  GRUPO_COSTO_LABEL,
  indicadoresCostos,
  REMUNERACION_LABEL,
  type DatosCostos,
} from "@/lib/fachadas/vista/planillaCostos";
import { anioDe, rangoPeriodo, ultimos12Meses, type PeriodoReporte } from "@/lib/fachadas/vista/reportes";

const CLAVE = "fachadas:costos-abierta";
const EVENTO = "fachadas-costos-abierta";

function suscribir(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENTO, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENTO, cb);
  };
}

function leerAbierta(): boolean {
  try {
    return window.localStorage.getItem(CLAVE) !== "0";
  } catch {
    return true;
  }
}

function guardarAbierta(abierta: boolean) {
  try {
    window.localStorage.setItem(CLAVE, abierta ? "1" : "0");
  } catch {
    // Sin almacenamiento (modo privado estricto): solo no se recuerda.
  }
  window.dispatchEvent(new Event(EVENTO));
}

type Opcion = "este" | "anterior" | "12m";

function Chica({ titulo, valor, destacada }: { titulo: string; valor: string; destacada?: boolean }) {
  return (
    <div
      className={`min-w-0 rounded-lg border px-3 py-2 ${destacada ? "border-neutral-900 bg-neutral-900 text-white" : "border-[#e6e3de] bg-white"}`}
    >
      <p className={`text-[11px] font-medium uppercase leading-tight tracking-wide ${destacada ? "text-neutral-300" : "text-neutral-500"}`} title={titulo}>
        {titulo}
      </p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">{valor}</p>
    </div>
  );
}

export function FilaCostosPrincipal({
  datos,
  hoy,
  verRemuneracion,
  nombreProveedor,
  hrefCostos,
}: {
  datos: DatosCostos;
  hoy: string;
  /** Gerente General y Administrador. */
  verRemuneracion: boolean;
  nombreProveedor: (id: string | null) => string | null;
  /** Página "Costos de Fachadas" (botón "Ver detalle →"). */
  hrefCostos?: string;
}) {
  const abierta = useSyncExternalStore(suscribir, leerAbierta, () => true);
  const [opcion, setOpcion] = useState<Opcion>("este");
  const anio = anioDe(hoy);
  const periodo: PeriodoReporte =
    opcion === "12m" ? ultimos12Meses(hoy) : { tipo: "anio", anio: opcion === "anterior" ? anio - 1 : anio };
  const { desde, hasta } = rangoPeriodo(periodo);
  const ind = useMemo(
    () => indicadoresCostos(datos, { desde, hasta, hoy, verRemuneracion, nombreProveedor }),
    [datos, desde, hasta, hoy, verRemuneracion, nombreProveedor],
  );
  const titulo = opcion === "12m" ? "Costos últimos 12 meses" : `Costos ${opcion === "anterior" ? anio - 1 : anio}`;

  return (
    <section aria-label="Costos" className="rounded-xl border border-[#e6e3de] bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={abierta}
          onClick={() => guardarAbierta(!abierta)}
          className="inline-flex min-h-10 items-center gap-2 rounded-md px-1 text-base font-semibold"
        >
          <span aria-hidden className="w-4 text-neutral-500">
            {abierta ? "▾" : "▸"}
          </span>
          {titulo}
          {!abierta ? <span className="text-sm font-normal tabular-nums text-neutral-600">· {formatoPesos(ind.costoTotal)}</span> : null}
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm">
            <span className="sr-only">Período de los costos</span>
            <select
              className="h-10 rounded-md border border-neutral-300 bg-white px-2 text-sm"
              value={opcion}
              onChange={(e) => setOpcion(e.target.value as Opcion)}
            >
              <option value="este">Este año ({anio})</option>
              <option value="anterior">Año anterior ({anio - 1})</option>
              <option value="12m">Últimos 12 meses</option>
            </select>
          </label>
          {hrefCostos ? (
            <Link
              href={hrefCostos}
              className="inline-flex min-h-10 items-center rounded-md border border-neutral-300 bg-white px-3 text-sm font-medium"
            >
              Ver detalle →
            </Link>
          ) : null}
        </div>
      </div>
      {abierta ? (
        <>
          <div
            className={`mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 ${verRemuneracion ? "lg:grid-cols-6" : "lg:grid-cols-5"}`}
          >
            <Chica destacada titulo="Costo total" valor={formatoPesos(ind.costoTotal)} />
            <Chica titulo={GRUPO_COSTO_LABEL.mano_obra} valor={formatoPesos(ind.manoObra)} />
            <Chica titulo={GRUPO_COSTO_LABEL.materiales} valor={formatoPesos(ind.materiales)} />
            <Chica titulo={GRUPO_COSTO_LABEL.hojalateria} valor={formatoPesos(ind.hojalateria)} />
            {verRemuneracion ? <Chica titulo={REMUNERACION_LABEL} valor={formatoPesos(ind.remuneracion ?? 0)} /> : null}
            <Chica titulo="Costo por m²" valor={ind.costoPorM2 != null ? formatoPesos(ind.costoPorM2) : "Sin dato"} />
          </div>
          <p className="mt-1.5 text-xs text-neutral-500">
            {ind.intervenciones} trabajos terminados en el período. Montos netos
            {ind.estimado
              ? `; incluye ${formatoPesos(ind.estimado)} estimado (sin facturas${ind.remuneracionEstimada ? " o Maestros Bodetek sin horas" : ""})`
              : ""}
            .
          </p>
        </>
      ) : null}
    </section>
  );
}
