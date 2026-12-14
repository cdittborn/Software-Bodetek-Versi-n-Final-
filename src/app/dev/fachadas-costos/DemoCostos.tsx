"use client";

import { useMemo, useState } from "react";
import { FilaCostosPrincipal } from "@/components/fachadas/vista/costos/FilaCostosPrincipal";
import { SeccionCostos, type AccionesCostos } from "@/components/fachadas/vista/costos/SeccionCostos";
import { datosDemoCostos, HOY_DEMO, PROVEEDORES_DEMO } from "@/app/dev/fachadas-costos/datos";
import { etiquetaRol } from "@/lib/menu";
import { formatoFecha } from "@/lib/fachadas/vista/logica";
import { puedeVerRemuneracion, type DatosCostos } from "@/lib/fachadas/vista/planillaCostos";

const ROLES = ["admin", "pablo", "asistente"] as const;
const nombreProveedor = (id: string | null) => PROVEEDORES_DEMO.find((p) => p.id === id)?.nombre ?? null;

let siguienteId = 1000;
const nuevoId = (prefijo: string) => `${prefijo}${(siguienteId += 1)}`;

/** Demo de la sección "Costos" de Fachadas con datos inventados: todo queda solo en esta página. */
export function DemoCostos() {
  const [datos, setDatos] = useState<DatosCostos>(datosDemoCostos);
  const [rol, setRol] = useState<(typeof ROLES)[number]>("pablo");

  const verRemuneracion = puedeVerRemuneracion(rol);
  // Como en la base: sin permiso, la remuneración ni siquiera llega a la pantalla.
  const datosVisibles = useMemo(
    () => (verRemuneracion ? datos : { ...datos, remuneraciones: [], horas: [] }),
    [datos, verRemuneracion],
  );

  const acciones: AccionesCostos = {
    guardarReparto: async (documentoId, lineas) =>
      setDatos((d) => ({
        ...d,
        repartos: [
          ...d.repartos.filter((r) => r.documentoId !== documentoId),
          ...lineas.map((l) => ({ ...l, id: nuevoId("r"), documentoId })),
        ],
      })),
    quitarReparto: async (documentoId) =>
      setDatos((d) => ({ ...d, repartos: d.repartos.filter((r) => r.documentoId !== documentoId) })),
    guardarM2: async (id, m2) =>
      setDatos((d) => ({ ...d, intervenciones: d.intervenciones.map((i) => (i.id === id ? { ...i, m2Trabajados: m2 } : i)) })),
    guardarMaestro: async (nombre, id) =>
      setDatos((d) => ({
        ...d,
        maestros: id
          ? (d.maestros ?? []).map((m) => (m.id === id ? { ...m, nombre } : m))
          : [...(d.maestros ?? []), { id: nuevoId("ma"), nombre, activo: true }],
      })),
    activarMaestro: async (id, activo) =>
      setDatos((d) => ({ ...d, maestros: (d.maestros ?? []).map((m) => (m.id === id ? { ...m, activo } : m)) })),
    guardarLiquidacion: async (l, archivo, id) =>
      setDatos((d) => ({
        ...d,
        remuneraciones: id
          ? d.remuneraciones.map((r) => (r.id === id ? { ...r, ...l, ...(archivo ? { archivoNombre: archivo.name } : {}) } : r))
          : [...d.remuneraciones, { ...l, id: nuevoId("rm"), archivoNombre: archivo?.name ?? null }],
      })),
    borrarLiquidacion: async (l) =>
      setDatos((d) => ({
        ...d,
        remuneraciones: d.remuneraciones.filter((r) => r.id !== l.id),
        horas: d.horas.filter((h) => h.remuneracionId !== l.id),
      })),
    abrirPdf: async () => {
      throw new Error("En la demo no hay PDF guardados.");
    },
    guardarHoras: async (remuneracionId, lineas) =>
      setDatos((d) => ({
        ...d,
        horas: [
          ...d.horas.filter((h) => h.remuneracionId !== remuneracionId),
          ...lineas.map((l) => ({ ...l, id: nuevoId("h"), remuneracionId })),
        ],
      })),
  };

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
          </div>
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
        </header>
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Así se ve en la vista principal de Fachadas</p>
          <FilaCostosPrincipal datos={datosVisibles} hoy={HOY_DEMO} verRemuneracion={verRemuneracion} nombreProveedor={nombreProveedor} hrefCostos="#costos" />
        </div>
        <SeccionCostos
          key={rol}
          datos={datosVisibles}
          hoy={HOY_DEMO}
          verRemuneracion={verRemuneracion}
          puedeEditar
          puedeBorrar={rol !== "asistente"}
          nombreProveedor={nombreProveedor}
          acciones={acciones}
          liquidacionesDisponible
          pestanaInicial="resumen"
          onDescargarExcel={async (periodo) => {
            const { crearExcelCostos, nombreArchivoExcelCostos, TIPO_XLSX } = await import("@/lib/fachadas/vista/excelCostos");
            const archivo = await crearExcelCostos({
              datos: datosVisibles,
              evaluaciones: {},
              periodo,
              hoy: HOY_DEMO,
              verRemuneracion,
              nombreProveedor,
            });
            const url = URL.createObjectURL(new Blob([archivo], { type: TIPO_XLSX }));
            const a = document.createElement("a");
            a.href = url;
            a.download = `DEMO ${nombreArchivoExcelCostos(HOY_DEMO)}`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
        />
      </div>
    </main>
  );
}
