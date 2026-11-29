"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FichaContingencia } from "@/components/contingencias/FichaContingencia";
import {
  adjuntarArchivoGasto,
  cambiarQuienPaga,
  guardarAprendizajes,
  guardarGasto,
} from "@/lib/contingencias/guardar";
import type { Contingencia, OpcionDestino } from "@/lib/contingencias/gastos";

type Props = {
  contingencia: Contingencia;
  destinos: OpcionDestino[];
  puedeEditar: boolean;
};

/** Ficha /contingencias/[id] con guardado real. */
export function FichaContingenciaVista({ contingencia, destinos, puedeEditar }: Props) {
  const router = useRouter();

  return (
    <FichaContingencia
      contingencia={contingencia}
      destinos={destinos}
      hrefLista="/contingencias"
      puedeEditar={puedeEditar}
      onGuardarGasto={async (gasto, archivos) => {
        await guardarGasto(contingencia.id, gasto, archivos);
        toast.success("Gasto guardado");
        router.refresh();
      }}
      onAdjuntar={async (gastoId, tipo, archivo) => {
        await adjuntarArchivoGasto(contingencia.id, gastoId, tipo, archivo);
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
        await guardarAprendizajes(contingencia.id, texto);
        toast.success("Aprendizajes guardados");
        router.refresh();
      }}
    />
  );
}
