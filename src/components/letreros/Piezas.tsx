"use client";

import { useEffect, useRef } from "react";
import { Camera, ChevronLeft, ChevronRight, ImageIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { NOMBRE_ESTADO, type EstadoLetrero } from "@/lib/letreros/reglas";

export function PildoraEstado({ estado, className }: { estado: EstadoLetrero; className?: string }) {
  return (
    <span
      data-estado={estado}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        estado === "sin_registro" && "bg-zinc-100 text-zinc-600",
        estado === "pendiente" && "bg-amber-100 text-amber-800",
        estado === "reparado" && "bg-emerald-100 text-emerald-800",
        className,
      )}
    >
      {NOMBRE_ESTADO[estado]}
    </span>
  );
}

/**
 * Cámara del celular (una foto) y galería/archivos (varias a la vez). Solo fotos.
 * Igual que los botones de Fachadas, pero sin videos.
 */
export function BotonesFotos({
  disabled,
  onFiles,
}: {
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const camaraRef = useRef<HTMLInputElement>(null);
  const galeriaRef = useRef<HTMLInputElement>(null);

  function tomar(input: HTMLInputElement) {
    const files = input.files ? Array.from(input.files) : [];
    input.value = "";
    if (files.length) onFiles(files);
  }

  return (
    <div className="flex flex-row gap-2">
      <input
        ref={camaraRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="hidden"
        data-origen="camara"
        onChange={(e) => tomar(e.currentTarget)}
      />
      <input
        ref={galeriaRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        data-origen="galeria"
        onChange={(e) => tomar(e.currentTarget)}
      />
      <Button
        type="button"
        className="h-auto min-h-11 flex-1 whitespace-normal rounded-xl bg-black px-2 py-2 text-sm leading-tight text-white hover:bg-black/90"
        disabled={disabled}
        onClick={() => camaraRef.current?.click()}
      >
        <Camera className="size-4" />
        Tomar foto
      </Button>
      <Button
        type="button"
        variant="outline"
        className="h-auto min-h-11 flex-1 whitespace-normal rounded-xl px-2 py-2 text-sm leading-tight"
        disabled={disabled}
        onClick={() => galeriaRef.current?.click()}
      >
        <ImageIcon className="size-4" />
        Elegir varias fotos
      </Button>
    </div>
  );
}

export type FotoVisor = { id: string; src: string | null; titulo: string };

/** Foto en grande, con flechas para pasar a la anterior/siguiente. `children`: acciones de la foto. */
export function VisorFotos({
  fotos,
  indice,
  onCambiar,
  onCerrar,
  children,
}: {
  fotos: FotoVisor[];
  indice: number;
  onCambiar: (indice: number) => void;
  onCerrar: () => void;
  children?: React.ReactNode;
}) {
  const foto = fotos[indice];
  const hayAnterior = indice > 0;
  const haySiguiente = indice < fotos.length - 1;

  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
      if (e.key === "ArrowLeft" && hayAnterior) onCambiar(indice - 1);
      if (e.key === "ArrowRight" && haySiguiente) onCambiar(indice + 1);
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [indice, hayAnterior, haySiguiente, onCambiar, onCerrar]);

  if (!foto) return null;
  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black/85 p-3"
      role="dialog"
      aria-modal="true"
      aria-label={foto.titulo}
      onClick={onCerrar}
    >
      <button
        type="button"
        className="absolute top-3 right-3 rounded-full bg-white/90 p-2"
        aria-label="Cerrar"
        onClick={onCerrar}
      >
        <X className="size-5" />
      </button>
      <div className="relative flex w-full max-w-4xl items-center justify-center" onClick={(e) => e.stopPropagation()}>
        {hayAnterior ? (
          <button
            type="button"
            className="absolute left-0 z-10 rounded-full bg-white/80 p-2"
            aria-label="Foto anterior"
            onClick={() => onCambiar(indice - 1)}
          >
            <ChevronLeft className="size-5" />
          </button>
        ) : null}
        {foto.src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto.src} alt={foto.titulo} className="max-h-[72vh] w-auto max-w-full object-contain" />
        ) : (
          <p className="text-sm text-white">No se pudo cargar la foto.</p>
        )}
        {haySiguiente ? (
          <button
            type="button"
            className="absolute right-0 z-10 rounded-full bg-white/80 p-2"
            aria-label="Foto siguiente"
            onClick={() => onCambiar(indice + 1)}
          >
            <ChevronRight className="size-5" />
          </button>
        ) : null}
      </div>
      <div className="mt-3 w-full max-w-4xl text-center" onClick={(e) => e.stopPropagation()}>
        <p className="text-sm text-white">
          {foto.titulo} · {indice + 1} de {fotos.length}
        </p>
        {children ? <div className="mt-3 flex flex-wrap items-center justify-center gap-2">{children}</div> : null}
      </div>
    </div>
  );
}

export function Confirmar({
  titulo,
  detalle,
  textoBoton,
  ocupado,
  onCancelar,
  onConfirmar,
}: {
  titulo: string;
  detalle?: string;
  textoBoton: string;
  ocupado?: boolean;
  onCancelar: () => void;
  onConfirmar: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-2xl bg-white p-4 shadow-lg">
        <p className="text-sm font-semibold">{titulo}</p>
        {detalle ? <p className="mt-1 text-sm text-muted-foreground">{detalle}</p> : null}
        <div className="mt-4 flex gap-2">
          <button type="button" className="h-11 flex-1 rounded-xl border text-sm" onClick={onCancelar} disabled={ocupado}>
            Cancelar
          </button>
          <button
            type="button"
            className="h-11 flex-1 rounded-xl bg-[#e30613] text-sm font-semibold text-white disabled:opacity-60"
            onClick={onConfirmar}
            disabled={ocupado}
          >
            {ocupado ? "Borrando…" : textoBoton}
          </button>
        </div>
      </div>
    </div>
  );
}
