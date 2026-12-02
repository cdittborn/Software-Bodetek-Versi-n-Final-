"use client";

import { useState } from "react";
import { FileDown, Files } from "lucide-react";
import type { Contingencia } from "@/lib/contingencias/gastos";
import type { FuenteProyecto } from "@/lib/informe-seguro/fuente";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";
import type { MarcaLiquidador } from "@/lib/informe-seguro/marcasLiquidador";

type Props = {
  fuente: FuenteProyecto[];
  borrador: BorradorInforme;
  urls: Record<string, string>;
  /** Gastos: van en el informe completo solo si se muestran al liquidador. */
  gastos: Contingencia | null;
  /** Marcas confirmadas "No incluido en su inspección" (null = sin marcas). */
  marcas?: MarcaLiquidador[] | null;
};

function tamano(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("es-CL", { maximumFractionDigits: 1 })} MB`;
}

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Pestaña "Recintos" del liquidador: "Descargar PDF" (recintos) y "Descargar informe
 * completo" (recintos + gastos, si se muestran). Se arma en el navegador; nada se guarda.
 */
export function DescargasPdfLiquidador({ fuente, borrador, urls, gastos, marcas = null }: Props) {
  const [generando, setGenerando] = useState<"recintos" | "completo" | null>(null);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function generar(tipo: "recintos" | "completo") {
    setGenerando(tipo);
    setError(null);
    setListo(null);
    setProgreso("Preparando…");
    try {
      const { crearPdfRecintos, datosPdfRecintos, nombreArchivoPdfRecintos } = await import(
        "@/lib/informe-seguro/pdfRecintos"
      );
      const datos = datosPdfRecintos(fuente, borrador, urls, marcas);
      if (datos.recintos.length === 0) {
        setError("No hay recintos validados en el informe: el PDF quedaría vacío.");
        return;
      }
      const conGastos = tipo === "completo" && gastos != null;
      const gastosPdf = conGastos
        ? await Promise.all([import("@/lib/contingencias/informe"), import("@/lib/contingencias/informePdf")])
        : null;
      const doc = await crearPdfRecintos(datos, {
        onProgreso: ({ hechas, total }) =>
          setProgreso(total ? `Achicando fotos: ${hechas} de ${total}…` : "Armando el PDF…"),
        alFinal: gastosPdf
          ? (d) => gastosPdf[1].crearPdfInforme(gastosPdf[0].datosInforme(gastos!, { detallePersonal: false }), { doc: d })
          : undefined,
      });
      const blob = doc.output("blob");
      const nombre = nombreArchivoPdfRecintos(datos.nombreEvento, tipo === "completo");
      descargar(blob, nombre);
      setListo(
        `Listo: ${nombre} · ${tamano(blob.size)} · ${doc.getNumberOfPages()} páginas · ${datos.recintos.length} recintos` +
          (tipo === "completo" ? (conGastos ? " · con gastos" : " · sin gastos (no se muestran al liquidador)") : "") +
          (blob.size > 20 * 1024 * 1024 ? ". Ojo: pesa más de 20 MB, puede no pasar por correo." : "."),
      );
    } catch (e) {
      setError(e instanceof Error ? `No se pudo armar el PDF: ${e.message}` : "No se pudo armar el PDF.");
    } finally {
      setGenerando(null);
      setProgreso(null);
    }
  }

  const clase =
    "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] border px-4 text-sm font-bold disabled:opacity-60 min-[760px]:w-auto";

  return (
    <div className="flex flex-col gap-2 rounded-[14px] border border-[#E3E4E1] bg-white p-3.5">
      <div className="flex flex-col gap-2 min-[760px]:flex-row">
        <button
          type="button"
          onClick={() => void generar("recintos")}
          disabled={generando !== null}
          className={`${clase} border-[#1A1D21] bg-[#1A1D21] text-white`}
        >
          <FileDown aria-hidden className="size-[18px]" />
          {generando === "recintos" ? "Armando PDF…" : "Descargar PDF"}
        </button>
        <button
          type="button"
          onClick={() => void generar("completo")}
          disabled={generando !== null}
          className={`${clase} border-[#D5D7D3] bg-white text-[#1A1D21]`}
        >
          <Files aria-hidden className="size-[18px]" />
          {generando === "completo" ? "Armando informe…" : "Descargar informe completo"}
        </button>
      </div>
      <p className="text-[13px] text-[#5B6169]">
        Portada y un recinto por página, solo los validados, con las fotos elegidas (achicadas para poder mandarlo por
        correo). El informe completo agrega los gastos{gastos ? "" : " cuando se muestran al liquidador"}.
      </p>
      {progreso ? (
        <p role="status" className="text-sm text-[#163A9E]">
          {progreso}
        </p>
      ) : null}
      {listo ? (
        <p role="status" className="rounded-md bg-[#DDF2E8] px-3 py-2 text-sm font-semibold text-[#0B5E3E]">
          {listo}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-semibold text-[#a4131f]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
