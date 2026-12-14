"use client";

import { useState } from "react";
import { etiquetaEstadoDocumento } from "@/components/fachadas/vista/FormulariosCostos";
import { CATEGORIA_DOCUMENTO_FACHADA_LABEL, TIPO_DOCUMENTO_FACHADA_LABEL } from "@/lib/fachadas/indicadores";
import {
  BLOQUE_LABEL,
  bloqueCosto,
  costosIntervencion,
  esDeMaestrosBodetek,
  REMUNERACION_OCULTA,
  textoHojalateriaTipo,
  tieneBloqueHojalateria,
  totalPintura,
  type BloqueId,
  type DocumentoCosto,
  type OpcionesRemuneracion,
  type PinturaUsada,
} from "@/lib/fachadas/vista/costos";
import { formatoFecha, formatoPesos, type IntervencionDemo } from "@/lib/fachadas/vista/logica";
import type { ParteDocumento } from "@/lib/fachadas/vista/planillaCostos";
import { textoError } from "@/lib/fachadas/errorConexion";

export type AccionesDetalle = {
  /** Sin estas funciones (sin permiso de edición) solo se muestra. */
  onSubirDocumento?: (intervencion: IntervencionDemo, bloque: BloqueId) => void;
  onEditarDocumento?: (documento: DocumentoCosto) => void;
  /** Borra el documento y su archivo. Solo Gerente General y Administrador. */
  onBorrarDocumento?: (documento: DocumentoCosto) => Promise<void>;
  onCambiarProveedor?: (intervencion: IntervencionDemo, bloque: BloqueId, proveedorId: string | null) => void;
  onAgregarPintura?: (intervencion: IntervencionDemo) => void;
  /** Solo Gerente General y Administrador. */
  onBorrarPintura?: (pintura: PinturaUsada) => Promise<void>;
  /** "Repartida: F-12 $… · F-14 $…" bajo una factura repartida (null si no lo está). */
  textoReparto?: (documento: DocumentoCosto) => string | null;
};

const BOTON = "min-h-9 rounded-md border border-neutral-300 bg-white px-3 text-xs font-medium";

/** Línea de costo de la intervención: de facturas y boletas, o lo escrito a mano como estimado. */
export function LineaCosto({
  intervencion,
  documentos,
  terminada,
  rem = REMUNERACION_OCULTA,
}: {
  intervencion: IntervencionDemo;
  documentos: DocumentoCosto[];
  /** Si no está terminada, el costo aún no suma a los indicadores. */
  terminada: boolean;
  /** Remuneración Bodetek: solo Gerente General y Administrador la ven. */
  rem?: OpcionesRemuneracion;
}) {
  const c = costosIntervencion(intervencion, documentos, rem);
  const maestros = esDeMaestrosBodetek(intervencion);
  return (
    <p className="mt-1 text-neutral-600">
      {c.fuente === "facturas" ? (
        <span className="mr-1 rounded bg-green-50 px-1.5 py-0.5 text-xs font-medium text-green-800">
          Según facturas y boletas
        </span>
      ) : (
        <span className="mr-1 rounded bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-800">
          Estimado (escrito a mano)
        </span>
      )}
      {maestros && c.manoObra === 0 ? null : <>Mano de obra proveedores {formatoPesos(c.manoObra)} · </>}
      Materiales {formatoPesos(c.materiales)}
      {c.fuente === "facturas" && c.hojalateria ? <> · Hojalatería {formatoPesos(c.hojalateria)}</> : null}
      {c.remuneracionOrigen ? (
        <>
          {" "}
          · Remuneración Bodetek {formatoPesos(c.remuneracion)}{" "}
          <span className="text-xs text-neutral-500">
            ({c.remuneracionOrigen === "real" ? "real, según liquidaciones" : "estimado, escrito a mano"})
          </span>
        </>
      ) : null}{" "}
      · Total <strong>{formatoPesos(c.total)}</strong>
      {c.remuneracionOrigen === "real" && rem.detalles?.get(intervencion.id) ? (
        <span className="block text-xs text-neutral-500">Horas: {rem.detalles.get(intervencion.id)}</span>
      ) : null}
      {c.remuneracionOrigen === "estimado" ? (
        <span className="block text-xs text-amber-800">
          Sin horas de liquidaciones: se usa la mano de obra escrita a mano como estimado.
        </span>
      ) : null}
      {c.remuneracionAviso ? (
        <span role="note" className="block text-xs font-medium text-amber-800">
          {c.remuneracionAviso}
        </span>
      ) : null}
      {maestros && !rem.ver ? (
        <span className="block text-xs text-neutral-500">
          La mano de obra de Maestros Bodetek va en Remuneración Bodetek (solo la ven Gerente General y Administrador).
        </span>
      ) : null}
      {terminada ? null : (
        <span className="block text-xs text-neutral-500">No suma a los indicadores hasta que termine.</span>
      )}
    </p>
  );
}

function Bloque({
  bloque,
  intervencion,
  documentos,
  proveedorId,
  nombreProveedor,
  acciones,
}: {
  bloque: BloqueId;
  intervencion: IntervencionDemo;
  documentos: DocumentoCosto[];
  proveedorId: string | null;
  nombreProveedor: (id: string | null) => string | null;
  acciones: AccionesDetalle;
}) {
  const b = bloqueCosto(bloque, documentos, proveedorId);
  const nombre = nombreProveedor(proveedorId);
  return (
    <div className="rounded-lg border border-neutral-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{BLOQUE_LABEL[bloque]}</h4>
        {b.hayFacturas ? (
          <span className="text-sm">
            Total <strong>{formatoPesos(b.facturado)}</strong>
          </span>
        ) : b.cotizado ? (
          <span className="text-sm text-neutral-600">Cotizado {formatoPesos(b.cotizado)} · sin facturas aún</span>
        ) : (
          <span className="text-xs text-neutral-500">Sin montos</span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-neutral-500">Proveedor:</span>
        <span className="font-medium">
          {nombre ?? <span className="font-normal text-neutral-500">Sin proveedor</span>}
        </span>
        {acciones.onCambiarProveedor ? (
          <button
            type="button"
            className={BOTON}
            onClick={() => acciones.onCambiarProveedor?.(intervencion, bloque, proveedorId)}
          >
            {nombre ? "Cambiar" : "Elegir proveedor"}
          </button>
        ) : null}
      </div>
      {b.documentos.length ? (
        <ul className="mt-2 divide-y divide-neutral-100 text-sm">
          {b.documentos.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                {d.url ? (
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate underline-offset-2 hover:underline"
                  >
                    {TIPO_DOCUMENTO_FACHADA_LABEL[d.tipo]}
                    {d.numero ? ` N° ${d.numero}` : ""} · {d.nombre}
                  </a>
                ) : (
                  <span className="block truncate">
                    {TIPO_DOCUMENTO_FACHADA_LABEL[d.tipo]}
                    {d.numero ? ` N° ${d.numero}` : ""} · {d.nombre}
                  </span>
                )}
                <span className="block text-xs text-neutral-500">
                  {[
                    CATEGORIA_DOCUMENTO_FACHADA_LABEL[d.categoria],
                    textoHojalateriaTipo(d),
                    d.valorNeto ? `${formatoPesos(d.valorNeto)} neto` : "sin monto",
                    etiquetaEstadoDocumento(d.tipo, d.estado),
                    d.proveedorId ? nombreProveedor(d.proveedorId) : null,
                    d.fecha ? formatoFecha(d.fecha) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {d.nota ? (
                  <span className="mt-0.5 block whitespace-pre-line text-xs text-neutral-700">Nota: {d.nota}</span>
                ) : null}
                {acciones.textoReparto?.(d) ? (
                  <span className="mt-0.5 block text-xs font-medium text-violet-800">{acciones.textoReparto(d)}</span>
                ) : null}
              </span>
              <span className="flex gap-1">
                {acciones.onEditarDocumento ? (
                  <button type="button" className={BOTON} onClick={() => acciones.onEditarDocumento?.(d)}>
                    Editar
                  </button>
                ) : null}
                {acciones.onBorrarDocumento ? (
                  <BotonBorrarDocumento
                    documento={d}
                    onBorrar={acciones.onBorrarDocumento}
                    aviso={
                      acciones.textoReparto?.(d)
                        ? `Esta factura está repartida (${acciones.textoReparto(d)}). Al borrarla, esas partes dejan de sumar en las otras intervenciones.`
                        : null
                    }
                  />
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-neutral-500">Sin cotizaciones, facturas ni boletas.</p>
      )}
      {acciones.onSubirDocumento ? (
        <button
          type="button"
          className={`${BOTON} mt-2`}
          onClick={() => acciones.onSubirDocumento?.(intervencion, bloque)}
        >
          Subir documento
        </button>
      ) : null}
    </div>
  );
}

/** "Borrar" de un documento: pide confirmación y muestra el error si no se pudo. */
export function BotonBorrarDocumento<D extends { nombre: string }>({
  documento,
  onBorrar,
  aviso = null,
}: {
  documento: D;
  onBorrar: (documento: D) => Promise<void>;
  /** Advertencia extra en la confirmación (ej. factura repartida). */
  aviso?: string | null;
}) {
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function borrar() {
    const texto = `¿Borrar el documento «${documento.nombre}» y su archivo? No se puede deshacer.`;
    if (!window.confirm(aviso ? `${aviso}\n\n${texto}` : texto)) return;
    setError(null);
    setBorrando(true);
    try {
      await onBorrar(documento);
    } catch (e) {
      setError(textoError(e, "No se pudo borrar."));
    } finally {
      setBorrando(false);
    }
  }
  return (
    <span className="flex flex-col items-end">
      <button
        type="button"
        disabled={borrando}
        onClick={() => void borrar()}
        className="min-h-9 rounded-md px-3 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
      >
        {borrando ? "Borrando…" : "Borrar"}
      </button>
      {error ? (
        <span role="alert" className="max-w-[14rem] text-right text-xs text-red-700">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** Proveedores, documentos y pintura de una intervención (se abre con un clic). */
export function DetalleIntervencion({
  intervencion,
  documentos,
  pinturas,
  pinturaDisponible,
  nombreProveedor,
  recibidas = [],
  codigoDe,
  ...acciones
}: AccionesDetalle & {
  /** Partes de facturas subidas en otras intervenciones que le tocan a esta. */
  recibidas?: ParteDocumento[];
  codigoDe?: (intervencionId: string) => string;
  intervencion: IntervencionDemo;
  /** Documentos de esta intervención. */
  documentos: DocumentoCosto[];
  /** Pinturas de esta intervención. */
  pinturas: PinturaUsada[];
  /** false si el SQL de la fase 2 no está aplicado (no se puede guardar pintura). */
  pinturaDisponible: boolean;
  nombreProveedor: (id: string | null) => string | null;
}) {
  const [borrando, setBorrando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const conHojalateria = tieneBloqueHojalateria(intervencion, documentos);
  const cantidad = documentos.length + pinturas.length + recibidas.length;

  async function borrar(p: PinturaUsada) {
    if (!acciones.onBorrarPintura) return;
    if (!window.confirm("¿Borrar esta pintura de la lista? No se puede deshacer.")) return;
    setError(null);
    setBorrando(p.id);
    try {
      await acciones.onBorrarPintura(p);
    } catch (e) {
      setError(textoError(e, "No se pudo borrar."));
    } finally {
      setBorrando(null);
    }
  }

  return (
    <details className="mt-2 rounded-lg bg-neutral-50 px-3 py-2">
      <summary className="min-h-9 cursor-pointer py-1 text-sm font-medium text-neutral-700">
        Proveedores, documentos y pintura{cantidad ? ` (${cantidad})` : ""}
      </summary>
      <div className="mt-2 space-y-3">
        <Bloque
          bloque="principal"
          intervencion={intervencion}
          documentos={documentos}
          proveedorId={intervencion.proveedorId ?? null}
          nombreProveedor={nombreProveedor}
          acciones={acciones}
        />
        {conHojalateria ? (
          <Bloque
            bloque="hojalateria"
            intervencion={intervencion}
            documentos={documentos}
            proveedorId={intervencion.proveedorHojalateriaId ?? null}
            nombreProveedor={nombreProveedor}
            acciones={acciones}
          />
        ) : acciones.onCambiarProveedor ? (
          <button
            type="button"
            className={BOTON}
            onClick={() => acciones.onCambiarProveedor?.(intervencion, "hojalateria", null)}
          >
            + Agregar hojalatería (otro proveedor)
          </button>
        ) : null}

        {recibidas.length ? (
          <div className="rounded-lg border border-violet-200 bg-violet-50 p-3">
            <h4 className="text-sm font-semibold">Partes de facturas de otras intervenciones</h4>
            <ul className="mt-2 divide-y divide-violet-100 text-sm">
              {recibidas.map((p) => (
                <li key={`${p.documento.id}-${p.numeroParte}`} className="py-2">
                  {TIPO_DOCUMENTO_FACHADA_LABEL[p.documento.tipo]}
                  {p.documento.numero ? ` N° ${p.documento.numero}` : ""} · {formatoPesos(p.monto)} neto
                  <span className="block text-xs text-neutral-600">
                    {[
                      CATEGORIA_DOCUMENTO_FACHADA_LABEL[p.documento.categoria],
                      p.documento.proveedorId ? nombreProveedor(p.documento.proveedorId) : null,
                      `subida en ${codigoDe ? codigoDe(p.documento.intervencionId) : "otra intervención"}`,
                      `parte ${p.numeroParte} de ${p.totalPartes}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-neutral-600">Ya suman en el costo de arriba. Se editan en Costos › «Facturas y repartos».</p>
          </div>
        ) : null}

        <div className="rounded-lg border border-neutral-200 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">Pintura usada</h4>
            {acciones.onAgregarPintura && pinturaDisponible ? (
              <button type="button" className={BOTON} onClick={() => acciones.onAgregarPintura?.(intervencion)}>
                Agregar pintura
              </button>
            ) : null}
          </div>
          {pinturas.length ? (
            <ul className="mt-2 divide-y divide-neutral-100 text-sm">
              {pinturas.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="font-medium">{[p.marca, p.color].filter(Boolean).join(" · ") || "Pintura"}</span>
                    <span className="block text-xs text-neutral-500">
                      {p.cantidad.toLocaleString("es-CL")} {p.unidad || "unidad"} × {formatoPesos(p.precioUnitario)} ={" "}
                      {formatoPesos(totalPintura(p))}
                    </span>
                  </span>
                  {acciones.onBorrarPintura ? (
                    <button
                      type="button"
                      disabled={borrando === p.id}
                      onClick={() => void borrar(p)}
                      className="min-h-9 rounded-md px-3 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Borrar
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-neutral-500">
              {pinturaDisponible ? "Sin pintura anotada." : "Disponible cuando se aplique el SQL de la fase 2."}
            </p>
          )}
          <p className="mt-2 text-xs text-neutral-500">Solo informativo: no suma al costo.</p>
          {error ? (
            <p role="alert" className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </details>
  );
}
