/**
 * Excel de "Costos de Fachadas" (ExcelJS, MIT). Mismo contenido que la página, para el período elegido:
 *   Resumen · Servicio (Proveedores - Mano de obra) · Suministro (Materiales) · Hojalatería · Fachadas (las 69) · Indicadores.
 * Montos como números, fechas como fechas, encabezados en negrita, filtros y anchos cómodos.
 * Se genera en el navegador: no guarda nada.
 */
import ExcelJS from "exceljs";
import { estiloEstado } from "@/lib/fachadas/plano";
import {
  estadoFachadaDemo,
  indicadoresDemo,
  m2EsEstimado,
  m2Fachada,
  nombreFachada,
  proximaMasCercana,
  proximasFachada,
  textoEmpresas,
  textoOrientacion,
  TIPO_DEMO_LABEL,
  type EvaluacionDemo,
  type EstadoProxima,
} from "@/lib/fachadas/vista/logica";
import {
  indicadoresCostos,
  listadosCostos,
  totalesResumen,
  ORIGEN_M2_LABEL,
  GRUPO_COSTO_LABEL,
  REMUNERACION_LABEL,
  type BaseFila,
  type DatosCostos,
  type TotalesResumen,
} from "@/lib/fachadas/vista/planillaCostos";
import { fachadasTrabajadasEnPeriodo, rangoPeriodo, textoPeriodo, type PeriodoReporte } from "@/lib/fachadas/vista/reportes";

export const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const PESOS = '"$" #,##0;-"$" #,##0';
const FECHA = "dd-mm-yyyy";
const PORCENTAJE = "0.0%";
const M2 = "#,##0.##";
const ENTERO = "#,##0";
const GRIS = "FFF4F4F5";
const NEGRO = "FF18181B";

export type EntradaExcelCostos = {
  datos: DatosCostos;
  evaluaciones: Record<string, EvaluacionDemo>;
  periodo: PeriodoReporte;
  hoy: string;
  verRemuneracion: boolean;
  nombreProveedor: (id: string | null) => string | null;
};

/** "Costos Fachadas Bodetek 2026-12-11.xlsx" */
export function nombreArchivoExcelCostos(hoy: string): string {
  return `Costos Fachadas Bodetek ${hoy}.xlsx`;
}

/** "2026-12-11" → fecha de Excel (sin hora ni zona horaria). */
function fecha(iso: string | null | undefined): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

type Columna = { titulo: string; ancho: number; formato?: string };
type Celda = string | number | Date | null;

/** Hoja con encabezado en negrita, fijo al bajar, filtros y anchos. Devuelve la última fila de datos. */
function hojaTabla(libro: ExcelJS.Workbook, nombre: string, columnas: Columna[], filas: Celda[][]): ExcelJS.Worksheet {
  const hoja = libro.addWorksheet(nombre, { views: [{ state: "frozen", ySplit: 1 }] });
  hoja.columns = columnas.map((c) => ({ header: c.titulo, width: c.ancho, style: c.formato ? { numFmt: c.formato } : {} }));
  const cab = hoja.getRow(1);
  cab.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cab.alignment = { vertical: "middle", wrapText: true };
  cab.height = 30;
  cab.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NEGRO } };
  });
  for (const f of filas) hoja.addRow(f.map((v) => (v === null ? null : v)));
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, filas.length + 1), column: columnas.length } };
  return hoja;
}

function filaTotal(hoja: ExcelJS.Worksheet, valores: Celda[], destacada: boolean) {
  const r = hoja.addRow(valores);
  r.font = { bold: true, color: destacada ? undefined : { argb: "FF52525B" } };
  r.eachCell({ includeEmpty: true }, (c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: destacada ? "FFE4E4E7" : GRIS } };
  });
}

/** Columnas comunes (como las hojas de Pablo). */
const COLS_BASE: Columna[] = [
  { titulo: "Ítem", ancho: 7, formato: ENTERO },
  { titulo: "Fachada", ancho: 10 },
  { titulo: "Nombre", ancho: 30 },
  { titulo: "Empresa", ancho: 26 },
  { titulo: "Orientación", ancho: 16 },
];
const base = (f: BaseFila): Celda[] => [f.item, f.codigo, f.fachada, f.empresa, f.orientacion];
const termino = (f: BaseFila): Celda => fecha(f.fechaTermino) ?? f.terminoTexto;

const TEXTO_PROXIMA: Record<EstadoProxima, string> = {
  vencido: "Vencida",
  vence_pronto: "Vence pronto",
  al_dia: "Al día",
  sin_dato: "Sin dato",
};

export async function crearExcelCostos(e: EntradaExcelCostos): Promise<ArrayBuffer> {
  const { datos, hoy, verRemuneracion, nombreProveedor } = e;
  const { desde, hasta } = rangoPeriodo(e.periodo);
  const op = { desde, hasta, hoy, verRemuneracion, nombreProveedor };
  const listados = listadosCostos(datos, op);
  const ind = indicadoresCostos(datos, op);

  const libro = new ExcelJS.Workbook();
  libro.creator = "Bodetek";
  libro.created = new Date();

  // ---------- 1. Resumen ----------
  const colsResumen: Columna[] = [
    ...COLS_BASE,
    { titulo: "Inicio", ancho: 12, formato: FECHA },
    { titulo: "Término", ancho: 13, formato: FECHA },
    { titulo: "Estado", ancho: 22 },
    { titulo: GRUPO_COSTO_LABEL.mano_obra, ancho: 17, formato: PESOS },
    { titulo: GRUPO_COSTO_LABEL.materiales, ancho: 15, formato: PESOS },
    { titulo: GRUPO_COSTO_LABEL.hojalateria, ancho: 15, formato: PESOS },
    ...(verRemuneracion
      ? [
          { titulo: REMUNERACION_LABEL, ancho: 17, formato: PESOS },
          { titulo: "Remuneración real o estimada", ancho: 16 },
        ]
      : []),
    { titulo: "Total", ancho: 16, formato: PESOS },
  ];
  const resumen = hojaTabla(
    libro,
    "Resumen",
    colsResumen,
    listados.resumen.map((f) => [
      ...base(f),
      fecha(f.fechaInicio),
      termino(f),
      f.terminada ? "Terminada en el período" : "En proceso / programada",
      f.manoObra,
      f.materiales,
      f.hojalateria,
      ...(verRemuneracion ? [f.remuneracion ?? 0, textoOrigenRemuneracion(f.remuneracionOrigen, f.remuneracionAviso)] : []),
      f.total,
    ]),
  );
  const { terminados, enProceso } = totalesResumen(listados.resumen);
  const total = (titulo: string, t: TotalesResumen): Celda[] => [
    null,
    titulo,
    null,
    null,
    null,
    null,
    null,
    `${t.filas} intervenciones`,
    t.manoObra,
    t.materiales,
    t.hojalateria,
    ...(verRemuneracion ? [t.remuneracion, null] : []),
    t.total,
  ];
  resumen.addRow([]);
  filaTotal(resumen, total("Terminados (lo que suman los indicadores)", terminados), true);
  filaTotal(resumen, total("En proceso / programados (no suman en los indicadores)", enProceso), false);

  // ---------- 2. Servicio ----------
  hojaTabla(
    libro,
    "Servicio",
    [
      ...COLS_BASE,
      { titulo: "m²", ancho: 10, formato: M2 },
      { titulo: "Origen m²", ancho: 14 },
      { titulo: "Inicio", ancho: 12, formato: FECHA },
      { titulo: "Término", ancho: 13, formato: FECHA },
      { titulo: "Proveedor", ancho: 24 },
      { titulo: "Cotización N°", ancho: 14 },
      { titulo: "Cotización neto", ancho: 15, formato: PESOS },
      { titulo: "Valor m²", ancho: 12, formato: PESOS },
      { titulo: "Factura N°", ancho: 13 },
      { titulo: "Factura neto", ancho: 15, formato: PESOS },
      { titulo: "Observaciones", ancho: 44 },
    ],
    listados.servicio.map((f) => [
      ...base(f),
      f.m2,
      f.m2Origen ? ORIGEN_M2_LABEL[f.m2Origen] : null,
      fecha(f.fechaInicio),
      termino(f),
      f.proveedor || null,
      f.cotizacionNumero ?? "PENDIENTE",
      f.cotizacionNeto,
      f.valorM2,
      f.facturaNumero ?? "PENDIENTE",
      f.facturaNeto,
      [f.parte, f.observaciones].filter(Boolean).join(" · ") || null,
    ]),
  );

  // ---------- 3. Suministro ----------
  hojaTabla(
    libro,
    "Suministro",
    [
      ...COLS_BASE,
      { titulo: "Inicio", ancho: 12, formato: FECHA },
      { titulo: "Término", ancho: 13, formato: FECHA },
      { titulo: "Total suministros", ancho: 16, formato: PESOS },
      { titulo: "Proveedor", ancho: 24 },
      { titulo: "Detalle / nota", ancho: 44 },
      { titulo: "Factura N°", ancho: 13 },
      { titulo: "Neto", ancho: 15, formato: PESOS },
    ],
    listados.suministro.map((f) => [
      ...base(f),
      fecha(f.fechaInicio),
      termino(f),
      f.totalSuministros,
      f.proveedor || null,
      [f.detalle, f.parte].filter(Boolean).join(" · ") || null,
      f.facturaNumero,
      f.valorNeto,
    ]),
  );

  // ---------- 4. Hojalatería (servicio y materiales) ----------
  const hojaHojalateria = hojaTabla(
    libro,
    "Hojalatería",
    [
      ...COLS_BASE,
      { titulo: "Inicio", ancho: 12, formato: FECHA },
      { titulo: "Término", ancho: 13, formato: FECHA },
      { titulo: "Total hojalatería", ancho: 16, formato: PESOS },
      { titulo: "Proveedor", ancho: 24 },
      { titulo: "Detalle / nota", ancho: 44 },
      { titulo: "Documento", ancho: 11 },
      { titulo: "Factura N°", ancho: 13 },
      { titulo: "Neto", ancho: 15, formato: PESOS },
      { titulo: "Servicio o materiales", ancho: 14 },
    ],
    listados.hojalateria.map((f) => [
      ...base(f),
      fecha(f.fechaInicio),
      termino(f),
      f.primera ? f.totalHojalateria : null,
      f.proveedor || null,
      [f.detalle, f.parte].filter(Boolean).join(" · ") || null,
      f.documento,
      f.facturaNumero,
      f.valorNeto,
      f.tipo,
    ]),
  );
  if (listados.hojalateria.length) {
    hojaHojalateria.addRow([]);
    const sumaHoja = listados.hojalateria.reduce((s, f) => s + f.valorNeto, 0);
    filaTotal(hojaHojalateria, [null, "Total hojalatería", null, null, null, null, null, null, null, null, null, null, sumaHoja, null], true);
  }

  // ---------- 5. Fachadas ----------
  const fachadas = [...datos.fachadas].sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true }));
  hojaTabla(
    libro,
    "Fachadas",
    [
      { titulo: "Código", ancho: 10 },
      { titulo: "Nombre", ancho: 30 },
      { titulo: "Empresa usuaria", ancho: 34 },
      { titulo: "Orientación", ancho: 18 },
      { titulo: "m²", ancho: 10, formato: M2 },
      { titulo: "m² medido o estimado", ancho: 14 },
      { titulo: "Estado", ancho: 18 },
      { titulo: "Última intervención", ancho: 16 },
      { titulo: "Fecha última", ancho: 13, formato: FECHA },
      { titulo: "Próxima intervención", ancho: 16 },
      { titulo: "Fecha próxima", ancho: 13, formato: FECHA },
      { titulo: "Situación próxima", ancho: 14 },
    ],
    fachadas.map((f) => {
      const propias = datos.intervenciones.filter((i) => i.codigo === f.codigo);
      const evaluacion = e.evaluaciones[f.codigo] ?? null;
      const proximas = proximasFachada(f, propias, evaluacion, hoy);
      const ultima = proximas
        .filter((p) => p.ultimaFecha)
        .sort((a, b) => (b.ultimaFecha ?? "").localeCompare(a.ultimaFecha ?? ""))[0];
      const proxima = proximaMasCercana(proximas);
      return [
        f.codigo,
        nombreFachada(f),
        textoEmpresas(f) || null,
        textoOrientacion(f) || null,
        m2Fachada(f),
        m2EsEstimado(f) ? "Estimado" : "Medido",
        estiloEstado(estadoFachadaDemo(f, propias, evaluacion, hoy)).etiqueta,
        ultima ? TIPO_DEMO_LABEL[ultima.tipo] : null,
        fecha(ultima?.ultimaFecha),
        proxima ? TIPO_DEMO_LABEL[proxima.tipo] : null,
        fecha(proxima?.proximaFecha),
        proxima ? TEXTO_PROXIMA[proxima.estado] : null,
      ];
    }),
  );

  // ---------- 6. Indicadores ----------
  const generales = indicadoresDemo(datos.fachadas, datos.intervenciones, e.evaluaciones, hoy);
  const trabajadas = fachadasTrabajadasEnPeriodo(datos.fachadas, datos.intervenciones, desde, hasta, hoy);
  const hoja = libro.addWorksheet("Indicadores", { views: [{ state: "frozen", ySplit: 4 }] });
  hoja.columns = [{ width: 34 }, { width: 18 }, { width: 16 }, { width: 11 }, { width: 70 }];
  hoja.getCell("A1").value = "Costos de Fachadas · Bodetek";
  hoja.getCell("A1").font = { bold: true, size: 14 };
  hoja.getRow(2).values = ["Período", textoPeriodo(e.periodo)];
  hoja.getRow(3).values = ["Generado el", fecha(hoy)];
  hoja.getCell("B3").numFmt = FECHA;
  hoja.getCell("B3").alignment = { horizontal: "left" };
  hoja.getCell("A2").font = { bold: true };
  hoja.getCell("A3").font = { bold: true };
  hoja.getRow(4).values = ["Indicador", "Valor", "De un total de", "%", "Qué mide"];
  const cab = hoja.getRow(4);
  cab.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cab.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NEGRO } };
  });
  const enPeriodo = "Intervenciones terminadas en el período.";
  const filas: { indicador: string; valor: number | null; formato: string; total?: number; nota: string }[] = [
    {
      indicador: "Costo total (neto)",
      valor: ind.costoTotal,
      formato: PESOS,
      nota: `${enPeriodo} Mano de obra + materiales + hojalatería${verRemuneracion ? " + remuneración Bodetek" : ""}.`,
    },
    { indicador: GRUPO_COSTO_LABEL.mano_obra, valor: ind.manoObra, formato: PESOS, nota: `${enPeriodo} Mano de obra de contratistas, sin hojalatería.` },
    { indicador: GRUPO_COSTO_LABEL.materiales, valor: ind.materiales, formato: PESOS, nota: `${enPeriodo} Facturas de materiales, sin hojalatería.` },
    { indicador: GRUPO_COSTO_LABEL.hojalateria, valor: ind.hojalateria, formato: PESOS, nota: `${enPeriodo} Todos los documentos de hojalatería (servicio y materiales).` },
    ...(verRemuneracion && ind.remuneracion != null
      ? [{ indicador: REMUNERACION_LABEL, valor: ind.remuneracion, formato: PESOS, nota: `${enPeriodo} Liquidación ÷ horas del mes × horas en cada intervención; sin horas, la mano de obra escrita a mano de Maestros Bodetek (estimado).` }]
      : []),
    { indicador: "Costo por m²", valor: ind.costoPorM2, formato: PESOS, nota: "Costo total ÷ m² de las fachadas con intervenciones terminadas en el período." },
    { indicador: "Intervenciones terminadas", valor: ind.intervenciones, formato: ENTERO, nota: "Terminadas en el período." },
    {
      indicador: "Fachadas trabajadas en el período",
      valor: trabajadas.fachadas,
      formato: ENTERO,
      total: datos.fachadas.length,
      nota: "Fachadas distintas con al menos un trabajo terminado en el período (una fachada con dos trabajos cuenta una vez).",
    },
    {
      indicador: "m² trabajados en el período",
      valor: trabajadas.m2,
      formato: M2,
      total: trabajadas.m2Total,
      nota: "m² de las fachadas trabajadas en el período.",
    },
    {
      indicador: "Fachadas al día hoy",
      valor: generales.intervenidas,
      formato: ENTERO,
      total: generales.totalFachadas,
      nota: "Fachadas «al día» o «en ejecución», a la fecha de hoy; no depende del período.",
    },
    {
      indicador: "m² al día hoy",
      valor: generales.m2Intervenidos,
      formato: M2,
      total: generales.m2Total,
      nota: "m² de las fachadas «al día» o «en ejecución», a la fecha de hoy; no depende del período.",
    },
  ];
  for (const f of filas) {
    const r = hoja.addRow([
      f.indicador,
      f.valor,
      f.total ?? null,
      f.total ? (f.valor ?? 0) / f.total : null,
      f.nota,
    ]);
    r.getCell(1).font = { bold: true };
    r.getCell(2).numFmt = f.formato;
    r.getCell(3).numFmt = f.formato;
    r.getCell(4).numFmt = PORCENTAJE;
    r.getCell(5).alignment = { wrapText: true, vertical: "top" };
  }
  if (ind.estimado) {
    const r = hoja.addRow([null, null, null, null, `Incluye ${ind.estimado.toLocaleString("es-CL")} pesos estimados (intervenciones sin facturas, o mano de obra de Maestros Bodetek sin horas: se usa lo escrito a mano).`]);
    r.getCell(5).font = { italic: true, color: { argb: "FF71717A" } };
  }

  // Al abrir, la primera hoja (Resumen).
  libro.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: 0, visibility: "visible" }];
  return (await libro.xlsx.writeBuffer()) as ArrayBuffer;
}

/** "Real (liquidaciones)", "Estimado (escrito a mano)" o vacío; con el aviso "revisar si faltan horas". */
export function textoOrigenRemuneracion(origen: "real" | "estimado" | null, aviso?: string | null): string | null {
  if (origen === "real") return aviso ? `Real (liquidaciones) · ${aviso}` : "Real (liquidaciones)";
  if (origen === "estimado") return "Estimado (escrito a mano)";
  return null;
}
