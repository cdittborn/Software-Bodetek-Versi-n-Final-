"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, FileText, Pencil, Repeat, Trash2 } from "lucide-react";
import { ZonaSoltarArchivos } from "@/components/fachadas/ZonaFotos";
import { BotonesFotos, Confirmar, VisorFotos } from "@/components/letreros/Piezas";
import type { ConfigSeccion } from "@/lib/secciones-imagen/config";
import {
  costoIntervencion,
  EJECUTOR_LABEL,
  formatoFecha,
  formatoPesos,
  MOMENTO_LABEL,
  situacion as situacionIntervencion,
  textoFechas,
  textoTipos,
  TIPO_DOCUMENTO_LABEL,
  type Documento,
  type Elemento,
  type Foto,
  type Intervencion,
  type MomentoFoto,
} from "@/lib/secciones-imagen/logica";
import { PildoraSituacion } from "@/components/portico/Piezas";

/**
 * Un trabajo de Jardines o Banderas: datos, qué cubre, documentos y fotos Antes/Después.
 * Copia del detalle del Pórtico (que no se toca), con los jardines o banderas en vez de las partes.
 */

type Resultado = void | Promise<void>;

export type AccionesIntervencion = {
  onEditar: () => void;
  onBorrar: () => Resultado;
  onMarcarHecha: () => Resultado;
  onAgregarDocumento: () => void;
  onEditarDocumento: (d: Documento) => void;
  onBorrarDocumento: (id: string) => Resultado;
  onAgregarFotos: (momento: MomentoFoto, files: File[]) => void;
  onMoverFoto: (id: string, delta: -1 | 1) => Resultado;
  onCambiarMomento: (id: string) => Resultado;
  onBorrarFoto: (id: string) => Resultado;
};

type Pendiente = { titulo: string; detalle?: string; textoBoton: string; accion: () => Resultado };

export function DetalleTrabajo({
  config,
  elementos,
  onAbrirElemento,
  intervencion,
  documentos,
  fotos,
  hoy,
  puedeEditar,
  puedeBorrar = puedeEditar,
  subida,
  onVolver,
  acciones,
}: {
  config: ConfigSeccion;
  /** Los jardines o banderas que cubre el trabajo. */
  elementos: Elemento[];
  onAbrirElemento: (id: string) => void;
  intervencion: Intervencion;
  documentos: Documento[];
  fotos: Foto[];
  hoy: string;
  puedeEditar: boolean;
  /** Borrar: Gerente General y Administrador (como Fachadas). */
  puedeBorrar?: boolean;
  /** Avance de las fotos que se están subiendo (versión real). */
  subida?: ReactNode;
  onVolver: () => void;
  acciones: AccionesIntervencion;
}) {
  const situacion = situacionIntervencion(intervencion, hoy);
  const costo = costoIntervencion(intervencion, documentos);
  const [confirmar, setConfirmar] = useState<Pendiente | null>(null);
  const [visor, setVisor] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Corre una acción mostrando el error si falla (la versión real guarda en la base). */
  async function ejecutar(fn: () => Resultado): Promise<boolean> {
    setOcupado(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo hacer el cambio.");
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const ordenadas = [...fotos.filter((f) => f.momento === "antes"), ...fotos.filter((f) => f.momento === "despues")];
  const indiceVisor = visor ? ordenadas.findIndex((f) => f.id === visor) : -1;
  const fotoVisor = indiceVisor >= 0 ? ordenadas[indiceVisor] : null;
  const grupoVisor = fotoVisor ? ordenadas.filter((f) => f.momento === fotoVisor.momento) : [];
  const posEnGrupo = fotoVisor ? grupoVisor.findIndex((f) => f.id === fotoVisor.id) : -1;

  return (
    <div className="space-y-4">
      <button type="button" onClick={onVolver} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-neutral-700">
        <ArrowLeft className="size-4" /> Volver a {config.titulo}
      </button>

      {error ? (
        <p role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" className="shrink-0 font-semibold" onClick={() => setError(null)}>
            Cerrar
          </button>
        </p>
      ) : null}

      <section className="rounded-xl border border-[#e6e3de] bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-neutral-500">Trabajos › Imagen › {config.titulo}</p>
            <h1 className="text-lg font-semibold">{textoTipos(config, intervencion.tipos)}</h1>
            <p className="text-sm text-neutral-600">{textoFechas(intervencion)}</p>
          </div>
          <PildoraSituacion situacion={situacion} />
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-xs text-neutral-500">
              {config.titulo} ({elementos.length})
              {elementos.length > 1 ? " · el costo se reparte en partes iguales" : ""}
            </dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {elementos.length === 0 ? <span className="text-amber-700">Sin {config.plural}: edita el trabajo y elige al menos uno.</span> : null}
              {elementos.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onAbrirElemento(e.id)}
                  className="min-h-9 rounded-full border border-neutral-300 bg-white px-3 text-xs font-medium hover:bg-neutral-50"
                >
                  {e.codigo} · {e.nombre}
                </button>
              ))}
            </dd>
          </div>
          <Dato etiqueta="Lo hace">
            {EJECUTOR_LABEL[intervencion.ejecutor]}
            {intervencion.ejecutor === "proveedor" && intervencion.proveedor ? ` · ${intervencion.proveedor}` : ""}
            {intervencion.ejecutor === "maestros" && intervencion.maestros ? ` · ${intervencion.maestros}` : ""}
          </Dato>
          {intervencion.ejecutor === "maestros" ? (
            <Dato etiqueta="Mano de obra (anotada)">{intervencion.manoObra ? formatoPesos(intervencion.manoObra) : "—"}</Dato>
          ) : null}
          <Dato etiqueta={intervencion.estado === "terminada" ? "Costo real" : "Costo estimado"}>
            {intervencion.estado === "terminada" ? formatoPesos(costo.real) : costo.estimado ? formatoPesos(costo.estimado) : "—"}
            {costo.faltaRespaldo ? <span className="ml-2 text-xs text-amber-700">Falta factura, boleta o mano de obra</span> : null}
          </Dato>
          {intervencion.descripcion ? (
            <div className="sm:col-span-2">
              <dt className="text-xs text-neutral-500">Descripción</dt>
              <dd className="whitespace-pre-line">{intervencion.descripcion}</dd>
            </div>
          ) : null}
        </dl>
        {situacion === "atrasada" ? (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Ya pasó su fecha y nadie lo marcó como hecho. Márcalo como hecho o cambia sus fechas.
          </p>
        ) : null}
        {puedeEditar ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {intervencion.estado !== "terminada" ? (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void ejecutar(acciones.onMarcarHecha)}
                className="h-11 rounded-xl bg-[#e30613] px-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                Marcar como hecho
              </button>
            ) : null}
            <button type="button" onClick={acciones.onEditar} className="inline-flex h-11 items-center gap-1 rounded-xl border px-4 text-sm">
              <Pencil className="size-4" /> Editar
            </button>
            {puedeBorrar ? (
            <button
              type="button"
              onClick={() =>
                setConfirmar({
                  titulo: "¿Borrar este trabajo?",
                  detalle: "Se borran también sus documentos y fotos.",
                  textoBoton: "Borrar",
                  accion: acciones.onBorrar,
                })
              }
              className="inline-flex h-11 items-center gap-1 rounded-xl border px-4 text-sm text-red-700"
            >
              <Trash2 className="size-4" /> Borrar
            </button>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Documentos */}
      <section className="rounded-xl border border-[#e6e3de] bg-white p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Documentos</h2>
          {puedeEditar ? (
            <button type="button" onClick={acciones.onAgregarDocumento} className="h-10 rounded-xl border px-3 text-sm font-medium">
              + Agregar documento
            </button>
          ) : null}
        </div>
        {documentos.length === 0 ? (
          <p className="text-sm text-neutral-500">Sin cotizaciones, facturas ni boletas.</p>
        ) : (
          <ul className="divide-y">
            {documentos.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <FileText className="size-5 shrink-0 text-neutral-500" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {TIPO_DOCUMENTO_LABEL[d.tipo]}
                    {d.numero ? ` ${d.numero}` : ""} · {formatoPesos(d.monto)}
                    {d.tipo === "cotizacion" ? <span className="ml-1 text-xs font-normal text-neutral-500">(estimado)</span> : null}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {formatoFecha(d.fecha)}
                    {d.archivoNombre ? (
                      <>
                        {" · "}
                        {d.archivoUrl ? (
                          <a href={d.archivoUrl} target="_blank" rel="noreferrer" className="underline">
                            {d.archivoNombre}
                          </a>
                        ) : (
                          d.archivoNombre
                        )}
                      </>
                    ) : null}
                  </p>
                  {d.nota ? <p className="text-xs text-neutral-700">Nota: {d.nota}</p> : null}
                </div>
                {puedeEditar ? (
                  <span className="flex gap-1">
                    <button type="button" aria-label="Editar documento" onClick={() => acciones.onEditarDocumento(d)} className="rounded-lg border p-2">
                      <Pencil className="size-4" />
                    </button>
                    {puedeBorrar ? (
                    <button
                      type="button"
                      aria-label="Borrar documento"
                      onClick={() =>
                        setConfirmar({
                          titulo: `¿Borrar ${TIPO_DOCUMENTO_LABEL[d.tipo].toLowerCase()}${d.numero ? ` ${d.numero}` : ""}?`,
                          textoBoton: "Borrar",
                          accion: () => acciones.onBorrarDocumento(d.id),
                        })
                      }
                      className="rounded-lg border p-2 text-red-700"
                    >
                      <Trash2 className="size-4" />
                    </button>
                    ) : null}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Fotos */}
      <section className="rounded-xl border border-[#e6e3de] bg-white p-4">
        <h2 className="mb-1 text-base font-semibold">Fotos</h2>
        <p className="mb-3 text-xs text-neutral-500">Toca una foto para verla en grande{puedeEditar ? (puedeBorrar ? ", moverla o borrarla" : " o moverla") : ""}.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {(["antes", "despues"] as const).map((momento) => {
            const grupo = ordenadas.filter((f) => f.momento === momento);
            const cuerpo = (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">
                  {MOMENTO_LABEL[momento]} <span className="font-normal text-neutral-500">({grupo.length})</span>
                </h3>
                {grupo.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-neutral-500">Sin fotos.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {grupo.map((f) => (
                      <button key={f.id} type="button" onClick={() => setVisor(f.id)} className="overflow-hidden rounded-lg border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={f.src} alt={f.nombre} className="aspect-[4/3] w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
                {puedeEditar ? <BotonesFotos onFiles={(files) => acciones.onAgregarFotos(momento, files)} /> : null}
              </div>
            );
            return puedeEditar ? (
              <ZonaSoltarArchivos key={momento} zona={momento} className="rounded-xl" onFiles={(files) => acciones.onAgregarFotos(momento, files)}>
                {cuerpo}
              </ZonaSoltarArchivos>
            ) : (
              <div key={momento}>{cuerpo}</div>
            );
          })}
        </div>
        {subida ? <div className="mt-3">{subida}</div> : null}
      </section>

      {fotoVisor ? (
        <VisorFotos
          fotos={ordenadas.map((f) => ({ id: f.id, src: f.srcGrande ?? f.src, titulo: `${MOMENTO_LABEL[f.momento]} · ${f.nombre}` }))}
          indice={indiceVisor}
          onCambiar={(i) => setVisor(ordenadas[i]?.id ?? null)}
          onCerrar={() => setVisor(null)}
        >
          {puedeEditar ? (
            <>
              <BotonVisor disabled={posEnGrupo <= 0} onClick={() => void ejecutar(() => acciones.onMoverFoto(fotoVisor.id, -1))}>
                <ChevronLeft className="size-4" /> Mover antes
              </BotonVisor>
              <BotonVisor disabled={posEnGrupo >= grupoVisor.length - 1} onClick={() => void ejecutar(() => acciones.onMoverFoto(fotoVisor.id, 1))}>
                Mover después <ChevronRight className="size-4" />
              </BotonVisor>
              <BotonVisor onClick={() => void ejecutar(() => acciones.onCambiarMomento(fotoVisor.id))}>
                <Repeat className="size-4" /> Pasar a {fotoVisor.momento === "antes" ? "Después" : "Antes"}
              </BotonVisor>
              {puedeBorrar ? (
              <BotonVisor
                peligro
                onClick={() =>
                  setConfirmar({
                    titulo: "¿Borrar esta foto?",
                    textoBoton: "Borrar",
                    accion: async () => {
                      await acciones.onBorrarFoto(fotoVisor.id);
                      setVisor(null);
                    },
                  })
                }
              >
                <Trash2 className="size-4" /> Borrar
              </BotonVisor>
              ) : null}
            </>
          ) : null}
        </VisorFotos>
      ) : null}

      {confirmar ? (
        <Confirmar
          titulo={confirmar.titulo}
          detalle={confirmar.detalle}
          textoBoton={confirmar.textoBoton}
          ocupado={ocupado}
          onCancelar={() => setConfirmar(null)}
          onConfirmar={() => {
            void ejecutar(confirmar.accion).then(() => setConfirmar(null));
          }}
        />
      ) : null}
    </div>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-neutral-500">{etiqueta}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function BotonVisor({
  children,
  onClick,
  disabled,
  peligro,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  peligro?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-10 items-center gap-1 rounded-xl bg-white px-3 text-sm font-medium disabled:opacity-40 ${peligro ? "text-red-700" : ""}`}
    >
      {children}
    </button>
  );
}
