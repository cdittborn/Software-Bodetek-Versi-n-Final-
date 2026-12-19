import { test } from "node:test";
import assert from "node:assert/strict";
import { BANDERAS, JARDINES } from "@/lib/secciones-imagen/config";
import {
  costosDeElemento,
  estadoElemento,
  eventosSeccion,
  indicadores,
  mantencionesDe,
  parteDe,
  resumenCostos,
  siguienteCodigo,
  situacion,
  textoCodigos,
  type Documento,
  type Elemento,
  type Intervencion,
} from "@/lib/secciones-imagen/logica";
import { carpetaSeccion, intervencionDeCarpetaSeccion, seccionElementoHref, seccionHref, seccionIntervencionHref } from "@/lib/secciones-imagen/rutas";

const HOY = "2026-12-19";

function elemento(id: string, codigo: string, extra: Partial<Elemento> = {}): Elemento {
  return { id, codigo, nombre: codigo, ubicacion: "", notas: "", orden: 0, datos: {}, activo: true, forma: null, ...extra };
}

function trabajo(id: string, extra: Partial<Intervencion>): Intervencion {
  return {
    id,
    tipos: ["limpieza"],
    elementoIds: [],
    fechaInicio: "2026-11-01",
    fechaTermino: null,
    estado: "terminada",
    ejecutor: "proveedor",
    proveedor: "Jardinería",
    maestros: null,
    manoObra: null,
    costoEstimado: null,
    descripcion: "",
    ...extra,
  };
}

function doc(intervencionId: string, tipo: Documento["tipo"], monto: number): Documento {
  return { id: `${intervencionId}-${tipo}-${monto}`, intervencionId, tipo, numero: "", fecha: "2026-11-01", monto, nota: "", archivoNombre: null, archivoUrl: null };
}

const J1 = elemento("j1", "J-01", { datos: { superficie_m2: 100 } });
const J2 = elemento("j2", "J-02", { datos: { superficie_m2: 50 } });

test("costos: una factura de varios jardines se reparte en partes iguales (sumando exacto)", () => {
  const t = trabajo("t1", { elementoIds: ["j1", "j2"], tipos: ["riego", "poda"], fechaTermino: "2026-11-02" });
  const docs = [doc("t1", "factura", 100_001), doc("t1", "cotizacion", 999_999)];
  const r = resumenCostos(JARDINES, [t], docs, HOY);
  assert.equal(r.total, 100_001);
  assert.equal(r.totalAnio, 100_001);
  assert.equal(r.porElemento.get("j1"), 50_001);
  assert.equal(r.porElemento.get("j2"), 50_000);
  assert.equal(r.porTipo.reduce((s, x) => s + x.monto, 0), 100_001);
  assert.equal(parteDe(100_001, ["j1", "j2"], "j2"), 50_000);
  const c = costosDeElemento(JARDINES, "j1", [t], docs, HOY);
  assert.equal(c.total, 50_001);
  assert.equal(c.porTipo.reduce((s, x) => s + x.monto, 0), 50_001);
});

test("costos: programados no suman (solo estimado); maestros suman su mano de obra", () => {
  const prog = trabajo("p", { estado: "programada", fechaInicio: "2027-01-10", elementoIds: ["j1"], costoEstimado: 20_000 });
  const maestros = trabajo("m", { ejecutor: "maestros", proveedor: null, manoObra: 30_000, elementoIds: ["j1"], fechaInicio: "2025-05-01", fechaTermino: "2025-05-01" });
  const r = resumenCostos(JARDINES, [prog, maestros], [], HOY);
  assert.equal(r.total, 30_000);
  assert.equal(r.totalAnio, 0);
  assert.equal(r.estimadoPendiente, 20_000);
  assert.deepEqual(r.porEjecutor, [{ ejecutor: "maestros", monto: 30_000 }]);
});

test("mantenciones: una frecuencia por sección; la próxima es por jardín", () => {
  const frec = { ...JARDINES.frecuenciaInicial };
  const t = trabajo("t", { tipos: ["limpieza"], elementoIds: ["j1"], fechaInicio: "2026-10-01", fechaTermino: "2026-10-01" });
  const m1 = mantencionesDe(JARDINES, J1, frec, [t], HOY).find((m) => m.tipo === "limpieza")!;
  assert.equal(m1.proxima, "2026-11-01");
  assert.equal(m1.estado, "vencida");
  const m2 = mantencionesDe(JARDINES, J2, frec, [t], HOY).find((m) => m.tipo === "limpieza")!;
  assert.equal(m2.estado, "sin_registro");
  const rep = mantencionesDe(JARDINES, J1, frec, [t], HOY).find((m) => m.tipo === "reposicion")!;
  assert.equal(rep.estado, "sin_frecuencia");
  assert.equal(estadoElemento(JARDINES, J1, frec, [t], HOY), "vencida");
  assert.equal(estadoElemento(JARDINES, J2, frec, [t], HOY), "sin_registro");
});

test("estado: un trabajo atrasado pinta el jardín de rojo; uno programado lo deja al día", () => {
  const frec = { ...JARDINES.frecuenciaInicial };
  const atrasado = trabajo("a", { estado: "programada", fechaInicio: "2026-12-01", elementoIds: ["j1"] });
  assert.equal(situacion(atrasado, HOY), "atrasada");
  assert.equal(estadoElemento(JARDINES, J1, frec, [atrasado], HOY), "atrasado");
  const futuro = trabajo("f", { estado: "programada", fechaInicio: "2027-01-15", elementoIds: ["j2"], tipos: ["riego"] });
  assert.equal(estadoElemento(JARDINES, J2, frec, [futuro], HOY), "al_dia");
});

test("banderas: retiradas no piden mantención; cambios del año y cambio más antiguo", () => {
  const b1 = elemento("b1", "B-01");
  const b2 = elemento("b2", "B-02");
  const b3 = elemento("b3", "B-03", { activo: false });
  const frec = { ...BANDERAS.frecuenciaInicial };
  const cambio = trabajo("c", { tipos: ["cambio"], elementoIds: ["b1", "b2"], fechaInicio: "2026-03-01", fechaTermino: "2026-03-01" });
  const cambio2 = trabajo("c2", { tipos: ["cambio"], elementoIds: ["b2"], fechaInicio: "2026-11-01", fechaTermino: "2026-11-01" });
  const ind = indicadores(BANDERAS, [b1, b2, b3], frec, [cambio, cambio2], [doc("c", "factura", 90_000)], HOY);
  assert.equal(ind.enUso, 2);
  assert.equal(ind.cambiosAnio, 3);
  assert.deepEqual(ind.cambioMasAntiguo, { elementoId: "b1", dias: 293 });
  assert.equal(ind.totalGastado, 90_000);
  assert.equal(ind.gastoPorM2, null);
  assert.equal(estadoElemento(BANDERAS, b3, frec, [], HOY), "retirado");
  // b1 cambiada en marzo + 6 meses = septiembre: vencida.
  assert.equal(mantencionesDe(BANDERAS, b1, frec, [cambio, cambio2], HOY).find((m) => m.tipo === "cambio")!.estado, "vencida");
  assert.equal(ind.mantencionesVencidas >= 1, true);
});

test("indicadores jardines: gasto por m² con los jardines que tienen m²", () => {
  const t = trabajo("t", { elementoIds: ["j1", "j2"], fechaTermino: "2026-11-02" });
  const ind = indicadores(JARDINES, [J1, J2, elemento("j3", "J-03")], { ...JARDINES.frecuenciaInicial }, [t], [doc("t", "factura", 150_000)], HOY);
  assert.equal(ind.gastoPorM2, 1000);
  assert.equal(ind.cambiosAnio, null);
});

test("calendario: una barra por tipo con los códigos de los jardines", () => {
  const t = trabajo("t", { tipos: ["riego", "poda"], elementoIds: ["j2", "j1"], estado: "programada", fechaInicio: "2027-01-05" });
  const ev = eventosSeccion([t], [J1, J2], HOY);
  assert.equal(ev.length, 2);
  assert.equal(ev[0]!.donde, "J-01, J-02");
  assert.equal(textoCodigos([J1, J2], []), "—");
});

test("códigos: sigue después del número más alto", () => {
  assert.equal(siguienteCodigo("J", []), "J-01");
  assert.equal(siguienteCodigo("J", ["J-01", "J-07", "X-99", "j-3"]), "J-08");
  assert.equal(siguienteCodigo("B", ["B-9"]), "B-10");
});

test("rutas y carpetas de archivos", () => {
  const id = "0b9a5f1e-2c3d-4e5f-8a9b-0c1d2e3f4a5b";
  assert.equal(seccionHref("jardines", "c", "s"), "/trabajos/imagen/jardines/c/s");
  assert.equal(seccionElementoHref("banderas", "c", "s", id), `/trabajos/imagen/banderas/c/s/e/${id}`);
  assert.equal(seccionIntervencionHref("jardines", "c", "s", id), `/trabajos/imagen/jardines/c/s/i/${id}`);
  assert.deepEqual(intervencionDeCarpetaSeccion(carpetaSeccion("banderas", id)), { seccion: "banderas", intervencionId: id });
  assert.equal(intervencionDeCarpetaSeccion(`jardines/${id}/x`), null);
  assert.equal(intervencionDeCarpetaSeccion("jardines/no-es-uuid"), null);
  assert.equal(intervencionDeCarpetaSeccion(`portico/${id}`), null);
});
