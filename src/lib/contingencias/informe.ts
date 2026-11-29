/**
 * Datos del "Informe para el liquidador" de una contingencia. Lo comparten el
 * PDF y el Excel, para que ambos muestren exactamente lo mismo.
 */
import { textoCuota } from "@/lib/contingencias/alertas";
import {
  TIPO_CONTINGENCIA_LABEL,
  TIPO_DOCUMENTO_LABEL,
  TIPO_GASTO_LABEL,
  TIPOS_GASTO,
  normalizarDestino,
  resumenContingencia,
  totalPorBodega,
  type Contingencia,
  type GastoContingencia,
  type TipoGasto,
} from "@/lib/contingencias/gastos";
import { fechaHoraChile } from "@/lib/contingencias/historial";

export type FilaGastoInforme = {
  fecha: string;
  empresa: string;
  detalle: string;
  documento: string;
  cotizacion: string;
  cuota: string;
  neto: number;
  iva: number;
  total: number;
  reparto: string;
  factura: "Adjunta" | "Pendiente" | "No aplica";
  facturaUrl: string | null;
};

export type FilaRepartoInforme = {
  tipo: string;
  empresa: string;
  documento: string;
  destino: string;
  sinRecinto: boolean;
  montoNeto: number;
};

export type FilaFacturaInforme = {
  empresa: string;
  tipo: string;
  documento: string;
  fecha: string;
  total: number;
  url: string | null;
};

export type OpcionesInforme = {
  /** false (por defecto): Personal en una sola fila con el costo total, sin nombres ni sueldos. */
  detallePersonal?: boolean;
  emitido?: Date;
};

export type DatosInforme = {
  titulo: string;
  /** true si el informe incluye nombres y sueldos del personal. */
  detallePersonal: boolean;
  contingencia: { nombre: string; tipo: string; periodo: string; descripcion: string };
  emitido: string;
  totales: { neto: number; iva: number; total: number; n: number };
  resumen: { tipo: string; n: number; neto: number; iva: number; total: number }[];
  bodegas: {
    filas: { destino: string; sinRecinto: boolean; contratista: number; insumo: number; servicio: number; total: number }[];
    sinRepartir: number;
    totalGeneral: number;
  };
  gastos: { tipo: TipoGasto; titulo: string; filas: FilaGastoInforme[]; neto: number; iva: number; total: number }[];
  reparto: FilaRepartoInforme[];
  facturas: { adjuntas: FilaFacturaInforme[]; pendientes: FilaFacturaInforme[] };
};

function fechaCorta(iso: string | null): string {
  if (!iso) return "Sin fecha";
  const [a, m, d] = iso.split("-");
  return a && m && d ? `${d}-${m}-${a}` : iso;
}

function documentoDe(g: GastoContingencia): string {
  if (g.tipo === "personal") return "No aplica";
  const tipo = TIPO_DOCUMENTO_LABEL[g.tipoDocumento];
  return g.numeroDocumento?.trim() ? `${tipo} N° ${g.numeroDocumento.trim()}` : `${tipo} (sin N°)`;
}

function cotizacionDe(g: GastoContingencia): string {
  if (g.tipo !== "contratista") return "";
  const n = g.numeroCotizacion?.trim() ? `N° ${g.numeroCotizacion.trim()}` : "Sin N°";
  return g.montoCotizacion != null ? `${n} · ${pesos(g.montoCotizacion)}` : n;
}

/** "$1.234.567" (sin depender del separador del sistema). */
export function pesos(n: number): string {
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-" : ""}$${s}`;
}

/** Nombre de archivo sin tildes ni espacios: "informe-liquidador-temporal-16-ago-2026". */
export function nombreArchivoInforme(nombre: string, detallePersonal = false): string {
  const slug = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `informe-liquidador-${slug || "contingencia"}${detallePersonal ? "-con-detalle-personal" : ""}`;
}

/** Personal sin nombres ni sueldos individuales: una sola fila con el costo total. */
function personalAgrupado(filas: FilaGastoInforme[]): FilaGastoInforme[] {
  if (filas.length === 0) return filas;
  const suma = (k: "neto" | "iva" | "total") => filas.reduce((s, f) => s + f[k], 0);
  return [
    {
      fecha: "",
      empresa: "Personal Bodetek",
      detalle: `Costo total de ${filas.length} persona${filas.length === 1 ? "" : "s"} (detalle por persona omitido)`,
      documento: "No aplica",
      cotizacion: "",
      cuota: "",
      neto: suma("neto"),
      iva: suma("iva"),
      total: suma("total"),
      reparto: "Sin repartir",
      factura: "No aplica",
      facturaUrl: null,
    },
  ];
}

export function datosInforme(c: Contingencia, opciones: OpcionesInforme | Date = {}): DatosInforme {
  const { detallePersonal = false, emitido = new Date() } =
    opciones instanceof Date ? { emitido: opciones } : opciones;
  const r = resumenContingencia(c.gastos);
  const b = totalPorBodega(c.gastos);

  const gastos = TIPOS_GASTO.map((tipo) => {
    const del = c.gastos.filter((g) => g.tipo === tipo);
    const filas: FilaGastoInforme[] = [...del]
      .sort((x, y) => (x.fecha ?? "9999").localeCompare(y.fecha ?? "9999"))
      .map((g) => ({
        fecha: fechaCorta(g.fecha),
        empresa: normalizarDestino(g.empresa),
        detalle: g.detalle.trim(),
        documento: documentoDe(g),
        cotizacion: cotizacionDe(g),
        cuota: g.cuota ? textoCuota(g.cuota) : "",
        neto: g.valorNeto,
        iva: g.valorIva,
        total: g.valorTotal,
        reparto: g.repartos.length
          ? g.repartos.map((x) => `${normalizarDestino(x.destino)} ${pesos(x.montoNeto)}`).join("; ")
          : "Sin repartir",
        factura: g.tipo === "personal" ? "No aplica" : g.tieneDocumentoAdjunto ? "Adjunta" : "Pendiente",
        facturaUrl: g.documentoUrl ?? null,
      }));
    return {
      tipo,
      titulo: TIPO_GASTO_LABEL[tipo],
      filas,
      neto: del.reduce((s, g) => s + g.valorNeto, 0),
      iva: del.reduce((s, g) => s + g.valorIva, 0),
      total: del.reduce((s, g) => s + g.valorTotal, 0),
    };
  })
    .map((grupo) =>
      grupo.tipo === "personal" && !detallePersonal ? { ...grupo, filas: personalAgrupado(grupo.filas) } : grupo,
    )
    .filter((grupo) => grupo.filas.length > 0);

  const reparto: FilaRepartoInforme[] = c.gastos.flatMap((g) =>
    g.repartos.map((x) => ({
      tipo: TIPO_GASTO_LABEL[g.tipo],
      empresa: normalizarDestino(g.empresa),
      documento: documentoDe(g),
      destino: normalizarDestino(x.destino),
      sinRecinto: x.recintoId == null,
      montoNeto: x.montoNeto,
    })),
  );

  const conFactura = c.gastos.filter((g) => g.tipo !== "personal");
  const fila = (g: GastoContingencia): FilaFacturaInforme => ({
    empresa: normalizarDestino(g.empresa),
    tipo: TIPO_GASTO_LABEL[g.tipo],
    documento: documentoDe(g),
    fecha: fechaCorta(g.fecha),
    total: g.valorTotal,
    url: g.documentoUrl ?? null,
  });

  const periodo =
    c.fechaFin && c.fechaFin !== c.fechaInicio
      ? `${fechaCorta(c.fechaInicio)} al ${fechaCorta(c.fechaFin)}`
      : fechaCorta(c.fechaInicio);

  return {
    titulo: "Informe de gastos para el liquidador",
    detallePersonal,
    contingencia: {
      nombre: c.nombre,
      tipo: TIPO_CONTINGENCIA_LABEL[c.tipo],
      periodo,
      descripcion: c.descripcion.trim(),
    },
    emitido: fechaHoraChile(emitido.toISOString()),
    totales: { neto: r.neto, iva: r.iva, total: r.total, n: r.n },
    resumen: r.porTipo.map((t) => ({ tipo: t.label, n: t.n, neto: t.neto, iva: t.iva, total: t.total })),
    bodegas: {
      filas: b.filas.map((f) => ({
        destino: f.destino,
        sinRecinto: !f.esRecinto,
        contratista: f.porTipo.contratista,
        insumo: f.porTipo.insumo,
        servicio: f.porTipo.servicio,
        total: f.total,
      })),
      sinRepartir: b.sinRepartir.total,
      totalGeneral: b.totalGeneral,
    },
    gastos,
    reparto,
    facturas: {
      adjuntas: conFactura.filter((g) => g.tieneDocumentoAdjunto).map(fila),
      pendientes: conFactura.filter((g) => !g.tieneDocumentoAdjunto).map(fila),
    },
  };
}
