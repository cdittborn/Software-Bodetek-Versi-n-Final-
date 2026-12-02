"use client";

import { Suspense } from "react";
import { InformeSeguroRuta } from "@/components/informe-seguro/InformeSeguroRuta";
import type { FuenteProyecto } from "@/lib/informe-seguro/fuente";
import type { ResultadoPersistir } from "@/lib/informe-seguro/resultado";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";
import type { Contingencia } from "@/lib/contingencias/gastos";
import type { MarcaLiquidador } from "@/lib/informe-seguro/marcasLiquidador";

const NO_EN_PRUEBA = "En la vista de prueba no se cambia el link. Hazlo desde la página del informe de hoy.";

type Props = {
  fuente: FuenteProyecto[];
  inicial: BorradorInforme;
  previews: Record<string, string>;
  tokenActivo: boolean;
  /** Link del liquidador que ya existe (el mismo de siempre); null si aún no hay. */
  linkPath: string | null;
  dashboardHref?: string;
  /** Gastos del evento (planilla corregida) para la pestaña "Gastos" del liquidador. */
  gastos?: Contingencia | null;
  /** Marcas "No incluido en su inspección" (solo en pantalla: nada se guarda). */
  marcas?: MarcaLiquidador[] | null;
};

/**
 * El mismo editor del informe para el seguro que se usa hoy, dentro de la pestaña
 * "Visualización de informe" de la VISTA DE PRUEBA:
 * - "Guardar cambios" desactivado (no se le pasa onGuardar): nada se guarda.
 * - Sin persistenciaId: tampoco guarda borradores en el navegador (así no se mezclan
 *   con los del editor real).
 * - "Copiar link del liquidador" copia el link que ya existe, sin crearlo ni cambiarlo.
 * - Desactivar o generar un link nuevo no se hace aquí.
 * - ANTES y DESPUÉS muestran todos los archivos del recinto y se elige en cuál va cada uno.
 */
export function EditorInformePrueba({
  fuente,
  inicial,
  previews,
  tokenActivo,
  linkPath,
  dashboardHref,
  gastos = null,
  marcas = null,
}: Props) {
  const soloCopiar = async (): Promise<ResultadoPersistir> =>
    tokenActivo && linkPath
      ? { ok: true, tokenActivo: true, linkPath }
      : {
          ok: false,
          error:
            "El link del liquidador todavía no está activo. En la vista de prueba no se activa: hazlo desde la página del informe de hoy.",
        };
  const noEnPrueba = async (): Promise<ResultadoPersistir> => ({ ok: false, error: NO_EN_PRUEBA });

  return (
    <Suspense>
      <InformeSeguroRuta
        controles
        fuente={fuente}
        inicial={inicial}
        urls={previews}
        tokenActivo={tokenActivo}
        linkPath={linkPath}
        dashboardHref={dashboardHref}
        onActivar={soloCopiar}
        onDesactivar={noEnPrueba}
        onRegenerar={noEnPrueba}
        eleccionLibre
        // Lo que ve el liquidador no lleva la descripción interna de la planilla.
        gastos={gastos ? { ...gastos, descripcion: "" } : null}
        descargaPdf
        marcas={marcas}
      />
    </Suspense>
  );
}
