"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { PlanoFachadas } from "@/components/fachadas/plano/PlanoFachadas";
import {
  BotonBorrarDocumento,
  DetalleIntervencion,
  LineaCosto,
  type AccionesDetalle,
} from "@/components/fachadas/vista/DetalleIntervencion";
import type { DocumentoCosto, PinturaUsada } from "@/lib/fachadas/vista/costos";
import type { AvisoBorrarIntervencion, ParteDocumento } from "@/lib/fachadas/vista/planillaCostos";
import type { EstadoPlano } from "@/lib/fachadas/plano";
import { ChipEstado, MarcaEstimado } from "@/components/fachadas/vista/VistaPrincipal";
import {
  costoEsReal,
  proximasFachada,
  textoProxima,
  EJECUTOR_DEMO_LABEL,
  ESTADO_INTERVENCION_DEMO_LABEL,
  estadoIntervencionDemo,
  formatoFecha,
  formatoM2,
  formatoPesos,
  nombreFachada,
  textoEmpresas,
  textoOrientacion,
  TIPO_DEMO_LABEL,
  m2EsEstimado,
  m2Fachada,
  type ArchivoDemo,
  type FachadaVista,
  type DocumentoDemo,
  type EvaluacionDemo,
  type IntervencionDemo,
  type MomentoArchivo,
} from "@/lib/fachadas/vista/logica";
import { textoError } from "@/lib/fachadas/errorConexion";

const COLOR_VENCIMIENTO = {
  vencido: "bg-red-50 text-red-700",
  vence_pronto: "bg-amber-50 text-amber-800",
  al_dia: "bg-green-50 text-green-800",
  sin_dato: "bg-neutral-100 text-neutral-600",
} as const;

/** Proveedores, documentos con montos, pintura y frecuencias (pantalla real). */
export type DatosCostosFicha = AccionesDetalle & {
  /** Documentos de las intervenciones de esta fachada. */
  documentos: DocumentoCosto[];
  pinturas: PinturaUsada[];
  pinturaDisponible: boolean;
  nombreProveedor: (id: string | null) => string | null;
  /** Abre "Cada cuántos meses" (quien puede editar). */
  onEditarFrecuencias?: () => void;
  /** Documentos con los repartos aplicados (para el costo de cada intervención). Sin esto, `documentos`. */
  documentosEfectivos?: DocumentoCosto[];
  /** Partes de facturas de otras intervenciones que recibe cada intervención. */
  recibidas?: (intervencionId: string) => ParteDocumento[];
  codigoDe?: (intervencionId: string) => string;
  /** Qué avisar (o si se impide) al borrar una intervención. */
  avisoBorrar?: (intervencion: IntervencionDemo) => AvisoBorrarIntervencion;
};

function Seccion({ titulo, accion, children }: { titulo: string; accion?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-[#e6e3de] bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

function Vacio({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-[#e6e3de] px-3 py-6 text-center text-sm text-neutral-500">
      {children}
    </p>
  );
}

function BotonSubir({
  etiqueta,
  accept,
  onArchivos,
}: {
  etiqueta: string;
  accept: string;
  onArchivos: (archivos: File[]) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className="min-h-11 rounded-md border border-neutral-300 bg-white px-3 text-sm"
      >
        {etiqueta}
      </button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        multiple
        hidden
        onChange={(e) => {
          const archivos = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (archivos.length) onArchivos(archivos);
        }}
      />
    </>
  );
}

const OTRO_MOMENTO: Record<MomentoArchivo, MomentoArchivo> = { antes: "despues", despues: "antes" };
const MOVER_A: Record<MomentoArchivo, string> = { antes: "Mover a después", despues: "Mover a antes" };

type AccionesArchivo = {
  /** Sin esta función no se muestra "Mover" (no puede editar). */
  onMover?: (archivo: ArchivoDemo, momento: MomentoArchivo) => Promise<void>;
  /** Sin esta función no se muestra "Borrar" (solo Gerente General y Administrador). */
  onBorrar?: (archivo: ArchivoDemo) => Promise<void>;
};

function BotonesArchivo({
  archivo,
  onMover,
  onBorrar,
  ocupado,
  oscuro = false,
}: AccionesArchivo & { archivo: ArchivoDemo; ocupado: boolean; oscuro?: boolean }) {
  if (!onMover && !onBorrar) return null;
  const base = `min-h-9 rounded-md px-2 text-xs font-medium disabled:opacity-50 ${
    oscuro ? "bg-white/10 hover:bg-white/20" : "border border-neutral-300 bg-white"
  }`;
  return (
    <div className="flex flex-wrap gap-1">
      {onMover ? (
        <button
          type="button"
          disabled={ocupado}
          className={`${base} ${oscuro ? "text-white" : ""}`}
          onClick={() => void onMover(archivo, OTRO_MOMENTO[archivo.momento])}
        >
          {MOVER_A[archivo.momento]}
        </button>
      ) : null}
      {onBorrar ? (
        <button
          type="button"
          disabled={ocupado}
          className={`${base} ${oscuro ? "text-red-200" : "text-red-700 hover:bg-red-50"}`}
          onClick={() => void onBorrar(archivo)}
        >
          Borrar
        </button>
      ) : null}
    </div>
  );
}

/** Foto o video en grande, con flechas para pasar al siguiente. Esc cierra. */
function VerEnGrande({
  archivos,
  indice,
  onCambiar,
  onCerrar,
  ocupado,
  ...acciones
}: AccionesArchivo & {
  archivos: ArchivoDemo[];
  indice: number;
  onCambiar: (indice: number) => void;
  onCerrar: () => void;
  ocupado: boolean;
}) {
  const a = archivos[indice];
  const total = archivos.length;
  const ir = useCallback((paso: number) => onCambiar((indice + paso + total) % total), [indice, total, onCambiar]);
  const cerrarRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
      else if (e.key === "ArrowRight" && total > 1) ir(1);
      else if (e.key === "ArrowLeft" && total > 1) ir(-1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [ir, onCerrar, total]);

  // Al abrir: foco en "Cerrar" y la página de fondo no se mueve.
  useEffect(() => {
    cerrarRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  if (!a) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${a.nombre} (${indice + 1} de ${total})`}
      className="fixed inset-0 z-50 flex flex-col bg-black/90 text-white"
      onClick={onCerrar}
    >
      <div className="flex flex-wrap items-center gap-3 p-3" onClick={(e) => e.stopPropagation()}>
        <p className="min-w-0 flex-1 truncate text-sm">
          {a.momento === "antes" ? "Antes" : "Después"} · {a.nombre}{" "}
          <span className="text-white/60">
            ({indice + 1} de {total})
          </span>
        </p>
        <BotonesArchivo archivo={a} ocupado={ocupado} oscuro {...acciones} />
        <button
          ref={cerrarRef}
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="min-h-11 min-w-11 rounded-md bg-white/10 text-xl hover:bg-white/20"
        >
          ×
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4">
        {a.esVideo ? (
          <video
            key={a.id}
            src={a.url}
            controls
            autoPlay
            className="max-h-full max-w-full"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- archivo en R2
          <img
            src={a.url}
            alt={a.nombre}
            className="max-h-full max-w-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        )}
        {total > 1 ? (
          <>
            <button
              type="button"
              aria-label="Anterior"
              onClick={(e) => {
                e.stopPropagation();
                ir(-1);
              }}
              className="absolute left-2 top-1/2 min-h-14 min-w-11 -translate-y-1/2 rounded-md bg-white/10 text-2xl hover:bg-white/20"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Siguiente"
              onClick={(e) => {
                e.stopPropagation();
                ir(1);
              }}
              className="absolute right-2 top-1/2 min-h-14 min-w-11 -translate-y-1/2 rounded-md bg-white/10 text-2xl hover:bg-white/20"
            >
              ›
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

function Galeria({
  archivos,
  onAbrir,
  ocupado,
  ...acciones
}: AccionesArchivo & { archivos: ArchivoDemo[]; onAbrir: (archivo: ArchivoDemo) => void; ocupado: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {archivos.map((a) => (
        <li key={a.id} className="overflow-hidden rounded-lg border border-neutral-200">
          <button
            type="button"
            onClick={() => onAbrir(a)}
            aria-label={`Ver en grande: ${a.nombre}`}
            className="relative block w-full"
          >
            {a.esVideo ? (
              <>
                <video
                  src={a.url}
                  muted
                  preload="metadata"
                  className="pointer-events-none aspect-video w-full bg-black object-contain"
                />
                <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-3xl text-white drop-shadow">
                  ▶
                </span>
              </>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- archivo en R2
              <img src={a.url} alt={a.nombre} loading="lazy" className="aspect-video w-full object-cover" />
            )}
          </button>
          <div className="space-y-1 px-2 py-1">
            <p className="truncate text-xs text-neutral-600">{a.nombre}</p>
            <BotonesArchivo archivo={a} ocupado={ocupado} {...acciones} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function FichaFachada({
  fachada,
  estado,
  hoy,
  puedeEditar,
  intervenciones,
  evaluacion,
  archivos,
  documentos,
  onVolver,
  onRegistrar,
  onProgramar,
  onEvaluar,
  onMarcarHecha,
  onSubirArchivos,
  onSubirDocumento,
  onBorrarIntervencion,
  onEditarIntervencion,
  onBorrarDocumento,
  onEditarDatos,
  onEditarEmpresas,
  onMoverArchivo,
  onBorrarArchivo,
  costos,
  hrefReporte,
}: {
  fachada: FachadaVista;
  estado: EstadoPlano;
  hoy: string;
  puedeEditar: boolean;
  intervenciones: IntervencionDemo[];
  evaluacion: EvaluacionDemo | null;
  archivos: ArchivoDemo[];
  documentos: DocumentoDemo[];
  onVolver: () => void;
  onRegistrar: () => void;
  onProgramar: () => void;
  onEvaluar: () => void;
  onMarcarHecha: (intervencion: IntervencionDemo) => void;
  onSubirArchivos: (momento: MomentoArchivo, archivos: File[]) => void | Promise<void>;
  /** Abre el formulario para subir un documento (asociado a una intervención). */
  onSubirDocumento: () => void;
  /** Solo para quien puede borrar (Gerente General y Administrador). */
  onBorrarIntervencion?: (intervencion: IntervencionDemo) => Promise<void>;
  /** Abre el formulario con los datos de la intervención (quien puede editar). */
  onEditarIntervencion?: (intervencion: IntervencionDemo) => void;
  /** Borra un documento y su archivo (Gerente General y Administrador). */
  onBorrarDocumento?: (documentoId: string) => Promise<void>;
  /** Abre el formulario de m² reales, orientación y andén (quien puede editar). */
  onEditarDatos?: () => void;
  /** Abre el formulario de empresa usuaria (Gerente General y Administrador, como en Recintos). */
  onEditarEmpresas?: () => void;
  /** Pasa una foto o video entre "antes" y "después" (quien puede editar). */
  onMoverArchivo?: (archivo: ArchivoDemo, momento: MomentoArchivo) => Promise<void>;
  /** Borra una foto o video. Solo Gerente General y Administrador. */
  onBorrarArchivo?: (archivo: ArchivoDemo) => Promise<void>;
  /** Sin esto (demo) no se muestran proveedores, documentos por bloque ni pintura. */
  costos?: DatosCostosFicha;
  /** Reporte de esta fachada (…/reporte/F-21). */
  hrefReporte?: string;
}) {
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  /** Foto o video abierto en grande: id del archivo (sigue abierto aunque cambie de grupo). */
  const [enGrande, setEnGrande] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function accionArchivo(accion: () => Promise<void>) {
    setErrorAccion(null);
    setOcupado(true);
    try {
      await accion();
    } catch (e) {
      setErrorAccion(textoError(e, "No se pudo hacer el cambio."));
    } finally {
      setOcupado(false);
    }
  }

  const mover = onMoverArchivo
    ? (a: ArchivoDemo, momento: MomentoArchivo) => accionArchivo(() => onMoverArchivo(a, momento))
    : undefined;
  const borrarArchivo = onBorrarArchivo
    ? async (a: ArchivoDemo) => {
        const ok = window.confirm(`¿Borrar «${a.nombre}»? Se borra la foto o video. No se puede deshacer.`);
        if (!ok) return;
        await accionArchivo(async () => {
          await onBorrarArchivo(a);
          setEnGrande((actual) => (actual === a.id ? null : actual));
        });
      }
    : undefined;

  async function subir(momento: MomentoArchivo, files: File[]) {
    setErrorAccion(null);
    setSubiendo(`Subiendo ${files.length} archivo${files.length === 1 ? "" : "s"}…`);
    try {
      await onSubirArchivos(momento, files);
    } catch (e) {
      setErrorAccion(textoError(e, "No se pudo subir."));
    } finally {
      setSubiendo(null);
    }
  }

  async function borrar(i: IntervencionDemo) {
    if (!onBorrarIntervencion) return;
    const aviso = costos?.avisoBorrar?.(i);
    if (aviso?.bloqueo) {
      setErrorAccion(aviso.bloqueo);
      window.alert(aviso.bloqueo);
      return;
    }
    const texto = "¿Borrar esta intervención? Se borran también sus tipos de trabajo y documentos. No se puede deshacer.";
    const ok = window.confirm(aviso?.advertencia ? `${aviso.advertencia}\n\n${texto}` : texto);
    if (!ok) return;
    setErrorAccion(null);
    try {
      await onBorrarIntervencion(i);
    } catch (e) {
      setErrorAccion(textoError(e, "No se pudo borrar."));
    }
  }

  const proximas = proximasFachada(fachada, intervenciones, evaluacion, hoy);
  const ordenadas = [...intervenciones].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
  const antes = archivos.filter((a) => a.momento === "antes");
  const despues = archivos.filter((a) => a.momento === "despues");
  // En grande se recorren todas: primero las del antes, después las del después.
  const todas = [...antes, ...despues];
  const indiceGrande = enGrande ? todas.findIndex((a) => a.id === enGrande) : -1;
  const empresas = fachada.empresas ?? [];
  const orientacion = textoOrientacion(fachada);

  return (
    <div className="space-y-4">
      <button type="button" onClick={onVolver} className="min-h-11 text-sm font-medium text-neutral-700 hover:underline">
        ← Volver a todas las fachadas
      </button>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-neutral-500">{fachada.codigo}</p>
          <h1 className="text-xl font-semibold">{nombreFachada(fachada)}</h1>
          {textoEmpresas(fachada) ? <p className="text-sm text-neutral-600">{textoEmpresas(fachada)}</p> : null}
          <div className="mt-2">
            <ChipEstado estado={estado} />
          </div>
        </div>
        <div className="flex flex-wrap items-start justify-end gap-2">
          {hrefReporte ? (
            <Link
              href={hrefReporte}
              className="inline-flex min-h-11 items-center rounded-md border border-neutral-300 bg-white px-4 text-sm"
            >
              Reporte de esta fachada
            </Link>
          ) : null}
          {puedeEditar ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onRegistrar} className="min-h-11 rounded-md bg-[#e30613] px-4 text-sm font-medium text-white">
                Registrar intervención
              </button>
              <button type="button" onClick={onProgramar} className="min-h-11 rounded-md border border-neutral-300 bg-white px-4 text-sm">
                Programar intervención
              </button>
              <button type="button" onClick={onEvaluar} className="min-h-11 rounded-md border border-neutral-300 bg-white px-4 text-sm">
                {evaluacion ? "Editar evaluación" : "Marcar como evaluada"}
              </button>
            </div>
          ) : (
            <p className="rounded-md bg-neutral-100 px-3 py-2 text-sm text-neutral-600">Solo usuarios con permiso de edición pueden editar esta ficha.</p>
          )}
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Seccion
          titulo="Datos"
          accion={
            onEditarDatos ? (
              <button
                type="button"
                onClick={onEditarDatos}
                className="min-h-11 rounded-md border border-neutral-300 bg-white px-3 text-sm"
              >
                Editar m² y orientación
              </button>
            ) : null
          }
        >
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="text-neutral-500">Unidad</dt>
              <dd className="font-medium">{fachada.unidad}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">N° de fachada</dt>
              <dd className="font-medium">{fachada.numero}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Tipo</dt>
              <dd className="font-medium">{fachada.tipo}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Hacia</dt>
              <dd className="font-medium">{fachada.hacia}</dd>
            </div>
            <div>
              <dt className="text-neutral-500">Superficie</dt>
              <dd className="font-medium">
                {formatoM2(m2Fachada(fachada))}
                {m2EsEstimado(fachada) ? <MarcaEstimado /> : <span className="ml-1 text-xs text-neutral-500">medido</span>}
              </dd>
            </div>
            <div>
              <dt className="text-neutral-500">Sitio</dt>
              <dd className="font-medium">Sitio {fachada.sitio}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-neutral-500">Orientación</dt>
              <dd className="font-medium">{orientacion || <span className="font-normal text-neutral-500">Sin dato</span>}</dd>
            </div>
            <div className="col-span-2">
              <dt className="flex flex-wrap items-center justify-between gap-2 text-neutral-500">
                Empresa usuaria
                {onEditarEmpresas && empresas.length ? (
                  <button
                    type="button"
                    onClick={onEditarEmpresas}
                    className="min-h-9 rounded-md px-2 text-xs font-medium text-neutral-700 underline-offset-2 hover:underline"
                  >
                    Editar
                  </button>
                ) : null}
              </dt>
              <dd className="font-medium">
                {empresas.length === 0 ? (
                  <span className="font-normal text-neutral-500">No tiene bodega o local asociado</span>
                ) : (
                  <ul>
                    {empresas.map((e) => (
                      <li key={e.recintoId}>
                        {empresas.length > 1 ? <span className="font-normal text-neutral-500">{e.recinto}: </span> : null}
                        {e.empresa ?? <span className="font-normal text-neutral-500">Sin dato</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-neutral-500">Evaluación</dt>
              <dd className="font-medium">
                {evaluacion ? `Evaluada el ${formatoFecha(evaluacion.fecha)}` : "Aún no se ha evaluado"}
              </dd>
            </div>
          </dl>
        </Seccion>

        <Seccion titulo="Ubicación en el plano">
          <PlanoFachadas modo="hoy" variante="mini" estados={{ [fachada.idPlano]: estado }} resaltar={fachada.idPlano} />
        </Seccion>
      </div>

      {subiendo ? (
        <p role="status" className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">
          {subiendo}
        </p>
      ) : null}
      {errorAccion ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {errorAccion}
        </p>
      ) : null}

      <Seccion titulo="Fotos y videos">
        <div className="grid gap-4 md:grid-cols-2">
          {(
            [
              ["antes", "Antes", antes],
              ["despues", "Después", despues],
            ] as const
          ).map(([momento, titulo, lista]) => (
            <div key={momento}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  {titulo} <span className="font-normal text-neutral-500">({lista.length})</span>
                </h3>
                {puedeEditar ? (
                  <BotonSubir
                    etiqueta={`Subir fotos o videos — ${titulo.toLowerCase()}`}
                    accept="image/*,video/*"
                    onArchivos={(files) => void subir(momento, files)}
                  />
                ) : null}
              </div>
              {lista.length ? (
                <Galeria
                  archivos={lista}
                  onAbrir={(a) => setEnGrande(a.id)}
                  ocupado={ocupado}
                  onMover={mover}
                  onBorrar={borrarArchivo}
                />
              ) : (
                <Vacio>{momento === "antes" ? "Aún no hay fotos del antes." : "Aún no hay fotos del después."}</Vacio>
              )}
            </div>
          ))}
        </div>
      </Seccion>

      {indiceGrande >= 0 ? (
        <VerEnGrande
          archivos={todas}
          indice={indiceGrande}
          onCambiar={(i) => setEnGrande(todas[i]?.id ?? null)}
          onCerrar={() => setEnGrande(null)}
          ocupado={ocupado}
          onMover={mover}
          onBorrar={borrarArchivo}
        />
      ) : null}

      <Seccion titulo="Intervenciones">
        {ordenadas.length === 0 ? (
          <Vacio>Aún no hay intervenciones registradas.</Vacio>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {ordenadas.map((i) => (
              <li key={i.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{i.tipos.map((t) => TIPO_DEMO_LABEL[t]).join(" + ")}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      estadoIntervencionDemo(i, hoy) === "atrasada" ? "bg-red-50 font-medium text-red-700" : "bg-neutral-100"
                    }`}
                  >
                    {ESTADO_INTERVENCION_DEMO_LABEL[estadoIntervencionDemo(i, hoy)]}
                  </span>
                  <span className="ml-auto flex flex-wrap gap-1">
                    {puedeEditar && i.origen === "programada" && !i.hecha ? (
                      <button
                        type="button"
                        onClick={() => onMarcarHecha(i)}
                        className="min-h-9 rounded-md border border-neutral-300 bg-white px-3 text-xs font-medium"
                      >
                        Marcar como hecha
                      </button>
                    ) : null}
                    {onEditarIntervencion ? (
                      <button
                        type="button"
                        onClick={() => onEditarIntervencion(i)}
                        className="min-h-9 rounded-md border border-neutral-300 bg-white px-3 text-xs font-medium"
                      >
                        Editar
                      </button>
                    ) : null}
                    {onBorrarIntervencion ? (
                      <button
                        type="button"
                        onClick={() => void borrar(i)}
                        className="min-h-9 rounded-md px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Borrar
                      </button>
                    ) : null}
                  </span>
                </div>
                <p className="mt-1 text-neutral-600">
                  {formatoFecha(i.fechaInicio)} → {i.fechaTermino ? formatoFecha(i.fechaTermino) : "sin término"} ·{" "}
                  {EJECUTOR_DEMO_LABEL[i.ejecutor]}
                </p>
                {costos ? (
                  <LineaCosto
                    intervencion={i}
                    documentos={costos.documentosEfectivos ?? costos.documentos}
                    terminada={costoEsReal(i, hoy)}
                  />
                ) : (
                  <p className="mt-1 text-neutral-600">
                    {costoEsReal(i, hoy) ? "" : "Costo estimado · "}
                    Mano de obra {formatoPesos(i.costoManoObra)} · Materiales {formatoPesos(i.costoMateriales)} · Total{" "}
                    <strong>{formatoPesos(i.costoManoObra + i.costoMateriales)}</strong>
                    {costoEsReal(i, hoy) ? null : (
                      <span className="block text-xs text-neutral-500">No suma a los indicadores hasta que termine.</span>
                    )}
                  </p>
                )}
                {i.nota ? <p className="mt-1 text-neutral-500">“{i.nota}”</p> : null}
                {costos ? (
                  <DetalleIntervencion
                    intervencion={i}
                    documentos={costos.documentos.filter((d) => d.intervencionId === i.id)}
                    pinturas={costos.pinturas.filter((p) => p.intervencionId === i.id)}
                    pinturaDisponible={costos.pinturaDisponible}
                    nombreProveedor={costos.nombreProveedor}
                    onSubirDocumento={costos.onSubirDocumento}
                    onEditarDocumento={costos.onEditarDocumento}
                    onBorrarDocumento={costos.onBorrarDocumento}
                    onCambiarProveedor={costos.onCambiarProveedor}
                    onAgregarPintura={costos.onAgregarPintura}
                    onBorrarPintura={costos.onBorrarPintura}
                    textoReparto={costos.textoReparto}
                    recibidas={costos.recibidas?.(i.id)}
                    codigoDe={costos.codigoDe}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      <div className="grid gap-4 lg:grid-cols-2">
        <Seccion
          titulo="Próximas intervenciones por tipo"
          accion={
            costos?.onEditarFrecuencias ? (
              <button
                type="button"
                onClick={costos.onEditarFrecuencias}
                className="min-h-11 rounded-md border border-neutral-300 bg-white px-3 text-sm"
              >
                Editar frecuencias
              </button>
            ) : null
          }
        >
          <ul className="space-y-3">
            {proximas.map((p) => (
              <li key={p.tipo} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  <span className="font-medium">{TIPO_DEMO_LABEL[p.tipo]}</span>
                  <span className="text-neutral-500">
                    {" "}
                    · {p.frecuenciaMeses ? `cada ${p.frecuenciaMeses} meses` : "sin frecuencia"}
                  </span>
                  <span className="block text-xs text-neutral-500">
                    Último: {p.ultimaFecha ? formatoFecha(p.ultimaFecha) : "—"} · Próxima:{" "}
                    {p.proximaFecha ? formatoFecha(p.proximaFecha) : "—"}
                  </span>
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COLOR_VENCIMIENTO[p.estado]}`}>
                  {textoProxima(p)}
                </span>
              </li>
            ))}
            <li className="text-xs text-neutral-500">
              Se calcula con el último trabajo terminado (o la fecha anotada al evaluar) más la frecuencia. No va al
              calendario.
            </li>
          </ul>
        </Seccion>

        <Seccion
          titulo="Documentos"
          accion={
            puedeEditar ? (
              <button
                type="button"
                onClick={onSubirDocumento}
                className="min-h-11 rounded-md border border-neutral-300 bg-white px-3 text-sm"
              >
                Subir documento
              </button>
            ) : null
          }
        >
          {documentos.length === 0 ? (
            <Vacio>Aún no hay documentos (cotizaciones, facturas, boletas).</Vacio>
          ) : (
            <ul className="divide-y divide-neutral-100 text-sm">
              {documentos.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    {d.url ? (
                      <a href={d.url} target="_blank" rel="noreferrer" className="block truncate underline-offset-2 hover:underline">
                        {d.nombre}
                      </a>
                    ) : (
                      <span className="block truncate">{d.nombre}</span>
                    )}
                    {d.detalle ? <span className="block truncate text-xs text-neutral-500">{d.detalle}</span> : null}
                    {d.nota ? (
                      <span className="mt-0.5 block whitespace-pre-line text-xs text-neutral-700">Nota: {d.nota}</span>
                    ) : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-neutral-500">{formatoFecha(d.fecha)}</span>
                    {onBorrarDocumento ? (
                      <BotonBorrarDocumento documento={d} onBorrar={(doc: DocumentoDemo) => onBorrarDocumento(doc.id)} />
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
      </div>
    </div>
  );
}
