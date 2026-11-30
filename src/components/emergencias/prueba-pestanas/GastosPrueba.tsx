"use client";

import { useState } from "react";
import { FichaContingencia } from "@/components/contingencias/FichaContingencia";
import type { GastoNuevo } from "@/components/contingencias/FormularioGasto";
import { TIPO_GASTO_LABEL, type Contingencia, type OpcionDestino } from "@/lib/contingencias/gastos";
import { aplicarLecturaFactura } from "@/lib/contingencias/lecturaFactura";
import { formatMontoClp } from "@/lib/trabajos";

type Props = {
  contingencia: Contingencia;
  destinos: OpcionDestino[];
  hrefLista: string;
};

/**
 * Pestaña Gastos de la VISTA DE PRUEBA: se puede abrir "Registrar gasto", leer el PDF
 * y adjuntar facturas, pero NADA se guarda: los cambios viven solo en esta pestaña
 * del navegador y desaparecen al recargar. No llama a la base ni sube archivos.
 */
export function GastosPrueba({ contingencia, destinos, hrefLista }: Props) {
  const [c, setC] = useState(contingencia);
  const [aviso, setAviso] = useState<string | null>(null);

  function registrar(g: GastoNuevo) {
    setC((x) => ({ ...x, gastos: [...x.gastos, { ...g, id: `prueba-${Date.now()}` }] }));
    setAviso(
      `Prueba: “${g.empresa}” (${TIPO_GASTO_LABEL[g.tipo]}, ${formatMontoClp(g.valorNeto)} neto) aparece solo en esta pestaña. No se guardó nada: al recargar desaparece.`,
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <strong>Prueba sin guardar:</strong> puedes registrar gastos, subir el PDF de la factura y ver cómo se leen los
        datos. Nada se guarda en la base ni se sube el archivo; al recargar la página todo vuelve a como estaba.
      </p>
      {aviso ? (
        <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <p>{aviso}</p>
          <button
            type="button"
            aria-label="Cerrar aviso"
            className="flex size-11 shrink-0 items-center justify-center rounded-md text-lg hover:bg-emerald-100"
            onClick={() => setAviso(null)}
          >
            ×
          </button>
        </div>
      ) : null}
      <FichaContingencia
        contingencia={c}
        destinos={destinos}
        hrefLista={hrefLista}
        puedeEditar
        enPestana
        textoGuardar="Probar (no se guarda)"
        onGuardarGasto={(g) => registrar(g)}
        onAdjuntar={(gastoId, tipo, _archivo, lectura) => {
          setC((x) => ({
            ...x,
            gastos: x.gastos.map((g) => {
              if (g.id !== gastoId) return g;
              const conLectura = tipo === "documento" && lectura ? aplicarLecturaFactura(g, lectura).gasto : g;
              return tipo === "documento"
                ? { ...conLectura, tieneDocumentoAdjunto: true }
                : { ...conLectura, tieneCotizacionAdjunta: true };
            }),
          }));
        }}
      />
    </div>
  );
}
