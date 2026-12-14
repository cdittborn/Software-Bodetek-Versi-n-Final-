import { test } from "node:test";
import assert from "node:assert/strict";
import { FACHADAS_PLANO } from "@/components/fachadas/plano/geometria";
import { FACHADAS_DEL_PLANO } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import {
  estadoFachadaDemo,
  estadoIntervencionDemo,
  filtrarFachadas,
  indicadoresDemo,
  validarIntervencion,
  vencimientosDemo,
  type IntervencionDemo,
} from "@/lib/fachadas/vista/logica";

const HOY = "2026-12-03";
const F01 = FACHADAS_DEL_PLANO[0];

function intervencion(parcial: Partial<IntervencionDemo> = {}): IntervencionDemo {
  return {
    id: "i1",
    codigo: F01.codigo,
    origen: "registrada",
    hecha: false,
    tipos: ["pintura"],
    fechaInicio: "2026-11-01",
    fechaTermino: "2026-11-10",
    ejecutor: "maestros_bodetek",
    costoManoObra: 100_000,
    costoMateriales: 50_000,
    nota: "",
    ...parcial,
  };
}

test("el plano trae 69 fachadas, 7.735 m² estimados y calza con la geometría", () => {
  assert.equal(FACHADAS_DEL_PLANO.length, 69);
  assert.equal(FACHADAS_DEL_PLANO.reduce((s, f) => s + f.m2Estimado, 0), 7735);
  const ids = new Set(FACHADAS_PLANO.map((f) => f.id));
  for (const f of FACHADAS_DEL_PLANO) assert.ok(ids.has(f.idPlano), f.idPlano);
  assert.equal(new Set(FACHADAS_DEL_PLANO.map((f) => f.codigo)).size, 69);
});

test("todas parten sin evaluar y con indicadores en cero", () => {
  for (const f of FACHADAS_DEL_PLANO) {
    assert.equal(estadoFachadaDemo(f, [], null, HOY), "sin_evaluar");
  }
  assert.deepEqual(indicadoresDemo(FACHADAS_DEL_PLANO, [], {}, HOY), {
    intervenidas: 0,
    totalFachadas: 69,
    m2Intervenidos: 0,
    m2Total: 7735,
    costoTotal: 0,
    costoMateriales: 0,
    costoPorM2: null,
  });
  assert.deepEqual(vencimientosDemo(F01, [], null, HOY), []);
});

test("estado de una intervención registrada: sale de sus fechas", () => {
  const reg = (fechaInicio: string, fechaTermino: string | null) =>
    estadoIntervencionDemo({ fechaInicio, fechaTermino, origen: "registrada", hecha: false }, HOY);
  assert.equal(reg("2026-12-01", null), "en_ejecucion");
  assert.equal(reg("2026-12-01", "2026-12-20"), "en_ejecucion");
  assert.equal(reg("2026-11-01", "2026-11-10"), "terminada");
});

test("estado de una intervención programada: pendiente, atrasada o hecha", () => {
  const prog = (fechaInicio: string, fechaTermino: string | null, hecha = false) =>
    estadoIntervencionDemo({ fechaInicio, fechaTermino, origen: "programada", hecha }, HOY);
  assert.equal(prog("2026-12-10", "2026-12-12"), "programada");
  assert.equal(prog("2026-12-02", "2026-12-05"), "en_ejecucion");
  assert.equal(prog("2026-11-25", "2026-11-27"), "atrasada", "pasó su fecha y nadie la marcó como hecha");
  assert.equal(prog("2026-12-02", null), "atrasada", "sin término: su fecha es el día de inicio");
  assert.equal(prog("2026-11-25", "2026-11-27", true), "terminada");
});

test("el estado de la fachada es automático", () => {
  const programada = intervencion({ origen: "programada", fechaInicio: "2026-12-20", fechaTermino: null });
  assert.equal(estadoFachadaDemo(F01, [programada], null, HOY), "programada");

  const enCurso = intervencion({ fechaInicio: "2026-12-01", fechaTermino: null });
  assert.equal(estadoFachadaDemo(F01, [enCurso], null, HOY), "en_ejecucion");

  // Evaluada sin saber de trabajos previos: los tres tipos quedan vencidos.
  const evaluada = { fecha: HOY, ultimaLimpieza: null, ultimaReparacion: null, ultimaPintura: null };
  assert.equal(estadoFachadaDemo(F01, [], evaluada, HOY), "requiere_trabajo");

  // Evaluada con los tres trabajos recientes: al día.
  const reciente = { fecha: HOY, ultimaLimpieza: "2026-10-01", ultimaReparacion: "2026-10-01", ultimaPintura: "2026-10-01" };
  assert.equal(estadoFachadaDemo(F01, [], reciente, HOY), "al_dia");
});

test("hojalatería no cuenta como limpieza, reparación ni pintura", () => {
  const evaluada = { fecha: HOY, ultimaLimpieza: "2026-10-01", ultimaReparacion: "2026-10-01", ultimaPintura: null };
  const hojalateria = intervencion({ tipos: ["hojalateria"] });
  assert.equal(estadoFachadaDemo(F01, [hojalateria], evaluada, HOY), "requiere_trabajo");
  const pintura = intervencion({ tipos: ["hojalateria", "pintura"] });
  assert.equal(estadoFachadaDemo(F01, [pintura], evaluada, HOY), "al_dia");
});

test("regla de los 30 días: terminado + agendado lejos sigue Al día; cerca pasa a Programada", () => {
  const evaluada = { fecha: HOY, ultimaLimpieza: "2026-10-01", ultimaReparacion: "2026-10-01", ultimaPintura: null };
  const hecha = intervencion();
  const lejos = intervencion({ id: "l", origen: "programada", fechaInicio: "2027-01-05", fechaTermino: null });
  const cerca = intervencion({ id: "c", origen: "programada", fechaInicio: "2027-01-02", fechaTermino: null });
  assert.equal(estadoFachadaDemo(F01, [hecha, lejos], evaluada, HOY), "al_dia", "33 días: sigue Al día");
  assert.equal(estadoFachadaDemo(F01, [hecha, cerca], evaluada, HOY), "programada", "30 días: Programada");
  assert.equal(indicadoresDemo(FACHADAS_DEL_PLANO, [hecha, lejos], { [F01.codigo]: evaluada }, HOY).intervenidas, 1);
  // Sin nada terminado, algo agendado lejos no la saca de "Requiere trabajo".
  assert.equal(estadoFachadaDemo(F01, [lejos], evaluada, HOY), "requiere_trabajo");
  // Una atrasada no cuenta como trabajo hecho.
  const atrasada = intervencion({ id: "a", origen: "programada", fechaInicio: "2026-11-20", fechaTermino: "2026-11-22" });
  assert.equal(estadoFachadaDemo(F01, [atrasada], evaluada, HOY), "requiere_trabajo");
});

test("indicadores: m² estimados de las intervenidas y costos sin las programadas", () => {
  const evaluada = { fecha: HOY, ultimaLimpieza: "2026-10-01", ultimaReparacion: "2026-10-01", ultimaPintura: null };
  const hecha = intervencion();
  const futura = intervencion({ id: "i2", origen: "programada", fechaInicio: "2026-12-20", fechaTermino: null, costoManoObra: 999 });
  const r = indicadoresDemo(FACHADAS_DEL_PLANO, [hecha, futura], { [F01.codigo]: evaluada }, HOY);
  assert.equal(r.intervenidas, 0, "con algo agendado dentro de 30 días la fachada queda Programada");
  // Hecha por Maestros Bodetek: su mano de obra (100.000) es Remuneración Bodetek, que solo ven
  // Gerente General y Administrador. Para los demás cuenta solo lo de materiales.
  assert.equal(r.costoTotal, 50_000);
  assert.equal(r.costoMateriales, 50_000);
  const conRem = { ver: true, real: new Map<string, number>() };
  const rVe = indicadoresDemo(FACHADAS_DEL_PLANO, [hecha, futura], { [F01.codigo]: evaluada }, HOY, [], conRem);
  assert.equal(rVe.costoTotal, 150_000);

  const r2 = indicadoresDemo(FACHADAS_DEL_PLANO, [hecha], { [F01.codigo]: evaluada }, HOY, [], conRem);
  assert.equal(r2.intervenidas, 1);
  assert.equal(r2.m2Intervenidos, F01.m2Estimado);
  assert.equal(r2.costoPorM2, Math.round(150_000 / F01.m2Estimado));
});

test("buscador sin tildes y filtro Exterior/Interior", () => {
  assert.equal(filtrarFachadas(FACHADAS_DEL_PLANO, "", "todas").length, 69);
  assert.equal(filtrarFachadas(FACHADAS_DEL_PLANO, "", "Exterior").length, 18);
  assert.equal(filtrarFachadas(FACHADAS_DEL_PLANO, "", "Interior").length, 51);
  assert.ok(filtrarFachadas(FACHADAS_DEL_PLANO, "victor jara", "todas").length > 0);
  assert.equal(filtrarFachadas(FACHADAS_DEL_PLANO, "f-01", "todas")[0]?.codigo, "F-01");
});

test("validación del formulario de intervención", () => {
  const base = { tipos: ["pintura" as const], fechaInicio: HOY, fechaTermino: null, costoManoObra: 0, costoMateriales: 0 };
  assert.equal(validarIntervencion(base), null);
  assert.match(validarIntervencion({ ...base, tipos: [] }) ?? "", /tipo/);
  assert.match(validarIntervencion({ ...base, fechaTermino: "2026-01-01" }) ?? "", /anterior/);
  assert.match(validarIntervencion({ ...base, costoManoObra: -1 }) ?? "", /mano de obra/);
});

test("los costos de una intervención en curso o programada son estimados y no suman", () => {
  const enCurso = intervencion({ fechaInicio: "2026-12-01", fechaTermino: "2026-12-20" });
  const programada = intervencion({ id: "i2", origen: "programada", fechaInicio: "2027-01-10", fechaTermino: null });
  const r = indicadoresDemo(FACHADAS_DEL_PLANO, [enCurso, programada], {}, HOY);
  assert.equal(r.costoTotal, 0);
  assert.equal(r.costoMateriales, 0);
  // La fachada en ejecución cuenta como intervenida, pero aún no hay costo real.
  assert.equal(r.costoPorM2, null);
});
