"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ContingenciasListado } from "@/components/contingencias/ContingenciasListado";
import { FormularioContingencia } from "@/components/contingencias/FormularioContingencia";
import { AvisoTablasPendientes } from "@/components/contingencias/AvisoTablasPendientes";
import type { OpcionEvento } from "@/lib/contingencias/cargar";
import { crearContingencia } from "@/lib/contingencias/guardar";
import type { Contingencia } from "@/lib/contingencias/gastos";
import { contingenciaHref } from "@/lib/trabajos";

type Props = {
  categoriaId: string;
  subtipoId: string;
  /** Nombre de la subcategoría (Lluvias, Robos…). */
  subcategoria: string;
  contingencias: Contingencia[];
  eventos: OpcionEvento[];
  puedeEditar: boolean;
  tablasPendientes: boolean;
};

/** Lista de contingencias de una subcategoría del menú, con datos reales. */
export function ContingenciasVista({
  categoriaId,
  subtipoId,
  subcategoria,
  contingencias,
  eventos,
  puedeEditar,
  tablasPendientes,
}: Props) {
  const router = useRouter();
  const [creando, setCreando] = useState(false);
  const href = (id: string) => contingenciaHref(categoriaId, subtipoId, id);

  return (
    <div className="flex flex-col gap-6">
      {tablasPendientes ? <AvisoTablasPendientes /> : null}
      {creando ? (
        <FormularioContingencia
          subcategoria={subcategoria}
          subtipoId={subtipoId}
          nombresExistentes={contingencias.map((c) => c.nombre)}
          eventos={eventos}
          onCancelar={() => setCreando(false)}
          onCrear={async (input) => {
            const id = await crearContingencia(input);
            router.push(href(id));
          }}
        />
      ) : null}
      <ContingenciasListado
        subcategoria={subcategoria}
        contingencias={contingencias}
        hrefFicha={href}
        accion={
          puedeEditar && !tablasPendientes && !creando ? (
            <button
              type="button"
              className="min-h-[48px] w-full rounded-md bg-[#c8102e] px-4 text-sm font-medium text-white hover:bg-[#a4131f] sm:w-auto"
              onClick={() => setCreando(true)}
            >
              + Nueva contingencia
            </button>
          ) : null
        }
      />
    </div>
  );
}
