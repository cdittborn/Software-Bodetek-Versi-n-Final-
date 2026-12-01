"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { BotonesInforme } from "@/components/contingencias/BotonesInforme";
import { FichaContingencia } from "@/components/contingencias/FichaContingencia";
import type { GastoNuevo } from "@/components/contingencias/FormularioGasto";
import { EventoPestanas, type SeccionEvento } from "@/components/emergencias/EventoPestanas";
import { EventoDashboardAvance } from "@/components/emergencias/evento-dashboard/EventoDashboardAvance";
import { EventoMaterialesVista } from "@/components/emergencias/evento-materiales/EventoMaterialesVista";
import { opcionesProyectoMaterial } from "@/lib/filtracion/cargarComprasEvento";
import { enriquecerProyectos } from "@/lib/filtracion/completitud";
import { ordenarProyectos } from "@/lib/filtracion/filtrosEvento";
import { EventoFiltracionConsolidado } from "@/components/emergencias/evento-consolidado/EventoFiltracionConsolidado";
import { InformeSeguroRuta } from "@/components/informe-seguro/InformeSeguroRuta";
import { SeccionGastosInforme } from "@/components/informe-seguro/SeccionGastosInforme";
import { CONTINGENCIAS_DEMO, DESTINOS_DEMO, SUB_LLUVIAS } from "@/app/dev/contingencias/datos";
import {
  CATEGORIA_DEMO,
  COMPRAS_DEMO,
  EVENTO_ID_DEMO,
  FILTRACIONES_DEMO,
  RECINTOS_DEMO,
  SUBTIPO_DEMO,
} from "@/app/dev/contingencias/filtracionesDemo";
import { conHistorialDeEjemplo } from "@/app/dev/contingencias/historialDemo";
import { MenuDemo } from "@/app/dev/contingencias/MenuDemo";
import { entradaEdicion, type EntradaHistorial } from "@/lib/contingencias/historial";
import { TIPO_GASTO_LABEL, rangoFechasGastos, resumenContingencia, type Contingencia } from "@/lib/contingencias/gastos";
import type { ContingenciaDesdeExcel } from "@/lib/contingencias/excelGastos";
import { datosInforme } from "@/lib/contingencias/informe";
import {
  aprobarAlFacturar,
  cotizacionesDesdeGastos,
  resumenCotizacionesAprobadas,
  type Cotizacion,
} from "@/lib/contingencias/cotizaciones";
import { aplicarLecturaFactura } from "@/lib/contingencias/lecturaFactura";
import {
  completarGastosDesdeCompras,
  comprasAgregadasAGastos,
  comprasTambienEnGastos,
} from "@/lib/contingencias/comprasYGastos";
import { compararCompras } from "@/lib/contingencias/compararMateriales";
import { ComparacionComprasPlanilla } from "@/components/contingencias/ComparacionComprasPlanilla";
import { totalMaterialesDeCompras } from "@/lib/filtracion/dashboardCostosEvento";
import type { DatosDocumento } from "@/lib/contingencias/leerDocumento";
import { borradorDemo, fuenteDemo, previewsDemo } from "@/lib/informe-seguro/demo-datos";
import { armarVistaLiquidador } from "@/lib/informe-seguro/vista";
import { formatFechaCl, formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

export type VistaDemo = { nombre: "lista" } | { nombre: "evento"; id: string; pestana: SeccionEvento };

const BASE = "/dev/contingencias";
/** Nombre del evento después de la migración (hoy se llama "Temporal 16 ago 2026"). */
const NOMBRE_EVENTO = "Lluvias · Agosto 2026";
const FECHA_EVENTO = "2026-08-16";

const hrefEvento = (id: string, p: SeccionEvento = "filtraciones") =>
  p === "filtraciones" ? `${BASE}/e/${id}` : `${BASE}/e/${id}/${p}`;

type Props = {
  vista: VistaDemo;
  /** Planilla real leída del computador local (no de la base). */
  excel: ContingenciaDesdeExcel | null;
  /** La misma planilla sin correcciones (para comparar las alertas). */
  excelOriginal: ContingenciaDesdeExcel | null;
  errorExcel: string | null;
};

/** Quien hace los cambios en la demo. */
const AUTOR_DEMO = "Tú (demo)";

function entradaDemo(accion: EntradaHistorial["accion"], cambios: EntradaHistorial["cambios"]): EntradaHistorial {
  return { id: `demo-${accion}-${Date.now()}`, fecha: new Date().toISOString(), autor: AUTOR_DEMO, accion, cambios };
}

/** Informe del liquidador de la demo con el nombre nuevo del evento. */
const vistaInforme = armarVistaLiquidador(fuenteDemo, {
  ...borradorDemo,
  encabezado: {
    ...borradorDemo.encabezado,
    nombre: `Informe para seguro — ${NOMBRE_EVENTO}`,
    nombreEvento: NOMBRE_EVENTO,
  },
});

/** Demo sin base de datos. Nada se guarda: los cambios viven solo en esta pestaña. */
export function DemoContingencias({ vista, excel, excelOriginal, errorExcel }: Props) {
  // Un solo evento real: Lluvias · Agosto 2026, con la planilla corregida (o datos inventados si no está).
  // Lo demás va aparte, en "Ejemplos de la demo".
  const [{ iniciales, cotizacionesIniciales, idsEjemplo, idPrincipal }] = useState(() => {
    const inventada = CONTINGENCIAS_DEMO.find((c) => c.id === "demo-temporal")!;
    const base = excel ? excel.contingencia : inventada;
    // Los gastos agregados desde una compra (Suminco) se completan con los datos de esa compra.
    const principal: Contingencia = {
      ...base,
      nombre: NOMBRE_EVENTO,
      evento: null,
      gastos: completarGastosDesdeCompras(
        base.gastos,
        COMPRAS_DEMO,
        FILTRACIONES_DEMO.map((f) => ({
          trabajoId: f.id,
          recintoId: f.recinto_id,
          codigo: f.recinto_codigo,
          arrendatario: f.recinto_arrendatario,
        })),
        excel?.destinos ?? DESTINOS_DEMO,
      ),
    };
    const ejemplos: Contingencia[] = [
      ...(excelOriginal ? [{ ...excelOriginal.contingencia, nombre: "Planilla original, sin corregir" }] : []),
      ...(excel ? [{ ...inventada, nombre: "Gastos con datos inventados" }] : []),
    ];
    // Cotizaciones armadas solas desde los gastos de cada evento (las de la planilla).
    const cotizacionesIniciales: Record<string, Cotizacion[]> = {};
    const conCotizacion = [principal, ...ejemplos].map((c) => {
      const r = cotizacionesDesdeGastos(c.gastos);
      cotizacionesIniciales[c.id] = r.cotizaciones;
      return { ...c, gastos: r.gastos };
    });
    return {
      iniciales: conCotizacion.map(conHistorialDeEjemplo),
      cotizacionesIniciales,
      idsEjemplo: new Set(ejemplos.map((c) => c.id)),
      idPrincipal: principal.id,
    };
  });
  const esEjemplo = (id: string) => idsEjemplo.has(id);
  const [contingencias, setContingencias] = useState<Contingencia[]>(iniciales);
  const [cotizaciones, setCotizaciones] = useState<Record<string, Cotizacion[]>>(cotizacionesIniciales);
  const cambiarCotizaciones = (id: string, f: (cs: Cotizacion[]) => Cotizacion[]) =>
    setCotizaciones((todas) => ({ ...todas, [id]: f(todas[id] ?? []) }));
  const destinosDe = (id: string) =>
    (excel && id === excel.contingencia.id) || (excelOriginal && id === excelOriginal.contingencia.id)
      ? (excel ?? excelOriginal)!.destinos
      : DESTINOS_DEMO;
  const [aviso, setAviso] = useState<string | null>(null);

  function agregarGasto(contingenciaId: string, gasto: GastoNuevo) {
    setContingencias((cs) =>
      cs.map((c) =>
        c.id === contingenciaId
          ? { ...c, gastos: [...c.gastos, { ...gasto, id: `nuevo-${Date.now()}`, historial: [entradaDemo("creado", [])] }] }
          : c,
      ),
    );
    // Una factura de una cotización pendiente la deja Aprobada.
    cambiarCotizaciones(contingenciaId, (cs) => aprobarAlFacturar(cs, gasto.cotizacionId));
    setAviso(
      `Se agregó “${gasto.empresa}” (${TIPO_GASTO_LABEL[gasto.tipo]}, ${formatMontoClp(gasto.valorNeto)} neto) solo en esta pestaña. Al recargar la página desaparece: la demo no guarda nada.`,
    );
  }

  function adjuntar(
    contingenciaId: string,
    gastoId: string,
    tipo: "documento" | "cotizacion",
    archivo: File,
    lectura?: DatosDocumento | null,
  ) {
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
                      // Si se leyó la factura, completa la fecha y el N° que faltaban.
                      ...(tipo === "documento" && lectura ? aplicarLecturaFactura(g, lectura).gasto : g),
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
      `Demo: “${archivo.name}” quedó marcado como ${tipo === "documento" ? "factura" : "cotización"} adjunta solo en esta pestaña. El archivo no se sube a ninguna parte.`,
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

  const evento = vista.nombre === "evento" ? contingencias.find((c) => c.id === vista.id) : undefined;
  const principal = contingencias.find((c) => c.id === idPrincipal)!;
  const ejemplos = contingencias.filter((c) => esEjemplo(c.id));

  return (
    <main className="min-h-screen w-full bg-[#f6f7f8] text-neutral-900">
      <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <p>
            {excel ? (
              <>
                <strong>Demo:</strong> gastos de la planilla real del temporal (leída de este computador, con{" "}
                {excel.correccionesAplicadas.length} correcciones confirmadas). Filtraciones y fotos inventadas. No usa la
                base de datos y nada se guarda.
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
            <EnlaceVista href={hrefEvento(idPrincipal)} activo={vista.nombre === "evento"}>
              Evento
            </EnlaceVista>
            <EnlaceVista href={`${BASE}/real`} activo={false}>
              Demo con datos reales →
            </EnlaceVista>
          </nav>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 md:grid-cols-[210px_minmax(0,1fr)] md:py-8">
        <div className={vista.nombre === "lista" ? undefined : "hidden md:block"}>
          <MenuDemo hrefLluvias={BASE} />
        </div>
        <div className="min-w-0">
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

          {vista.nombre === "lista" ? (
            <ListaLluvias
              principal={principal}
              ejemplos={ejemplos}
              onNuevo={() =>
                setAviso(
                  "En la demo no se crean eventos. En la versión final, el nombre del evento nuevo se arma solo: “Lluvias · Mes Año”.",
                )
              }
            />
          ) : null}

          {vista.nombre === "evento" && !evento ? <p className="text-sm">Ese evento no existe en la demo.</p> : null}

          {vista.nombre === "evento" && evento ? (
            <div className="flex flex-col gap-6">
              {esEjemplo(evento.id) ? (
                <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <strong>Ejemplo de la demo:</strong> no es un evento real. Sirve para ver las alertas y la ficha de gastos.
                </p>
              ) : null}
              <Encabezado evento={evento} pestana={vista.pestana} />

              {vista.pestana === "filtraciones" ? (
                <EventoFiltracionConsolidado
                  emergencias={FILTRACIONES_DEMO}
                  recintos={RECINTOS_DEMO}
                  proveedores={[]}
                  categoriaId={CATEGORIA_DEMO}
                  subtipoId={SUBTIPO_DEMO}
                  eventoId={EVENTO_ID_DEMO}
                  eventoNombre={evento.nombre}
                  puedeEditar={false}
                  sinEncabezado
                  ocultarCotizacion
                />
              ) : null}

              {vista.pestana === "gastos" ? (
                <FichaContingencia
                  contingencia={evento}
                  destinos={destinosDe(evento.id)}
                  hrefLista={BASE}
                  puedeEditar
                  enPestana
                  textoGuardar="Guardar (demo)"
                  onGuardarGasto={(g) => agregarGasto(evento.id, g)}
                  onAdjuntar={(gastoId, tipo, archivo, lectura) => adjuntar(evento.id, gastoId, tipo, archivo, lectura)}
                  onCambiarPagador={(gastoId, pagador) => cambiarPagador(evento.id, gastoId, pagador)}
                  cotizaciones={cotizaciones[evento.id] ?? []}
                  onAgregarCotizacion={(nueva) => {
                    cambiarCotizaciones(evento.id, (cs) => [...cs, { ...nueva, id: `cot-demo-${Date.now()}` }]);
                    setAviso(`Demo: la cotización de “${nueva.empresa}” se agregó solo en esta pestaña. No se guarda nada.`);
                  }}
                  onCambiarEstadoCotizacion={(id, estado) =>
                    cambiarCotizaciones(evento.id, (cs) => cs.map((x) => (x.id === id ? { ...x, estado } : x)))
                  }
                />
              ) : null}

              {vista.pestana === "informe" ? (
                <PestanaInforme evento={evento} cotizaciones={cotizaciones[evento.id] ?? []} />
              ) : null}

              {vista.pestana === "dashboard" ? (
                <EventoDashboardAvance
                  emergencias={FILTRACIONES_DEMO}
                  recintos={RECINTOS_DEMO}
                  proveedores={[]}
                  categoriaId={CATEGORIA_DEMO}
                  subtipoId={SUBTIPO_DEMO}
                  eventoId={EVENTO_ID_DEMO}
                  eventoNombre={evento.nombre}
                  puedeEditar={false}
                  materiales={totalMaterialesDeCompras(COMPRAS_DEMO)}
                  sinEncabezado
                />
              ) : null}

              {vista.pestana === "materiales" ? (
                <EventoMaterialesVista
                  categoriaId={CATEGORIA_DEMO}
                  subtipoId={SUBTIPO_DEMO}
                  eventoId={EVENTO_ID_DEMO}
                  eventoNombre={evento.nombre}
                  compras={COMPRAS_DEMO}
                  proyectos={opcionesProyectoMaterial(ordenarProyectos(enriquecerProyectos(FILTRACIONES_DEMO)))}
                  puedeEditar={false}
                  tablasPendientes={false}
                  sinEncabezado
                  recintosCompactos
                  tambienEnGastos={comprasTambienEnGastos(COMPRAS_DEMO, evento.gastos)}
                  alFinal={
                    <ComparacionComprasPlanilla
                      comparacion={compararCompras(
                        COMPRAS_DEMO,
                        evento.gastos.filter((g) => !g.origenCompra),
                      )}
                      insumos={evento.gastos.filter((g) => g.tipo === "insumo" && !g.origenCompra).length}
                      agregadas={comprasAgregadasAGastos(COMPRAS_DEMO, evento.gastos)}
                    />
                  }
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}

function Encabezado({ evento, pestana }: { evento: Contingencia; pestana: SeccionEvento }) {
  const rango = rangoFechasGastos(evento.gastos);
  return (
    <EventoPestanas
      categoria="Contingencias"
      subcategoria={SUB_LLUVIAS.nombre}
      hrefSubcategoria={BASE}
      nombre={evento.nombre}
      fechaEvento={FECHA_EVENTO}
      primerGasto={rango?.desde ?? null}
      ultimoGasto={rango?.hasta ?? null}
      activa={pestana}
      hrefs={{
        filtraciones: hrefEvento(evento.id),
        gastos: hrefEvento(evento.id, "gastos"),
        materiales: hrefEvento(evento.id, "materiales"),
        informe: hrefEvento(evento.id, "informe"),
      }}
      contadores={{ filtraciones: FILTRACIONES_DEMO.length, gastos: evento.gastos.length, materiales: COMPRAS_DEMO.length }}
      hrefsExtra={{ dashboard: hrefEvento(evento.id, "dashboard") }}
    />
  );
}

/** Informe único: lo de hoy (recintos y fotos de antes y después) más la sección de gastos. */
function PestanaInforme({ evento, cotizaciones }: { evento: Contingencia; cotizaciones: Cotizacion[] }) {
  const datos = datosInforme(evento, { detallePersonal: false });
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        <p>
          <strong>Un solo informe</strong> con los recintos, las fotos de antes y después y los gastos. Así lo vería el
          liquidador.
        </p>
        <p className="mt-1">
          El link que ya tiene el liquidador no cambia: sigue mostrando la versión que se publicó. Los gastos aparecen
          cuando se publique una versión nueva. Recintos y fotos de esta vista son los del demo del informe (inventados).
        </p>
      </div>
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <Suspense>
          <InformeSeguroRuta
            modoInicial="liquidador"
            controles={false}
            fuente={vistaInforme.fuente}
            inicial={vistaInforme.borrador}
            urls={previewsDemo}
          />
        </Suspense>
      </div>
      <div className="rounded-xl border border-zinc-200 bg-white p-4 md:p-6">
        <SeccionGastosInforme datos={datos} cotizaciones={resumenCotizacionesAprobadas(cotizaciones, evento.gastos)} />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Descargar solo los gastos</p>
        <BotonesInforme contingencia={evento} />
      </div>
    </div>
  );
}

function ListaLluvias({
  principal,
  ejemplos,
  onNuevo,
}: {
  principal: Contingencia;
  ejemplos: Contingencia[];
  onNuevo: () => void;
}) {
  const r = resumenContingencia(principal.gastos);
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Contingencias</p>
          <h1 className="text-xl font-semibold md:text-2xl">Lluvias</h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Cada evento reúne sus filtraciones, sus gastos y su informe. Lo normal es un evento por mes.
          </p>
        </div>
        <button
          type="button"
          className="min-h-[48px] w-full rounded-md bg-[#c8102e] px-4 text-sm font-medium text-white hover:bg-[#a4131f] sm:w-auto"
          onClick={onNuevo}
        >
          + Nuevo evento
        </button>
      </header>
      <ul className="grid gap-3 md:grid-cols-2">
        <li>
          <Link
            href={hrefEvento(principal.id)}
            className="flex h-full flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-400"
          >
            <div>
              <p className="text-base font-semibold">{principal.nombre}</p>
              <p className="text-xs text-muted-foreground">Evento del {formatFechaCl(FECHA_EVENTO)}</p>
            </div>
            <div className="mt-auto grid grid-cols-2 gap-2">
              <div>
                <p className="text-2xl font-semibold tabular-nums">{FILTRACIONES_DEMO.length}</p>
                <p className="text-xs text-muted-foreground">filtraciones</p>
              </div>
              <div>
                <p className="text-2xl font-semibold tabular-nums">{formatMontoClp(r.neto)}</p>
                <p className="text-xs text-muted-foreground">gastos neto · {r.n} gastos</p>
              </div>
            </div>
          </Link>
        </li>
      </ul>

      {ejemplos.length > 0 ? (
        <section aria-labelledby="ejemplos-titulo" className="mt-6 rounded-xl border-2 border-dashed border-zinc-300 p-4">
          <h2 id="ejemplos-titulo" className="text-base font-semibold">
            Ejemplos de la demo
          </h2>
          <p className="text-sm text-muted-foreground">
            No son eventos reales y no estarán en la versión final. Sirven para ver las alertas con la planilla sin
            corregir y una ficha de gastos con datos inventados.
          </p>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {ejemplos.map((c) => (
              <li key={c.id}>
                <Link
                  href={hrefEvento(c.id, "gastos")}
                  className="flex min-h-[44px] flex-col rounded-lg border border-zinc-200 bg-white px-3 py-2 hover:border-zinc-400"
                >
                  <span className="text-sm font-medium">{c.nombre}</span>
                  <span className="text-xs text-muted-foreground">
                    Ejemplo · {c.gastos.length} gasto{c.gastos.length === 1 ? "" : "s"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function EnlaceVista({ href, activo, children }: { href: string; activo: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={activo ? "page" : undefined}
      className={cn("inline-flex min-h-[44px] items-center rounded-md px-3 font-medium", activo ? "bg-amber-200" : "hover:bg-amber-100")}
    >
      {children}
    </Link>
  );
}
