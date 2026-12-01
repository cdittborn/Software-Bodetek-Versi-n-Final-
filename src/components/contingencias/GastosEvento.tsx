"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FichaContingencia } from "@/components/contingencias/FichaContingencia";
import {
  adjuntarArchivoGasto,
  cambiarEstadoCotizacion,
  cambiarQuienPaga,
  crearCotizacion,
  guardarAprendizajes,
  guardarGasto,
} from "@/lib/contingencias/guardar";
import { ESTADO_COTIZACION_LABEL, type Cotizacion } from "@/lib/contingencias/cotizaciones";
import type { Contingencia, OpcionDestino } from "@/lib/contingencias/gastos";

type Props = {
  /** El evento visto como contingencia (id = id del evento). */
  contingencia: Contingencia;
  cotizaciones: Cotizacion[];
  destinos: OpcionDestino[];
  /** Lista de eventos de la subcategoría (para volver). */
  hrefLista: string;
  puedeEditar: boolean;
};

/** Pestaña "Gastos" de un evento de Contingencias, con guardado real. */
export function GastosEvento({ contingencia, cotizaciones, destinos, hrefLista, puedeEditar }: Props) {
  const router = useRouter();
  const eventoId = contingencia.id;

  return (
    <FichaContingencia
      contingencia={contingencia}
      destinos={destinos}
      hrefLista={hrefLista}
      puedeEditar={puedeEditar}
      enPestana
      cotizaciones={cotizaciones}
      onAgregarCotizacion={async (c, pdf) => {
        await crearCotizacion(eventoId, c, pdf);
        toast.success("Cotización guardada");
        router.refresh();
      }}
      onCambiarEstadoCotizacion={async (id, estado) => {
        try {
          await cambiarEstadoCotizacion(id, estado);
          toast.success(`Cotización: ${ESTADO_COTIZACION_LABEL[estado]}`);
          router.refresh();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "No se pudo cambiar el estado");
        }
      }}
      onGuardarGasto={async (gasto, archivos) => {
        await guardarGasto(eventoId, gasto, archivos);
        const cot = cotizaciones.find((c) => c.id === gasto.cotizacionId);
        toast.success(
          cot?.estado === "pendiente" ? `Gasto guardado. La cotización de ${cot.empresa} pasó a Aprobada.` : "Gasto guardado",
        );
        router.refresh();
      }}
      onAdjuntar={async (gastoId, tipo, archivo) => {
        const gasto = contingencia.gastos.find((g) => g.id === gastoId);
        await adjuntarArchivoGasto(eventoId, { id: gastoId, cotizacionId: gasto?.cotizacionId }, tipo, archivo);
        toast.success(tipo === "documento" ? "Factura adjunta" : "Cotización adjunta");
        router.refresh();
      }}
      onCambiarPagador={async (gastoId, pagador) => {
        try {
          await cambiarQuienPaga(gastoId, pagador);
          router.refresh();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "No se pudo cambiar quién paga");
        }
      }}
      onGuardarAprendizajes={async (texto) => {
        await guardarAprendizajes(eventoId, texto);
        toast.success("Aprendizajes guardados");
        router.refresh();
      }}
    />
  );
}
