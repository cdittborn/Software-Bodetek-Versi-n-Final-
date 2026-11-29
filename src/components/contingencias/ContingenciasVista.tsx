"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ContingenciasListado } from "@/components/contingencias/ContingenciasListado";
import { FormularioContingencia } from "@/components/contingencias/FormularioContingencia";
import { AvisoTablasPendientes } from "@/components/contingencias/AvisoTablasPendientes";
import { crearContingencia } from "@/lib/contingencias/guardar";
import type { Contingencia } from "@/lib/contingencias/gastos";

type Props = {
  contingencias: Contingencia[];
  puedeEditar: boolean;
  tablasPendientes: boolean;
};

/** Página /contingencias con datos reales. */
export function ContingenciasVista({ contingencias, puedeEditar, tablasPendientes }: Props) {
  const router = useRouter();
  const [creando, setCreando] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      {tablasPendientes ? <AvisoTablasPendientes /> : null}
      {creando ? (
        <FormularioContingencia
          onCancelar={() => setCreando(false)}
          onCrear={async (input) => {
            const id = await crearContingencia(input);
            router.push(`/contingencias/${id}`);
          }}
        />
      ) : null}
      <ContingenciasListado
        contingencias={contingencias}
        hrefFicha={(id) => `/contingencias/${id}`}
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
