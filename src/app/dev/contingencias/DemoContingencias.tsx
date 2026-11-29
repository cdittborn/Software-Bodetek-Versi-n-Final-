"use client";

import { useState } from "react";
import Link from "next/link";
import { ContingenciasListado } from "@/components/contingencias/ContingenciasListado";
import { FichaContingencia } from "@/components/contingencias/FichaContingencia";
import { FormularioGasto, type GastoNuevo } from "@/components/contingencias/FormularioGasto";
import { CONTINGENCIAS_DEMO, DESTINOS_DEMO } from "@/app/dev/contingencias/datos";
import { conHistorialDeEjemplo } from "@/app/dev/contingencias/historialDemo";
import { entradaEdicion, type EntradaHistorial } from "@/lib/contingencias/historial";
import { TIPO_GASTO_LABEL, type Contingencia } from "@/lib/contingencias/gastos";
import type { ContingenciaDesdeExcel } from "@/lib/contingencias/excelGastos";
import { formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

export type VistaDemo =
  | { nombre: "lista" }
  | { nombre: "ficha"; id: string }
  | { nombre: "formulario" };

const BASE = "/dev/contingencias";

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
  const [contingencias, setContingencias] = useState<Contingencia[]>(() =>
    [
      ...(excel ? [excel.contingencia] : []),
      ...(excelOriginal ? [excelOriginal.contingencia] : []),
      ...CONTINGENCIAS_DEMO,
    ].map(conHistorialDeEjemplo),
  );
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
            <EnlaceVista href={`${BASE}/ficha/${idPrincipal}`} activo={vista.nombre === "ficha"}>
              Ficha
            </EnlaceVista>
            <EnlaceVista href={`${BASE}/formulario`} activo={vista.nombre === "formulario"}>
              Formulario
            </EnlaceVista>
          </nav>
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 py-6 md:py-8">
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

        {vista.nombre === "lista" ? (
          <ContingenciasListado
            contingencias={contingencias}
            hrefFicha={(id) => `${BASE}/ficha/${id}`}
            accion={
              <button
                type="button"
                className="min-h-[48px] w-full rounded-md bg-[#c8102e] px-4 text-sm font-medium text-white hover:bg-[#a4131f] sm:w-auto"
                onClick={() => setAviso("En la demo no se crean contingencias. En la versión final este botón abre el formulario de una nueva.")}
              >
                + Nueva contingencia
              </button>
            }
          />
        ) : null}

        {vista.nombre === "ficha" && ficha ? (
          <FichaContingencia
            contingencia={ficha}
            destinos={destinosDe(ficha.id)}
            hrefLista={BASE}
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
              ← Contingencias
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
    </main>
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
