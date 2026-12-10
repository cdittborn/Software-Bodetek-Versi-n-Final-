import { test } from "node:test";
import assert from "node:assert/strict";
import { datosDemoCostos, DOCUMENTOS_DEMO, HOY_DEMO, PROVEEDORES_DEMO, REPARTOS_DEMO } from "@/app/dev/fachadas-costos/datos";
import type { DocumentoCosto } from "@/lib/fachadas/vista/costos";
import {
  columnasResumen,
  COLUMNAS_SERVICIO,
  COLUMNAS_SUMINISTRO,
  costoPlanilla,
  erroresHoras,
  erroresRemuneracion,
  erroresReparto,
  estadoRepartoDocumento,
  filaResumenExcel,
  filaServicioExcel,
  filaSuministroExcel,
  grupoDeCategoria,
  indicadoresCostos,
  leerM2,
  listadosCostos,
  m2Intervencion,
  montoPorHoras,
  partesDocumento,
  posiblesRepetidas,
  puedeVerRemuneracion,
  remuneracionPorIntervencion,
  repartirEntero,
  repartoEnPartesIguales,
  resumenRemuneracion,
  sonPartesIguales,
  textoMes,
  todasLasPartes,
  valorHora,
  valorM2,
  type OpcionesCostos,
} from "@/lib/fachadas/vista/planillaCostos";

const datos = datosDemoCostos();
const nombreProveedor = (id: string | null) => PROVEEDORES_DEMO.find((p) => p.id === id)?.nombre ?? null;
const ANIO: OpcionesCostos = { desde: "2026-01-01", hasta: "2026-12-31", hoy: HOY_DEMO, verRemuneracion: true, nombreProveedor };

function doc(p: Partial<DocumentoCosto>): DocumentoCosto {
  return {
    id: "x",
    intervencionId: "i1",
    tipo: "factura",
    categoria: "materiales",
    estado: "pagada",
    valorNeto: 100,
    numero: "1",
    fecha: null,
    proveedorId: "p",
    nombre: "x.pdf",
    url: "#",
    ...p,
  };
}

const porNumero = (numero: string) => DOCUMENTOS_DEMO.find((d) => d.numero === numero)!;

test("hojalatería cuenta como Proveedores; materiales aparte", () => {
  assert.equal(grupoDeCategoria("mano_de_obra"), "proveedores");
  assert.equal(grupoDeCategoria("hojalateria"), "proveedores");
  assert.equal(grupoDeCategoria("materiales"), "materiales");
});

test("reparto: sin reparto el documento va 100% a su intervención", () => {
  const partes = partesDocumento(porNumero("2083"), REPARTOS_DEMO);
  assert.deepEqual(
    partes.map((p) => [p.intervencionId, p.monto, p.repartido, p.numeroParte, p.totalPartes]),
    [["i1", 228_000, false, 1, 1]],
  );
});

test("reparto: partes de una factura, con lo de fuera de Fachadas al final", () => {
  const partes = partesDocumento(porNumero("817894"), REPARTOS_DEMO);
  assert.deepEqual(
    partes.map((p) => [p.intervencionId, p.detalleFuera, p.monto, p.numeroParte]),
    [
      ["i1", null, 357_738, 1],
      [null, "Garita principal y muro perimetral", 357_737, 2],
    ],
  );
  // Una cotización nunca se reparte, aunque alguien le haya puesto repartos.
  const cot = porNumero("31");
  assert.equal(partesDocumento(cot, [{ id: "z", documentoId: cot.id, intervencionId: "i2", detalleFuera: null, montoNeto: 1 }])[0].monto, 1_720_000);
});

test("reparto en partes iguales: el resto de la división va a las primeras (como Lluvias)", () => {
  assert.deepEqual(repartirEntero(448_984, 3), [149_662, 149_661, 149_661]);
  assert.deepEqual(repartirEntero(10, 0), []);
  const lineas = repartoEnPartesIguales(715_475, [
    { intervencionId: "i1", detalleFuera: null },
    { intervencionId: null, detalleFuera: "Garita" },
  ]);
  assert.deepEqual(lineas.map((l) => l.montoNeto), [357_738, 357_737]);
  assert.equal(sonPartesIguales(lineas), true);
  assert.equal(sonPartesIguales([{ montoNeto: 100 }, { montoNeto: 300 }]), false);
  assert.deepEqual(estadoRepartoDocumento(1000, [{ montoNeto: 400 }, { montoNeto: 500 }]), { asignado: 900, falta: 100, cuadra: false });
});

test("reparto: qué impide guardar", () => {
  const f = { tipo: "factura" as const, valorNeto: 1000 };
  const ok = [
    { intervencionId: "i1", detalleFuera: null, montoNeto: 600 },
    { intervencionId: "i2", detalleFuera: null, montoNeto: 400 },
  ];
  assert.deepEqual(erroresReparto(f, ok), []);
  assert.ok(erroresReparto({ tipo: "cotizacion", valorNeto: 1000 }, ok).includes("Solo se reparten facturas y boletas."));
  assert.ok(erroresReparto(f, [ok[0]]).some((e) => e.startsWith("Elige al menos dos")));
  assert.ok(erroresReparto(f, [ok[0], { ...ok[0], montoNeto: 400 }]).includes("Una intervención aparece dos veces."));
  assert.ok(
    erroresReparto(f, [
      { intervencionId: null, detalleFuera: "a", montoNeto: 500 },
      { intervencionId: null, detalleFuera: "b", montoNeto: 500 },
    ]).includes("Al menos una parte debe ir a una intervención de Fachadas."),
  );
  assert.ok(
    erroresReparto(f, [ok[0], { intervencionId: null, detalleFuera: " ", montoNeto: 400 }]).includes(
      "Escribe a qué fue la parte «Fuera de Fachadas».",
    ),
  );
  assert.ok(erroresReparto(f, [ok[0], { ...ok[1], montoNeto: 300 }]).includes("Falta repartir $100."));
  assert.ok(erroresReparto(f, [ok[0], { ...ok[1], montoNeto: 500 }]).includes("Se repartió $100 de más."));
  assert.ok(erroresReparto(f, [ok[0], { ...ok[1], montoNeto: 400.5 }]).includes("Los montos deben ser pesos enteros, sin negativos."));
});

test("aviso de posibles facturas repetidas (mismo N° y proveedor en varias intervenciones, sin reparto)", () => {
  const avisos = posiblesRepetidas(DOCUMENTOS_DEMO, REPARTOS_DEMO);
  assert.deepEqual(
    avisos.map((a) => [a.numero, a.intervencionIds, a.suma]),
    [["93742", ["i3", "i12"], 287_100]],
  );
  // "N° 0715" y "715" son el mismo número; si el proveedor es otro, no es la misma factura.
  const docs = [
    doc({ id: "a", intervencionId: "i1", numero: "N° 0715" }),
    doc({ id: "b", intervencionId: "i2", numero: "715" }),
    doc({ id: "c", intervencionId: "i3", numero: "715", proveedorId: "otro" }),
    doc({ id: "d", intervencionId: "i4", numero: "715", tipo: "cotizacion", estado: "aprobada" }),
  ];
  assert.deepEqual(posiblesRepetidas(docs, []).map((a) => a.documentos.map((d) => d.id)), [["a", "b"]]);
  // Con reparto ya no avisa.
  assert.deepEqual(posiblesRepetidas(docs, [{ id: "r", documentoId: "a", intervencionId: "i1", detalleFuera: null, montoNeto: 100 }]), []);
});

test("m² de la intervención y valor m² (cotización de servicio ÷ m²)", () => {
  const fachada = { m2Estimado: 200, m2Medido: null };
  assert.deepEqual(m2Intervencion({ m2Trabajados: 361.5 }, fachada), { m2: 361.5, origen: "trabajados" });
  assert.deepEqual(m2Intervencion({ m2Trabajados: null }, fachada), { m2: 200, origen: "estimados" });
  assert.deepEqual(m2Intervencion({}, { m2Estimado: 200, m2Medido: 148.71 }), { m2: 148.71, origen: "medidos" });
  assert.deepEqual(m2Intervencion({}, undefined), { m2: null, origen: null });
  assert.equal(valorM2(3_079_980, 361.5), 8_520);
  assert.equal(valorM2(1_720_000, 148.71), 11_566);
  assert.equal(valorM2(0, 100), null);
  assert.equal(valorM2(100, null), null);
  assert.deepEqual(leerM2("361,5"), { ok: true, valor: 361.5 });
  assert.deepEqual(leerM2("148.71"), { ok: true, valor: 148.71 });
  assert.deepEqual(leerM2("1.234,5 m²"), { ok: true, valor: 1234.5 });
  assert.deepEqual(leerM2(""), { ok: true, valor: null });
  assert.equal(leerM2("abc").ok, false);
  assert.equal(leerM2("0").ok, false);
});

test("remuneración: valor hora = total ÷ horas del mes; a la intervención, horas × valor hora", () => {
  const nov = { id: "rm", mes: "2026-11", montoTotal: 4_000_000, horasTotales: 720, nota: null };
  assert.equal(Math.round(valorHora(nov)!), 5_556);
  assert.equal(valorHora({ montoTotal: 1, horasTotales: 0 }), null);
  assert.equal(montoPorHoras(nov, 60), 333_333);
  assert.equal(montoPorHoras(nov, 0), 0);
  const horas = [
    { id: "a", remuneracionId: "rm", intervencionId: "i8", horas: 60 },
    { id: "b", remuneracionId: "rm", intervencionId: "i5", horas: 16 },
    { id: "c", remuneracionId: "otro", intervencionId: "i5", horas: 999 },
  ];
  const r = resumenRemuneracion(nov, horas);
  assert.equal(r.valorHora, 5_556);
  assert.equal(r.horasAsignadas, 76);
  assert.equal(r.montoAsignado, 333_333 + 88_889);
  assert.equal(r.porcentaje, 10.6);
  assert.equal(r.excede, false);
  const porInt = remuneracionPorIntervencion([nov], horas);
  assert.equal(porInt.get("i5"), 88_889, "las horas de un mes que no existe no suman");
  assert.deepEqual(erroresHoras(nov, [{ intervencionId: "i1", horas: 721 }]), ["Asignaste más horas que las trabajadas en el mes."]);
  assert.ok(erroresHoras(nov, [{ intervencionId: "i1", horas: 1 }, { intervencionId: "i1", horas: 1 }]).includes("Una intervención aparece dos veces."));
  assert.deepEqual(erroresRemuneracion({ mes: "2026-11", montoTotal: 4_000_000, horasTotales: 720 }), []);
  assert.ok(erroresRemuneracion({ mes: "2026-11", montoTotal: 1, horasTotales: 1 }, [nov]).includes("Ese mes ya tiene remuneración ingresada."));
  assert.deepEqual(erroresRemuneracion({ mes: "2026-11", montoTotal: 1, horasTotales: 1 }, [nov], "rm"), []);
  assert.equal(erroresRemuneracion({ mes: "", montoTotal: 0, horasTotales: 0 }).length, 3);
  assert.equal(textoMes("2026-11"), "Noviembre 2026");
});

test("solo Gerente General y Administrador ven la remuneración", () => {
  assert.equal(puedeVerRemuneracion("admin"), true);
  assert.equal(puedeVerRemuneracion("pablo"), true);
  for (const rol of ["asistente", "socio", "cliente", null, undefined]) assert.equal(puedeVerRemuneracion(rol), false);
});

test("costo de una intervención = proveedores + materiales (con repartos) + remuneración", () => {
  const partes = todasLasPartes(datos.documentosCosto, datos.repartos);
  const i5 = datos.intervenciones.find((i) => i.id === "i5")!;
  assert.deepEqual(costoPlanilla(i5, partes, 88_889), {
    fuente: "facturas",
    proveedores: 1_476_000,
    materiales: 50_645 + 30_535 + 149_662,
    remuneracion: 88_889,
    total: 1_476_000 + 230_842 + 88_889,
  });
  // F-18 recibe su parte de la 825723 aunque la factura esté subida en F-12.
  const i7 = datos.intervenciones.find((i) => i.id === "i7")!;
  assert.equal(costoPlanilla(i7, partes, 0).materiales, 149_661);
  // F-01: solo la mitad de la 817894 (la otra mitad fue a la garita y el muro).
  const i1 = datos.intervenciones.find((i) => i.id === "i1")!;
  assert.equal(costoPlanilla(i1, partes, 0).materiales, 357_738 + 228_000);
  // Sin facturas: lo escrito a mano, como estimado.
  const i11 = datos.intervenciones.find((i) => i.id === "i11")!;
  assert.deepEqual(costoPlanilla(i11, partes, 0), { fuente: "estimado", proveedores: 0, materiales: 45_000, remuneracion: 0, total: 45_000 });
});

test("indicadores del año (terminadas en el período): total = proveedores + materiales + remuneración", () => {
  const ind = indicadoresCostos(datos, ANIO);
  assert.equal(ind.intervenciones, 10, "F-22 sigue en proceso y F-25 está programada");
  assert.equal(ind.proveedores, 13_505_780);
  assert.equal(ind.materiales, 3_041_898);
  assert.equal(ind.remuneracion, 132_955 + 333_333 + 88_889 + 44_444);
  assert.equal(ind.costoTotal, 13_505_780 + 3_041_898 + 599_621);
  assert.equal(ind.estimado, 45_000);
  // Sin permiso: no se ve la remuneración y el total no la incluye.
  const sin = indicadoresCostos(datos, { ...ANIO, verRemuneracion: false });
  assert.equal(sin.remuneracion, null);
  assert.equal(sin.costoTotal, 13_505_780 + 3_041_898);
});

test("listados SERVICIO, SUMINISTRO y RESUMEN con las columnas de Pablo", () => {
  const l = listadosCostos(datos, ANIO);
  // ÍTEM por fecha de inicio; mismo ítem en las tres hojas.
  assert.deepEqual(
    l.resumen.map((f) => `${f.item}:${f.codigo}`),
    ["1:F-30", "2:F-01", "3:F-03", "4:F-05", "5:F-33", "6:F-10", "7:F-12", "8:F-20", "9:F-14", "10:F-18", "11:F-22", "12:F-25"],
  );
  // SERVICIO: F-01 con dos facturas de 50%, cotización y valor m² en ambas filas.
  const f01 = l.servicio.filter((f) => f.codigo === "F-01");
  assert.deepEqual(
    f01.map((f) => [f.cotizacionNumero, f.cotizacionNeto, f.facturaNumero, f.facturaNeto, f.primera, f.observaciones]),
    [
      ["31", 1_720_000, "11", 860_000, true, "50% al inicio"],
      ["31", 1_720_000, "14", 860_000, false, "50% al término"],
    ],
  );
  assert.equal(f01[0].empresa, "Logística Andes");
  assert.equal(f01[0].proveedor, "Servicios Fachada Uno (demo)");
  const f10 = l.servicio.find((f) => f.codigo === "F-10")!;
  assert.deepEqual([f10.m2, f10.m2Origen, f10.valorM2], [361.5, "trabajados", 8_520]);
  const f18 = l.servicio.find((f) => f.codigo === "F-18")!;
  assert.deepEqual([f18.cotizacionNumero, f18.valorM2, f18.facturaNumero], [null, null, "715"]);
  const f22 = l.servicio.find((f) => f.codigo === "F-22")!;
  assert.deepEqual([f22.facturaNumero, f22.terminoTexto], [null, "EN PROCESO"]);
  assert.equal(l.servicio.find((f) => f.codigo === "F-25")!.terminoTexto, "PROGRAMADA");
  // Hojalatería sale en SERVICIO con su proveedor.
  assert.ok(l.servicio.some((f) => f.codigo === "F-05" && f.proveedor === "Hojalatería Andina (demo)" && f.facturaNeto === 320_000));

  // SUMINISTRO: F-12 con tres facturas; la repartida dice qué parte es.
  const f12 = l.suministro.filter((f) => f.codigo === "F-12");
  assert.equal(f12.length, 3);
  assert.ok(f12.every((f) => f.totalSuministros === 230_842));
  const parte = f12.find((f) => f.facturaNumero === "825723")!;
  assert.equal(parte.valorNeto, 149_662);
  assert.equal(parte.parte, "Parte 1 de 3 · total $448.984");
  assert.equal(l.suministro.find((f) => f.codigo === "F-18")!.parte, "Parte 3 de 3 · total $448.984");
  // Sin materiales: una fila vacía (como Pablo).
  const f22s = l.suministro.filter((f) => f.codigo === "F-22");
  assert.deepEqual(f22s.map((f) => [f.facturaNumero, f.valorNeto, f.totalSuministros]), [[null, null, 0]]);

  // RESUMEN: sin permiso, la remuneración no aparece.
  const sin = listadosCostos(datos, { ...ANIO, verRemuneracion: false });
  assert.ok(sin.resumen.every((f) => f.remuneracion === null));
  assert.equal(l.resumen.find((f) => f.codigo === "F-20")!.remuneracion, 333_333);
});

test("filas para Excel: tantas celdas como columnas", () => {
  const l = listadosCostos(datos, ANIO);
  for (const f of l.servicio) assert.equal(filaServicioExcel(f).length, COLUMNAS_SERVICIO.length);
  for (const f of l.suministro) assert.equal(filaSuministroExcel(f).length, COLUMNAS_SUMINISTRO.length);
  for (const f of l.resumen) assert.equal(filaResumenExcel(f).length, columnasResumen(true).length);
  const sin = listadosCostos(datos, { ...ANIO, verRemuneracion: false });
  for (const f of sin.resumen) assert.equal(filaResumenExcel(f).length, columnasResumen(false).length);
  assert.equal(filaServicioExcel(l.servicio.find((f) => f.codigo === "F-22")!)[11], "PENDIENTE");
});
