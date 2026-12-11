"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { SeccionReporte, TABLA, TD, TH } from "@/components/fachadas/vista/reportes/ReporteGeneralFachadas";
import { formatoFecha, formatoM2, formatoPesos, textoProxima, TIPO_DEMO_LABEL } from "@/lib/fachadas/vista/logica";
import { textoAvisoSinCostos, textoPct, type ReporteGerencial } from "@/lib/fachadas/vista/gerencial";
import type { FilaProxima } from "@/lib/fachadas/vista/reportes";

const COLOR_MANO_OBRA = "#257de0";
const COLOR_MATERIALES = "#f47230";
const COLOR_HOJALATERIA = "#6a4ce2";
const COLOR_REMUNERACION = "#00b894";

function Cargando({ alto = 160 }: { alto?: number }) {
  return (
    <p className="flex items-center justify-center rounded-lg border border-dashed text-sm text-neutral-500" style={{ height: alto }}>
      Cargando gráfico…
    </p>
  );
}

const DonaCostos = dynamic(() => import("./GraficosGerencial").then((m) => m.DonaCostos), { ssr: false, loading: () => <Cargando /> });
const BarrasMonto = dynamic(() => import("./GraficosGerencial").then((m) => m.BarrasMonto), { ssr: false, loading: () => <Cargando /> });
const BarrasValorM2 = dynamic(() => import("./GraficosGerencial").then((m) => m.BarrasValorM2), { ssr: false, loading: () => <Cargando alto={80} /> });
const BarrasMes = dynamic(() => import("./GraficosGerencial").then((m) => m.BarrasMes), { ssr: false, loading: () => <Cargando alto={288} /> });

function pct(a: number, b: number): number {
  return b > 0 ? (a / b) * 100 : 0;
}

function Medidor({ titulo, valor, parte, total, nota }: { titulo: string; valor: string; parte: number; total: number; nota: string }) {
  const p = pct(parte, total);
  return (
    <div className="rounded-xl border border-[#e6e3de] bg-white p-4">
      <p className="text-sm text-neutral-500">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">
        {valor} <span className="text-base font-medium text-neutral-500">{textoPct(p)}</span>
      </p>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-neutral-100" aria-hidden>
        <div className="h-full rounded-full bg-[#257de0]" style={{ width: `${Math.min(100, p)}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-neutral-500">{nota}</p>
    </div>
  );
}

function TablaProximas({ filas, hrefReporte, vacio }: { filas: FilaProxima[]; hrefReporte: string; vacio: string }) {
  if (!filas.length) return <p className="text-sm text-neutral-500">{vacio}</p>;
  return (
    <div className="max-h-80 overflow-auto">
      <table className={`${TABLA} min-w-[420px]`}>
        <thead className="sticky top-0 bg-white">
          <tr>
            <th className={TH}>Fachada</th>
            <th className={TH}>Trabajo</th>
            <th className={TH}>Estado</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((p) => (
            <tr key={`${p.codigo}-${p.proxima.tipo}`}>
              <td className={TD}>
                <Link href={`${hrefReporte}/${encodeURIComponent(p.codigo)}`} className="hover:underline">
                  <span className="font-mono text-xs text-neutral-500">{p.codigo}</span> {p.nombre}
                </Link>
              </td>
              <td className={TD}>{TIPO_DEMO_LABEL[p.proxima.tipo]}</td>
              <td className={`${TD} ${p.proxima.estado === "vencido" ? "font-medium text-red-700" : "text-amber-800"}`}>
                {textoProxima(p.proxima)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Pestaña "Reporte gerencial": resumen de todo Fachadas para gerencia. Solo muestra. */
export function ReporteGerencialVista({ r, hrefReporte }: { r: ReporteGerencial; hrefReporte: string }) {
  const s = r.situacion;
  const c = r.costos;
  const aviso = textoAvisoSinCostos(r.sinCostos.length);
  const trozos = [
    { nombre: "Proveedores - Mano de obra", monto: c.manoObra, color: COLOR_MANO_OBRA },
    { nombre: "Materiales", monto: c.materiales, color: COLOR_MATERIALES },
    { nombre: "Hojalatería", monto: c.hojalateria, color: COLOR_HOJALATERIA },
    ...(c.remuneracion != null ? [{ nombre: "Remuneración Bodetek", monto: c.remuneracion, color: COLOR_REMUNERACION }] : []),
  ];
  const hayFactura = r.valorM2.some((g) => g.barras.some((b) => b.fuente !== "cotizacion"));

  return (
    <div className="space-y-5">
      {aviso ? (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">⚠ {aviso}</p>
          <p className="mt-1 text-amber-800">
            No suman en los costos de este reporte:{" "}
            {r.sinCostos.map((t, i) => (
              <span key={`${t.codigo}-${t.fecha}-${i}`}>
                {i > 0 ? ", " : ""}
                <Link href={`${hrefReporte}/${encodeURIComponent(t.codigo)}`} className="underline underline-offset-2">
                  {t.codigo}
                </Link>{" "}
                ({t.trabajo}, {formatoFecha(t.fecha)})
              </span>
            ))}
            .
          </p>
        </div>
      ) : null}

      {r.conclusiones.length ? (
        <SeccionReporte titulo="Conclusiones">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-neutral-800">
            {r.conclusiones.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </SeccionReporte>
      ) : null}

      <SeccionReporte titulo="1. Situación general" nota="Estado de cada fachada a la fecha de hoy.">
        <div className="flex h-8 w-full overflow-hidden rounded-md" role="img" aria-label={s.estados.map((e) => `${e.etiqueta}: ${e.fachadas}`).join(", ")}>
          {s.estados
            .filter((e) => e.fachadas > 0)
            .map((e) => (
              <div
                key={e.estado}
                title={`${e.etiqueta}: ${e.fachadas} de ${s.totalFachadas}`}
                className="flex h-full items-center justify-center border-r-2 border-white text-xs font-semibold text-white last:border-r-0"
                style={{ width: `${pct(e.fachadas, s.totalFachadas)}%`, background: e.color }}
              >
                {pct(e.fachadas, s.totalFachadas) >= 5 ? e.fachadas : ""}
              </div>
            ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {s.estados.map((e) => (
            <li key={e.estado} className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-sm" style={{ background: e.color }} aria-hidden />
              {e.etiqueta}: <span className="font-semibold tabular-nums">{e.fachadas}</span>
              <span className="text-neutral-500">({textoPct(pct(e.fachadas, s.totalFachadas))})</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Medidor
            titulo="Fachadas trabajadas en el período"
            valor={`${s.trabajadas.fachadas} de ${s.totalFachadas}`}
            parte={s.trabajadas.fachadas}
            total={s.totalFachadas}
            nota="Con al menos un trabajo terminado en el período"
          />
          <Medidor
            titulo="m² trabajados en el período"
            valor={formatoM2(s.trabajadas.m2)}
            parte={s.trabajadas.m2}
            total={s.m2Total}
            nota={`de ${formatoM2(s.m2Total)} en total`}
          />
          <Medidor
            titulo="Fachadas al día hoy"
            valor={`${s.alDiaHoy.fachadas} de ${s.totalFachadas}`}
            parte={s.alDiaHoy.fachadas}
            total={s.totalFachadas}
            nota="Al día o en ejecución; no depende del período"
          />
          <Medidor
            titulo="m² al día hoy"
            valor={formatoM2(s.alDiaHoy.m2)}
            parte={s.alDiaHoy.m2}
            total={s.m2Total}
            nota={`de ${formatoM2(s.m2Total)} en total`}
          />
        </div>
      </SeccionReporte>

      <SeccionReporte
        titulo="2. Costos"
        nota={`${c.intervenciones} trabajos terminados en el período. Montos netos.${c.estimado ? ` Incluye ${formatoPesos(c.estimado)} estimado (sin facturas).` : ""}`}
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
          <div>
            <p className="text-sm text-neutral-500">Costo total</p>
            <p className="mb-3 text-3xl font-semibold tabular-nums">{formatoPesos(c.total)}</p>
            <DonaCostos trozos={trozos} />
          </div>
          <div className="min-w-0">
            <h3 className="mb-1 text-sm font-semibold">Costo por proveedor</h3>
            <p className="mb-2 text-xs text-neutral-500">
              Mano de obra, materiales y hojalatería, con su % del total pagado a proveedores.
            </p>
            <BarrasMonto filas={c.porProveedor} conPorcentaje />
          </div>
        </div>
        <div className="mt-5 min-w-0">
          <h3 className="mb-1 text-sm font-semibold">Costo por fachada</h3>
          <p className="mb-2 text-xs text-neutral-500">De mayor a menor. Solo fachadas con costos en el período.</p>
          <BarrasMonto filas={c.porFachada} />
        </div>
      </SeccionReporte>

      <SeccionReporte
        titulo="3. Valor por m²"
        nota="Cotización de mano de obra ÷ m², por trabajo y proveedor (más barato arriba). Si no hay cotización se usan las facturas de mano de obra."
      >
        {r.valorM2.length === 0 ? (
          <p className="text-sm text-neutral-500">Sin trabajos con cotización o factura de mano de obra y m² en el período.</p>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {r.valorM2.map((g) => (
              <div key={g.trabajo} className="min-w-0">
                <h3 className="mb-1 text-sm font-semibold">{g.trabajo}</h3>
                <BarrasValorM2 grupo={g} />
              </div>
            ))}
          </div>
        )}
        {hayFactura ? (
          <p className="mt-3 flex items-center gap-2 text-xs text-neutral-600">
            <span className="inline-block h-3 w-5 rounded-sm border border-dashed border-[#257de0] bg-[#a9cbf2]" aria-hidden />* Según
            factura de mano de obra: ese trabajo no tiene cotización registrada.
          </p>
        ) : null}
      </SeccionReporte>

      <SeccionReporte titulo="4. Gasto por mes" nota="Según la fecha de término de cada trabajo.">
        <BarrasMes meses={r.porMes} conRemuneracion={c.remuneracion != null} />
      </SeccionReporte>

      <SeccionReporte titulo="5. Lo que viene" nota="Mantenciones según la frecuencia de cada fachada (próximos 60 días) y trabajos agendados que ya pasaron su fecha.">
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold text-red-700">Mantenciones vencidas ({r.proximas.vencidas.length})</h3>
            <TablaProximas filas={r.proximas.vencidas} hrefReporte={hrefReporte} vacio="No hay mantenciones vencidas." />
          </div>
          <div className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold text-amber-800">Próximas mantenciones ({r.proximas.porVencer.length})</h3>
            <TablaProximas filas={r.proximas.porVencer} hrefReporte={hrefReporte} vacio="Nada vence en los próximos 60 días." />
          </div>
          <div className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold">Trabajos agendados atrasados ({r.proximas.atrasados.length})</h3>
            {r.proximas.atrasados.length === 0 ? (
              <p className="text-sm text-neutral-500">No hay trabajos agendados atrasados.</p>
            ) : (
              <table className={TABLA}>
                <thead>
                  <tr>
                    <th className={TH}>Fachada</th>
                    <th className={TH}>Trabajo</th>
                    <th className={TH}>Debía terminar</th>
                  </tr>
                </thead>
                <tbody>
                  {r.proximas.atrasados.map((a, i) => (
                    <tr key={`${a.codigo}-${a.desde}-${i}`}>
                      <td className={TD}>
                        <span className="font-mono text-xs text-neutral-500">{a.codigo}</span> {a.nombre}
                      </td>
                      <td className={TD}>{a.trabajo}</td>
                      <td className={`${TD} font-medium text-red-700`}>{formatoFecha(a.desde)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </SeccionReporte>
    </div>
  );
}
