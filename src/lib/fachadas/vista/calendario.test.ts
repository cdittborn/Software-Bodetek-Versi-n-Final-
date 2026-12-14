import { test } from "node:test";
import assert from "node:assert/strict";
import { FACHADAS_DEL_PLANO } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import {
  ejemploDemo,
  eventosCalendario,
  eventosDelDia,
  eventosDelMes,
  marcasDelDia,
  moverMes,
  proximosDias,
  segmentosSemana,
  semanasDelMes,
  sumarDias,
} from "@/lib/fachadas/vista/calendario";
import { indicadoresDemo, type IntervencionDemo } from "@/lib/fachadas/vista/logica";

const HOY = "2026-12-03";

function intervencion(parcial: Partial<IntervencionDemo>): IntervencionDemo {
  return {
    id: "i1",
    codigo: "F-05",
    origen: "programada",
    hecha: false,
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

test("sin intervenciones no hay eventos (el sistema no inventa fechas)", () => {
  assert.deepEqual(eventosCalendario([], HOY), []);
});

test("una intervención de varios días ocupa todos sus días, una por tipo", () => {
  const eventos = eventosCalendario([intervencion({ tipos: ["pintura", "hojalateria"] })], HOY);
  assert.equal(eventos.length, 2);
  for (const dia of ["2026-12-08", "2026-12-10", "2026-12-12"]) assert.equal(eventosDelDia(eventos, dia).length, 2);
  assert.equal(eventosDelDia(eventos, "2026-12-13").length, 0);
  assert.ok(eventos.every((e) => e.situacion === "programada"));
});

test("terminadas, atrasadas y en curso", () => {
  const eventos = eventosCalendario(
    [
      intervencion({ id: "t", origen: "registrada", fechaInicio: "2026-11-01", fechaTermino: "2026-11-03" }),
      intervencion({ id: "h", hecha: true, fechaInicio: "2026-11-10", fechaTermino: "2026-11-11" }),
      intervencion({ id: "a", fechaInicio: "2026-11-25", fechaTermino: "2026-11-27" }),
      intervencion({ id: "c", origen: "registrada", fechaInicio: "2026-12-01", fechaTermino: null }),
    ],
    HOY,
  );
  const por = Object.fromEntries(eventos.map((e) => [e.id.split("-")[0], e]));
  assert.equal(por.t.situacion, "terminada");
  assert.equal(por.h.situacion, "terminada");
  assert.equal(por.a.situacion, "atrasada");
  assert.equal(por.c.situacion, "en_curso");
  assert.equal(por.c.hasta, HOY);
});

test("próximos 30 días: atrasadas primero, luego en curso y lo agendado; sin terminadas", () => {
  const eventos = eventosCalendario(
    [
      intervencion({ id: "a", fechaInicio: "2026-12-20", fechaTermino: null }),
      intervencion({ id: "b", fechaInicio: "2027-02-01", fechaTermino: null }),
      intervencion({ id: "c", origen: "registrada", fechaInicio: "2026-12-01", fechaTermino: "2026-12-05" }),
      intervencion({ id: "t", origen: "registrada", fechaInicio: "2026-11-01", fechaTermino: "2026-11-03" }),
      intervencion({ id: "x", fechaInicio: "2026-11-25", fechaTermino: "2026-11-26" }),
    ],
    HOY,
  );
  assert.deepEqual(
    proximosDias(eventos, HOY).map((e) => e.id),
    ["x-pintura", "c-pintura", "a-pintura"],
  );
});

test("barras por semana: una sola barra que cruza días, en carriles sin chocar", () => {
  const semana = semanasDelMes(2026, 12)[1];
  assert.equal(semana[0], "2026-12-07");
  const eventos = eventosCalendario(
    [
      intervencion({ id: "larga", fechaInicio: "2026-12-05", fechaTermino: "2026-12-09" }),
      intervencion({ id: "corta", fechaInicio: "2026-12-08", fechaTermino: "2026-12-08", tipos: ["limpieza"] }),
      intervencion({ id: "fin", fechaInicio: "2026-12-11", fechaTermino: "2026-12-16", tipos: ["reparacion"] }),
    ],
    HOY,
  );
  const { segmentos, ocultosPorDia } = segmentosSemana(semana, eventos, 4);
  const por = Object.fromEntries(segmentos.map((s) => [s.evento.id.split("-")[0], s]));
  assert.deepEqual(
    [por.larga.colInicio, por.larga.colFin, por.larga.continuaAntes, por.larga.continuaDespues],
    [0, 2, true, false],
  );
  assert.notEqual(por.corta.carril, por.larga.carril, "se cruzan: van en carriles distintos");
  assert.deepEqual([por.fin.colInicio, por.fin.colFin, por.fin.continuaDespues], [4, 6, true]);
  assert.equal(por.fin.carril, 0, "reusa el primer carril libre");
  assert.deepEqual(ocultosPorDia, [0, 0, 0, 0, 0, 0, 0]);

  const muchas = Array.from({ length: 6 }, (_, k) =>
    intervencion({ id: `m${k}`, fechaInicio: "2026-12-08", fechaTermino: "2026-12-08" }),
  );
  const r = segmentosSemana(semana, eventosCalendario(muchas, HOY), 4);
  assert.equal(r.segmentos.length, 4);
  assert.equal(r.ocultosPorDia[1], 2);
});

test("calendario mensual de lunes a domingo", () => {
  const semanas = semanasDelMes(2026, 12);
  assert.ok(semanas.every((s) => s.length === 7));
  assert.equal(semanas[0][1], "2026-12-01", "el 1 de diciembre de 2026 es martes");
  assert.equal(semanas.flat().filter(Boolean).length, 31);
  assert.deepEqual(moverMes(2026, 12, 1), { anio: 2027, mes: 1 });
  assert.deepEqual(moverMes(2026, 1, -1), { anio: 2025, mes: 12 });
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01");
});

test("Cargar ejemplo: 4 intervenciones y solo la terminada suma costos", () => {
  const ejemplo = ejemploDemo(HOY);
  assert.equal(ejemplo.intervenciones.length, 4);
  const intervenciones = ejemplo.intervenciones.map((i, n) => ({ ...i, id: `e${n}` }));
  const r = indicadoresDemo(FACHADAS_DEL_PLANO, intervenciones, ejemplo.evaluaciones, HOY);
  // La terminada es de Maestros Bodetek: sus 180.000 de mano de obra son Remuneración Bodetek,
  // que solo ven Gerente General y Administrador.
  assert.equal(r.costoTotal, 45_000);
  const conRem = indicadoresDemo(FACHADAS_DEL_PLANO, intervenciones, ejemplo.evaluaciones, HOY, [], { ver: true, real: new Map() });
  assert.equal(conRem.costoTotal, 225_000);
  const eventos = eventosCalendario(intervenciones, HOY);
  assert.ok(eventos.some((e) => e.situacion === "en_curso"));
  assert.ok(eventos.some((e) => e.situacion === "terminada"));
  assert.ok(proximosDias(eventos, HOY).length >= 3);
});

test("si no cabe todo, la atrasada se muestra antes que las terminadas", () => {
  const terminadas = Array.from({ length: 5 }, (_, k) =>
    intervencion({ id: `t${k}`, origen: "registrada", fechaInicio: "2026-11-30", fechaTermino: "2026-12-08" }),
  );
  const atrasada = intervencion({ id: "atr", fechaInicio: "2026-11-30", fechaTermino: "2026-12-01" });
  // Primera semana de diciembre, vista el 20 de diciembre: todo es pasado.
  const primeraSemana = semanasDelMes(2026, 12)[0];
  const r = segmentosSemana(primeraSemana, eventosCalendario([...terminadas, atrasada], "2026-12-20"), 4);
  assert.ok(r.segmentos.some((s) => s.evento.situacion === "atrasada"));
  assert.ok(r.ocultosPorDia.some((n) => n > 0));
});

test("vista año: puntitos del día (atrasado primero, terminado al final) y trabajos del mes", () => {
  const eventos = eventosCalendario(
    [
      intervencion({ id: "a", codigo: "F-01", tipos: ["pintura", "limpieza"], fechaInicio: "2026-11-28", fechaTermino: "2026-12-02", hecha: true }),
      intervencion({ id: "b", codigo: "F-02", origen: "programada", tipos: ["reparacion"], fechaInicio: "2026-12-01", fechaTermino: "2026-12-01" }),
      intervencion({ id: "c", codigo: "F-03", origen: "programada", tipos: ["limpieza"], fechaInicio: "2026-12-01", fechaTermino: "2026-12-05" }),
    ],
    HOY,
  );
  assert.deepEqual(marcasDelDia(eventos, "2026-12-01"), [
    { tipo: "reparacion", situacion: "atrasada" },
    { tipo: "limpieza", situacion: "vigente" },
    { tipo: "limpieza", situacion: "terminada" },
    { tipo: "pintura", situacion: "terminada" },
  ]);
  assert.deepEqual(marcasDelDia(eventos, "2026-12-10"), []);
  assert.equal(eventosDelMes(eventos, 2026, 11).length, 2, "solo F-01 (pintura y limpieza) toca noviembre");
  assert.equal(eventosDelMes(eventos, 2026, 12).length, 4);
  assert.equal(eventosDelMes(eventos, 2027, 1).length, 0);
});
