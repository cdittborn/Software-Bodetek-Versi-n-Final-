"use client";

import { useState } from "react";
import { compararRevision, formatoFecha, mostrarValor, type FilaComparacion } from "@/lib/rentas/logica";
import {
  TIPO_DOCUMENTO_LABEL,
  type CampoRevisado,
  type Contrato,
  type DecisionDiferencia,
  type Documento,
  type RevisionIA,
  type TipoDocumento,
} from "@/lib/rentas/tipos";

export const MENSAJE_FALTA_CLAVE_IA = "Falta configurar la clave de Anthropic";

const ESTADO_UI: Record<FilaComparacion["estado"], { txt: string; clase: string }> = {
  coincide: { txt: "✓ Coincide", clase: "text-emerald-700" },
  diferente: { txt: "⚠ Diferente", clase: "font-semibold text-amber-700" },
  no_encontrado: { txt: "No aparece en los documentos", clase: "text-neutral-500" },
  ilegible: { txt: "No se pudo leer", clase: "text-neutral-500" },
};

const ORDEN: TipoDocumento[] = ["contrato", "anexo", "acta_entrega", "otro"];

/** Diferencias todavía sin decidir (ni "usar valor del contrato" ni "ignorar"). */
export function diferenciasPendientes(contrato: Contrato, revision: RevisionIA): number {
  return compararRevision(contrato, revision.lecturas).filter((f) => f.estado === "diferente" && !revision.decisiones[f.campo]).length;
}

function fechaHora(iso: string): string {
  return formatoFecha(iso.slice(0, 10));
}

export function DocumentosContrato({
  contrato,
  documentos,
  revision,
  iaConfigurada,
  puedeEditar,
  onSubir,
  onBorrar,
  onRevisar,
  onUsarValor,
  onDecidir,
}: {
  contrato: Contrato;
  documentos: Documento[];
  revision: RevisionIA | null;
  iaConfigurada: boolean;
  puedeEditar: boolean;
  onSubir: (tipo: TipoDocumento, archivo: File) => Promise<void>;
  onBorrar: (documentoId: string) => Promise<void>;
  onRevisar: () => Promise<void>;
  onUsarValor: (campo: CampoRevisado, valor: string) => Promise<void>;
  onDecidir: (campo: CampoRevisado, decision: DecisionDiferencia | null) => Promise<void>;
}) {
  const [tipoNuevo, setTipoNuevo] = useState<TipoDocumento>(documentos.some((d) => d.tipo === "contrato") ? "anexo" : "contrato");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function hacer(que: string, f: () => Promise<void>) {
    setOcupado(que);
    setError(null);
    setAviso(null);
    try {
      await f();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo hacer el cambio");
    } finally {
      setOcupado(null);
    }
  }

  const filas = revision ? compararRevision(contrato, revision.lecturas) : [];
  const pendientes = revision ? diferenciasPendientes(contrato, revision) : 0;
  const ilegibles = filas.filter((f) => f.estado === "ilegible").length;
  const revisionVieja = revision ? documentos.some((d) => !revision.documentoIds.includes(d.id)) : false;
  const revisando = ocupado === "revisar";

  return (
    <div className="space-y-4">
      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
      {aviso ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{aviso}</p> : null}

      {documentos.length ? (
        <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
          {[...documentos]
            .sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo) || a.creadoEn.localeCompare(b.creadoEn))
            .map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="mr-2 rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-700">{TIPO_DOCUMENTO_LABEL[d.tipo]}</span>
                  <a href={d.url} target="_blank" rel="noreferrer" className="break-all text-blue-700 underline">
                    {d.nombreArchivo}
                  </a>
                  <span className="ml-2 text-xs text-neutral-500">subido el {fechaHora(d.creadoEn)}</span>
                </span>
                {puedeEditar ? (
                  <button
                    type="button"
                    disabled={ocupado !== null}
                    className="h-8 rounded-lg border border-neutral-300 px-2 text-xs disabled:opacity-50"
                    onClick={() => {
                      if (window.confirm(`¿Borrar "${d.nombreArchivo}"? No se puede deshacer.`)) void hacer(`borrar-${d.id}`, () => onBorrar(d.id));
                    }}
                  >
                    {ocupado === `borrar-${d.id}` ? "Borrando…" : "Borrar"}
                  </button>
                ) : null}
              </li>
            ))}
        </ul>
      ) : (
        <p className="text-sm text-neutral-500">Todavía no hay documentos de este contrato.</p>
      )}

      {puedeEditar ? (
        <div className="flex flex-wrap items-end gap-2 rounded-xl bg-neutral-50 p-3 text-sm">
          <label className="flex flex-col gap-1">
            Tipo
            <select
              className="h-10 rounded-lg border border-neutral-300 bg-white px-2"
              value={tipoNuevo}
              onChange={(e) => setTipoNuevo(e.target.value as TipoDocumento)}
            >
              {ORDEN.map((t) => (
                <option key={t} value={t}>
                  {TIPO_DOCUMENTO_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <label
            className={`flex h-10 items-center rounded-lg px-4 text-white ${ocupado !== null ? "cursor-wait bg-neutral-400" : "cursor-pointer bg-neutral-900"}`}
          >
            {ocupado === "subir" ? "Subiendo…" : "Subir PDF"}
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              className="sr-only"
              disabled={ocupado !== null}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void hacer("subir", () => onSubir(tipoNuevo, f));
              }}
            />
          </label>
          <span className="text-xs text-neutral-500">Contrato, anexos y actas de entrega (PDF o foto, hasta 30 MB). Solo se abren desde aquí.</span>
        </div>
      ) : null}

      <div className="rounded-xl border border-neutral-200 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-neutral-900">Anotado vs. Contrato</h3>
            <p className="text-sm text-neutral-600">
              La IA lee el contrato y sus anexos y compara con lo anotado. Nunca cambia datos sola: tú decides en cada diferencia.
            </p>
          </div>
          {puedeEditar ? (
            <button
              type="button"
              disabled={revisando || ocupado !== null}
              onClick={() => {
                if (!iaConfigurada) {
                  setError(null);
                  setAviso(MENSAJE_FALTA_CLAVE_IA);
                  return;
                }
                if (!documentos.length) {
                  setAviso("Sube el contrato o un anexo para poder revisarlo.");
                  return;
                }
                void hacer("revisar", onRevisar);
              }}
              className="h-10 rounded-lg bg-blue-700 px-4 text-sm text-white disabled:cursor-not-allowed disabled:bg-neutral-300"
            >
              {revisando ? "Leyendo…" : revision ? "Volver a revisar con IA" : "Revisar con IA"}
            </button>
          ) : null}
        </div>

        {revisando ? (
          <p className="mt-3 animate-pulse rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">
            Leyendo {documentos.length} documento{documentos.length === 1 ? "" : "s"}… puede tomar uno o dos minutos. No cierres esta página.
          </p>
        ) : null}

        {!revision && !revisando ? <p className="mt-3 text-sm text-neutral-500">Este contrato todavía no se ha revisado con IA.</p> : null}

        {revision && !revisando ? (
          <>
            <p className="mt-3 text-sm">
              Revisado el {fechaHora(revision.creadoEn)} ·{" "}
              {pendientes ? (
                <strong className="text-amber-700">
                  {pendientes} diferencia{pendientes === 1 ? "" : "s"} por revisar
                </strong>
              ) : (
                <span className="text-emerald-700">sin diferencias pendientes</span>
              )}
              {ilegibles ? ` · ${ilegibles} dato${ilegibles === 1 ? "" : "s"} no se pudo leer: revisar a mano en el PDF` : ""}
            </p>
            {revisionVieja ? (
              <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Se subieron documentos después de esta revisión. Conviene volver a revisar.
              </p>
            ) : null}
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-left text-xs uppercase tracking-wide text-neutral-500">
                    <th className="py-2 pr-3">Dato</th>
                    <th className="py-2 pr-3">Anotado</th>
                    <th className="py-2 pr-3">Dice el documento</th>
                    <th className="py-2 pr-3">Dónde</th>
                    <th className="py-2 pr-3">Estado</th>
                    <th className="py-2">Qué hacer</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((f) => {
                    const decision = revision.decisiones[f.campo];
                    const pendiente = f.estado === "diferente" && !decision;
                    return (
                      <tr key={f.campo} className={`border-b border-neutral-100 align-top ${pendiente ? "bg-amber-50/60" : ""}`}>
                        <td className="py-2 pr-3 font-medium">{f.label}</td>
                        <td className="py-2 pr-3 tabular-nums">{mostrarValor(f.campo, f.anotado)}</td>
                        <td className="py-2 pr-3 tabular-nums">{mostrarValor(f.campo, f.documento)}</td>
                        <td className="py-2 pr-3 text-xs text-neutral-600">
                          {f.archivo ? (
                            <>
                              {f.archivo}
                              {f.pagina ? `, pág. ${f.pagina}` : ""}
                            </>
                          ) : (
                            "—"
                          )}
                          {f.cita ? <span className="mt-0.5 block italic">“{f.cita}”</span> : null}
                          {f.comentario ? <span className="mt-0.5 block">{f.comentario}</span> : null}
                        </td>
                        <td className={`py-2 pr-3 ${decision === "ignorar" ? "text-neutral-500" : ESTADO_UI[f.estado].clase}`}>
                          {decision === "ignorar"
                            ? "Diferencia ignorada"
                            : decision === "usar_contrato" && f.estado !== "diferente"
                              ? "✓ Corregido con el contrato"
                              : ESTADO_UI[f.estado].txt}
                        </td>
                        <td className="py-2">
                          {puedeEditar && f.estado === "diferente" ? (
                            decision ? (
                              <button
                                type="button"
                                disabled={ocupado !== null}
                                className="h-8 rounded-lg border border-neutral-300 px-2 text-xs disabled:opacity-50"
                                onClick={() => void hacer(`d-${f.campo}`, () => onDecidir(f.campo, null))}
                              >
                                Deshacer
                              </button>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {f.aplicable ? (
                                  <button
                                    type="button"
                                    disabled={ocupado !== null}
                                    className="h-8 rounded-lg bg-neutral-900 px-2 text-xs text-white disabled:opacity-50"
                                    onClick={() => void hacer(`d-${f.campo}`, () => onUsarValor(f.campo, f.documento))}
                                  >
                                    Usar valor del contrato
                                  </button>
                                ) : (
                                  <span className="text-xs text-neutral-600">Corregir a mano en “Editar” (superficie por piso)</span>
                                )}
                                <button
                                  type="button"
                                  disabled={ocupado !== null}
                                  className="h-8 rounded-lg border border-neutral-300 px-2 text-xs disabled:opacity-50"
                                  onClick={() => void hacer(`d-${f.campo}`, () => onDecidir(f.campo, "ignorar"))}
                                >
                                  Ignorar
                                </button>
                              </div>
                            )
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
