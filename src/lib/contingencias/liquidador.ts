/**
 * Lo que recibe el liquidador de los gastos de un evento. Se limpia ANTES de mandarlo a la
 * página (todo lo que llega al navegador se puede ver):
 * - el personal va como UN solo gasto "Personal Bodetek" (sin nombres ni sueldos), con su
 *   reparto por bodega sumado;
 * - sin descripción interna ni aprendizajes, sin historial, sin "¿Quién paga?", sin notas
 *   de corrección y sin enlaces a los PDF.
 */
import type { Contingencia, GastoContingencia, RepartoGasto } from "@/lib/contingencias/gastos";

export const PERSONAL_LIQUIDADOR = "Personal Bodetek";

function limpio(g: GastoContingencia): GastoContingencia {
  return {
    id: g.id,
    tipo: g.tipo,
    empresa: g.empresa,
    fecha: g.fecha,
    detalle: g.detalle,
    tipoDocumento: g.tipoDocumento,
    numeroDocumento: g.numeroDocumento,
    numeroCotizacion: g.numeroCotizacion,
    montoCotizacion: g.montoCotizacion,
    cotizacionId: g.cotizacionId ?? null,
    valorNeto: g.valorNeto,
    valorIva: g.valorIva,
    valorTotal: g.valorTotal,
    tieneDocumentoAdjunto: g.tieneDocumentoAdjunto,
    tieneCotizacionAdjunta: g.tieneCotizacionAdjunta,
    cuota: g.cuota ?? null,
    repartos: g.repartos.map((r) => ({ ...r })),
  };
}

function personalAgrupado(personal: GastoContingencia[]): GastoContingencia | null {
  if (personal.length === 0) return null;
  const porDestino = new Map<string, RepartoGasto>();
  for (const g of personal) {
    for (const r of g.repartos) {
      const clave = r.recintoId ?? `texto:${r.destino}`;
      const actual = porDestino.get(clave);
      porDestino.set(clave, actual ? { ...actual, montoNeto: actual.montoNeto + r.montoNeto } : { ...r });
    }
  }
  const fechas = personal.map((g) => g.fecha).filter((f): f is string => !!f).sort();
  const suma = (k: "valorNeto" | "valorIva" | "valorTotal") => personal.reduce((s, g) => s + g[k], 0);
  return {
    id: "personal",
    tipo: "personal",
    empresa: PERSONAL_LIQUIDADOR,
    fecha: fechas[fechas.length - 1] ?? null,
    detalle: "",
    tipoDocumento: "otro",
    numeroDocumento: null,
    numeroCotizacion: null,
    montoCotizacion: null,
    cotizacionId: null,
    valorNeto: suma("valorNeto"),
    valorIva: suma("valorIva"),
    valorTotal: suma("valorTotal"),
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: false,
    cuota: null,
    repartos: [...porDestino.values()],
  };
}

export function gastosParaLiquidador(c: Contingencia): Contingencia {
  const personal = personalAgrupado(c.gastos.filter((g) => g.tipo === "personal"));
  return {
    id: c.id,
    nombre: c.nombre,
    subtipoId: c.subtipoId,
    subcategoria: c.subcategoria,
    evento: null,
    fechaInicio: c.fechaInicio,
    fechaFin: c.fechaFin,
    descripcion: "",
    aprendizajes: "",
    gastos: [...c.gastos.filter((g) => g.tipo !== "personal").map(limpio), ...(personal ? [personal] : [])],
  };
}
