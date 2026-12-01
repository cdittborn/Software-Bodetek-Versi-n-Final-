/**
 * Al adjuntar la factura a un gasto ya registrado: compara lo leído del PDF con
 * lo registrado y completa solo lo que falta (fecha y N° de documento).
 * Los montos y la empresa nunca se reemplazan: si no calzan, se muestran para revisar.
 */
import type { GastoContingencia } from "@/lib/contingencias/gastos";
import type { DatosDocumento } from "@/lib/contingencias/leerDocumento";
import { formatFechaCl, formatMontoClp } from "@/lib/trabajos";

export type FilaComparacion = {
  campo: string;
  factura: string;
  registrado: string;
  coincide: boolean;
};

export type ResultadoLectura = {
  /** El gasto con la fecha y el N° completados si estaban vacíos. */
  gasto: GastoContingencia;
  /** Campos que se completaron con lo leído. */
  completados: string[];
  /** Una fila por cada dato que se leyó del PDF. */
  filas: FilaComparacion[];
};

const SIN_DATO = "—";

function simple(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(spa|ltda|limitada|s\.?a|eirl|e\.i\.r\.l)\b\.?/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function mismaEmpresa(a: string, b: string): boolean {
  const x = simple(a);
  const y = simple(b);
  return !!x && !!y && (x.includes(y) || y.includes(x));
}

const mismoNumero = (a: string, b: string) => a.replace(/^0+/, "").trim() === b.replace(/^0+/, "").trim();

export function aplicarLecturaFactura(g: GastoContingencia, d: DatosDocumento): ResultadoLectura {
  const filas: FilaComparacion[] = [];
  const completados: string[] = [];
  const gasto: GastoContingencia = { ...g };

  if (d.empresa) {
    filas.push({ campo: "Empresa", factura: d.empresa, registrado: g.empresa || SIN_DATO, coincide: mismaEmpresa(d.empresa, g.empresa) });
  }
  if (d.fecha) {
    if (!g.fecha) {
      gasto.fecha = d.fecha;
      completados.push("fecha");
    }
    filas.push({
      campo: "Fecha",
      factura: formatFechaCl(d.fecha),
      registrado: g.fecha ? formatFechaCl(g.fecha) : "Sin fecha",
      coincide: !g.fecha || g.fecha === d.fecha,
    });
  }
  if (d.numeroDocumento) {
    const actual = g.numeroDocumento?.trim() ?? "";
    if (!actual) {
      gasto.numeroDocumento = d.numeroDocumento;
      completados.push("N° de documento");
    }
    filas.push({
      campo: "N° de documento",
      factura: d.numeroDocumento,
      registrado: actual || "Sin N°",
      coincide: !actual || mismoNumero(actual, d.numeroDocumento),
    });
  }
  const montos: [string, number | undefined, number][] = [
    ["Neto", d.neto, g.valorNeto],
    ["IVA", d.iva, g.valorIva],
    ["Total", d.total, g.valorTotal],
  ];
  for (const [campo, leido, registrado] of montos) {
    if (leido == null) continue;
    filas.push({ campo, factura: formatMontoClp(leido), registrado: formatMontoClp(registrado), coincide: leido === registrado });
  }
  return { gasto, completados, filas };
}
