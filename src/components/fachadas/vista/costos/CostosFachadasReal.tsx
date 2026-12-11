"use client";

import { useMemo, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { SeccionCostos, type AccionesCostos } from "@/components/fachadas/vista/costos/SeccionCostos";
import type { DatosCostos } from "@/lib/fachadas/vista/planillaCostos";
import type { DatosFachadasVista } from "@/lib/fachadas/vista/real";
import {
  guardarHorasMes,
  guardarM2Trabajados,
  guardarRemuneracionMes,
  guardarReparto,
  quitarReparto,
} from "@/lib/fachadas/vista/guardarReal";

/** Descarga un archivo generado en el navegador. */
function descargar(datos: BlobPart, tipo: string, nombre: string) {
  const url = URL.createObjectURL(new Blob([datos], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Página "Costos de Fachadas" conectada a la base: tarjetas, período y pestañas
 * (Resumen, Servicio, Suministro, Facturas y repartos, Remuneración personal).
 * Después de cada guardado se vuelven a leer los datos del servidor.
 */
export function CostosFachadasReal({
  datos,
  hoy,
  subtitulo,
  titulo,
  hrefVolver,
  puedeEditar,
  puedeBorrar,
  verRemuneracion,
}: {
  datos: DatosFachadasVista;
  hoy: string;
  /** "Imagen" (categoría). */
  subtitulo: string;
  /** "Fachadas" (subtipo). */
  titulo: string;
  hrefVolver: string;
  puedeEditar: boolean;
  /** Gerente General y Administrador. */
  puedeBorrar: boolean;
  /** Remuneración del personal: solo Gerente General y Administrador. */
  verRemuneracion: boolean;
}) {
  const router = useRouter();
  const [actualizando, startTransition] = useTransition();
  const costosDisponible = datos.costosDisponible === true;

  const nombreProveedor = useMemo(() => {
    const porId = new Map(datos.proveedores.map((p) => [p.id, p.nombre]));
    return (id: string | null) => (id ? (porId.get(id) ?? null) : null);
  }, [datos.proveedores]);

  const datosCostos: DatosCostos = useMemo(
    () => ({
      fachadas: datos.fachadas,
      intervenciones: datos.intervenciones,
      documentosCosto: datos.documentosCosto,
      repartos: datos.repartos ?? [],
      remuneraciones: datos.remuneraciones ?? [],
      horas: datos.horas ?? [],
    }),
    [datos],
  );

  /** Guarda, vuelve a leer la base y avisa. Si falla, el error sube a la sección. */
  async function guardarYRefrescar(accion: () => Promise<void>, aviso: string) {
    await accion();
    startTransition(() => router.refresh());
    toast.success(aviso);
  }

  const acciones: AccionesCostos = {
    guardarReparto: (documentoId, lineas) => guardarYRefrescar(() => guardarReparto(documentoId, lineas), "Reparto guardado"),
    quitarReparto: (documentoId) => guardarYRefrescar(() => quitarReparto(documentoId), "Reparto quitado"),
    guardarM2: (id, m2) => guardarYRefrescar(() => guardarM2Trabajados(id, m2), "m² guardados"),
    guardarMes: (m, id) => guardarYRefrescar(() => guardarRemuneracionMes(m, id), "Mes guardado"),
    guardarHoras: (remId, lineas) => guardarYRefrescar(() => guardarHorasMes(remId, lineas), "Horas guardadas"),
  };

  return (
    <main className="fachadas-scope min-h-dvh w-full min-w-0 bg-[#f6f7f8] text-neutral-900">
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href={hrefVolver} className="inline-flex min-h-11 items-center text-sm text-neutral-600 hover:underline">
              ← Volver a {titulo}
            </Link>
            <p className="text-sm text-neutral-500">
              {subtitulo} › {titulo} › Costos
            </p>
            <h1 className="text-2xl font-semibold">Costos de {titulo}</h1>
          </div>
          {actualizando ? (
            <p role="status" className="text-xs text-neutral-500">
              Actualizando…
            </p>
          ) : null}
        </div>
        <SeccionCostos
          datos={datosCostos}
          hoy={hoy}
          verRemuneracion={verRemuneracion}
          puedeEditar={puedeEditar && costosDisponible}
          puedeBorrar={puedeBorrar && costosDisponible}
          nombreProveedor={nombreProveedor}
          acciones={costosDisponible ? acciones : undefined}
          pestanaInicial="resumen"
          onDescargarExcel={async (periodo) => {
            const { crearExcelCostos, nombreArchivoExcelCostos, TIPO_XLSX } = await import("@/lib/fachadas/vista/excelCostos");
            const archivo = await crearExcelCostos({
              datos: datosCostos,
              evaluaciones: datos.evaluaciones,
              periodo,
              hoy,
              verRemuneracion,
              nombreProveedor,
            });
            descargar(archivo, TIPO_XLSX, nombreArchivoExcelCostos(hoy));
          }}
          aviso={
            costosDisponible
              ? null
              : "Repartos, m² trabajados y remuneración se activan cuando se aplique el SQL de costos. Mientras, cada factura cuenta 100% para su intervención."
          }
        />
      </div>
    </main>
  );
}
