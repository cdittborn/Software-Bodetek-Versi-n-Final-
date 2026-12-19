"use client";

import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { COLOR_ATRASADA, COLOR_TERMINADA, moverMes, semanasDelMes } from "@/lib/fachadas/vista/calendario";
import type { ConfigSeccion } from "@/lib/secciones-imagen/config";
import {
  DIAS_LISTA,
  eventosDelDia,
  eventosDelMes,
  formatoFecha,
  marcasDelDia,
  proximosDias,
  segmentosSemana,
  SITUACION_LABEL,
  type Evento,
  type MarcaDia,
  type Situacion,
} from "@/lib/secciones-imagen/logica";

/**
 * Calendario de Jardines o Banderas (Mes, Lista y Año). Copia del calendario del Pórtico (que no se toca),
 * con los tipos de trabajo de cada sección y el código del jardín o bandera en cada barra.
 */

type Cfg = Pick<ConfigSeccion, "tipos" | "tipoLabel" | "colores">;

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MAX_CARRILES = 4;
const ALTO_BARRA = 22;
const MAX_PUNTOS = 3;

const CLASE_SITUACION: Record<Situacion, string> = {
  programada: "bg-neutral-100 text-neutral-700",
  en_curso: "bg-blue-50 text-blue-700",
  atrasada: "bg-red-50 text-red-700",
  terminada: "bg-neutral-100 text-neutral-500",
};

export function estiloEvento(cfg: Cfg, e: { tipo: string; situacion: Situacion }): CSSProperties {
  if (e.situacion === "terminada") {
    return {
      background: COLOR_TERMINADA.fondo,
      color: COLOR_TERMINADA.texto,
      border: `1.5px solid ${COLOR_TERMINADA.borde}`,
      textDecoration: "line-through",
    };
  }
  const color = cfg.colores[e.tipo] ?? { fondo: "#F3F4F6", borde: "#6B7280", texto: "#111827" };
  return {
    background: color.fondo,
    color: color.texto,
    border: `1.5px solid ${e.situacion === "atrasada" ? COLOR_ATRASADA : color.borde}`,
  };
}

function textoFechas(e: Evento): string {
  return e.desde === e.hasta ? formatoFecha(e.desde) : `${formatoFecha(e.desde)} al ${formatoFecha(e.hasta)}`;
}

function descripcion(cfg: Cfg, e: Evento): string {
  return `${e.donde} · ${cfg.tipoLabel[e.tipo] ?? e.tipo} · ${SITUACION_LABEL[e.situacion]} · ${textoFechas(e)}`;
}

function Muestra({ estilo, children }: { estilo: CSSProperties; children: string }) {
  return (
    <span className="rounded px-1.5 py-0.5 text-[11px] font-medium" style={estilo}>
      {children}
    </span>
  );
}

function Leyenda({ cfg }: { cfg: Cfg }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-700">
      {cfg.tipos.map((tipo) => (
        <Muestra key={tipo} estilo={estiloEvento(cfg, { tipo, situacion: "programada" })}>
          {cfg.tipoLabel[tipo] ?? tipo}
        </Muestra>
      ))}
      <span className="mx-1 h-4 w-px bg-neutral-300" aria-hidden="true" />
      <Muestra estilo={{ background: "#FFFFFF", color: "#374151", border: `1.5px solid ${COLOR_ATRASADA}` }}>
        Atrasado (no se marcó como hecho)
      </Muestra>
      <Muestra estilo={estiloEvento(cfg, { tipo: cfg.tipos[0] ?? "", situacion: "terminada" })}>Terminado</Muestra>
    </div>
  );
}

type MesVisible = { anio: number; mes: number };

function BotonFlecha({ etiqueta, onClick, children }: { etiqueta: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      onClick={onClick}
      className="size-11 rounded-md border border-neutral-300 bg-white text-lg"
    >
      {children}
    </button>
  );
}

function VistaMes({
  cfg,
  eventos,
  hoy,
  onAbrir,
  mes,
  setMes,
}: {
  cfg: Cfg;
  eventos: Evento[];
  hoy: string;
  onAbrir: (intervencionId: string) => void;
  mes: MesVisible;
  setMes: (cambio: (m: MesVisible) => MesVisible) => void;
}) {
  const semanas = semanasDelMes(mes.anio, mes.mes);
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <BotonFlecha etiqueta="Mes anterior" onClick={() => setMes((m) => moverMes(m.anio, m.mes, -1))}>
          ‹
        </BotonFlecha>
        <p className="text-sm font-semibold" aria-live="polite">
          {MESES[mes.mes - 1]} {mes.anio}
        </p>
        <BotonFlecha etiqueta="Mes siguiente" onClick={() => setMes((m) => moverMes(m.anio, m.mes, 1))}>
          ›
        </BotonFlecha>
      </div>
      <div role="group" aria-label={`Calendario de ${MESES[mes.mes - 1]} ${mes.anio}`} className="overflow-hidden rounded-lg border border-neutral-200">
        <div className="grid grid-cols-7 bg-neutral-50 text-center text-[11px] font-medium uppercase text-neutral-500">
          {DIAS_SEMANA.map((d) => (
            <div key={d} className="py-1.5">
              {d}
            </div>
          ))}
        </div>
        {semanas.map((semana, i) => {
          const { segmentos, ocultosPorDia } = segmentosSemana(semana, eventos, MAX_CARRILES);
          const hayOcultos = ocultosPorDia.some((n) => n > 0);
          return (
            <div
              key={i}
              className="grid grid-cols-7 gap-y-0.5 border-t border-neutral-200"
              style={{ gridTemplateRows: `24px repeat(${MAX_CARRILES}, ${ALTO_BARRA}px) ${hayOcultos ? "18px" : "4px"}` }}
            >
              {semana.map((dia, col) => (
                <div
                  key={`fondo-${col}`}
                  className={`border-l border-neutral-100 ${col === 0 ? "border-l-0" : ""} ${dia ? "" : "bg-neutral-50"}`}
                  style={{ gridColumn: col + 1, gridRow: "1 / -1" }}
                />
              ))}
              {semana.map((dia, col) =>
                dia ? (
                  <p
                    key={`num-${dia}`}
                    className={`px-1.5 pt-1 text-right text-xs ${dia === hoy ? "font-bold text-[#e30613]" : "text-neutral-500"}`}
                    style={{ gridColumn: col + 1, gridRow: 1 }}
                  >
                    {dia === hoy ? "Hoy · " : ""}
                    {Number(dia.slice(8))}
                  </p>
                ) : null,
              )}
              {segmentos.map((s) => {
                const izq = s.continuaAntes ? 0 : 6;
                const der = s.continuaDespues ? 0 : 6;
                return (
                  <button
                    key={`${s.evento.id}-${i}`}
                    type="button"
                    data-evento={s.evento.situacion}
                    onClick={() => onAbrir(s.evento.intervencionId)}
                    title={descripcion(cfg, s.evento)}
                    aria-label={descripcion(cfg, s.evento)}
                    className="z-10 truncate px-1.5 text-left text-[11px] font-semibold leading-[19px]"
                    style={{
                      ...estiloEvento(cfg, s.evento),
                      gridColumn: `${s.colInicio + 1} / ${s.colFin + 2}`,
                      gridRow: s.carril + 2,
                      marginLeft: s.continuaAntes ? 0 : 3,
                      marginRight: s.continuaDespues ? 0 : 3,
                      borderRadius: `${izq}px ${der}px ${der}px ${izq}px`,
                    }}
                  >
                    {s.continuaAntes ? "← " : ""}
                    {s.evento.donde} · {cfg.tipoLabel[s.evento.tipo] ?? s.evento.tipo}
                  </button>
                );
              })}
              {ocultosPorDia.map((n, col) =>
                n > 0 ? (
                  <p
                    key={`mas-${col}`}
                    className="z-10 px-1.5 text-[11px] text-neutral-500"
                    style={{ gridColumn: col + 1, gridRow: MAX_CARRILES + 2 }}
                  >
                    +{n} más
                  </p>
                ) : null,
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function VistaLista({
  cfg,
  eventos,
  hoy,
  onAbrir,
}: {
  cfg: Cfg;
  eventos: Evento[];
  hoy: string;
  onAbrir: (intervencionId: string) => void;
}) {
  const lista = proximosDias(eventos, hoy);
  return (
    <div className="min-w-0">
      <h3 className="mb-2 text-sm font-semibold">Próximos {DIAS_LISTA} días</h3>
      {lista.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#e6e3de] px-3 py-6 text-center text-sm text-neutral-500">
          Nada programado en los próximos {DIAS_LISTA} días.
        </p>
      ) : (
        <ul className="space-y-2">
          {lista.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => onAbrir(e.intervencionId)}
                className={`flex w-full items-start gap-3 rounded-lg border p-2.5 text-left text-sm hover:bg-neutral-50 ${
                  e.situacion === "atrasada"
                    ? "border-red-300 bg-red-50/50"
                    : e.situacion === "en_curso"
                      ? "border-blue-200 bg-blue-50/40"
                      : "border-neutral-200 bg-white"
                }`}
              >
                <span className="mt-0.5 h-8 w-1.5 shrink-0 rounded-full" style={estiloEvento(cfg, e)} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{cfg.tipoLabel[e.tipo] ?? e.tipo}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${CLASE_SITUACION[e.situacion]}`}>
                      {SITUACION_LABEL[e.situacion]}
                    </span>
                  </span>
                  <span className="block text-xs text-neutral-500">
                    {e.donde} · {textoFechas(e)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function colorMarca(cfg: Cfg, m: MarcaDia): string {
  if (m.situacion === "atrasada") return COLOR_ATRASADA;
  if (m.situacion === "terminada") return COLOR_TERMINADA.borde;
  return cfg.colores[m.tipo]?.borde ?? "#6B7280";
}

function VistaAnio({
  cfg,
  eventos,
  hoy,
  anio,
  onCambiarAnio,
  onAbrirMes,
}: {
  cfg: Cfg;
  eventos: Evento[];
  hoy: string;
  anio: number;
  onCambiarAnio: (delta: number) => void;
  onAbrirMes: (mes: number) => void;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <BotonFlecha etiqueta="Año anterior" onClick={() => onCambiarAnio(-1)}>
          ‹
        </BotonFlecha>
        <p className="text-sm font-semibold" aria-live="polite">
          {anio}
        </p>
        <BotonFlecha etiqueta="Año siguiente" onClick={() => onCambiarAnio(1)}>
          ›
        </BotonFlecha>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {MESES.map((nombreMes, i) => {
          const mes = i + 1;
          const delMes = eventosDelMes(eventos, anio, mes);
          const atrasadas = delMes.filter((e) => e.situacion === "atrasada").length;
          const esMesActual = hoy.slice(0, 7) === `${anio}-${String(mes).padStart(2, "0")}`;
          const cuenta = `${delMes.length} ${delMes.length === 1 ? "trabajo" : "trabajos"}`;
          const textoAtrasadas = atrasadas ? `${atrasadas} atrasado${atrasadas === 1 ? "" : "s"}` : "";
          return (
            <button
              key={mes}
              type="button"
              onClick={() => onAbrirMes(mes)}
              aria-label={`Ver ${nombreMes} ${anio}: ${cuenta}${textoAtrasadas ? `, ${textoAtrasadas}` : ""}`}
              className={`rounded-lg border p-2 text-left hover:border-neutral-400 hover:bg-neutral-50 ${
                esMesActual ? "border-neutral-900" : "border-neutral-200"
              }`}
            >
              <span className="mb-1 flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold">{nombreMes}</span>
                <span className={`text-[11px] ${atrasadas ? "font-medium text-red-700" : "text-neutral-500"}`}>
                  {delMes.length ? cuenta : "—"}
                  {textoAtrasadas ? ` · ${textoAtrasadas}` : ""}
                </span>
              </span>
              <span className="grid grid-cols-7 text-center text-[10px] uppercase text-neutral-400" aria-hidden="true">
                {DIAS_SEMANA.map((d) => (
                  <span key={d}>{d[0]}</span>
                ))}
              </span>
              <span className="grid grid-cols-7" aria-hidden="true">
                {semanasDelMes(anio, mes)
                  .flat()
                  .map((dia, col) => {
                    if (!dia) return <span key={`v-${col}`} className="h-7" />;
                    const marcas = delMes.length ? marcasDelDia(cfg.tipos, delMes, dia) : [];
                    const detalle = marcas.length
                      ? eventosDelDia(delMes, dia)
                          .map((e) => descripcion(cfg, e))
                          .join("\n")
                      : undefined;
                    return (
                      <span
                        key={dia}
                        title={detalle}
                        className={`flex h-7 flex-col items-center justify-start rounded text-[11px] leading-4 ${
                          dia === hoy ? "font-bold text-[#e30613]" : marcas.length ? "text-neutral-900" : "text-neutral-400"
                        }`}
                      >
                        {Number(dia.slice(8))}
                        <span className="flex h-1.5 gap-px">
                          {marcas.slice(0, MAX_PUNTOS).map((m) => (
                            <span
                              key={`${m.tipo}-${m.situacion}`}
                              className="size-1.5 rounded-full"
                              style={{ background: colorMarca(cfg, m) }}
                            />
                          ))}
                        </span>
                      </span>
                    );
                  })}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-neutral-500">Pasa el mouse sobre un día para ver sus trabajos. Haz clic en un mes para abrirlo.</p>
    </div>
  );
}

const CONSULTA_ANGOSTA = "(max-width: 639px)";

function suscribirAncho(aviso: () => void) {
  const mq = window.matchMedia(CONSULTA_ANGOSTA);
  mq.addEventListener("change", aviso);
  return () => mq.removeEventListener("change", aviso);
}

function leerAngosta() {
  return window.matchMedia(CONSULTA_ANGOSTA).matches;
}

type Modo = "mes" | "lista" | "anio";
const NOMBRE_MODO: Record<Modo, string> = { mes: "Mes", lista: "Lista", anio: "Año" };

export function CalendarioSeccion({
  cfg,
  eventos,
  hoy,
  onAbrir,
}: {
  cfg: Cfg;
  eventos: Evento[];
  hoy: string;
  onAbrir: (intervencionId: string) => void;
}) {
  // En celular parte en "Lista"; en pantalla grande, en "Mes".
  const [elegido, setElegido] = useState<Modo | null>(null);
  const esAngosta = useSyncExternalStore(suscribirAncho, leerAngosta, () => false);
  const modo: Modo = elegido ?? (esAngosta ? "lista" : "mes");
  const [mes, setMes] = useState<MesVisible>(() => ({ anio: Number(hoy.slice(0, 4)), mes: Number(hoy.slice(5, 7)) }));

  return (
    <section aria-label="Calendario de mantenciones" className="rounded-xl border border-[#e6e3de] bg-white p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Calendario</h2>
        <div role="group" aria-label="Vista del calendario" className="flex rounded-md border border-neutral-300 p-0.5">
          {(["mes", "lista", "anio"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={modo === m}
              onClick={() => setElegido(m)}
              className={`min-h-10 rounded px-4 text-sm ${modo === m ? "bg-neutral-900 text-white" : ""}`}
            >
              {NOMBRE_MODO[m]}
            </button>
          ))}
        </div>
      </div>
      {eventos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#e6e3de] px-3 py-8 text-center text-sm text-neutral-500">
          Aún no hay trabajos programados.
        </p>
      ) : (
        <>
          <div className="mb-3">
            <Leyenda cfg={cfg} />
          </div>
          {modo === "mes" ? (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <VistaMes cfg={cfg} eventos={eventos} hoy={hoy} onAbrir={onAbrir} mes={mes} setMes={setMes} />
              <VistaLista cfg={cfg} eventos={eventos} hoy={hoy} onAbrir={onAbrir} />
            </div>
          ) : modo === "anio" ? (
            <VistaAnio
              cfg={cfg}
              eventos={eventos}
              hoy={hoy}
              anio={mes.anio}
              onCambiarAnio={(d) => setMes((m) => ({ anio: m.anio + d, mes: m.mes }))}
              onAbrirMes={(n) => {
                setMes((m) => ({ anio: m.anio, mes: n }));
                setElegido("mes");
              }}
            />
          ) : (
            <VistaLista cfg={cfg} eventos={eventos} hoy={hoy} onAbrir={onAbrir} />
          )}
        </>
      )}
    </section>
  );
}
