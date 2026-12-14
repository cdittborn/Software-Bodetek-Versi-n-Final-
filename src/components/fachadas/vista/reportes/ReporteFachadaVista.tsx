"use client";

import { Fragment, useMemo, useRef } from "react";
import Link from "next/link";
import { PlanoFachadas } from "@/components/fachadas/plano/PlanoFachadas";
import { ChipEstado } from "@/components/fachadas/vista/VistaPrincipal";
import { etiquetaEstadoDocumento } from "@/components/fachadas/vista/FormulariosCostos";
import { BotonPdf } from "@/components/fachadas/vista/reportes/BotonPdf";
import { SeccionReporte, TABLA, TD, TH } from "@/components/fachadas/vista/reportes/ReporteGeneralFachadas";
import { CATEGORIA_DOCUMENTO_FACHADA_LABEL, TIPO_DOCUMENTO_FACHADA_LABEL } from "@/lib/fachadas/indicadores";
import { BLOQUE_LABEL, totalPintura } from "@/lib/fachadas/vista/costos";
import {
  EJECUTOR_DEMO_LABEL,
  ESTADO_INTERVENCION_DEMO_LABEL,
  formatoFecha,
  formatoM2,
  formatoPesos,
  m2EsEstimado,
  m2Fachada,
  nombreFachada,
  textoEmpresas,
  textoOrientacion,
  textoProxima,
  TIPO_DEMO_LABEL,
  type ArchivoDemo,
} from "@/lib/fachadas/vista/logica";
import type { DatosFachadasVista } from "@/lib/fachadas/vista/real";
import { nombreArchivoPdf, nombreCombinacion, reporteFachada } from "@/lib/fachadas/vista/reportes";
import { opcionesRemuneracion } from "@/lib/fachadas/vista/planillaCostos";

const COLOR_PROXIMA = {
  vencido: "bg-red-50 text-red-700",
  vence_pronto: "bg-amber-50 text-amber-800",
  al_dia: "bg-green-50 text-green-800",
  sin_dato: "bg-neutral-100 text-neutral-600",
} as const;

function Fotos({ titulo, archivos }: { titulo: string; archivos: ArchivoDemo[] }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">
        {titulo} <span className="font-normal text-neutral-500">({archivos.length})</span>
      </h3>
      {archivos.length === 0 ? (
        <p className="text-sm text-neutral-500">Sin fotos.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {archivos.map((a) => (
            <li key={a.id} className="overflow-hidden rounded-lg border border-neutral-200">
              <a href={a.url} target="_blank" rel="noreferrer" className="block">
                {a.esVideo ? (
                  <video src={a.url} muted preload="metadata" className="aspect-video w-full bg-black object-contain" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- archivo en R2
                  <img src={a.url} alt={a.nombre} loading="lazy" className="aspect-video w-full object-cover" />
                )}
              </a>
              <p className="truncate px-2 py-1 text-xs text-neutral-600">{a.nombre}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Reporte de una fachada: datos, fotos, intervenciones con costos, pintura y próximas. Solo muestra. */
export function ReporteFachadaVista({
  datos,
  codigo,
  hoy,
  hrefFicha,
  hrefGeneral,
  verRemuneracion = false,
}: {
  datos: DatosFachadasVista;
  codigo: string;
  hoy: string;
  /** Vuelve a la ficha de esta fachada. */
  hrefFicha: string;
  hrefGeneral: string;
  /** Gerente General y Administrador: ven la remuneración Bodetek (Maestros Bodetek). */
  verRemuneracion?: boolean;
}) {
  const planoRef = useRef<HTMLDivElement>(null);
  const nombreProveedor = useMemo(() => {
    const porId = new Map(datos.proveedores.map((p) => [p.id, p.nombre]));
    return (id: string | null) => (id ? (porId.get(id) ?? null) : null);
  }, [datos.proveedores]);
  const rem = useMemo(() => opcionesRemuneracion(datos, verRemuneracion), [datos, verRemuneracion]);
  const r = useMemo(
    () => reporteFachada(datos, codigo, hoy, nombreProveedor, rem),
    [datos, codigo, hoy, nombreProveedor, rem],
  );
  if (!r) return null;
  const f = r.fachada;
  const empresas = f.empresas ?? [];

  return (
    <main className="fachadas-scope min-h-dvh w-full min-w-0 bg-[#f6f7f8] text-neutral-900">
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        <div className="flex flex-wrap gap-x-4">
          <Link href={hrefFicha} className="inline-flex min-h-11 items-center text-sm font-medium text-neutral-700 hover:underline">
            ← Volver a la ficha
          </Link>
          <Link href={hrefGeneral} className="inline-flex min-h-11 items-center text-sm font-medium text-neutral-700 hover:underline">
            Reporte general
          </Link>
        </div>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-neutral-500">Reporte de fachada</p>
            <h1 className="text-2xl font-semibold">
              <span className="font-mono text-lg text-neutral-500">{f.codigo}</span> {nombreFachada(f)}
            </h1>
            {textoEmpresas(f) ? <p className="text-sm text-neutral-600">{textoEmpresas(f)}</p> : null}
            <div className="mt-2">
              <ChipEstado estado={r.estado} />
            </div>
          </div>
          <BotonPdf
            generar={async (avance) => {
              const { crearPdfFachada, planoAImagen } = await import("@/lib/fachadas/vista/pdfReportes");
              const plano = await planoAImagen(planoRef.current?.querySelector("svg[data-plano]") ?? null, 1200);
              const doc = await crearPdfFachada(r, {
                hoy,
                plano,
                onProgreso: ({ hechas, total }) =>
                  avance(total ? `Achicando fotos: ${hechas} de ${total}…` : "Armando el PDF…"),
              });
              avance("Armando el PDF…");
              return {
                blob: doc.output("blob"),
                nombre: nombreArchivoPdf(`Reporte fachada ${f.codigo} ${nombreFachada(f)}`),
                paginas: doc.getNumberOfPages(),
              };
            }}
          />
        </header>

        <div className="grid gap-5 lg:grid-cols-2">
          <SeccionReporte titulo="Datos">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-neutral-500">Unidad</dt>
                <dd className="font-medium">{f.unidad}</dd>
              </div>
              <div>
                <dt className="text-neutral-500">Tipo · hacia</dt>
                <dd className="font-medium">
                  {f.tipo} · {f.hacia}
                </dd>
              </div>
              <div>
                <dt className="text-neutral-500">Superficie</dt>
                <dd className="font-medium">
                  {formatoM2(m2Fachada(f))}
                  <span className="ml-1 text-xs font-normal text-neutral-500">{m2EsEstimado(f) ? "estimada" : "medida"}</span>
                </dd>
              </div>
              <div>
                <dt className="text-neutral-500">Orientación</dt>
                <dd className="font-medium">{textoOrientacion(f) || <span className="font-normal text-neutral-500">Sin dato</span>}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-neutral-500">Empresa usuaria</dt>
                <dd className="font-medium">
                  {empresas.length === 0 ? (
                    <span className="font-normal text-neutral-500">No tiene bodega o local asociado</span>
                  ) : (
                    empresas.map((e) => (
                      <span key={e.recintoId} className="block">
                        {empresas.length > 1 ? <span className="font-normal text-neutral-500">{e.recinto}: </span> : null}
                        {e.empresa ?? <span className="font-normal text-neutral-500">Sin dato</span>}
                      </span>
                    ))
                  )}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-neutral-500">Evaluación</dt>
                <dd className="font-medium">
                  {r.evaluacion ? `Evaluada el ${formatoFecha(r.evaluacion.fecha)}` : "Aún no se ha evaluado"}
                </dd>
              </div>
            </dl>
          </SeccionReporte>
          <SeccionReporte titulo="Ubicación en el plano">
            <div ref={planoRef}>
              <PlanoFachadas modo="hoy" variante="mini" estados={{ [f.idPlano]: r.estado }} resaltar={f.idPlano} />
            </div>
          </SeccionReporte>
        </div>

        <SeccionReporte titulo="Fotos antes y después">
          <div className="grid gap-4 md:grid-cols-2">
            <Fotos titulo="Antes" archivos={r.antes} />
            <Fotos titulo="Después" archivos={r.despues} />
          </div>
        </SeccionReporte>

        <SeccionReporte
          titulo="Intervenciones"
          nota={`Costo de lo terminado: ${formatoPesos(r.costoTerminadas)}. El costo sale de facturas y boletas; sin ellas, de lo escrito a mano (estimado).`}
        >
          {r.intervenciones.length === 0 ? (
            <p className="text-sm text-neutral-500">Aún no hay intervenciones registradas.</p>
          ) : (
            <ul className="space-y-5">
              {r.intervenciones.map(({ intervencion: i, estado, costos: c, bloques, pinturas }) => (
                <li key={i.id} className="rounded-lg border border-neutral-200 p-3">
                  <p className="font-medium">
                    {nombreCombinacion(i.tipos)}{" "}
                    <span className="ml-1 rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-normal">
                      {ESTADO_INTERVENCION_DEMO_LABEL[estado]}
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-neutral-600">
                    {formatoFecha(i.fechaInicio)} → {i.fechaTermino ? formatoFecha(i.fechaTermino) : "sin término"} ·{" "}
                    {EJECUTOR_DEMO_LABEL[i.ejecutor]}
                  </p>
                  <p className="mt-1 text-sm">
                    <span
                      className={`mr-1 rounded px-1.5 py-0.5 text-xs font-medium ${
                        c.fuente === "facturas" ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {c.fuente === "facturas" ? "Según facturas y boletas" : "Estimado (escrito a mano)"}
                    </span>
                    Mano de obra {formatoPesos(c.manoObra)} · Materiales {formatoPesos(c.materiales)}
                    {c.hojalateria ? ` · Hojalatería ${formatoPesos(c.hojalateria)}` : ""} · Total{" "}
                    <strong>{formatoPesos(c.total)}</strong>
                  </p>
                  {i.nota ? <p className="mt-1 text-sm text-neutral-500">“{i.nota}”</p> : null}
                  <div className="mt-3 space-y-3">
                    {bloques.map((b) => (
                      <div key={b.bloque} className="rounded-md bg-neutral-50 p-3">
                        <p className="flex flex-wrap justify-between gap-2 text-sm">
                          <span>
                            <span className="font-semibold">{BLOQUE_LABEL[b.bloque]}</span> · Proveedor:{" "}
                            {b.nombreProveedor ?? <span className="text-neutral-500">sin proveedor</span>}
                          </span>
                          <span>
                            {b.hayFacturas
                              ? `Total ${formatoPesos(b.facturado)}`
                              : b.cotizado
                                ? `Cotizado ${formatoPesos(b.cotizado)} · sin facturas aún`
                                : "Sin montos"}
                          </span>
                        </p>
                        {b.documentos.length ? (
                          <div className="mt-2 overflow-x-auto">
                            <table className={`${TABLA} min-w-[520px]`}>
                              <thead>
                                <tr>
                                  <th className={TH}>Documento</th>
                                  <th className={TH}>De qué es</th>
                                  <th className={TH}>Fecha</th>
                                  <th className={TH}>Estado</th>
                                  <th className={`${TH} text-right`}>Monto neto</th>
                                </tr>
                              </thead>
                              <tbody>
                                {b.documentos.map((d) => (
                                  <Fragment key={d.id}>
                                  <tr>
                                    <td className={TD}>
                                      {d.url ? (
                                        <a href={d.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                                          {TIPO_DOCUMENTO_FACHADA_LABEL[d.tipo]}
                                          {d.numero ? ` N° ${d.numero}` : ""}
                                        </a>
                                      ) : (
                                        <>
                                          {TIPO_DOCUMENTO_FACHADA_LABEL[d.tipo]}
                                          {d.numero ? ` N° ${d.numero}` : ""}
                                        </>
                                      )}
                                    </td>
                                    <td className={TD}>{CATEGORIA_DOCUMENTO_FACHADA_LABEL[d.categoria]}</td>
                                    <td className={TD}>{d.fecha ? formatoFecha(d.fecha) : "—"}</td>
                                    <td className={TD}>{etiquetaEstadoDocumento(d.tipo, d.estado)}</td>
                                    <td className={`${TD} text-right tabular-nums`}>{d.valorNeto ? formatoPesos(d.valorNeto) : "—"}</td>
                                  </tr>
                                  {d.nota ? (
                                    <tr>
                                      <td colSpan={5} className={`${TD} whitespace-pre-line pt-0 text-xs text-neutral-600`}>
                                        Nota: {d.nota}
                                      </td>
                                    </tr>
                                  ) : null}
                                  </Fragment>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="mt-1 text-xs text-neutral-500">Sin cotizaciones, facturas ni boletas.</p>
                        )}
                      </div>
                    ))}
                    {pinturas.length ? (
                      <div className="rounded-md bg-neutral-50 p-3 text-sm">
                        <p className="font-semibold">
                          Pintura usada <span className="font-normal text-neutral-500">· solo informativa, no suma</span>
                        </p>
                        <ul className="mt-1">
                          {pinturas.map((p) => (
                            <li key={p.id}>
                              {[p.marca, p.color].filter(Boolean).join(" · ") || "Pintura"}{" "}
                              <span className="text-neutral-500">
                                · {p.cantidad.toLocaleString("es-CL")} {p.unidad || "unidad"} × {formatoPesos(p.precioUnitario)} ={" "}
                                {formatoPesos(totalPintura(p))}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SeccionReporte>

        <SeccionReporte titulo="Próximas intervenciones por tipo" nota="Último trabajo terminado (o fecha anotada al evaluar) más la frecuencia.">
          <ul className="space-y-3">
            {r.proximas.map((p) => (
              <li key={p.tipo} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  <span className="font-medium">{TIPO_DEMO_LABEL[p.tipo]}</span>
                  <span className="text-neutral-500"> · {p.frecuenciaMeses ? `cada ${p.frecuenciaMeses} meses` : "sin frecuencia"}</span>
                  <span className="block text-xs text-neutral-500">
                    Último: {p.ultimaFecha ? formatoFecha(p.ultimaFecha) : "—"} · Próxima:{" "}
                    {p.proximaFecha ? formatoFecha(p.proximaFecha) : "—"}
                  </span>
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COLOR_PROXIMA[p.estado]}`}>{textoProxima(p)}</span>
              </li>
            ))}
          </ul>
        </SeccionReporte>
      </div>
    </main>
  );
}
