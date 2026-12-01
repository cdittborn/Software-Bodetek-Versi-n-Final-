/**
 * Compara las compras de "Materiales comprados" con los insumos de la planilla de
 * gastos, para no sumar dos veces la misma compra en el informe.
 *
 * - "repetida": mismo N° de factura y mismo proveedor, o mismo proveedor y mismo monto
 *   (neto o con IVA) con fechas a 7 días o menos.
 * - "posible": mismo monto (neto o con IVA) y fechas cercanas, pero con otro proveedor
 *   o sin N° que confirme; o mismo N° de factura con otro proveedor.
 * - Si no hay ninguna coincidencia, la compra no está en la planilla.
 */
import type { GastoContingencia } from "@/lib/contingencias/gastos";
import { mismaEmpresa } from "@/lib/contingencias/lecturaFactura";
import type { CompraMaterial } from "@/lib/filtracion/materiales";

export type NivelCoincidencia = "repetida" | "posible";

export type Coincidencia = {
  insumo: GastoContingencia;
  nivel: NivelCoincidencia;
  motivos: string[];
};

export type ComparacionCompra = {
  compra: CompraMaterial;
  coincidencias: Coincidencia[];
};

const DIAS = 7;

function soloDigitos(s: string | null | undefined): string {
  return (s ?? "").replace(/\D/g, "").replace(/^0+/, "");
}

function diasEntre(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const d = Math.abs(new Date(`${a}T12:00:00`).getTime() - new Date(`${b}T12:00:00`).getTime());
  return Number.isFinite(d) ? Math.round(d / 86_400_000) : null;
}

const igual = (a: number, b: number) => Math.abs(a - b) <= 1;

export function compararCompraConInsumos(compra: CompraMaterial, insumos: GastoContingencia[]): Coincidencia[] {
  const out: Coincidencia[] = [];
  for (const g of insumos) {
    const motivos: string[] = [];
    const mismoProveedor = mismaEmpresa(compra.proveedor, g.empresa);
    const nFactura = soloDigitos(compra.numeroFactura);
    const mismaFactura = !!nFactura && nFactura === soloDigitos(g.numeroDocumento);
    const mismoNeto = igual(compra.valorNeto, g.valorNeto);
    const mismoBruto = igual(compra.valorBruto, g.valorTotal);
    const dias = diasEntre(compra.fechaCompra, g.fecha);
    const fechaCerca = dias == null || dias <= DIAS;

    if (mismoProveedor) motivos.push("mismo proveedor");
    if (mismaFactura) motivos.push(`misma factura N° ${compra.numeroFactura}`);
    if (mismoNeto) motivos.push("mismo neto");
    else if (mismoBruto) motivos.push("mismo total con IVA");
    if (dias != null && dias <= DIAS) motivos.push(dias === 0 ? "misma fecha" : `fechas a ${dias} día${dias === 1 ? "" : "s"}`);

    let nivel: NivelCoincidencia | null = null;
    if (mismaFactura && mismoProveedor) nivel = "repetida";
    else if (mismoProveedor && (mismoNeto || mismoBruto) && fechaCerca) nivel = "repetida";
    else if (mismaFactura) nivel = "posible";
    else if ((mismoNeto || mismoBruto) && fechaCerca) nivel = "posible";

    if (nivel) out.push({ insumo: g, nivel, motivos });
  }
  return out.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === "repetida" ? -1 : 1));
}

export function compararCompras(compras: CompraMaterial[], gastos: GastoContingencia[]): ComparacionCompra[] {
  const insumos = gastos.filter((g) => g.tipo === "insumo");
  return compras.map((compra) => ({ compra, coincidencias: compararCompraConInsumos(compra, insumos) }));
}
