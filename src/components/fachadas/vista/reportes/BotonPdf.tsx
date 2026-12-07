"use client";

import { useState } from "react";

export type ResultadoPdf = { blob: Blob; nombre: string; paginas: number };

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

/** "Descargar PDF": arma el PDF en el navegador, avisa el avance y cuánto pesa. */
export function BotonPdf({
  generar,
}: {
  generar: (avance: (texto: string) => void) => Promise<ResultadoPdf>;
}) {
  const [generando, setGenerando] = useState(false);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function apretar() {
    setGenerando(true);
    setError(null);
    setListo(null);
    setProgreso("Preparando…");
    try {
      const r = await generar(setProgreso);
      descargar(r.blob, r.nombre);
      setListo(
        `Listo: ${r.nombre} · ${tamano(r.blob.size)} · ${r.paginas} página${r.paginas === 1 ? "" : "s"}` +
          (r.blob.size > 20 * 1024 * 1024 ? ". Ojo: pesa más de 20 MB, puede no pasar por correo." : "."),
      );
    } catch (e) {
      setError(e instanceof Error ? `No se pudo armar el PDF: ${e.message}` : "No se pudo armar el PDF.");
    } finally {
      setGenerando(false);
      setProgreso(null);
    }
  }

  return (
    <div className="flex flex-col items-stretch gap-1 sm:items-end">
      <button
        type="button"
        onClick={() => void apretar()}
        disabled={generando}
        className="min-h-11 rounded-md bg-[#e30613] px-4 text-sm font-medium text-white disabled:opacity-60"
      >
        {generando ? "Armando PDF…" : "Descargar PDF"}
      </button>
      {progreso ? (
        <p role="status" className="text-xs text-neutral-500">
          {progreso}
        </p>
      ) : null}
      {listo ? (
        <p role="status" className="text-xs text-green-800">
          {listo}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
