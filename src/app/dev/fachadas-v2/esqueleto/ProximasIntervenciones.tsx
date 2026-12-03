"use client";

import { useState } from "react";
import type { VariantePlano } from "@/components/fachadas/plano/PlanoFachadas";
import {
  COLOR_TIPO,
  contarVencidos,
  DIAS_LISTA,
  destacado,
  eventosDelDia,
  moverMes,
  proximosDias,
  semanasDelMes,
  type EventoCalendario,
  type SituacionEvento,
} from "@/app/dev/fachadas-v2/esqueleto/calendario";
import { formatoFecha, TIPOS_DEMO, TIPO_DEMO_LABEL } from "@/app/dev/fachadas-v2/esqueleto/logica";

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MAX_POR_DIA = 3;

const SITUACION: Record<SituacionEvento, { texto: string; clase: string }> = {
  en_curso: { texto: "En curso", clase: "bg-blue-50 text-blue-700" },
  programada: { texto: "Programada", clase: "bg-neutral-100 text-neutral-700" },
  vencido: { texto: "Vencido", clase: "bg-red-50 text-red-700" },
  vence_pronto: { texto: "Vence pronto", clase: "bg-amber-50 text-amber-800" },
  al_dia: { texto: "Vencimiento", clase: "bg-neutral-100 text-neutral-700" },
};

function estiloEvento(e: EventoCalendario) {
  const color = COLOR_TIPO[e.tipo];
  return e.clase === "intervencion"
    ? { background: color.fuerte, color: "#FFFFFF", border: `1.5px solid ${color.fuerte}` }
    : { background: color.suave, color: color.fuerte, border: `1.5px dashed ${color.fuerte}` };
}

function textoEvento(e: EventoCalendario): string {
  return `${e.codigo} ${TIPO_DEMO_LABEL[e.tipo]}`;
}

function descripcionEvento(e: EventoCalendario, nombre: string): string {
  const fechas =
    e.desde === e.hasta ? formatoFecha(e.desde) : `${formatoFecha(e.desde)} al ${formatoFecha(e.hasta)}`;
  const clase = e.clase === "intervencion" ? "Intervención" : "Vencimiento calculado";
  return `${textoEvento(e)} · ${nombre} · ${clase} · ${SITUACION[e.situacion].texto} · ${fechas}`;
}

function Leyenda() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-700">
      {TIPOS_DEMO.map((tipo) => (
        <span key={tipo} className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm" style={{ background: COLOR_TIPO[tipo].fuerte }} aria-hidden="true" />
          {TIPO_DEMO_LABEL[tipo]}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-5 rounded-sm bg-neutral-500" aria-hidden="true" />
        Programada por una persona
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-5 rounded-sm border-[1.5px] border-dashed border-neutral-500 bg-neutral-100" aria-hidden="true" />
        Vencimiento calculado
      </span>
    </div>
  );
}

function Calendario({
  eventos,
  hoy,
  nombres,
  onAbrir,
}: {
  eventos: EventoCalendario[];
  hoy: string;
  nombres: Record<string, string>;
  onAbrir: (codigo: string) => void;
}) {
  const [mes, setMes] = useState(() => ({ anio: Number(hoy.slice(0, 4)), mes: Number(hoy.slice(5, 7)) }));
  const semanas = semanasDelMes(mes.anio, mes.mes);

  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Mes anterior"
          onClick={() => setMes((m) => moverMes(m.anio, m.mes, -1))}
          className="size-11 rounded-md border border-neutral-300 bg-white text-lg"
        >
          ‹
        </button>
        <p className="text-sm font-semibold" aria-live="polite">
          {MESES[mes.mes - 1]} {mes.anio}
        </p>
        <button
          type="button"
          aria-label="Mes siguiente"
          onClick={() => setMes((m) => moverMes(m.anio, m.mes, 1))}
          className="size-11 rounded-md border border-neutral-300 bg-white text-lg"
        >
          ›
        </button>
      </div>
      <div role="grid" aria-label={`Calendario de ${MESES[mes.mes - 1]} ${mes.anio}`} className="overflow-hidden rounded-lg border border-neutral-200">
        <div role="row" className="grid grid-cols-7 bg-neutral-50 text-center text-[11px] font-medium uppercase text-neutral-500">
          {DIAS_SEMANA.map((d) => (
            <div role="columnheader" key={d} className="py-1.5">
              {d}
            </div>
          ))}
        </div>
        {semanas.map((semana, i) => (
          <div role="row" key={i} className="grid grid-cols-7 border-t border-neutral-200">
            {semana.map((dia, j) => {
              if (!dia) return <div role="gridcell" key={j} className="min-h-24 border-l border-neutral-100 bg-neutral-50/60 first:border-l-0" />;
              const delDia = eventosDelDia(eventos, dia);
              const esHoy = dia === hoy;
              return (
                <div role="gridcell" key={dia} className="min-h-24 min-w-0 border-l border-neutral-100 p-1 first:border-l-0">
                  <p className={`mb-1 text-right text-xs ${esHoy ? "font-bold text-[#e30613]" : "text-neutral-500"}`}>
                    {esHoy ? "Hoy · " : ""}
                    {Number(dia.slice(8))}
                  </p>
                  <ul className="space-y-0.5">
                    {delDia.slice(0, MAX_POR_DIA).map((e) => (
                      <li key={e.id}>
                        <button
                          type="button"
                          onClick={() => onAbrir(e.codigo)}
                          title={descripcionEvento(e, nombres[e.codigo] ?? "")}
                          aria-label={descripcionEvento(e, nombres[e.codigo] ?? "")}
                          className="block w-full truncate rounded px-1 py-0.5 text-left text-[11px] font-medium leading-tight"
                          style={estiloEvento(e)}
                        >
                          {textoEvento(e)}
                        </button>
                      </li>
                    ))}
                    {delDia.length > MAX_POR_DIA ? (
                      <li className="px-1 text-[11px] text-neutral-500">+{delDia.length - MAX_POR_DIA} más</li>
                    ) : null}
                  </ul>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function ListaProximos({
  eventos,
  hoy,
  nombres,
  onAbrir,
}: {
  eventos: EventoCalendario[];
  hoy: string;
  nombres: Record<string, string>;
  onAbrir: (codigo: string) => void;
}) {
  const lista = proximosDias(eventos, hoy);
  const vencidos = contarVencidos(eventos);
  return (
    <div className="min-w-0">
      <h3 className="mb-2 text-sm font-semibold">Próximos {DIAS_LISTA} días</h3>
      {vencidos > 0 ? (
        <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          Además hay {vencidos} {vencidos === 1 ? "mantención vencida" : "mantenciones vencidas"} (fachadas en «Requiere
          trabajo»). Se ven en la tabla y en cada ficha.
        </p>
      ) : null}
      {lista.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#e6e3de] px-3 py-6 text-center text-sm text-neutral-500">
          Nada programado ni por vencer en los próximos {DIAS_LISTA} días.
        </p>
      ) : (
        <ul className="space-y-2">
          {lista.map((e) => {
            const resaltar = destacado(e);
            return (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => onAbrir(e.codigo)}
                  className={`flex w-full items-start gap-3 rounded-lg border p-2.5 text-left text-sm hover:bg-neutral-50 ${
                    resaltar ? "border-amber-300 bg-amber-50/40" : "border-neutral-200 bg-white"
                  }`}
                >
                  <span className="mt-0.5 h-8 w-1.5 shrink-0 rounded-full" style={estiloEvento(e)} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{textoEvento(e)}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${SITUACION[e.situacion].clase}`}>
                        {SITUACION[e.situacion].texto}
                      </span>
                    </span>
                    <span className="block truncate text-xs text-neutral-600">{nombres[e.codigo]}</span>
                    <span className="block text-xs text-neutral-500">
                      {e.desde === e.hasta ? formatoFecha(e.desde) : `${formatoFecha(e.desde)} al ${formatoFecha(e.hasta)}`}
                      {" · "}
                      {e.clase === "intervencion" ? "Programada por una persona" : "Vencimiento calculado"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

type Modo = "mes" | "lista";

export function ProximasIntervenciones({
  eventos,
  hoy,
  variante,
  nombres,
  onAbrirFicha,
}: {
  eventos: EventoCalendario[];
  hoy: string;
  variante: VariantePlano;
  nombres: Record<string, string>;
  onAbrirFicha: (codigo: string) => void;
}) {
  // Sin elección de la persona: en celular parte en lista; en pantalla grande, en mes.
  const [elegido, setElegido] = useState<Modo | null>(null);
  const modo: Modo = elegido ?? (variante === "movil" ? "lista" : "mes");
  const hayEventos = eventos.length > 0;

  return (
    <section aria-label="Próximas intervenciones" className="rounded-xl border border-[#e6e3de] bg-white p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Próximas intervenciones</h2>
        <div role="group" aria-label="Vista del calendario" className="flex rounded-md border border-neutral-300 p-0.5">
          {(["mes", "lista"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={modo === m}
              onClick={() => setElegido(m)}
              className={`min-h-10 rounded px-4 text-sm ${modo === m ? "bg-neutral-900 text-white" : ""}`}
            >
              {m === "mes" ? "Mes" : "Lista"}
            </button>
          ))}
        </div>
      </div>

      {!hayEventos ? (
        <p className="rounded-lg border border-dashed border-[#e6e3de] px-3 py-8 text-center text-sm text-neutral-500">
          Aún no hay intervenciones programadas.
        </p>
      ) : (
        <>
          <div className="mb-3">
            <Leyenda />
          </div>
          {modo === "mes" ? (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <Calendario eventos={eventos} hoy={hoy} nombres={nombres} onAbrir={onAbrirFicha} />
              <ListaProximos eventos={eventos} hoy={hoy} nombres={nombres} onAbrir={onAbrirFicha} />
            </div>
          ) : (
            <ListaProximos eventos={eventos} hoy={hoy} nombres={nombres} onAbrir={onAbrirFicha} />
          )}
        </>
      )}
    </section>
  );
}
