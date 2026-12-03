import { test } from "node:test";
import assert from "node:assert/strict";
import { FACHADAS_DEL_PLANO } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import {
  ejemploDemo,
  eventosCalendario,
  eventosDelDia,
  moverMes,
  proximosDias,
  semanasDelMes,
  sumarDias,
} from "@/app/dev/fachadas-v2/esqueleto/calendario";
import { indicadoresDemo, type IntervencionDemo } from "@/app/dev/fachadas-v2/esqueleto/logica";

const HOY = "2026-12-03";

function intervencion(parcial: Partial<IntervencionDemo>): IntervencionDemo {
  return {
    id: "i1",
    codigo: "F-05",
    tipos: ["pintura"],
    fechaInicio: "2026-12-08",
    fechaTermino: "2026-12-12",
    ejecutor: "maestros_bodetek",
    costoManoObra: 0,
    costoMateriales: 0,
    nota: "",
    ...parcial,
  };
}

test("sin datos no hay eventos", () => {
  assert.deepEqual(eventosCalendario(FACHADAS_DEL_PLANO, [], {}, HOY), []);
});

test("una intervención de varios días aparece en todos sus días, una etiqueta por tipo", () => {
  const eventos = eventosCalendario(
    FACHADAS_DEL_PLANO,
    [intervencion({ tipos: ["pintura", "hojalateria"] })],
    {},
    HOY,
  );
  assert.equal(eventos.length, 2);
  for (const dia of ["2026-12-08", "2026-12-10", "2026-12-12"]) {
    assert.equal(eventosDelDia(eventos, dia).length, 2, dia);
  }
  assert.equal(eventosDelDia(eventos, "2026-12-13").length, 0);
  assert.ok(eventos.every((e) => e.clase === "intervencion" && e.situacion === "programada"));
});

test("las terminadas no aparecen; las en curso sí", () => {
  const eventos = eventosCalendario(
    FACHADAS_DEL_PLANO,
    [
      intervencion({ id: "t", fechaInicio: "2026-11-01", fechaTermino: "2026-11-03" }),
      intervencion({ id: "c", fechaInicio: "2026-12-01", fechaTermino: null }),
    ],
    {},
    HOY,
  );
  const intervenciones = eventos.filter((e) => e.clase === "intervencion");
  assert.equal(intervenciones.length, 1);
  assert.equal(intervenciones[0].situacion, "en_curso");
  assert.equal(intervenciones[0].hasta, HOY);
});

test("los vencimientos calculados son eventos aparte (sin los que nunca se hicieron)", () => {
  const evaluaciones = {
    "F-02": { fecha: HOY, ultimaLimpieza: "2026-06-15", ultimaReparacion: null, ultimaPintura: null },
  };
  const eventos = eventosCalendario(FACHADAS_DEL_PLANO, [], evaluaciones, HOY);
  assert.equal(eventos.length, 1);
  assert.deepEqual(
    { clase: eventos[0].clase, tipo: eventos[0].tipo, desde: eventos[0].desde, situacion: eventos[0].situacion },
    { clase: "vencimiento", tipo: "limpieza", desde: "2026-12-15", situacion: "vence_pronto" },
  );
});

test("próximos 30 días: en curso, vencidos y lo que empieza dentro de 30 días", () => {
  const eventos = eventosCalendario(
    FACHADAS_DEL_PLANO,
    [
      intervencion({ id: "a", fechaInicio: "2026-12-20", fechaTermino: null }),
      intervencion({ id: "b", fechaInicio: "2027-02-01", fechaTermino: null }),
      intervencion({ id: "c", fechaInicio: "2026-12-01", fechaTermino: "2026-12-05" }),
    ],
    {},
    HOY,
  );
  assert.deepEqual(
    proximosDias(eventos, HOY).map((e) => e.id),
    ["c-pintura", "a-pintura"],
  );
});

test("calendario mensual de lunes a domingo", () => {
  const semanas = semanasDelMes(2026, 12);
  assert.ok(semanas.every((s) => s.length === 7));
  assert.equal(semanas[0][1], "2026-12-01", "el 1 de diciembre de 2026 es martes");
  assert.equal(semanas.flat().filter(Boolean).length, 31);
  assert.deepEqual(moverMes(2026, 12, 1), { anio: 2027, mes: 1 });
  assert.deepEqual(moverMes(2026, 1, -1), { anio: 2025, mes: 12 });
});

test("Cargar ejemplo: 4 intervenciones y solo la terminada suma costos", () => {
  const ejemplo = ejemploDemo(HOY);
  assert.equal(ejemplo.intervenciones.length, 4);
  const intervenciones = ejemplo.intervenciones.map((i, n) => ({ ...i, id: `e${n}` }));
  const r = indicadoresDemo(FACHADAS_DEL_PLANO, intervenciones, ejemplo.evaluaciones, HOY);
  assert.equal(r.costoTotal, 225_000);
  // Solo F-23 terminó: 225.000 dividido por sus m² estimados.
  const m2F23 = FACHADAS_DEL_PLANO.find((f) => f.codigo === "F-23")!.m2Estimado;
  assert.equal(r.costoPorM2, Math.round(225_000 / m2F23));
  const eventos = eventosCalendario(FACHADAS_DEL_PLANO, intervenciones, ejemplo.evaluaciones, HOY);
  assert.ok(eventos.some((e) => e.clase === "vencimiento" && e.codigo === "F-02" && e.situacion === "vence_pronto"));
  assert.ok(eventos.some((e) => e.situacion === "en_curso"));
  assert.ok(proximosDias(eventos, HOY).length >= 4);
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01");
});
