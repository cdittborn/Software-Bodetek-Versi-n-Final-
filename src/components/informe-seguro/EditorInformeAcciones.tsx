"use client";

import { Suspense } from "react";
import { InformeSeguroRuta } from "@/components/informe-seguro/InformeSeguroRuta";
import {
  activarLinkDelInforme,
  cambiarMarcaInforme,
  cambiarMostrarGastosInforme,
  desactivarTokenInforme,
  guardarInforme,
  regenerarTokenInforme,
} from "@/lib/informe-seguro/acciones";
import type { FuenteProyecto } from "@/lib/informe-seguro/fuente";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";
import type { Contingencia } from "@/lib/contingencias/gastos";
import type { MarcaLiquidador } from "@/lib/informe-seguro/marcasLiquidador";
import { eventoDashboardHref } from "@/lib/trabajos";

type EditorInformeAccionesProps = {
  fuente: FuenteProyecto[];
  inicial: BorradorInforme;
  previews: Record<string, string>;
  tokenActivo: boolean;
  linkPath: string | null;
  categoriaId: string;
  subtipoId: string;
  eventoId: string;
  guardadoPorVersion?: boolean;
  /** Gastos del evento, ya limpios para el liquidador (ver gastosParaLiquidador). */
  gastos?: Contingencia | null;
  /** Interruptor "Mostrar gastos al liquidador" tal como está guardado. */
  mostrarGastos?: boolean;
  /** Marcas "No incluido en su inspección" (null = la tabla todavía no existe: sin marcas). */
  marcas?: MarcaLiquidador[] | null;
};

/**
 * Editor del informe para el seguro (pestaña "Visualización de informe"): ANTES y DESPUÉS
 * con todos los archivos del recinto, gastos para el liquidador y descargas en PDF.
 */
export function EditorInformeAcciones(props: EditorInformeAccionesProps) {
  return (
    <Suspense>
    <InformeSeguroRuta
      controles
      fuente={props.fuente}
      inicial={props.inicial}
      urls={props.previews}
      tokenActivo={props.tokenActivo}
      linkPath={props.linkPath}
      dashboardHref={eventoDashboardHref(props.categoriaId, props.subtipoId, props.eventoId)}
      persistenciaId={props.eventoId}
      guardadoPorVersion={props.guardadoPorVersion}
      onGuardar={(borrador) =>
        guardarInforme({
          eventoId: props.eventoId,
          categoriaId: props.categoriaId,
          subtipoId: props.subtipoId,
          borrador,
          publicar: false,
          confirmarFaltantes: true,
        })
      }
      onActivar={() => activarLinkDelInforme(props.eventoId)}
      onDesactivar={() => desactivarTokenInforme(props.eventoId)}
      onRegenerar={() => regenerarTokenInforme(props.eventoId)}
      eleccionLibre
      gastos={props.gastos ?? null}
      mostrarGastosInicial={props.mostrarGastos ?? false}
      onCambiarMostrarGastos={(mostrar) => cambiarMostrarGastosInforme(props.eventoId, mostrar)}
      descargaPdf
      marcas={props.marcas ?? null}
      onCambiarMarca={(c) => cambiarMarcaInforme(props.eventoId, c)}
    />
    </Suspense>
  );
}
