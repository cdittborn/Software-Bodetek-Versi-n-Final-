import type { resumenCotizacionesAprobadas } from "@/lib/contingencias/cotizaciones";
import type { DatosInforme } from "@/lib/contingencias/informe";
import { formatMontoClp } from "@/lib/trabajos";

type Props = {
  /** Armado con datosInforme(…, { detallePersonal: false }): Personal va en una sola fila, sin nombres ni sueldos. */
  datos: DatosInforme;
  /** Cotizaciones aprobadas con lo facturado y lo que falta (si hay). */
  cotizaciones?: ReturnType<typeof resumenCotizacionesAprobadas>;
  /** Versión simple para el liquidador: sin la línea de facturas adjuntas o pendientes. */
  simple?: boolean;
};

const TH = "px-3 py-2 text-left font-medium";
const TD = "px-3 py-2";
const NUM = "px-3 py-2 text-right tabular-nums";

/** Sección "Gastos" del informe para el liquidador. */
export function SeccionGastosInforme({ datos, cotizaciones, simple = false }: Props) {
  const { totales, resumen, bodegas, facturas } = datos;
  const conPersonal = datos.gastos.some((g) => g.tipo === "personal" && g.filas.length > 0);
  return (
    <section aria-labelledby="informe-gastos-titulo" className="flex flex-col gap-5">
      <div>
        <h2 id="informe-gastos-titulo" className="text-xl font-semibold">
          Gastos del evento
        </h2>
        <p className="text-sm text-muted-foreground">
          {totales.n} gastos. Montos en pesos. El personal de Bodetek va como costo total, sin nombres ni sueldos.
        </p>
      </div>

      <dl className="grid grid-cols-1 gap-2 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-3 sm:text-center">
        {[
          ["Neto", totales.neto],
          ["IVA", totales.iva],
          ["Total", totales.total],
        ].map(([t, v]) => (
          <div key={t as string} className="flex items-baseline justify-between gap-3 sm:block">
            <dt className="text-sm text-muted-foreground sm:text-xs">{t}</dt>
            <dd className="text-xl font-semibold tabular-nums">{formatMontoClp(v as number)}</dd>
          </div>
        ))}
      </dl>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full text-sm">
          <caption className="px-3 pt-3 text-left text-sm font-semibold">Por tipo de gasto</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th className={TH}>Tipo</th>
              <th className={`${TH} text-right`}>Gastos</th>
              <th className={`${TH} text-right`}>Neto</th>
              <th className={`${TH} hidden text-right sm:table-cell`}>IVA</th>
              <th className={`${TH} hidden text-right sm:table-cell`}>Total</th>
            </tr>
          </thead>
          <tbody>
            {resumen.map((r) => (
              <tr key={r.tipo} className="border-t border-zinc-100">
                <td className={TD}>{r.tipo}</td>
                <td className={NUM}>{r.n}</td>
                <td className={NUM}>{formatMontoClp(r.neto)}</td>
                <td className={`${NUM} hidden sm:table-cell`}>{formatMontoClp(r.iva)}</td>
                <td className={`${NUM} hidden sm:table-cell`}>{formatMontoClp(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full text-sm">
          <caption className="px-3 pt-3 text-left text-sm font-semibold">Total por bodega (neto, de mayor a menor)</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th className={TH}>Bodega o espacio</th>
              <th className={`${TH} text-right`}>Neto</th>
            </tr>
          </thead>
          <tbody>
            {bodegas.filas.map((f) => (
              <tr key={f.destino} className="border-t border-zinc-100">
                <td className={TD}>
                  {f.destino}
                  {f.sinRecinto ? <span className="ml-1 text-xs text-muted-foreground">(sin recinto)</span> : null}
                </td>
                <td className={NUM}>{formatMontoClp(f.total)}</td>
              </tr>
            ))}
            {bodegas.sinRepartir > 0 ? (
              <tr className="border-t border-zinc-100">
                <td className={TD}>
                  Sin repartir por bodega
                  {conPersonal ? (
                    <span className="block text-xs text-muted-foreground">Incluye el personal de Bodetek</span>
                  ) : null}
                </td>
                <td className={NUM}>{formatMontoClp(bodegas.sinRepartir)}</td>
              </tr>
            ) : null}
            <tr className="border-t-2 border-zinc-300 font-semibold">
              <td className={TD}>Total</td>
              <td className={NUM}>{formatMontoClp(bodegas.totalGeneral)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {cotizaciones && cotizaciones.filas.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
          <table className="w-full min-w-[560px] text-sm">
            <caption className="px-3 pt-3 text-left text-sm font-semibold">Cotizaciones aprobadas (neto)</caption>
            <thead className="text-muted-foreground">
              <tr>
                <th className={TH}>Empresa</th>
                <th className={TH}>N°</th>
                <th className={`${TH} text-right`}>Cotizado</th>
                <th className={`${TH} text-right`}>Facturado</th>
                <th className={`${TH} text-right`}>Falta</th>
              </tr>
            </thead>
            <tbody>
              {cotizaciones.filas.map((f, i) => (
                <tr key={`${f.empresa}-${f.numero ?? ""}-${i}`} className="border-t border-zinc-100">
                  <td className={TD}>{f.empresa}</td>
                  <td className={TD}>{f.numero ?? "Sin N°"}</td>
                  <td className={NUM}>{formatMontoClp(f.cotizado)}</td>
                  <td className={NUM}>{formatMontoClp(f.facturado)}</td>
                  <td className={NUM}>
                    {f.deMas > 0 ? (
                      <span className="text-amber-800">{formatMontoClp(f.deMas)} de más</span>
                    ) : (
                      formatMontoClp(f.falta)
                    )}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-zinc-300 font-semibold">
                <td className={TD} colSpan={2}>
                  Total
                </td>
                <td className={NUM}>{formatMontoClp(cotizaciones.cotizado)}</td>
                <td className={NUM}>{formatMontoClp(cotizaciones.facturado)}</td>
                <td className={NUM}>{formatMontoClp(cotizaciones.falta)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}

      {simple ? null : (
      <p className="text-sm">
        <span className="font-medium">Facturas:</span> {facturas.adjuntas.length} adjuntas ·{" "}
        <span className={facturas.pendientes.length ? "text-[#a4131f]" : undefined}>
          {facturas.pendientes.length} pendientes
        </span>
      </p>
      )}
    </section>
  );
}
