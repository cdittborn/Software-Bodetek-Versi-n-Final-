"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DetalleGastos, type OnAdjuntar } from "@/components/contingencias/DetalleGastos";
import {
  FormularioGasto,
  type ArchivosGasto,
  type GastoNuevo,
} from "@/components/contingencias/FormularioGasto";
import { ResumenContingencia } from "@/components/contingencias/ResumenContingencia";
import { RevisarAlertas } from "@/components/contingencias/RevisarAlertas";
import { GastosSinFactura } from "@/components/contingencias/GastosSinFactura";
import { BotonesInforme } from "@/components/contingencias/BotonesInforme";
// quienPaga (propuesta)
import { ResumenQuienPaga } from "@/components/contingencias/ResumenQuienPaga";
import { FUNCION_QUIEN_PAGA, type Pagador } from "@/lib/contingencias/quienPaga";
import { alertasContingencia } from "@/lib/contingencias/alertas";
import { TotalPorBodega } from "@/components/contingencias/TotalPorBodega";
import { LecturaFacturaAdjunta, type LecturaAdjunta } from "@/components/contingencias/LecturaFacturaAdjunta";
import { CotizacionesGastos } from "@/components/contingencias/CotizacionesGastos";
import type { CotizacionNueva } from "@/components/contingencias/FormularioCotizacion";
import type { Cotizacion, EstadoCotizacion } from "@/lib/contingencias/cotizaciones";
import { esPdf, leerFacturaDePdf } from "@/lib/contingencias/leerPdf";
import {
  contarGastosConFaltantes,
  rangoFechasGastos,
  resumenContingencia,
  totalPorBodega,
  type Contingencia,
  type OpcionDestino,
  type TipoGasto,
} from "@/lib/contingencias/gastos";
import { formatFechaCl } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

type Props = {
  contingencia: Contingencia;
  destinos: OpcionDestino[];
  hrefLista: string;
  puedeEditar: boolean;
  onGuardarGasto?: (gasto: GastoNuevo, archivos: ArchivosGasto) => void | Promise<void>;
  /** Si viene, permite editar los aprendizajes. */
  onGuardarAprendizajes?: (texto: string) => void | Promise<void>;
  /** Adjuntar la factura o la cotización a un gasto ya registrado. */
  onAdjuntar?: OnAdjuntar;
  /** quienPaga (propuesta): si viene, se muestra el resumen y se puede elegir por gasto. */
  onCambiarPagador?: (gastoId: string, pagador: Pagador) => void;
  textoGuardar?: string;
  /** Dentro de la pestaña "Gastos" del evento: sin título, período ni descargas (los muestra el evento). */
  enPestana?: boolean;
  /** Cotizaciones del evento: si vienen, se muestra la sección y la factura se asocia a una. */
  cotizaciones?: Cotizacion[];
  onAgregarCotizacion?: (c: CotizacionNueva, pdf: File | null) => void | Promise<void>;
  onCambiarEstadoCotizacion?: (id: string, estado: EstadoCotizacion) => void;
};

/** Ficha de una contingencia: resumen, detalle por tipo, total por bodega y aprendizajes. */
export function FichaContingencia({
  contingencia,
  destinos,
  hrefLista,
  puedeEditar,
  onGuardarGasto,
  onAdjuntar,
  onGuardarAprendizajes,
  onCambiarPagador,
  textoGuardar,
  enPestana = false,
  cotizaciones,
  onAgregarCotizacion,
  onCambiarEstadoCotizacion,
}: Props) {
  const conQuienPaga = FUNCION_QUIEN_PAGA && !!onCambiarPagador;
  const [tipo, setTipo] = useState<TipoGasto>("contratista");
  const [gastoAbierto, setGastoAbierto] = useState<string | null>(null);
  const [formAbierto, setFormAbierto] = useState(false);
  const [editandoAprendizajes, setEditandoAprendizajes] = useState(false);
  const [borrador, setBorrador] = useState("");
  const [guardandoAprendizajes, setGuardandoAprendizajes] = useState(false);
  const [errorAprendizajes, setErrorAprendizajes] = useState<string | null>(null);
  const [lecturaAdjunta, setLecturaAdjunta] = useState<LecturaAdjunta | null>(null);

  /** Al adjuntar una factura en PDF, primero se leen sus datos (en el navegador) y se muestran. */
  const adjuntarConLectura: OnAdjuntar | undefined =
    puedeEditar && onAdjuntar
      ? async (gastoId, tipoAdjunto, archivo) => {
          const gasto = contingencia.gastos.find((x) => x.id === gastoId);
          if (tipoAdjunto !== "documento" || !gasto) {
            await onAdjuntar(gastoId, tipoAdjunto, archivo);
            return;
          }
          const lectura = esPdf(archivo) ? await leerFacturaDePdf(archivo) : undefined;
          await onAdjuntar(gastoId, tipoAdjunto, archivo, lectura);
          setLecturaAdjunta({ gasto, archivo: archivo.name, lectura });
        }
      : undefined;

  async function guardarAprendizajes() {
    if (!onGuardarAprendizajes) return;
    setErrorAprendizajes(null);
    setGuardandoAprendizajes(true);
    try {
      await onGuardarAprendizajes(borrador);
      setEditandoAprendizajes(false);
    } catch (e) {
      setErrorAprendizajes(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setGuardandoAprendizajes(false);
    }
  }
  const { gastos } = contingencia;

  const resumen = useMemo(() => resumenContingencia(gastos), [gastos]);
  const porBodega = useMemo(() => totalPorBodega(gastos), [gastos]);
  const conFaltantes = useMemo(() => contarGastosConFaltantes(gastos), [gastos]);
  const rangoGastos = rangoFechasGastos(gastos);
  const nombresBodegas = useMemo(() => destinos.map((d) => d.destino), [destinos]);
  const alertas = useMemo(
    () => alertasContingencia(gastos, { nombresBodegas }),
    [gastos, nombresBodegas],
  );

  /** Desde "Revisar": cambia a la pestaña del gasto, lo abre y lo muestra. */
  function verGasto(id: string) {
    const g = gastos.find((x) => x.id === id);
    if (!g) return;
    setTipo(g.tipo);
    setGastoAbierto(id);
    requestAnimationFrame(() => {
      const fila =
        [document.getElementById(`gasto-fila-${id}`), document.getElementById(`gasto-fila-m-${id}`)].find(
          (el) => el && el.offsetParent !== null,
        ) ?? null;
      fila?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function verTipo(t: TipoGasto) {
    setTipo(t);
    document.getElementById("detalle-gastos")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        {enPestana ? null : (
          <Link
            href={hrefLista}
            className="inline-flex min-h-[44px] w-fit items-center text-sm font-medium text-muted-foreground hover:text-zinc-900"
          >
            ← Contingencias · {contingencia.subcategoria}
          </Link>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          {enPestana ? (
            <h2 className="text-lg font-semibold">Gastos del evento</h2>
          ) : (
          <div className="min-w-0">
            <span className="inline-flex rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium">
              Contingencias › {contingencia.subcategoria}
            </span>
            <h1 className="mt-2 text-xl font-semibold md:text-2xl">{contingencia.nombre}</h1>
            {/* Período: fecha del evento y primera/última fecha de gasto (la fecha de cada gasto está en la tabla). */}
            <p className="mt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Período</p>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
              <dt className="text-muted-foreground">{contingencia.evento?.fecha ? "Fecha del evento" : "Inicio"}</dt>
              <dd>{formatFechaCl(contingencia.evento?.fecha ?? contingencia.fechaInicio)}</dd>
              {contingencia.fechaFin && contingencia.fechaFin !== contingencia.fechaInicio ? (
                <>
                  <dt className="text-muted-foreground">Término</dt>
                  <dd>{formatFechaCl(contingencia.fechaFin)}</dd>
                </>
              ) : null}
              <dt className="text-muted-foreground">Primer gasto</dt>
              <dd>{rangoGastos ? formatFechaCl(rangoGastos.desde) : "Sin gastos con fecha"}</dd>
              {rangoGastos ? (
                <>
                  <dt className="text-muted-foreground">Último gasto</dt>
                  <dd>{formatFechaCl(rangoGastos.hasta)}</dd>
                </>
              ) : null}
            </dl>
            {contingencia.evento ? (
              <p className="mt-2 text-sm">
                <span className="text-muted-foreground">Evento: </span>
                {contingencia.evento.href ? (
                  <Link
                    href={contingencia.evento.href}
                    className="inline-flex min-h-[44px] items-center font-medium text-[#c8102e] underline-offset-2 hover:underline"
                  >
                    {contingencia.evento.nombre} · Ver evento →
                  </Link>
                ) : (
                  <span className="font-medium">{contingencia.evento.nombre}</span>
                )}
              </p>
            ) : null}
            {contingencia.descripcion ? (
              <p className="mt-2 max-w-2xl text-sm">{contingencia.descripcion}</p>
            ) : null}
          </div>
          )}
          {puedeEditar && onGuardarGasto ? (
            <Button
              type="button"
              className={cn(
                "h-12 min-h-[48px] w-full sm:w-auto",
                formAbierto
                  ? "border-[#c8102e] bg-white text-[#c8102e] hover:bg-[#fdeced]"
                  : "bg-[#c8102e] text-white hover:bg-[#a4131f]",
              )}
              variant={formAbierto ? "outline" : "default"}
              onClick={() => setFormAbierto((v) => !v)}
            >
              {formAbierto ? "Cerrar formulario" : "+ Registrar gasto"}
            </Button>
          ) : null}
        </div>
        {/* Dentro de la ficha del evento, las descargas van en la pestaña Visualización de informe. */}
        {enPestana ? null : <BotonesInforme contingencia={contingencia} />}
        <GastosSinFactura
          gastos={gastos}
          onAdjuntar={adjuntarConLectura}
          onVerGasto={verGasto}
        />
        {lecturaAdjunta ? (
          <LecturaFacturaAdjunta datos={lecturaAdjunta} onCerrar={() => setLecturaAdjunta(null)} />
        ) : null}
      </header>

      {formAbierto && onGuardarGasto ? (
        <FormularioGasto
          destinos={destinos}
          gastosExistentes={gastos}
          conQuienPaga={conQuienPaga}
          textoGuardar={textoGuardar}
          cotizaciones={cotizaciones}
          onCancelar={() => setFormAbierto(false)}
          onGuardar={async (g, archivos) => {
            await onGuardarGasto(g, archivos);
            setTipo(g.tipo);
            setFormAbierto(false);
          }}
        />
      ) : null}

      <ResumenContingencia resumen={resumen} conFaltantes={conFaltantes} onVerTipo={verTipo} />
      {cotizaciones ? (
        <CotizacionesGastos
          cotizaciones={cotizaciones}
          gastos={gastos}
          destinos={destinos}
          onAgregar={puedeEditar ? onAgregarCotizacion : undefined}
          onCambiarEstado={puedeEditar ? onCambiarEstadoCotizacion : undefined}
          textoGuardar={textoGuardar}
        />
      ) : null}
      {conQuienPaga ? <ResumenQuienPaga gastos={gastos} /> : null}
      <RevisarAlertas alertas={alertas} gastos={gastos} onVerGasto={verGasto} />
      <DetalleGastos
        gastos={gastos}
        alertas={alertas}
        abierto={gastoAbierto}
        onAbrir={setGastoAbierto}
        onCambiarPagador={conQuienPaga && puedeEditar ? onCambiarPagador : undefined}
        tipo={tipo}
        onCambiarTipo={setTipo}
        onAdjuntar={adjuntarConLectura}
      />
      <TotalPorBodega datos={porBodega} />

      <section aria-labelledby="aprendizajes-titulo" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="aprendizajes-titulo" className="text-base font-semibold">
            Aprendizajes para la próxima vez
          </h2>
          {puedeEditar && onGuardarAprendizajes && !editandoAprendizajes ? (
            <Button
              type="button"
              variant="outline"
              className="h-11 min-h-[44px]"
              onClick={() => {
                setBorrador(contingencia.aprendizajes);
                setEditandoAprendizajes(true);
              }}
            >
              Editar
            </Button>
          ) : null}
        </div>
        {editandoAprendizajes && onGuardarAprendizajes ? (
          <div className="flex flex-col gap-2">
            <textarea
              aria-label="Aprendizajes"
              className="min-h-[140px] rounded-xl border border-zinc-300 bg-white p-4 text-base leading-relaxed outline-none md:text-sm focus:border-zinc-900"
              value={borrador}
              onChange={(e) => setBorrador(e.target.value)}
              placeholder="Qué pasó, qué se hizo primero, qué proveedores respondieron, qué faltó…"
            />
            {errorAprendizajes ? (
              <p role="alert" className="text-sm text-[#a4131f]">
                {errorAprendizajes}
              </p>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="h-11 min-h-[44px]"
                onClick={() => setEditandoAprendizajes(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="h-11 min-h-[44px] bg-[#c8102e] text-white hover:bg-[#a4131f]"
                disabled={guardandoAprendizajes}
                onClick={() => void guardarAprendizajes()}
              >
                {guardandoAprendizajes ? "Guardando…" : "Guardar aprendizajes"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="whitespace-pre-line rounded-xl border border-zinc-200 bg-white p-4 text-sm leading-relaxed">
            {contingencia.aprendizajes.trim() || (
              <span className="text-muted-foreground">Aún no se han escrito aprendizajes.</span>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
