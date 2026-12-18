import { cn } from "@/lib/utils";
import { SITUACION_LABEL, type EstadoMantencion, type SituacionPortico } from "@/lib/portico/logica";

const CLASE_SITUACION: Record<SituacionPortico, string> = {
  programada: "bg-neutral-100 text-neutral-700",
  en_curso: "bg-blue-50 text-blue-700",
  atrasada: "bg-red-100 text-red-700",
  terminada: "bg-emerald-50 text-emerald-700",
};

export function PildoraSituacion({ situacion, className }: { situacion: SituacionPortico; className?: string }) {
  return (
    <span
      data-situacion={situacion}
      className={cn("inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", CLASE_SITUACION[situacion], className)}
    >
      {SITUACION_LABEL[situacion]}
    </span>
  );
}

export const MANTENCION: Record<EstadoMantencion, { texto: string; clase: string }> = {
  vencida: { texto: "Vencida", clase: "bg-red-100 text-red-700" },
  pronto: { texto: "Pronto", clase: "bg-amber-100 text-amber-800" },
  al_dia: { texto: "Al día", clase: "bg-emerald-50 text-emerald-700" },
  programada: { texto: "Programada", clase: "bg-blue-50 text-blue-700" },
  sin_registro: { texto: "Sin registro", clase: "bg-neutral-100 text-neutral-600" },
  sin_frecuencia: { texto: "Cuando se necesite", clase: "bg-neutral-100 text-neutral-600" },
};

export function PildoraMantencion({ estado }: { estado: EstadoMantencion }) {
  return (
    <span className={cn("inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", MANTENCION[estado].clase)}>
      {MANTENCION[estado].texto}
    </span>
  );
}
