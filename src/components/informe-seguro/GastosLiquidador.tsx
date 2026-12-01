"use client";

import { BotonesInforme } from "@/components/contingencias/BotonesInforme";
import { SeccionGastosInforme } from "@/components/informe-seguro/SeccionGastosInforme";
import type { Contingencia } from "@/lib/contingencias/gastos";
import { datosInforme } from "@/lib/contingencias/informe";

/**
 * Pestaña "Gastos" de la vista del liquidador: total neto, IVA y total; tabla por tipo
 * (Personal como un solo costo total, sin nombres ni sueldos); tabla por bodega de mayor a
 * menor; y "Descargar detalle" (PDF y Excel). Sin "Revisar" ni "¿Quién paga?".
 */
export function GastosLiquidador({ gastos }: { gastos: Contingencia }) {
  return (
    <div className="flex flex-col gap-5 rounded-[14px] border border-[#E3E4E1] bg-white p-4 min-[760px]:p-6">
      <SeccionGastosInforme datos={datosInforme(gastos, { detallePersonal: false })} simple />
      <div className="border-t border-[#E3E4E1] pt-4">
        <BotonesInforme contingencia={gastos} variante="liquidador" />
      </div>
    </div>
  );
}
