import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { datosDemoCostos, HOY_DEMO, PROVEEDORES_DEMO } from "@/app/dev/fachadas-costos/datos";
import { crearExcelCostos, nombreArchivoExcelCostos } from "@/lib/fachadas/vista/excelCostos";
import { indicadoresCostos, listadosCostos } from "@/lib/fachadas/vista/planillaCostos";

const datos = datosDemoCostos();
const nombreProveedor = (id: string | null) => PROVEEDORES_DEMO.find((p) => p.id === id)?.nombre ?? null;
const ANIO = { tipo: "anio" as const, anio: 2026 };

async function abrir(verRemuneracion: boolean, periodo = ANIO as Parameters<typeof crearExcelCostos>[0]["periodo"]) {
  const buf = await crearExcelCostos({ datos, evaluaciones: {}, periodo, hoy: HOY_DEMO, verRemuneracion, nombreProveedor });
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(buf);
  return libro;
}
const encabezados = (h: ExcelJS.Worksheet) => (h.getRow(1).values as unknown[]).slice(1);
const buscarFila = (h: ExcelJS.Worksheet, texto: string) => {
  let fila: ExcelJS.Row | null = null;
  h.eachRow((r) => {
    if ((r.values as unknown[]).some((v) => typeof v === "string" && v.startsWith(texto))) fila = r;
  });
  return fila as ExcelJS.Row | null;
};

test("Excel de costos: nombre del archivo", () => {
  assert.equal(nombreArchivoExcelCostos("2026-12-11"), "Costos Fachadas Bodetek 2026-12-11.xlsx");
});

test("Excel de costos: 6 hojas (con Hojalatería), encabezados en negrita, filtros y montos/fechas como números y fechas", async () => {
  const libro = await abrir(true);
  assert.deepEqual(libro.worksheets.map((h) => h.name), ["Resumen", "Servicio", "Suministro", "Hojalatería", "Fachadas", "Indicadores"]);
  for (const nombre of ["Resumen", "Servicio", "Suministro", "Hojalatería", "Fachadas"]) {
    const h = libro.getWorksheet(nombre)!;
    assert.equal(h.getRow(1).font?.bold, true, nombre);
    assert.ok(h.autoFilter, `${nombre} sin filtros`);
    assert.ok(h.columns.every((c) => (c.width ?? 0) >= 7), `${nombre}: anchos`);
  }
  const res = libro.getWorksheet("Resumen")!;
  assert.ok(encabezados(res).includes("Remuneración Bodetek"));
  const fila2 = res.getRow(2);
  assert.ok(fila2.getCell(6).value instanceof Date, "Inicio es fecha");
  assert.equal(typeof fila2.getCell(res.columnCount).value, "number", "Total es número");
  assert.match(String(res.getColumn(res.columnCount).numFmt), /\$/);

  const serv = libro.getWorksheet("Servicio")!;
  assert.equal(typeof serv.getRow(2).getCell(6).value, "number", "m² es número");
  const fach = libro.getWorksheet("Fachadas")!;
  assert.equal(fach.rowCount - 1, datos.fachadas.length);
});

test("Excel de costos: «Terminados» del Resumen = indicadores; sin permiso no hay remuneración", async () => {
  for (const ver of [true, false]) {
    const libro = await abrir(ver);
    const op = { desde: "2026-01-01", hasta: "2026-12-31", hoy: HOY_DEMO, verRemuneracion: ver, nombreProveedor };
    const ind = indicadoresCostos(datos, op);
    const res = libro.getWorksheet("Resumen")!;
    const term = buscarFila(res, "Terminados")!;
    assert.ok(term, "fila Terminados");
    assert.equal(term.getCell(res.columnCount).value, ind.costoTotal);
    assert.ok(buscarFila(res, "En proceso / programados"));
    assert.equal(encabezados(res).includes("Remuneración Bodetek"), ver);
    const indic = libro.getWorksheet("Indicadores")!;
    assert.equal(Boolean(buscarFila(indic, "Remuneración Bodetek")), ver);
    assert.equal(buscarFila(indic, "Costo total (neto)")!.getCell(2).value, ind.costoTotal);
    assert.equal(res.rowCount, listadosCostos(datos, op).resumen.length + 1 + 3);
  }
});

test("Excel de costos: Indicadores con los mismos nombres que la pantalla (al día hoy / trabajadas en el período)", async () => {
  const libro = await abrir(false);
  const h = libro.getWorksheet("Indicadores")!;
  const fi = buscarFila(h, "Fachadas al día hoy")!;
  assert.equal(fi.getCell(3).value, datos.fachadas.length);
  assert.equal(fi.getCell(4).numFmt, "0.0%");
  assert.match(String(fi.getCell(5).value), /al día.*en ejecución.*a la fecha de hoy; no depende del período/);
  const m2 = buscarFila(h, "m² al día hoy")!;
  assert.match(String(m2.getCell(5).value), /no depende del período/);
  assert.equal(typeof m2.getCell(4).value, "number");
  const trab = buscarFila(h, "Fachadas trabajadas en el período")!;
  const codigos = new Set(
    datos.intervenciones
      .filter((i) => i.fechaTermino && i.fechaTermino >= "2026-01-01" && i.fechaTermino <= HOY_DEMO)
      .map((i) => i.codigo),
  );
  assert.ok((trab.getCell(2).value as number) <= codigos.size, "cuenta fachadas distintas, no intervenciones");
  assert.match(String(trab.getCell(5).value), /una fachada con dos trabajos cuenta una vez/);
  assert.ok(buscarFila(h, "m² trabajados en el período"));
  assert.equal(buscarFila(h, "Fachadas intervenidas"), null);
});

test("Excel de costos: respeta el período elegido", async () => {
  const nov = await abrir(true, { tipo: "rango", desde: "2026-11-01", hasta: "2026-11-30" });
  const anio = await abrir(true);
  assert.ok(nov.getWorksheet("Resumen")!.rowCount < anio.getWorksheet("Resumen")!.rowCount);
  assert.match(String(buscarFila(nov.getWorksheet("Indicadores")!, "Período")!.getCell(2).value), /nov/i);
});

test("Excel de costos: Resumen con una columna por categoría y hoja Hojalatería con su total", async () => {
  const libro = await abrir(true);
  const res = libro.getWorksheet("Resumen")!;
  for (const c of ["Proveedores - Mano de obra", "Materiales", "Hojalatería", "Remuneración Bodetek"]) {
    assert.ok(encabezados(res).includes(c), c);
  }
  const hoja = libro.getWorksheet("Hojalatería")!;
  assert.ok(encabezados(hoja).includes("Servicio o materiales"));
  const total = buscarFila(hoja, "Total hojalatería")!;
  const op = { desde: "2026-01-01", hasta: "2026-12-31", hoy: HOY_DEMO, verRemuneracion: true, nombreProveedor };
  assert.equal(total.getCell(13).value, indicadoresCostos(datos, op).hojalateria);
  const indic = libro.getWorksheet("Indicadores")!;
  assert.equal(buscarFila(indic, "Hojalatería")!.getCell(2).value, 320_000);
});
