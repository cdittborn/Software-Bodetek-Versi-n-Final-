import type { ComparacionCompra } from "@/lib/contingencias/compararMateriales";
import { formatFechaCl, formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

/** ¿Alguna compra de "Materiales comprados" ya está como insumo en la planilla de gastos? */
export function ComparacionComprasPlanilla({
  comparacion,
  insumos,
}: {
  comparacion: ComparacionCompra[];
  /** Cantidad de insumos de la planilla con los que se comparó. */
  insumos: number;
}) {
  const repetidas = comparacion.filter((c) => c.coincidencias.some((x) => x.nivel === "repetida"));
  const posibles = comparacion.filter((c) => c.coincidencias.length > 0 && !repetidas.includes(c));
  const sinCoincidencia = comparacion.length - repetidas.length - posibles.length;
  const montoRepetido = repetidas.reduce((s, c) => s + c.compra.valorNeto, 0);

  return (
    <section aria-labelledby="comparacion-titulo" className="rounded-xl border-2 border-sky-300 bg-sky-50 p-4 md:p-5">
      <h2 id="comparacion-titulo" className="text-base font-semibold text-sky-950">
        ¿Alguna compra ya está en la planilla de gastos?
      </h2>
      <p className="mt-1 text-sm text-sky-950">
        Comparamos las {comparacion.length} compras con los {insumos} insumos de la planilla (proveedor, N° de factura,
        monto y fecha). Solo para revisar: no se cambia nada.
      </p>
      <p className="mt-2 text-sm font-medium text-sky-950">
        {repetidas.length} repetida{repetidas.length === 1 ? "" : "s"} · {posibles.length} posible
        {posibles.length === 1 ? "" : "s"} · {sinCoincidencia} no está{sinCoincidencia === 1 ? "" : "n"} en la planilla
        {montoRepetido > 0 ? ` · ${formatMontoClp(montoRepetido)} neto se sumaría dos veces` : ""}
      </p>

      <ul className="mt-4 flex flex-col gap-3">
        {comparacion.map(({ compra, coincidencias }) => {
          const nivel = coincidencias.some((x) => x.nivel === "repetida")
            ? "repetida"
            : coincidencias.length
              ? "posible"
              : "ninguna";
          return (
            <li key={compra.id} className="rounded-lg border border-sky-200 bg-white p-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{compra.material}</p>
                  <p className="text-xs text-muted-foreground">
                    {compra.proveedor} · {formatFechaCl(compra.fechaCompra)} ·{" "}
                    {compra.numeroFactura ? `Factura N° ${compra.numeroFactura}` : "sin N° de factura"} ·{" "}
                    {formatMontoClp(compra.valorNeto)} neto ({formatMontoClp(compra.valorBruto)} con IVA)
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                    nivel === "repetida" && "bg-[#fdeced] text-[#a4131f]",
                    nivel === "posible" && "bg-amber-100 text-amber-900",
                    nivel === "ninguna" && "bg-emerald-100 text-emerald-900",
                  )}
                >
                  {nivel === "repetida" ? "Repetida" : nivel === "posible" ? "Revisar" : "No está en la planilla"}
                </span>
              </div>
              {coincidencias.length ? (
                <ul className="mt-2 flex flex-col gap-1 border-t border-zinc-100 pt-2">
                  {coincidencias.map(({ insumo, nivel: n, motivos }) => (
                    <li key={insumo.id} className="text-xs">
                      <span className="font-medium">{n === "repetida" ? "Igual a" : "Parecida a"}:</span> {insumo.empresa}
                      {insumo.numeroDocumento ? ` · N° ${insumo.numeroDocumento}` : ""}
                      {insumo.fecha ? ` · ${formatFechaCl(insumo.fecha)}` : ""} · {formatMontoClp(insumo.valorNeto)} neto
                      {insumo.detalle ? ` · ${insumo.detalle}` : ""}
                      <span className="text-muted-foreground"> ({motivos.join(", ")})</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
