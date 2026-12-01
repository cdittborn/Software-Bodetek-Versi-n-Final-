/**
 * Relación entre "Materiales comprados" (compras_materiales) y los gastos de la
 * contingencia (la planilla):
 *
 * - Una compra que también está como gasto en la planilla lleva en Materiales la
 *   etiqueta "También en Gastos". Materiales se ve y suma igual que siempre; en
 *   Gastos y en el informe solo entran los gastos, así que se cuenta una sola vez.
 * - Un gasto agregado desde una compra (corrección "agregar_gasto" con
 *   `origenCompra`) toma de la compra la fecha, el N° de factura, el IVA, el PDF
 *   y los recintos (repartido en partes iguales).
 */
import { compararCompras } from "@/lib/contingencias/compararMateriales";
import type { GastoContingencia, OpcionDestino, RepartoGasto } from "@/lib/contingencias/gastos";
import { mismaEmpresa } from "@/lib/contingencias/lecturaFactura";
import { repartirEntero, type CompraMaterial } from "@/lib/filtracion/materiales";

/**
 * Ids de las compras que también están en la planilla (misma factura y proveedor, o
 * mismo proveedor y monto). No cuenta los gastos agregados desde una compra (Suminco):
 * esos se crearon a partir de Materiales, no son una repetición.
 */
export function comprasTambienEnGastos(compras: CompraMaterial[], gastos: GastoContingencia[]): string[] {
  return compararCompras(
    compras,
    gastos.filter((g) => !g.origenCompra),
  )
    .filter((c) => c.coincidencias.some((x) => x.nivel === "repetida"))
    .map((c) => c.compra.id);
}

/** Ids de las compras desde las que se agregó un gasto a la planilla (por corrección). */
export function comprasAgregadasAGastos(compras: CompraMaterial[], gastos: GastoContingencia[]): string[] {
  return gastos
    .filter((g) => g.origenCompra)
    .map((g) => compraDe(g, compras)?.id)
    .filter((id): id is string => !!id);
}

/** Recinto de cada filtración (para repartir la compra). */
export type RecintoDeTrabajo = {
  trabajoId: string;
  recintoId: string | null;
  codigo: string | null;
  arrendatario: string | null;
};

const simple = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

function compraDe(g: GastoContingencia, compras: CompraMaterial[]): CompraMaterial | null {
  const o = g.origenCompra;
  if (!o) return null;
  const candidatas = compras.filter((c) => mismaEmpresa(c.proveedor, o.proveedor));
  return (
    candidatas.find((c) => simple(c.material).includes(simple(o.material)) || simple(o.material).includes(simple(c.material))) ??
    candidatas.find((c) => c.valorNeto === g.valorNeto) ??
    null
  );
}

/** Reparto en partes iguales entre los recintos de la compra (sin repetir recintos). */
function repartosDeCompra(
  compra: CompraMaterial,
  neto: number,
  recintos: RecintoDeTrabajo[],
  destinos: OpcionDestino[],
): RepartoGasto[] {
  const vistos = new Map<string, OpcionDestino>();
  for (const id of compra.trabajoIds) {
    const r = recintos.find((x) => x.trabajoId === id);
    if (!r) continue;
    const nombre = r.arrendatario?.trim() || r.codigo?.trim() || "Recinto";
    // Si la planilla ya tiene esa bodega, se usa el mismo nombre (así suma en la misma fila de "Total por bodega").
    const existente = destinos.find((d) => mismaEmpresa(d.destino, nombre));
    const destino: OpcionDestino = existente ?? { recintoId: r.recintoId, destino: nombre.toUpperCase() };
    const clave = destino.recintoId ?? destino.destino;
    if (!vistos.has(clave)) vistos.set(clave, destino);
  }
  const lista = [...vistos.values()];
  const montos = repartirEntero(neto, lista.length);
  return lista.map((d, i) => ({ recintoId: d.recintoId, destino: d.destino, montoNeto: montos[i] ?? 0 }));
}

/** Completa con los datos de su compra los gastos agregados desde Materiales comprados. */
export function completarGastosDesdeCompras(
  gastos: GastoContingencia[],
  compras: CompraMaterial[],
  recintos: RecintoDeTrabajo[],
  destinos: OpcionDestino[],
): GastoContingencia[] {
  return gastos.map((g) => {
    const compra = compraDe(g, compras);
    if (!compra) return g;
    const valorIva = compra.valorNeto === g.valorNeto ? compra.valorIva : g.valorIva;
    const repartos = g.repartos.length ? g.repartos : repartosDeCompra(compra, g.valorNeto, recintos, destinos);
    return {
      ...g,
      fecha: g.fecha ?? compra.fechaCompra ?? null,
      numeroDocumento: g.numeroDocumento ?? (compra.numeroFactura.trim() || null),
      valorIva,
      valorTotal: g.valorNeto + valorIva,
      tieneDocumentoAdjunto: g.tieneDocumentoAdjunto || !!compra.facturaKey,
      documentoUrl: g.documentoUrl ?? compra.facturaUrl,
      repartos,
      notasCorreccion: [
        ...(g.notasCorreccion ?? []),
        `Fecha, N° de factura, IVA y recintos tomados de la compra en Materiales comprados${repartos.length > 1 ? " (repartido en partes iguales)" : ""}.`,
      ],
    };
  });
}
