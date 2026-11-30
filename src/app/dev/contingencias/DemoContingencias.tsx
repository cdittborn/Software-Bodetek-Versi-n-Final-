"use client";

import { useState } from "react";
import Link from "next/link";
import { ContingenciasListado } from "@/components/contingencias/ContingenciasListado";
import { FichaContingencia } from "@/components/contingencias/FichaContingencia";
import { FormularioContingencia } from "@/components/contingencias/FormularioContingencia";
import { FormularioGasto, type GastoNuevo } from "@/components/contingencias/FormularioGasto";
import {
  CONTINGENCIAS_DEMO,
  DESTINOS_DEMO,
  EVENTO_DEMO,
  OTROS_EVENTOS_DEMO,
  SUBCATEGORIAS_DEMO,
  SUB_LLUVIAS,
} from "@/app/dev/contingencias/datos";
import { conHistorialDeEjemplo } from "@/app/dev/contingencias/historialDemo";
import { entradaEdicion, type EntradaHistorial } from "@/lib/contingencias/historial";
import { TIPO_GASTO_LABEL, type Contingencia } from "@/lib/contingencias/gastos";
import { nombreContingencia } from "@/lib/contingencias/nombre";
import type { ContingenciaDesdeExcel } from "@/lib/contingencias/excelGastos";
import { formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

export type VistaDemo =
  | { nombre: "lista"; subtipoId: string }
  | { nombre: "ficha"; id: string }
  | { nombre: "formulario" }
  | { nombre: "evento" };

const BASE = "/dev/contingencias";
const hrefSub = (subtipoId: string) => (subtipoId === SUB_LLUVIAS.id ? BASE : `${BASE}/robos`);

/** Pone a cada contingencia su nombre automático, en orden, como lo haría la app al crearlas. */
function conNombresAutomaticos(cs: Contingencia[]): Contingencia[] {
  const usados = new Map<string, string[]>();
  return cs.map((c) => {
    const previos = usados.get(c.subtipoId) ?? [];
    const nombre = nombreContingencia(c.subcategoria, c.fechaInicio, previos);
    usados.set(c.subtipoId, [...previos, nombre]);
    return { ...c, nombre };
  });
}

type Props = {
  vista: VistaDemo;
  /** Planilla real leída del computador local (no de la base). */
  excel: ContingenciaDesdeExcel | null;
  /** La misma planilla sin correcciones (para comparar las alertas). */
  excelOriginal: ContingenciaDesdeExcel | null;
  errorExcel: string | null;
};

/** Demo sin base de datos. Nada se guarda: los cambios viven solo en esta pestaña. */
/** Quien hace los cambios en la demo. */
const AUTOR_DEMO = "Tú (demo)";

function entradaDemo(accion: EntradaHistorial["accion"], cambios: EntradaHistorial["cambios"]): EntradaHistorial {
  return { id: `demo-${accion}-${Date.now()}`, fecha: new Date().toISOString(), autor: AUTOR_DEMO, accion, cambios };
}

export function DemoContingencias({ vista, excel, excelOriginal, errorExcel }: Props) {
  // Una sola contingencia "real": Lluvias · Agosto 2026, con la planilla corregida y enlazada al evento.
  // (Sin planilla en este computador, la reemplaza la de datos inventados.)
  // Todo lo demás va aparte, en "Ejemplos de la demo", para que no parezcan contingencias reales.
  const [{ iniciales, idsEjemplo }] = useState(() => {
    const inventada = CONTINGENCIAS_DEMO.find((c) => c.id === "demo-temporal")!;
    const principal = excel ? { ...excel.contingencia, evento: EVENTO_DEMO } : { ...inventada, evento: EVENTO_DEMO };
    const ejemplos: Contingencia[] = [
      ...(excelOriginal ? [{ ...excelOriginal.contingencia, nombre: "Planilla original, sin corregir" }] : []),
      ...(excel ? [{ ...inventada, nombre: "Temporal con datos inventados" }] : []),
      ...CONTINGENCIAS_DEMO.filter((c) => c.id !== "demo-temporal").map((c) => ({
        ...c,
        nombre: `${c.subcategoria} con datos inventados`,
      })),
    ];
    return {
      iniciales: [...conNombresAutomaticos([principal]), ...ejemplos].map(conHistorialDeEjemplo),
      idsEjemplo: new Set(ejemplos.map((c) => c.id)),
    };
  });
  const esEjemplo = (id: string) => idsEjemplo.has(id);
  const [contingencias, setContingencias] = useState<Contingencia[]>(iniciales);
  const [creando, setCreando] = useState(false);
  const idPrincipal = excel?.contingencia.id ?? "demo-temporal";
  const destinosDe = (id: string) =>
    (excel && id === excel.contingencia.id) || (excelOriginal && id === excelOriginal.contingencia.id)
      ? (excel ?? excelOriginal)!.destinos
      : DESTINOS_DEMO;
  const [aviso, setAviso] = useState<string | null>(null);

  function agregarGasto(contingenciaId: string, gasto: GastoNuevo) {
    setContingencias((cs) =>
      cs.map((c) =>
        c.id === contingenciaId
          ? {
              ...c,
              gastos: [
                ...c.gastos,
                {
                  ...gasto,
                  id: `nuevo-${Date.now()}`,
                  historial: [entradaDemo("creado", [])],
                },
              ],
            }
          : c,
      ),
    );
    setAviso(
      `Se agregó “${gasto.empresa}” (${TIPO_GASTO_LABEL[gasto.tipo]}, ${formatMontoClp(gasto.valorNeto)} neto) solo en esta pestaña. Al recargar la página desaparece: la demo no guarda nada.`,
    );
  }

  function adjuntar(contingenciaId: string, gastoId: string, tipo: "documento" | "cotizacion", archivo: File) {
    setContingencias((cs) =>
      cs.map((c) =>
        c.id !== contingenciaId
          ? c
          : {
              ...c,
              gastos: c.gastos.map((g) =>
                g.id !== gastoId
                  ? g
                  : {
                      ...g,
                      ...(tipo === "documento" ? { tieneDocumentoAdjunto: true } : { tieneCotizacionAdjunta: true }),
                      historial: [
                        ...(g.historial ?? []),
                        entradaDemo("archivo", [
                          {
                            campo: tipo === "documento" ? "Factura o boleta (PDF)" : "Cotización (PDF)",
                            antes: "Sin PDF",
                            despues: archivo.name,
                          },
                        ]),
                      ],
                    },
              ),
            },
      ),
    );
    setAviso(
      `Demo: “${archivo.name}” quedó marcado como ${tipo === "documento" ? "factura" : "cotización"} adjunta solo en esta pestaña. El archivo no se sube a ninguna parte; en la versión final se guardaría junto al gasto.`,
    );
  }

  // quienPaga (propuesta): en la demo el cambio vive solo en esta pestaña.
  function cambiarPagador(contingenciaId: string, gastoId: string, pagador: NonNullable<Contingencia["gastos"][number]["quienPaga"]>) {
    setContingencias((cs) =>
      cs.map((c) =>
        c.id !== contingenciaId
          ? c
          : {
              ...c,
              gastos: c.gastos.map((g) => {
                if (g.id !== gastoId) return g;
                const nuevo = { ...g, quienPaga: pagador };
                const e = entradaEdicion(g, nuevo, AUTOR_DEMO, new Date().toISOString(), `demo-${Date.now()}`);
                return e ? { ...nuevo, historial: [...(g.historial ?? []), e] } : nuevo;
              }),
            },
      ),
    );
  }

  const ficha = vista.nombre === "ficha" ? contingencias.find((c) => c.id === vista.id) : undefined;
  const subActiva = vista.nombre === "lista" ? vista.subtipoId : ficha ? ficha.subtipoId : SUB_LLUVIAS.id;
  const sub = SUBCATEGORIAS_DEMO.find((x) => x.id === subActiva) ?? SUB_LLUVIAS;
  const deLaSub = contingencias.filter((c) => c.subtipoId === sub.id && !esEjemplo(c.id));
  const ejemplos = contingencias.filter((c) => esEjemplo(c.id));
  const conEvento = contingencias.find((c) => c.evento?.id === EVENTO_DEMO.id);
  const eventosDemo = [EVENTO_DEMO, ...OTROS_EVENTOS_DEMO].map((e) => ({
    id: e.id,
    nombre: e.nombre,
    fecha: e.fecha,
    ocupado: contingencias.some((c) => c.evento?.id === e.id),
  }));

  return (
    <main className="min-h-screen w-full bg-[#f6f7f8] text-neutral-900">
      <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <p>
            {excel ? (
              <>
                <strong>Demo con la planilla real del temporal</strong> (leída de este computador,{" "}
                {excel.correccionesAplicadas.length === 0
                  ? "sin correcciones"
                  : `con ${excel.correccionesAplicadas.length} ${excel.correccionesAplicadas.length === 1 ? "corrección" : "correcciones"} confirmada${excel.correccionesAplicadas.length === 1 ? "" : "s"}`}
                ) y datos inventados. No usa la base de datos y nada se guarda.
              </>
            ) : (
              <>
                <strong>Demo con datos inventados.</strong> No usa la base de datos y nada se guarda.
              </>
            )}
          </p>
          <nav aria-label="Vistas de la demo" className="flex flex-wrap gap-1">
            <EnlaceVista href={BASE} activo={vista.nombre === "lista"}>
              Lista
            </EnlaceVista>
            <EnlaceVista href={`${BASE}/evento`} activo={vista.nombre === "evento"}>
              Evento
            </EnlaceVista>
            <EnlaceVista href={`${BASE}/ficha/${idPrincipal}`} activo={vista.nombre === "ficha"}>
              Ficha
            </EnlaceVista>
            <EnlaceVista href={`${BASE}/formulario`} activo={vista.nombre === "formulario"}>
              Formulario
            </EnlaceVista>
          </nav>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 md:grid-cols-[210px_minmax(0,1fr)] md:py-8">
        <MenuDemo activa={vista.nombre === "evento" ? null : sub.id} />
        <div className="min-w-0">
        {excel?.avisosCorrecciones.length ? (
          <div role="alert" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {excel.avisosCorrecciones.map((a, i) => (
              <p key={i}>{a}</p>
            ))}
          </div>
        ) : null}
        {errorExcel ? (
          <p role="alert" className="mb-6 rounded-xl border border-[#f2c3c8] bg-[#fdeced] px-4 py-3 text-sm text-[#a4131f]">
            No se pudo leer la planilla del temporal: {errorExcel} Se muestran solo datos inventados.
          </p>
        ) : null}
        {aviso ? (
          <div
            role="status"
            className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <p>{aviso}</p>
            <button
              type="button"
              aria-label="Cerrar aviso"
              className="flex size-11 shrink-0 items-center justify-center rounded-md text-lg hover:bg-emerald-100"
              onClick={() => setAviso(null)}
            >
              ×
            </button>
          </div>
        ) : null}

        {vista.nombre === "lista" && creando ? (
          <div className="mb-6">
            <FormularioContingencia
              subcategoria={sub.nombre}
              subtipoId={sub.id}
              nombresExistentes={deLaSub.map((c) => c.nombre)}
              eventos={eventosDemo}
              onCancelar={() => setCreando(false)}
              onCrear={async (input) => {
                const evento = [EVENTO_DEMO, ...OTROS_EVENTOS_DEMO].find((e) => e.id === input.eventoId);
                setContingencias((cs) => [
                  ...cs,
                  {
                    id: `demo-nueva-${Date.now()}`,
                    nombre: input.nombre,
                    subtipoId: sub.id,
                    subcategoria: sub.nombre,
                    evento: evento ? { ...evento, href: evento.id === EVENTO_DEMO.id ? EVENTO_DEMO.href : null } : null,
                    fechaInicio: input.fechaInicio,
                    fechaFin: input.fechaFin,
                    descripcion: input.descripcion,
                    aprendizajes: "",
                    gastos: [],
                  },
                ]);
                setCreando(false);
                setAviso(`Demo: se creó “${input.nombre}” solo en esta pestaña. Al recargar desaparece.`);
              }}
            />
          </div>
        ) : null}

        {vista.nombre === "lista" ? (
          <ContingenciasListado
            subcategoria={sub.nombre}
            contingencias={deLaSub}
            hrefFicha={(id) => `${BASE}/ficha/${id}`}
            accion={
              creando ? null : (
                <button
                  type="button"
                  className="min-h-[48px] w-full rounded-md bg-[#c8102e] px-4 text-sm font-medium text-white hover:bg-[#a4131f] sm:w-auto"
                  onClick={() => setCreando(true)}
                >
                  + Nueva contingencia
                </button>
              )
            }
          />
        ) : null}

        {vista.nombre === "lista" && ejemplos.length > 0 ? <EjemplosDemo ejemplos={ejemplos} /> : null}

        {vista.nombre === "ficha" && ficha && esEjemplo(ficha.id) ? (
          <p role="note" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <strong>Ejemplo de la demo:</strong> no es una contingencia real. Sirve para ver cómo funciona la ficha.
          </p>
        ) : null}

        {vista.nombre === "evento" ? (
          <EventoDemo hrefGastos={conEvento ? `${BASE}/ficha/${conEvento.id}` : null} />
        ) : null}

        {vista.nombre === "ficha" && ficha ? (
          <FichaContingencia
            contingencia={ficha}
            destinos={destinosDe(ficha.id)}
            hrefLista={hrefSub(ficha.subtipoId)}
            puedeEditar
            textoGuardar="Guardar (demo)"
            onGuardarGasto={(g) => agregarGasto(ficha.id, g)}
            onAdjuntar={(gastoId, tipo, archivo) => adjuntar(ficha.id, gastoId, tipo, archivo)}
            onCambiarPagador={(gastoId, pagador) => cambiarPagador(ficha.id, gastoId, pagador)}
          />
        ) : null}

        {vista.nombre === "ficha" && !ficha ? (
          <p className="text-sm">Esa contingencia no existe en la demo.</p>
        ) : null}

        {vista.nombre === "formulario" ? (
          <div className="mx-auto flex max-w-3xl flex-col gap-4">
            <Link href={BASE} className="inline-flex min-h-[44px] w-fit items-center text-sm font-medium text-muted-foreground hover:text-zinc-900">
              ← Contingencias · Lluvias
            </Link>
            <FormularioGasto
              destinos={destinosDe(idPrincipal)}
              textoGuardar="Guardar (demo)"
              onGuardar={(g) =>
                setAviso(
                  `Demo: el gasto “${g.empresa}” (${formatMontoClp(g.valorNeto)} neto, repartido en ${g.repartos.length} destino${g.repartos.length === 1 ? "" : "s"}) está correcto, pero no se guarda nada.`,
                )
              }
            />
          </div>
        ) : null}
        </div>
      </div>
    </main>
  );
}

/** Sección aparte con la planilla sin corregir y los datos inventados: no son contingencias reales. */
function EjemplosDemo({ ejemplos }: { ejemplos: Contingencia[] }) {
  return (
    <section aria-labelledby="ejemplos-titulo" className="mt-10 rounded-xl border-2 border-dashed border-zinc-300 p-4">
      <h2 id="ejemplos-titulo" className="text-base font-semibold">
        Ejemplos de la demo
      </h2>
      <p className="text-sm text-muted-foreground">
        No son contingencias reales y no estarán en la versión final. Sirven para mostrar las alertas con la planilla
        sin corregir y cómo se ve una ficha con datos inventados.
      </p>
      <ul className="mt-3 grid gap-2 md:grid-cols-2">
        {ejemplos.map((c) => (
          <li key={c.id}>
            <Link
              href={`${BASE}/ficha/${c.id}`}
              className="flex min-h-[44px] flex-col rounded-lg border border-zinc-200 bg-white px-3 py-2 hover:border-zinc-400"
            >
              <span className="text-sm font-medium">{c.nombre}</span>
              <span className="text-xs text-muted-foreground">
                Ejemplo · {c.subcategoria} · {c.gastos.length} gasto{c.gastos.length === 1 ? "" : "s"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Maqueta del menú lateral: Contingencias es una categoría más, con sus subcategorías. */
function MenuDemo({ activa }: { activa: string | null }) {
  return (
    <aside aria-label="Menú (maqueta)" className="rounded-xl border border-zinc-200 bg-white p-3 text-sm md:self-start">
      <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Menú (maqueta)</p>
      <p className="px-2 py-1.5 text-muted-foreground">Techumbres y canales</p>
      <p className="px-2 py-1.5 text-muted-foreground">Imagen</p>
      <p className="mt-1 flex items-center gap-2 px-2 py-1.5 font-semibold">
        <span aria-hidden className="size-2.5 rounded-full bg-[#C7707D]" />
        Contingencias
      </p>
      <ul className="flex flex-col gap-0.5 pl-4">
        {SUBCATEGORIAS_DEMO.map((s) => (
          <li key={s.id}>
            <Link
              href={hrefSub(s.id)}
              aria-current={activa === s.id ? "page" : undefined}
              className={cn(
                "flex min-h-[44px] items-center rounded-md px-2",
                activa === s.id ? "bg-zinc-100 font-medium" : "hover:bg-zinc-50",
              )}
            >
              {s.nombre}
              {s.id !== SUB_LLUVIAS.id ? <span className="ml-1 text-xs text-muted-foreground">(ejemplo)</span> : null}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 px-2 text-xs text-muted-foreground">
        De partida solo existe Lluvias. El Gerente General agrega otras (como Robos) con el lápiz del menú, y
        funcionan igual.
      </p>
    </aside>
  );
}

/** Maqueta de la cabecera del evento de Lluvias y temporales, con el enlace a sus gastos. */
function EventoDemo({ hrefGastos }: { hrefGastos: string | null }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Lluvias y temporales / Eventos</p>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight">{EVENTO_DEMO.nombre}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Filtración-proyectos del evento (maqueta)</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
          {["Dashboard general", "Ver consolidado", "Materiales comprados", "Informe para seguro"].map((t) => (
            <span
              key={t}
              className="inline-flex h-11 items-center justify-center rounded-md border border-zinc-200 px-4 text-sm text-muted-foreground"
            >
              {t}
            </span>
          ))}
          {hrefGastos ? (
            <Link
              href={hrefGastos}
              className="inline-flex h-11 min-h-[44px] items-center justify-center rounded-md border-2 border-[#c8102e] bg-white px-4 text-sm font-medium text-[#c8102e] hover:bg-[#fdeced]"
            >
              Ver gastos de la contingencia
            </Link>
          ) : null}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Así se vería la cabecera del evento en Techumbres y canales › Lluvias y temporales: el botón nuevo
        &ldquo;Ver gastos de la contingencia&rdquo; lleva a la ficha de gastos, y la ficha tiene &ldquo;Ver
        evento&rdquo; para volver.
      </p>
    </div>
  );
}

function EnlaceVista({
  href,
  activo,
  children,
}: {
  href: string;
  activo: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={activo ? "page" : undefined}
      className={cn(
        "inline-flex min-h-[44px] items-center rounded-md px-3 font-medium",
        activo ? "bg-amber-200" : "hover:bg-amber-100",
      )}
    >
      {children}
    </Link>
  );
}
