"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { OpcionEvento } from "@/lib/contingencias/cargar";
import type { NuevaContingencia } from "@/lib/contingencias/guardar";
import { nombreContingencia } from "@/lib/contingencias/nombre";
import { formatFechaCl } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

const CAMPO =
  "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 text-base outline-none md:text-sm focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10";

type Props = {
  /** Subcategoría donde se crea (nombre visible y id). */
  subcategoria: string;
  subtipoId: string;
  /** Nombres de las contingencias que ya existen en esta subcategoría. */
  nombresExistentes: string[];
  /** Eventos de Lluvias y temporales que se pueden enlazar. */
  eventos: OpcionEvento[];
  onCrear: (input: NuevaContingencia) => Promise<void>;
  onCancelar: () => void;
};

/** Formulario "Nueva contingencia". El nombre se arma solo con la subcategoría y la fecha. */
export function FormularioContingencia({
  subcategoria,
  subtipoId,
  nombresExistentes,
  eventos,
  onCrear,
  onCancelar,
}: Props) {
  const [eventoId, setEventoId] = useState("");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nombre = fechaInicio ? nombreContingencia(subcategoria, fechaInicio, nombresExistentes) : "";
  // Lo normal es una contingencia por mes: si ese mes ya tiene una, el nombre lleva el día.
  const mesRepetido = !!fechaInicio && nombre !== nombreContingencia(subcategoria, fechaInicio, []);

  const faltan: string[] = [];
  if (!fechaInicio) faltan.push("fecha de inicio");
  if (fechaFin && fechaInicio && fechaFin < fechaInicio) faltan.push("fecha de término posterior al inicio");

  async function crear() {
    if (faltan.length > 0 || guardando) return;
    setError(null);
    setGuardando(true);
    try {
      await onCrear({
        subtipoId,
        nombre,
        fechaInicio,
        fechaFin: fechaFin || null,
        descripcion,
        eventoId: eventoId || null,
      });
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
      <div>
        <h2 className="text-base font-semibold">Nueva contingencia · {subcategoria}</h2>
        <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
          Nombre:{" "}
          {nombre ? (
            <span className="font-semibold text-zinc-900">{nombre}</span>
          ) : (
            <span>se arma solo al elegir la fecha de inicio</span>
          )}
        </p>
        {mesRepetido ? (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Ya hay una contingencia de {subcategoria} este mes. Si es el mismo evento, registra los gastos
            ahí. Crea otra solo si es un evento distinto: por eso su nombre lleva el día.
          </p>
        ) : null}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid grid-cols-2 gap-3 md:col-span-2 md:max-w-md">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Inicio</span>
            <input type="date" className={CAMPO} value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Término (opcional)</span>
            <input type="date" className={CAMPO} value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} />
          </label>
        </div>
        {eventos.length > 0 ? (
          <label className="flex flex-col gap-1.5 text-sm md:col-span-2 md:max-w-md">
            <span className="font-medium">Evento de Lluvias y temporales (opcional)</span>
            <select className={CAMPO} value={eventoId} onChange={(e) => setEventoId(e.target.value)}>
              <option value="">Sin evento</option>
              {eventos.map((ev) => (
                <option key={ev.id} value={ev.id} disabled={ev.ocupado}>
                  {ev.nombre}
                  {ev.fecha ? ` (${formatFechaCl(ev.fecha)})` : ""}
                  {ev.ocupado ? " · ya enlazado" : ""}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">
              Enlaza los gastos con las filtraciones del evento: desde cada uno se puede ir al otro.
            </span>
          </label>
        ) : null}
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
