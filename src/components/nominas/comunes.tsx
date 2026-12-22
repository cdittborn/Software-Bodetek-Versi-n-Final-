"use client";

/**
 * Nóminas: piezas de pantalla que usan todas las pestañas (botones, ventanas, barras, chips, adjuntos).
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ACEPTA } from "@/lib/nominas/rutas";
import type { Alerta } from "@/lib/nominas/motor";
import type { Indice } from "@/lib/nominas/logica";
import type { Enlace, Papel } from "@/lib/nominas/tipos";

// ---- Contexto ---------------------------------------------------------------------------------

export type Dialogo =
  | { tipo: "doc"; id: string | null; ini?: Partial<import("@/lib/nominas/tipos").Doc> }
  | { tipo: "importar" }
  | { tipo: "mov"; id: string | null }
  | { tipo: "prov"; id: string | null }
  | { tipo: "cuenta"; nombre: string }
  | { tipo: "regla"; id: string | null; eje: "cc" | "cat" | "pm" }
  | { tipo: "nota"; titulo: string; etiqueta: string; valor?: string; ok: (t: string) => Promise<void> | void; obligatorio?: boolean }
  | { tipo: "aviso"; a: string; txt: string }
  | { tipo: "paso"; accion: import("@/lib/nominas/tipos").AccionFlujo }
  | { tipo: "quincena" }
  | { tipo: "caja"; n: number; nueva: boolean }
  | { tipo: "enviarCaja"; n: number }
  | { tipo: "ronda"; ids: string[]; i: number }
  | { tipo: "copiar"; titulo: string; txt: string };

export type Ctx = {
  I: Indice;
  papel: Papel | null;
  per: string;
  setPer: (p: string) => void;
  ir: (vista: string) => void;
  abrir: (d: Dialogo) => void;
  cerrar: () => void;
  aviso: (t: string) => void;
  /** Corre un cambio, recarga los datos y avisa. Devuelve false si falló. */
  correr: (fn: () => Promise<unknown>, msg?: string) => Promise<boolean>;
  ocupado: boolean;
  cajaN: number;
  setCajaN: (n: number) => void;
  nombreDe: (usuarioId: string | null) => string;
  copiar: (t: string, msg: string) => void;
};

export const NominasCtx = createContext<Ctx | null>(null);
export const useNominas = () => {
  const c = useContext(NominasCtx);
  if (!c) throw new Error("Falta NominasCtx");
  return c;
};

// ---- Piezas ------------------------------------------------------------------------------------

export function Boton({
  children,
  onClick,
  pri,
  lnk,
  chico,
  disabled,
  title,
  type = "button",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  pri?: boolean;
  lnk?: boolean;
  chico?: boolean;
  disabled?: boolean;
  title?: string;
  type?: "button" | "submit";
  className?: string;
}) {
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-md font-medium transition-colors disabled:cursor-default disabled:opacity-50",
        lnk
          ? "px-1.5 py-1 text-[#1240e0] hover:underline"
          : pri
            ? "border border-[#1240e0] bg-[#1240e0] px-3.5 py-2 text-white hover:bg-[#0e34b8]"
            : "border border-neutral-300 bg-white px-3.5 py-2 text-neutral-900 hover:border-[#1240e0]",
        chico ? "min-h-8 text-sm" : "min-h-10",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Modal({ titulo, children, onClose, ancho = "max-w-2xl" }: { titulo: ReactNode; children: ReactNode; onClose: () => void; ancho?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", f);
    ref.current?.querySelector<HTMLElement>("input,textarea,select")?.focus();
    return () => window.removeEventListener("keydown", f);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-3 sm:p-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal className={cn("w-full rounded-xl bg-white p-5 shadow-2xl sm:p-6", ancho)}>
        <h2 className="mb-3 font-heading text-xl font-semibold text-neutral-900">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

export function Campo({ etiqueta, children, ancho = "sm:col-span-2" }: { etiqueta: string; children: ReactNode; ancho?: string }) {
  return (
    <label className={cn("col-span-6 flex flex-col gap-1 text-sm text-neutral-600", ancho)}>
      {etiqueta}
      {children}
    </label>
  );
}

export const claseInput = "min-h-10 w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-base text-neutral-900";

export function Pie({ onCancel, onOk, okTxt = "Guardar", extra, ocupado }: { onCancel: () => void; onOk: () => void; okTxt?: string; extra?: ReactNode; ocupado?: boolean }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {extra}
      <span className="flex-1" />
      <Boton onClick={onCancel}>Cancelar</Boton>
      <Boton pri onClick={onOk} disabled={ocupado}>
        {ocupado ? "Guardando…" : okTxt}
      </Boton>
    </div>
  );
}

export function Chip({ children, n, className }: { children: ReactNode; n?: "a" | "w" | "rc"; className?: string }) {
  return (
    <span
      className={cn(
        "mr-1 mt-1 inline-block rounded px-1.5 py-0.5 text-[13px]",
        n === "a" ? "bg-red-50 text-red-800" : n === "w" ? "bg-amber-50 text-amber-900" : n === "rc" ? "bg-sky-50 text-sky-900" : "bg-neutral-100 text-neutral-700",
        className,
      )}
    >
      {children}
    </span>
  );
}

export const Chips = ({ L }: { L?: Alerta[] }) => (
  <>
    {(L ?? []).map((a) => (
      <Chip key={a.k} n={a.n}>
        {a.t}
      </Chip>
    ))}
  </>
);

const COLORES = ["bg-[#1240e0]", "bg-sky-400", "bg-amber-400"];
export function Barra({ v, alto = "h-[18px]" }: { v: number[]; alto?: string }) {
  const t = v.reduce((a, b) => a + b, 0) || 1;
  return (
    <div className={cn("flex gap-0.5 overflow-hidden rounded bg-neutral-200", alto)} role="img" aria-label={v.map((x) => Math.round((x / t) * 100)).join(", ") + " por ciento"}>
      {v.map((x, i) => (x > 0 ? <i key={i} className={cn("block", COLORES[i])} style={{ width: `${(x / t) * 100}%` }} /> : null))}
    </div>
  );
}
export const Clave = ({ i }: { i: number }) => <i className={cn("mr-1.5 inline-block size-[11px] rounded-sm", COLORES[i])} />;

export function Nota({ children, mal }: { children: ReactNode; mal?: boolean }) {
  return <p className={cn("mt-2.5 rounded-md px-3 py-2", mal ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900")}>{children}</p>;
}

/** Enlaces de Drive y archivos subidos. */
export function Enlaces({ L }: { L: Enlace[] }) {
  if (!L.length) return null;
  return (
    <span className="text-sm">
      {L.map((l, i) => (
        <span key={i}>
          {i > 0 && " · "}
          <a className="text-[#1240e0] hover:underline" href={l.a ? `/api/nominas/archivo/${l.a}` : l.u} target="_blank" rel="noopener noreferrer">
            {l.t || "Respaldo"}
          </a>
        </span>
      ))}
    </span>
  );
}

/** Botón "Subir doc" (PDF o foto) para un documento o movimiento. */
export function SubirDoc({ onArchivos, texto = "Subir doc", lnk = true }: { onArchivos: (L: File[]) => void; texto?: string; lnk?: boolean }) {
  const [clave, setClave] = useState(0);
  return (
    <label
      className={cn(
        "relative inline-flex cursor-pointer items-center overflow-hidden rounded-md font-medium focus-within:outline focus-within:outline-2 focus-within:outline-sky-400",
        lnk ? "px-1.5 py-1 text-sm text-[#1240e0] hover:underline" : "min-h-10 border border-neutral-300 bg-white px-3.5 py-2",
      )}
    >
      {texto}
      <input
        key={clave}
        type="file"
        accept={ACEPTA}
        multiple
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(e) => {
          const L = [...(e.target.files ?? [])];
          setClave((k) => k + 1);
          if (L.length) onArchivos(L);
        }}
      />
    </label>
  );
}
