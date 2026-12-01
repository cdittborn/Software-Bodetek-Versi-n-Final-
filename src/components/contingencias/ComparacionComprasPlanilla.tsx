import { ChevronDown } from "lucide-react";
import type { ComparacionCompra } from "@/lib/contingencias/compararMateriales";
import { formatFechaCl, formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

/**
 * ¿Alguna compra de "Materiales comprados" también está como insumo en la planilla?
 * Va al final de la página y CERRADO: se abre solo si alguien hace clic. Solo para revisar.
 */
export function ComparacionComprasPlanilla({
  comparacion,
  insumos,
  agregadas = [],
}: {
  comparacion: ComparacionCompra[];
  /** Cantidad de insumos de la planilla con los que se comparó. */
  insumos: number;
  /** Compras que se agregaron a Gastos por corrección (Suminco): no son repetidas. */
  agregadas?: string[];
}) {
  const esAgregada = (id: string) => agregadas.includes(id);
  const repetidas = comparacion.filter(
    (c) => !esAgregada(c.compra.id) && c.coincidencias.some((x) => x.nivel === "repetida"),
  );
  const posibles = comparacion.filter(
    (c) => !esAgregada(c.compra.id) && c.coincidencias.length > 0 && !repetidas.includes(c),
  );
  const nAgregadas = comparacion.filter((c) => esAgregada(c.compra.id)).length;
  const sinCoincidencia = comparacion.length - repetidas.length - posibles.length - nAgregadas;

  const resumen = [
    `${repetidas.length} también en Gastos`,
    posibles.length ? `${posibles.length} para revisar` : null,
    nAgregadas ? `${nAgregadas} agregada${nAgregadas === 1 ? "" : "s"} a Gastos` : null,
    `${sinCoincidencia} solo en Materiales`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <details className="group rounded-xl border border-zinc-200 bg-white">
      <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Comparación con la planilla de gastos</span>
          <span className="block text-xs text-muted-foreground">{resumen}</span>
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>

      <div className="border-t border-zinc-200 px-4 pb-4 pt-3">
        <p className="text-sm text-muted-foreground">
          Comparamos las {comparacion.length} compras con los {insumos} insumos de la planilla (proveedor, N° de factura,
          monto y fecha). En Gastos y en el informe cada compra se cuenta una sola vez. Solo para revisar: no cambia
          nada.
        </p>

        <ul className="mt-3 flex flex-col gap-3">
          {comparacion.map(({ compra, coincidencias }) => {
            const nivel = esAgregada(compra.id)
              ? "agregada"
              : coincidencias.some((x) => x.nivel === "repetida")
                ? "repetida"
                : coincidencias.length
                  ? "posible"
                  : "ninguna";
            return (
              <li key={compra.id} className="rounded-lg border border-zinc-200 p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{compra.material}</p>
                    <p className="text-xs text-muted-foreground">
                      {compra.proveedor} · {formatFechaCl(compra.fechaCompra)} ·{" "}
                      {compra.numeroFactura ? `Factura N° ${compra.numeroFactura}` : "sin N° de factura"} ·{" "}
                      {formatMontoClp(compra.valorNeto)} neto
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                      (nivel === "repetida" || nivel === "agregada") && "bg-sky-100 text-sky-900",
                      nivel === "posible" && "bg-amber-100 text-amber-900",
                      nivel === "ninguna" && "bg-zinc-100 text-zinc-700",
                    )}
                  >
                    {nivel === "repetida"
                      ? "También en Gastos"
                      : nivel === "agregada"
                        ? "Agregada a Gastos"
                        : nivel === "posible"
                          ? "Revisar"
                          : "Solo en Materiales"}
                  </span>
                </div>
                {nivel === "agregada" ? (
                  <p className="mt-2 border-t border-zinc-100 pt-2 text-xs text-muted-foreground">
                    No estaba en la planilla: se agregó a Gastos → Insumos desde esta compra (archivo de correcciones).
                  </p>
                ) : coincidencias.length ? (
                  <ul className="mt-2 flex flex-col gap-1 border-t border-zinc-100 pt-2">
                    {coincidencias.map(({ insumo, nivel: n, motivos }) => (
                      <li key={insumo.id} className="text-xs">
                        <span className="font-medium">{n === "repetida" ? "En la planilla" : "Parecida a"}:</span>{" "}
                        {insumo.empresa}
                        {insumo.numeroDocumento ? ` · N° ${insumo.numeroDocumento}` : ""}
                        {insumo.fecha ? ` · ${formatFechaCl(insumo.fecha)}` : ""} · {formatMontoClp(insumo.valorNeto)}{" "}
                        neto
                        <span className="text-muted-foreground"> ({motivos.join(", ")})</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}
