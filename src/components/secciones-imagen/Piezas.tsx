import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { formatoPesos } from "@/lib/secciones-imagen/logica";
import { ESTADO_ELEMENTO_LABEL, type EstadoElemento } from "@/lib/secciones-imagen/logica";

/** Colores del estado de cada jardín o bandera (en el plano y en las tarjetas). */
export const COLOR_ESTADO: Record<EstadoElemento, { fondo: string; borde: string; clase: string }> = {
  atrasado: { fondo: "#FECACA", borde: "#DC2626", clase: "bg-red-100 text-red-700" },
  vencida: { fondo: "#FECACA", borde: "#DC2626", clase: "bg-red-100 text-red-700" },
  pronto: { fondo: "#FDE68A", borde: "#D97706", clase: "bg-amber-100 text-amber-800" },
  al_dia: { fondo: "#BBF7D0", borde: "#16A34A", clase: "bg-emerald-50 text-emerald-700" },
  sin_registro: { fondo: "#DCFCE7", borde: "#86A08E", clase: "bg-neutral-100 text-neutral-600" },
  retirado: { fondo: "#E5E7EB", borde: "#9CA3AF", clase: "bg-neutral-100 text-neutral-500" },
};

export function PildoraEstado({ estado, femenino = false }: { estado: EstadoElemento; femenino?: boolean }) {
  const texto = estado === "retirado" ? (femenino ? "Retirada" : "Retirado") : ESTADO_ELEMENTO_LABEL[estado];
  return (
    <span className={cn("inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", COLOR_ESTADO[estado].clase)}>
      {texto}
    </span>
  );
}

export function Indicador({
  etiqueta,
  valor,
  detalle,
  alerta = false,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  alerta?: boolean;
}) {
  return (
    <div className={cn("rounded-xl border bg-white p-3", alerta ? "border-red-200 bg-red-50" : "border-[#e6e3de]")}>
      <p className="text-xs text-neutral-500">{etiqueta}</p>
      <p className={cn("text-xl font-semibold tabular-nums", alerta ? "text-red-700" : "")}>{valor}</p>
      {detalle ? <p className="text-xs text-neutral-500">{detalle}</p> : null}
    </div>
  );
}

export function Desglose({ titulo, filas }: { titulo: string; filas: [string, number][] }) {
  return (
    <div>
      <h3 className="mb-1 text-xs font-semibold uppercase text-neutral-500">{titulo}</h3>
      <ul className="space-y-0.5 text-sm">
        {filas.map(([nombre, monto]) => (
          <li key={nombre} className="flex justify-between gap-2">
            <span className="truncate">{nombre}</span>
            <span className="tabular-nums">{formatoPesos(monto)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Filtro({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={`min-h-9 rounded-full border px-3 text-xs ${activo ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white"}`}
    >
      {children}
    </button>
  );
}

export function Dato({ etiqueta, ancho, children }: { etiqueta: string; ancho?: boolean; children: ReactNode }) {
  return (
    <div className={ancho ? "sm:col-span-2" : ""}>
      <dt className="text-xs text-neutral-500">{etiqueta}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function Tarjeta({ titulo, acciones, children, className }: { titulo?: string; acciones?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-[#e6e3de] bg-white p-4", className)}>
      {titulo || acciones ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {titulo ? <h2 className="text-base font-semibold">{titulo}</h2> : <span />}
          {acciones}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function AvisoSeccion({ titulo, faltaSql, error }: { titulo: string; faltaSql: boolean; error: string }) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        {faltaSql
          ? `Falta aplicar en la base el SQL de Jardines y Banderas. Sin eso ${titulo} no puede cargar.`
          : `No se pudo cargar ${titulo}: ${error}`}
      </p>
    </main>
  );
}
