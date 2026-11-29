"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TIPO_CONTINGENCIA_LABEL, type TipoContingencia } from "@/lib/contingencias/gastos";
import type { NuevaContingencia } from "@/lib/contingencias/guardar";
import { cn } from "@/lib/utils";

const CAMPO =
  "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 text-base outline-none md:text-sm focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10";

type Props = {
  onCrear: (input: NuevaContingencia) => Promise<void>;
  onCancelar: () => void;
};

/** Formulario "Nueva contingencia". */
export function FormularioContingencia({ onCrear, onCancelar }: Props) {
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<TipoContingencia>("lluvia");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const faltan: string[] = [];
  if (!nombre.trim()) faltan.push("nombre");
  if (!fechaInicio) faltan.push("fecha de inicio");
  if (fechaFin && fechaInicio && fechaFin < fechaInicio) faltan.push("fecha de término posterior al inicio");

  async function crear() {
    if (faltan.length > 0 || guardando) return;
    setError(null);
    setGuardando(true);
    try {
      await onCrear({ nombre, tipo, fechaInicio, fechaFin: fechaFin || null, descripcion });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo crear la contingencia");
      setGuardando(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-4 rounded-xl border-2 border-[#c8102e] bg-white p-4 md:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void crear();
      }}
    >
      <h2 className="text-base font-semibold">Nueva contingencia</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm md:col-span-2">
          <span className="font-medium">Nombre</span>
          <input
            className={CAMPO}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej: Temporal 16 ago 2026"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Tipo</span>
          <select className={CAMPO} value={tipo} onChange={(e) => setTipo(e.target.value as TipoContingencia)}>
            {(Object.keys(TIPO_CONTINGENCIA_LABEL) as TipoContingencia[]).map((t) => (
              <option key={t} value={t}>
                {TIPO_CONTINGENCIA_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Inicio</span>
            <input type="date" className={CAMPO} value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Término (opcional)</span>
            <input type="date" className={CAMPO} value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} />
          </label>
        </div>
        <label className="flex flex-col gap-1.5 text-sm md:col-span-2">
          <span className="font-medium">Qué pasó (opcional)</span>
          <textarea
            className={cn(CAMPO, "h-auto min-h-[72px] py-2")}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
          />
        </label>
      </div>
      <div className="flex flex-col gap-3 border-t border-zinc-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className={cn("text-sm font-medium", faltan.length ? "text-[#a4131f]" : "text-emerald-700")}>
            {faltan.length ? `Falta: ${faltan.join(", ")}` : "Todo listo para crear"}
          </p>
          {error ? (
            <p role="alert" className="text-sm font-medium text-[#a4131f]">
              {error}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant="outline" className="h-11 min-h-[44px]" onClick={onCancelar}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={faltan.length > 0 || guardando}
            className="h-11 min-h-[44px] bg-[#c8102e] text-white hover:bg-[#a4131f]"
          >
            {guardando ? "Creando…" : "Crear contingencia"}
          </Button>
        </div>
      </div>
    </form>
  );
}
