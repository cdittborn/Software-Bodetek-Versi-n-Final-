"use client";

import { useRef, useState, type ReactNode } from "react";
import { PlanoFachadas } from "@/components/fachadas/plano/PlanoFachadas";
import { etiquetaChipVencimiento, TIPO_INTERVENCION_FACHADA_LABEL } from "@/lib/fachadas/indicadores";
import type { EstadoPlano } from "@/lib/fachadas/plano";
import { ChipEstado, MarcaEstimado } from "@/components/fachadas/vista/VistaPrincipal";
import {
  costoEsReal,
  EJECUTOR_DEMO_LABEL,
  ESTADO_INTERVENCION_DEMO_LABEL,
  estadoIntervencionDemo,
  formatoFecha,
  formatoM2,
  formatoPesos,
  nombreFachada,
  TIPO_DEMO_LABEL,
  vencimientosDemo,
  m2EsEstimado,
  m2Fachada,
  type ArchivoDemo,
  type FachadaVista,
  type DocumentoDemo,
  type EvaluacionDemo,
  type IntervencionDemo,
  type MomentoArchivo,
} from "@/lib/fachadas/vista/logica";

const COLOR_VENCIMIENTO = {
  vencido: "bg-red-50 text-red-700",
  vence_pronto: "bg-amber-50 text-amber-800",
  al_dia: "bg-green-50 text-green-800",
} as const;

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

function Galeria({ archivos }: { archivos: ArchivoDemo[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {archivos.map((a) => (
        <li key={a.id} className="overflow-hidden rounded-lg border border-neutral-200">
          {a.esVideo ? (
            <video src={a.url} controls className="aspect-video w-full bg-black object-contain" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- archivo local del navegador
            <img src={a.url} alt={a.nombre} className="aspect-video w-full object-cover" />
          )}
          <p className="truncate px-2 py-1 text-xs text-neutral-600">{a.nombre}</p>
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
}) {
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  async function subir(momento: MomentoArchivo, files: File[]) {
    setErrorAccion(null);
    setSubiendo(`Subiendo ${files.length} archivo${files.length === 1 ? "" : "s"}…`);
    try {
      await onSubirArchivos(momento, files);
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo subir.");
    } finally {
      setSubiendo(null);
    }
  }

  async function borrar(i: IntervencionDemo) {
    if (!onBorrarIntervencion) return;
    const ok = window.confirm(
      "¿Borrar esta intervención? Se borran también sus tipos de trabajo y documentos. No se puede deshacer.",
    );
    if (!ok) return;
    setErrorAccion(null);
    try {
      await onBorrarIntervencion(i);
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo borrar.");
    }
  }

  const vencimientos = vencimientosDemo(fachada, intervenciones, evaluacion, hoy);
  const ordenadas = [...intervenciones].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
  const antes = archivos.filter((a) => a.momento === "antes");
  const despues = archivos.filter((a) => a.momento === "despues");

  return (
    <div className="space-y-4">
      <button type="button" onClick={onVolver} className="min-h-11 text-sm font-medium text-neutral-700 hover:underline">
        ← Volver a todas las fachadas
      </button>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-neutral-500">{fachada.codigo}</p>
          <h1 className="text-xl font-semibold">{nombreFachada(fachada)}</h1>
          <div className="mt-2">
            <ChipEstado estado={estado} />
          </div>
        </div>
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
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Seccion titulo="Datos">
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
                <Galeria archivos={lista} />
              ) : (
                <Vacio>{momento === "antes" ? "Aún no hay fotos del antes." : "Aún no hay fotos del después."}</Vacio>
              )}
            </div>
          ))}
        </div>
      </Seccion>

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
                  {puedeEditar && i.origen === "programada" && !i.hecha ? (
                    <button
                      type="button"
                      onClick={() => onMarcarHecha(i)}
                      className="ml-auto min-h-9 rounded-md border border-neutral-300 bg-white px-3 text-xs font-medium"
                    >
                      Marcar como hecha
                    </button>
                  ) : null}
                  {onBorrarIntervencion ? (
                    <button
                      type="button"
                      onClick={() => void borrar(i)}
                      className={`${puedeEditar && i.origen === "programada" && !i.hecha ? "" : "ml-auto "}min-h-9 rounded-md px-3 text-xs font-medium text-red-700 hover:bg-red-50`}
                    >
                      Borrar
                    </button>
                  ) : null}
                </div>
                <p className="mt-1 text-neutral-600">
                  {formatoFecha(i.fechaInicio)} → {i.fechaTermino ? formatoFecha(i.fechaTermino) : "sin término"} ·{" "}
                  {EJECUTOR_DEMO_LABEL[i.ejecutor]}
                </p>
                <p className="mt-1 text-neutral-600">
                  {costoEsReal(i, hoy) ? "" : "Costo estimado · "}
                  Mano de obra {formatoPesos(i.costoManoObra)} · Materiales {formatoPesos(i.costoMateriales)} · Total{" "}
                  <strong>{formatoPesos(i.costoManoObra + i.costoMateriales)}</strong>
                  {costoEsReal(i, hoy) ? null : (
                    <span className="block text-xs text-neutral-500">No suma a los indicadores hasta que termine.</span>
                  )}
                </p>
                {i.nota ? <p className="mt-1 text-neutral-500">“{i.nota}”</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      <div className="grid gap-4 lg:grid-cols-2">
        <Seccion titulo="Vencimientos">
          {vencimientos.length === 0 ? (
            <Vacio>Aún no hay vencimientos. Se calculan cuando la fachada se evalúa o tiene intervenciones.</Vacio>
          ) : (
            <ul className="space-y-2">
              {vencimientos.map((v) => (
                <li key={v.tipo} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    <span className="font-medium">{TIPO_INTERVENCION_FACHADA_LABEL[v.tipo]}</span>
                    <span className="text-neutral-500">
                      {" "}
                      · último {formatoFecha(v.ultimaFecha)} · próximo {formatoFecha(v.proximaFecha)}
                    </span>
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COLOR_VENCIMIENTO[v.estado]}`}>
                    {etiquetaChipVencimiento(v)}
                  </span>
                </li>
              ))}
              <li className="pt-1 text-xs text-neutral-500">Hojalatería no tiene vencimiento.</li>
            </ul>
          )}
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
                  </span>
                  <span className="shrink-0 text-xs text-neutral-500">{formatoFecha(d.fecha)}</span>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
      </div>
    </div>
  );
}
