"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlanoFachadas } from "@/components/fachadas/plano/PlanoFachadas";
import { ChipEstado } from "@/components/fachadas/vista/VistaPrincipal";
import { BotonPdf } from "@/components/fachadas/vista/reportes/BotonPdf";
import { ReporteGerencialVista } from "@/components/fachadas/vista/reportes/ReporteGerencialVista";
import { reporteGerencial } from "@/lib/fachadas/vista/gerencial";
import { IndicadoresCostosVista } from "@/components/fachadas/vista/costos/TablasCostos";
import { indicadoresCostos, opcionesRemuneracion } from "@/lib/fachadas/vista/planillaCostos";
import { rangoPeriodo } from "@/lib/fachadas/vista/reportes";
import { ESTADOS_PLANO, type EstadoPlano } from "@/lib/fachadas/plano";
import {
  formatoFecha,
  formatoM2,
  formatoPesos,
  m2EsEstimado,
  nombreFachada,
  textoEmpresas,
  textoOrientacion,
  textoProxima,
  TIPO_DEMO_LABEL,
} from "@/lib/fachadas/vista/logica";
import type { DatosFachadasVista } from "@/lib/fachadas/vista/real";
import {
  nombreArchivoPdf,
  nombreCombinacion,
  periodoAParams,
  anioDe,
  reporteGeneral,
  textoPeriodo,
  ultimos12Meses,
  type FilaCosto,
  type PeriodoReporte,
  type VistaReporte,
} from "@/lib/fachadas/vista/reportes";

export function SeccionReporte({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-[#e6e3de] bg-white p-4">
      <h2 className="text-base font-semibold">{titulo}</h2>
      {nota ? <p className="mt-0.5 text-xs text-neutral-500">{nota}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export const TABLA = "w-full text-left text-sm";
export const TH = "border-b border-neutral-200 py-2 pr-3 text-xs font-medium uppercase tracking-wide text-neutral-500";
export const TD = "border-b border-neutral-100 py-2 pr-3 align-top";

function Tarjeta({ titulo, valor, nota }: { titulo: string; valor: string; nota?: string }) {
  return (
    <div className="rounded-xl border border-[#e6e3de] bg-white p-4">
      <p className="text-sm text-neutral-500">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{valor}</p>
      {nota ? <p className="mt-1 text-xs text-neutral-500">{nota}</p> : null}
    </div>
  );
}

function TablaCostos({ primera, filas }: { primera: string; filas: FilaCosto[] }) {
  if (!filas.length) {
    return <p className="text-sm text-neutral-500">Sin intervenciones terminadas en el período.</p>;
  }
  const total = filas.reduce(
    (s, f) => ({ fac: s.fac + f.facturado, est: s.est + f.estimado, tot: s.tot + f.total }),
    { fac: 0, est: 0, tot: 0 },
  );
  return (
    <div className="overflow-x-auto">
      <table className={`${TABLA} min-w-[560px]`}>
        <thead>
          <tr>
            <th className={TH}>{primera}</th>
            <th className={`${TH} text-center`}>Intervenciones</th>
            <th className={`${TH} text-right`}>Facturas y boletas</th>
            <th className={`${TH} text-right`}>Estimado</th>
            <th className={`${TH} text-right`}>Total</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.nombre}>
              <td className={TD}>{f.nombre}</td>
              <td className={`${TD} text-center tabular-nums`}>{f.intervenciones}</td>
              <td className={`${TD} text-right tabular-nums`}>{formatoPesos(f.facturado)}</td>
              <td className={`${TD} text-right tabular-nums ${f.estimado ? "text-amber-800" : ""}`}>
                {formatoPesos(f.estimado)}
              </td>
              <td className={`${TD} text-right font-medium tabular-nums`}>{formatoPesos(f.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <td className="py-2 pr-3">Total</td>
            <td />
            <td className="py-2 pr-3 text-right tabular-nums">{formatoPesos(total.fac)}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{formatoPesos(total.est)}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{formatoPesos(total.tot)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Reporte general de Fachadas (para Cristóbal y el directorio). Solo muestra: no se edita nada. */
export function ReporteGeneralFachadas({
  datos,
  hoy,
  periodoInicial,
  hrefVolver,
  hrefReporte,
  verRemuneracion = false,
  vistaInicial = "general",
}: {
  /** Remuneración del personal: solo Gerente General y Administrador. */
  verRemuneracion?: boolean;
  /** Pestaña abierta al entrar (?vista=gerencial). */
  vistaInicial?: VistaReporte;
  datos: DatosFachadasVista;
  hoy: string;
  periodoInicial: PeriodoReporte;
  /** Vuelve a Imagen › Fachadas. */
  hrefVolver: string;
  /** Base de los reportes (…/reporte): el de cada fachada es …/reporte/F-21. */
  hrefReporte: string;
}) {
  const router = useRouter();
  const [periodo, setPeriodo] = useState<PeriodoReporte>(periodoInicial);
  const [rango, setRango] = useState(() => {
    if (periodoInicial.tipo === "rango") return { desde: periodoInicial.desde, hasta: periodoInicial.hasta };
    return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy };
  });
  const [modoRango, setModoRango] = useState(periodoInicial.tipo === "rango");
  const planoRef = useRef<HTMLDivElement>(null);

  const nombreProveedor = useMemo(() => {
    const porId = new Map(datos.proveedores.map((p) => [p.id, p.nombre]));
    return (id: string | null) => (id ? (porId.get(id) ?? null) : null);
  }, [datos.proveedores]);
  const rem = useMemo(() => opcionesRemuneracion(datos, verRemuneracion), [datos, verRemuneracion]);
  const rep = useMemo(
    () => reporteGeneral(datos, periodo, hoy, nombreProveedor, rem),
    [datos, periodo, hoy, nombreProveedor, rem],
  );
  const costos = useMemo(() => {
    const { desde, hasta } = rangoPeriodo(periodo);
    return indicadoresCostos(
      {
        fachadas: datos.fachadas,
        intervenciones: datos.intervenciones,
        documentosCosto: datos.documentosCosto,
        repartos: datos.repartos ?? [],
        remuneraciones: datos.remuneraciones ?? [],
        horas: datos.horas ?? [],
      },
      { desde, hasta, hoy, verRemuneracion, nombreProveedor },
    );
  }, [datos, periodo, hoy, verRemuneracion, nombreProveedor]);
  const anioActual = anioDe(hoy);
  // Opción elegida en el selector. Un año distinto de este y el anterior (link guardado) se muestra como "Año 2023".
  const opcion = modoRango
    ? "rango"
    : periodo.tipo === "ultimos12"
      ? "12m"
      : periodo.tipo === "anio"
        ? periodo.anio === anioActual
          ? "este"
          : periodo.anio === anioActual - 1
            ? "anterior"
            : `anio-${periodo.anio}`
        : "rango";
  const estadosPlano = useMemo(() => {
    const out: Record<string, EstadoPlano> = {};
    for (const f of datos.fachadas) out[f.idPlano] = rep.estadosPorCodigo[f.codigo] ?? "sin_evaluar";
    return out;
  }, [datos.fachadas, rep.estadosPorCodigo]);
  const textoDelPeriodo = textoPeriodo(periodo);
  const [vista, setVista] = useState<VistaReporte>(vistaInicial);
  const gerencial = useMemo(
    () => (vista === "gerencial" ? reporteGerencial(datos, { periodo, hoy, verRemuneracion, nombreProveedor }) : null),
    [vista, datos, periodo, hoy, verRemuneracion, nombreProveedor],
  );

  function direccion(p: PeriodoReporte, v: VistaReporte): string {
    return `?${periodoAParams(p)}${v === "gerencial" ? "&vista=gerencial" : ""}`;
  }

  function cambiar(p: PeriodoReporte) {
    setPeriodo(p);
    router.replace(direccion(p, vista), { scroll: false });
  }

  function cambiarVista(v: VistaReporte) {
    setVista(v);
    router.replace(direccion(periodo, v), { scroll: false });
  }

  const ind = rep.indicadores;

  return (
    <main className="fachadas-scope min-h-dvh w-full min-w-0 bg-[#f6f7f8] text-neutral-900">
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
        <Link href={hrefVolver} className="inline-flex min-h-11 items-center text-sm font-medium text-neutral-700 hover:underline">
          ← Volver a Fachadas
        </Link>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-neutral-500">Imagen › Fachadas</p>
            <h1 className="text-2xl font-semibold">Reporte de Fachadas</h1>
            <p className="mt-1 text-sm text-neutral-600">{textoDelPeriodo}</p>
          </div>
          {vista === "general" ? (
            <BotonPdf
              key="pdf-general"
              generar={async (avance) => {
                avance("Preparando el plano…");
                const { crearPdfGeneral, planoAImagen } = await import("@/lib/fachadas/vista/pdfReportes");
                const plano = await planoAImagen(planoRef.current?.querySelector("svg[data-plano]") ?? null);
                avance("Armando el PDF…");
                const doc = crearPdfGeneral(rep, { periodo: textoDelPeriodo, hoy, plano, costos });
                return {
                  blob: doc.output("blob"),
                  nombre: nombreArchivoPdf(`Reporte Fachadas ${periodo.tipo === "anio" ? `${periodo.anio}` : `${rep.desde} a ${rep.hasta}`}`),
                  paginas: doc.getNumberOfPages(),
                };
              }}
            />
          ) : (
            <BotonPdf
              key="pdf-gerencial"
              generar={async (avance) => {
                avance("Armando el PDF…");
                const { crearPdfGerencial } = await import("@/lib/fachadas/vista/pdfReportes");
                const g = gerencial ?? reporteGerencial(datos, { periodo, hoy, verRemuneracion, nombreProveedor });
                const doc = crearPdfGerencial(g, { periodo: textoDelPeriodo, hoy });
                return {
                  blob: doc.output("blob"),
                  nombre: nombreArchivoPdf(
                    `Reporte gerencial Fachadas ${periodo.tipo === "anio" ? `${periodo.anio}` : `${g.desde} a ${g.hasta}`}`,
                  ),
                  paginas: doc.getNumberOfPages(),
                };
              }}
            />
          )}
        </header>

        <div role="tablist" aria-label="Tipo de reporte" className="flex gap-1 border-b border-neutral-200">
          {(
            [
              ["general", "Reporte general"],
              ["gerencial", "Reporte gerencial"],
            ] as const
          ).map(([v, texto]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={vista === v}
              onClick={() => cambiarVista(v)}
              className={`-mb-px min-h-11 border-b-2 px-4 text-sm font-medium ${
                vista === v ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-500 hover:text-neutral-800"
              }`}
            >
              {texto}
            </button>
          ))}
        </div>

        <section aria-label="Período" className="flex flex-wrap items-end gap-3 rounded-xl border border-[#e6e3de] bg-white p-4">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-neutral-800">Período</span>
            <select
              className="h-11 rounded-md border border-neutral-300 bg-white px-3 text-sm"
              value={opcion}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "rango") {
                  setModoRango(true);
                  return;
                }
                setModoRango(false);
                if (v === "12m") cambiar(ultimos12Meses(hoy));
                else if (v === "anterior") cambiar({ tipo: "anio", anio: anioActual - 1 });
                else if (v.startsWith("anio-")) cambiar({ tipo: "anio", anio: Number(v.slice(5)) });
                else cambiar({ tipo: "anio", anio: anioActual });
              }}
            >
              <option value="este">Este año ({anioActual})</option>
              <option value="anterior">Año anterior ({anioActual - 1})</option>
              {opcion.startsWith("anio-") ? <option value={opcion}>Año {opcion.slice(5)}</option> : null}
              <option value="12m">Últimos 12 meses</option>
              <option value="rango">Desde / hasta…</option>
            </select>
          </label>
          {modoRango ? (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (rango.desde && rango.hasta) cambiar({ tipo: "rango", desde: rango.desde, hasta: rango.hasta });
              }}
            >
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-neutral-800">Desde</span>
                <input
                  type="date"
                  className="h-11 rounded-md border border-neutral-300 bg-white px-3 text-sm"
                  value={rango.desde}
                  onChange={(e) => setRango((r) => ({ ...r, desde: e.target.value }))}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-neutral-800">Hasta</span>
                <input
                  type="date"
                  className="h-11 rounded-md border border-neutral-300 bg-white px-3 text-sm"
                  value={rango.hasta}
                  onChange={(e) => setRango((r) => ({ ...r, hasta: e.target.value }))}
                />
              </label>
              <button type="submit" className="min-h-11 rounded-md border border-neutral-300 bg-white px-4 text-sm">
                Aplicar
              </button>
            </form>
          ) : null}
          <p className="w-full text-xs text-neutral-500">
            Cuentan las intervenciones que terminaron dentro del período. El costo sale de facturas y boletas; si una
            intervención no tiene, se usa lo escrito a mano (estimado).
          </p>
        </section>

        {vista === "gerencial" && gerencial ? (
          <ReporteGerencialVista r={gerencial} hrefReporte={hrefReporte} />
        ) : (
        <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tarjeta
            titulo="Fachadas trabajadas en el período"
            valor={`${ind.fachadasIntervenidas} de ${ind.totalFachadas}`}
            nota={`Con al menos un trabajo terminado entre ${formatoFecha(rep.desde)} y ${formatoFecha(rep.hasta)}`}
          />
          <Tarjeta
            titulo="m² trabajados en el período"
            valor={formatoM2(ind.m2Intervenidos)}
            nota={`m² de esas ${ind.fachadasIntervenidas} fachadas`}
          />
          <Tarjeta
            titulo="Costo por m²"
            valor={costos.costoPorM2 != null ? formatoPesos(costos.costoPorM2) : "Sin dato"}
            nota={verRemuneracion ? "Incluye remuneración" : undefined}
          />
          <Tarjeta
            titulo="Intervenciones terminadas"
            valor={String(ind.intervenciones)}
            nota={ind.costoEstimado ? `${formatoPesos(ind.costoEstimado)} del costo es estimado` : "Costo según facturas y boletas"}
          />
        </div>
        <IndicadoresCostosVista ind={costos} />

        <SeccionReporte titulo="Plano con el estado de cada fachada" nota={`Estado al ${formatoFecha(hoy)}`}>
          <div ref={planoRef}>
            <PlanoFachadas modo="hoy" variante="mini" estados={estadosPlano} />
          </div>
          <ul className="mt-3 flex flex-wrap gap-2">
            {ESTADOS_PLANO.map((e) => (
              <li key={e}>
                <ChipEstado estado={e} />
              </li>
            ))}
          </ul>
        </SeccionReporte>

        <div className="grid gap-5 lg:grid-cols-2">
          <SeccionReporte
            titulo="Costos por tipo de trabajo"
            nota="Una fila por combinación de trabajos, sin repartir montos. Hojalatería con documentos propios va en su fila."
          >
            <TablaCostos primera="Trabajo" filas={rep.porTipo} />
          </SeccionReporte>
          <SeccionReporte titulo="Costos por proveedor" nota="Montos netos. Estimado = intervenciones sin facturas ni boletas.">
            <TablaCostos primera="Proveedor" filas={rep.porProveedor} />
          </SeccionReporte>
        </div>

        <SeccionReporte titulo="Próximas intervenciones" nota="Vencidas y por vencer (próximos 60 días). No van al calendario.">
          {rep.proximas.length === 0 ? (
            <p className="text-sm text-neutral-500">No hay intervenciones vencidas ni por vencer.</p>
          ) : (
            <div className="max-h-[28rem] overflow-auto">
              <table className={`${TABLA} min-w-[560px]`}>
                <thead className="sticky top-0 bg-white">
                  <tr>
                    <th className={TH}>Fachada</th>
                    <th className={TH}>Trabajo</th>
                    <th className={TH}>Próxima</th>
                    <th className={TH}>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {rep.proximas.map((p) => (
                    <tr key={`${p.codigo}-${p.proxima.tipo}`}>
                      <td className={TD}>
                        <Link href={`${hrefReporte}/${encodeURIComponent(p.codigo)}`} className="hover:underline">
                          <span className="font-mono text-xs text-neutral-500">{p.codigo}</span> {p.nombre}
                        </Link>
                      </td>
                      <td className={TD}>{TIPO_DEMO_LABEL[p.proxima.tipo]}</td>
                      <td className={TD}>{p.proxima.proximaFecha ? formatoFecha(p.proxima.proximaFecha) : "—"}</td>
                      <td className={`${TD} ${p.proxima.estado === "vencido" ? "font-medium text-red-700" : "text-amber-800"}`}>
                        {textoProxima(p.proxima)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SeccionReporte>

        <SeccionReporte
          titulo={`Resumen de las ${rep.resumen.length} fachadas`}
          nota="Costo: lo terminado en el período. Haz clic en una fachada para ver su reporte."
        >
          <div className="overflow-x-auto">
            <table className={`${TABLA} min-w-[1100px]`}>
              <thead>
                <tr>
                  <th className={TH}>Código</th>
                  <th className={TH}>Fachada</th>
                  <th className={`${TH} text-right`}>m²</th>
                  <th className={TH}>Orientación</th>
                  <th className={TH}>Empresa usuaria</th>
                  <th className={TH}>Estado</th>
                  <th className={TH}>Última intervención</th>
                  <th className={`${TH} text-right`}>Costo período</th>
                  <th className={TH}>Próxima</th>
                </tr>
              </thead>
              <tbody>
                {rep.resumen.map((f) => (
                  <tr key={f.fachada.codigo}>
                    <td className={`${TD} font-mono text-xs`}>
                      <Link href={`${hrefReporte}/${encodeURIComponent(f.fachada.codigo)}`} className="underline-offset-2 hover:underline">
                        {f.fachada.codigo}
                      </Link>
                    </td>
                    <td className={TD}>{nombreFachada(f.fachada)}</td>
                    <td className={`${TD} text-right tabular-nums`}>
                      {formatoM2(f.m2)}
                      {m2EsEstimado(f.fachada) ? <span className="ml-1 text-xs text-neutral-500">est.</span> : null}
                    </td>
                    <td className={TD}>{textoOrientacion(f.fachada) || <span className="text-neutral-400">—</span>}</td>
                    <td className={`${TD} max-w-[12rem]`}>{textoEmpresas(f.fachada) || <span className="text-neutral-400">—</span>}</td>
                    <td className={TD}>
                      <ChipEstado estado={f.estado} />
                    </td>
                    <td className={TD}>
                      {f.ultima ? (
                        <>
                          {formatoFecha(f.ultima.fecha)}
                          <span className="block text-xs text-neutral-500">{nombreCombinacion(f.ultima.tipos)}</span>
                        </>
                      ) : (
                        <span className="text-neutral-400">—</span>
                      )}
                    </td>
                    <td className={`${TD} text-right tabular-nums`}>
                      {f.costoPeriodo != null ? (
                        <>
                          {formatoPesos(f.costoPeriodo)}
                          {f.costoEstimado ? <span className="block text-xs text-amber-800">incluye estimado</span> : null}
                        </>
                      ) : (
                        <span className="text-neutral-400">—</span>
                      )}
                    </td>
                    <td className={`${TD} ${f.proxima?.estado === "vencido" ? "font-medium text-red-700" : ""}`}>
                      {f.proxima ? (
                        <>
                          {TIPO_DEMO_LABEL[f.proxima.tipo]}
                          <span className="block text-xs">
                            {f.proxima.proximaFecha ? formatoFecha(f.proxima.proximaFecha) : textoProxima(f.proxima)}
                          </span>
                        </>
                      ) : (
                        <span className="text-neutral-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SeccionReporte>
        </>
        )}
      </div>
    </main>
  );
}
