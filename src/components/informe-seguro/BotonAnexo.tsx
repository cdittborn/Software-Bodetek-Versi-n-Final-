"use client";

import { useState } from "react";
import { FileWarning } from "lucide-react";
import { descargar, tamano } from "@/lib/informe-seguro/descargaArchivo";
import { BOTON_ANEXO, datosAnexo, nombreArchivoAnexo } from "@/lib/informe-seguro/anexoNoConsiderados";
import type { FuenteProyecto } from "@/lib/informe-seguro/fuente";
import type { MarcaLiquidador } from "@/lib/informe-seguro/marcasLiquidador";
import { AMBAR } from "@/lib/informe-seguro/marcasLiquidador";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";

type Props = {
  fuente: FuenteProyecto[];
  borrador: BorradorInforme;
  urls: Record<string, string>;
  marcas: MarcaLiquidador[] | null;
  /** Ocupa todo el ancho en celular (por defecto) o se ajusta al texto. */
  compacto?: boolean;
};

/**
 * "Descargar anexo de daños no considerados": PDF con lo que el liquidador no anotó
 * (marcas confirmadas, recintos validados). Se arma en el navegador; nada se guarda.
 * No se muestra si no hay nada que poner en el anexo.
 */
export function BotonAnexo({ fuente, borrador, urls, marcas, compacto = false }: Props) {
  const [generando, setGenerando] = useState(false);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!datosAnexo(fuente, borrador, marcas).hay) return null;

  async function generar() {
    setGenerando(true);
    setError(null);
    setListo(null);
    setProgreso("Preparando…");
    try {
      const { crearPdfAnexo } = await import("@/lib/informe-seguro/pdfAnexo");
      const datos = datosAnexo(fuente, borrador, marcas);
      const enc = borrador.encabezado;
      const doc = await crearPdfAnexo(
        datos,
        { nombreEvento: enc.nombreEvento, fechaEvento: enc.fechaEvento, fechaEmision: enc.fechaEmision },
        urls,
        { onProgreso: ({ hechas, total }) => setProgreso(total ? `Achicando fotos: ${hechas} de ${total}…` : "Armando el PDF…") },
      );
      const blob = doc.output("blob");
      const nombre = nombreArchivoAnexo(enc.nombreEvento);
      descargar(blob, nombre);
      setListo(
        `Listo: ${nombre} · ${tamano(blob.size)} · ${doc.getNumberOfPages()} páginas` +
          (blob.size > 20 * 1024 * 1024 ? ". Ojo: pesa más de 20 MB, puede no pasar por correo." : "."),
      );
    } catch (e) {
      setError(e instanceof Error ? `No se pudo armar el anexo: ${e.message}` : "No se pudo armar el anexo.");
    } finally {
      setGenerando(false);
      setProgreso(null);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => void generar()}
        disabled={generando}
        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border-2 px-4 text-sm font-bold disabled:opacity-60 ${
          compacto ? "" : "w-full min-[760px]:w-auto"
        }`}
        style={{ background: "#FFFFFF", borderColor: AMBAR.borde, color: AMBAR.texto }}
      >
        <FileWarning aria-hidden className="size-[18px]" />
        {generando ? "Armando anexo…" : BOTON_ANEXO}
      </button>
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
