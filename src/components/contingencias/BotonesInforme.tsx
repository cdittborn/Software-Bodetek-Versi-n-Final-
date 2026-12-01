"use client";

import { useState } from "react";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { datosInforme, nombreArchivoInforme } from "@/lib/contingencias/informe";
import type { Contingencia } from "@/lib/contingencias/gastos";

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
 * "Descargar informe para el liquidador" en PDF y en Excel. Se genera en el navegador.
 * Variante "liquidador": "Descargar detalle" (PDF y Excel), siempre sin nombres ni sueldos del personal.
 */
export function BotonesInforme({
  contingencia,
  variante = "ficha",
}: {
  contingencia: Contingencia;
  variante?: "ficha" | "liquidador";
}) {
  const liquidador = variante === "liquidador";
  const [generando, setGenerando] = useState<"pdf" | "excel" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detallePersonal, setDetallePersonal] = useState(false);
  // El liquidador nunca recibe nombres ni sueldos: no se ofrece la opción.
  const tienePersonal = !liquidador && contingencia.gastos.some((g) => g.tipo === "personal");
  const conDetalle = tienePersonal && detallePersonal;
  const base = nombreArchivoInforme(contingencia.nombre, conDetalle);

  async function generar(formato: "pdf" | "excel") {
    setError(null);
    setGenerando(formato);
    try {
      const datos = datosInforme(contingencia, { detallePersonal: conDetalle });
      if (formato === "pdf") {
        const { crearPdfInforme } = await import("@/lib/contingencias/informePdf");
        descargar(crearPdfInforme(datos).output("arraybuffer"), "application/pdf", `${base}.pdf`);
      } else {
        const { crearExcelInforme } = await import("@/lib/contingencias/informeExcel");
        descargar(
          await crearExcelInforme(datos),
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          `${base}.xlsx`,
        );
      }
    } catch (e) {
      setError(e instanceof Error ? `No se pudo generar el informe: ${e.message}` : "No se pudo generar el informe.");
    } finally {
      setGenerando(null);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      {liquidador ? <p className="text-sm font-semibold">Descargar detalle</p> : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => void generar("pdf")}
          disabled={generando !== null}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
        >
          <FileDown aria-hidden className="size-4" />
          {generando === "pdf" ? "Generando PDF…" : liquidador ? "PDF" : "Descargar informe para el liquidador"}
        </button>
        <button
          type="button"
          onClick={() => void generar("excel")}
          disabled={generando !== null}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-zinc-300 bg-white px-4 text-sm font-medium hover:bg-zinc-50 disabled:opacity-60"
        >
          <FileSpreadsheet aria-hidden className="size-4 text-emerald-700" />
          {generando === "excel" ? "Generando Excel…" : "Excel"}
        </button>
      </div>
      {tienePersonal ? (
        <label className="flex min-h-[44px] w-fit cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-zinc-900"
            checked={detallePersonal}
            onChange={(e) => setDetallePersonal(e.target.checked)}
          />
          Incluir detalle por persona (nombres y sueldos)
        </label>
      ) : null}
      {conDetalle ? (
        <p className="max-w-xl rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
          El informe incluirá nombres y sueldos del personal. Revisa a quién se lo envías.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-[#a4131f]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
