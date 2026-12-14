/**
 * Liquidaciones por trabajador (pedido de Cristóbal, 2026-12-15):
 *   monto en la intervención = liquidación ÷ horas del mes × horas en la intervención.
 *   Sin horas: estimado escrito a mano. Con horas de solo algunos maestros: real + "revisar si faltan horas".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { IntervencionDemo } from "@/lib/fachadas/vista/logica";
import {
  avisoFaltanHoras,
  erroresLiquidacion,
  erroresMaestro,
  MAESTRO_REMUNERACION_ANTIGUA,
  maestrosSinHoras,
  mesesContadosDosVeces,
  mesesIntervencion,
  opcionesRemuneracion,
  type HorasIntervencion,
  type RemuneracionMes,
} from "@/lib/fachadas/vista/planillaCostos";
import { remuneracionIntervencion } from "@/lib/fachadas/vista/costos";
import { conManoObra } from "@/lib/fachadas/vista/real";

function int(p: Partial<IntervencionDemo> = {}): IntervencionDemo {
  return {
    id: "i1",
    codigo: "F-40",
    origen: "registrada",
    hecha: false,
    tipos: ["pintura"],
    fechaInicio: "2026-11-02",
    fechaTermino: "2026-11-06",
    ejecutor: "maestros_bodetek",
    costoManoObra: 500_000,
    costoMateriales: 0,
    nota: "",
    proveedorId: null,
    m2Trabajados: null,
    ...p,
  };
}

const MAESTROS = [
  { id: "juan", nombre: "Juan Soto" },
  { id: "pedro", nombre: "Pedro Díaz" },
  { id: "ant", nombre: MAESTRO_REMUNERACION_ANTIGUA },
];
const liq = (id: string, maestroId: string, mes: string, monto: number, horas: number): RemuneracionMes => ({
  id,
  maestroId,
  mes,
  montoTotal: monto,
  horasTotales: horas,
  nota: null,
});
const LIQ = [liq("lj", "juan", "2026-11", 1_000_000, 200), liq("lp", "pedro", "2026-11", 800_000, 160)];
const h = (id: string, remuneracionId: string, horas: number, intervencionId = "i1"): HorasIntervencion => ({
  id,
  remuneracionId,
  intervencionId,
  horas,
});

test("reparto: (liquidación ÷ horas del mes) × horas en la intervención, sumando maestros", () => {
  const horas = [h("h1", "lj", 20), h("h2", "lp", 16)];
  const op = opcionesRemuneracion({ remuneraciones: LIQ, horas, intervenciones: [int()], maestros: MAESTROS }, true);
  // 1.000.000/200×20 = 100.000 ; 800.000/160×16 = 80.000
  assert.equal(op.real.get("i1"), 180_000);
  assert.match(op.detalles?.get("i1") ?? "", /Juan Soto 20 h .*Pedro Díaz 16 h/);
  assert.deepEqual(remuneracionIntervencion(int(), op).origen, "real");
});

test("sin horas: estimado escrito a mano; con horas de algunos: real y aviso", () => {
  const sin = opcionesRemuneracion({ remuneraciones: LIQ, horas: [], intervenciones: [int()], maestros: MAESTROS }, true);
  const r = remuneracionIntervencion(int(), sin);
  assert.equal(r.origen, "estimado");
  assert.equal(r.monto, 500_000);

  const horas = [h("h1", "lj", 20)];
  const aviso = avisoFaltanHoras(int(), LIQ, horas, MAESTROS);
  assert.match(aviso ?? "", /^Revisar si faltan horas: hay horas de Juan Soto/);
  const op = opcionesRemuneracion({ remuneraciones: LIQ, horas, intervenciones: [int()], maestros: MAESTROS }, true);
  const real = remuneracionIntervencion(int(), op);
  assert.equal(real.origen, "real");
  assert.equal(real.monto, 100_000);
  assert.ok(real.aviso);
});

test("aviso por mes sin horas cuando la intervención cruza meses", () => {
  const i = int({ fechaInicio: "2026-11-25", fechaTermino: "2026-12-03", costoManoObra: 0 });
  assert.deepEqual(mesesIntervencion(i), ["2026-11", "2026-12"]);
  assert.match(avisoFaltanHoras(i, LIQ, [h("h1", "lj", 20)], MAESTROS) ?? "", /sin horas en/);
  assert.equal(avisoFaltanHoras(i, LIQ, [], MAESTROS), null);
});

test("quien no es Gerente General ni Administrador no recibe montos ni avisos", () => {
  const op = opcionesRemuneracion({ remuneraciones: LIQ, horas: [h("h1", "lj", 20)], intervenciones: [int()] }, false);
  assert.equal(op.real.size, 0);
  assert.equal(remuneracionIntervencion(int(), op).monto, 0);
});

test("validaciones de liquidación y maestro", () => {
  assert.deepEqual(erroresLiquidacion({ maestroId: "juan", mes: "2026-12", montoTotal: 900_000, horasTotales: 180 }, LIQ), []);
  assert.deepEqual(
    erroresLiquidacion({ maestroId: "juan", mes: "2026-11", montoTotal: 900_000, horasTotales: 180 }, LIQ),
    ["Ese maestro ya tiene liquidación en ese mes."],
  );
  assert.equal(erroresLiquidacion({ maestroId: "juan", mes: "2026-11", montoTotal: 1, horasTotales: 1 }, LIQ, "lj").length, 0);
  assert.equal(erroresLiquidacion({ maestroId: null, mes: "", montoTotal: 0, horasTotales: 0 }).length, 4);
  assert.deepEqual(erroresMaestro(" juan soto ", MAESTROS), ["Ya hay un maestro con ese nombre."]);
  assert.deepEqual(erroresMaestro("Juan Soto", MAESTROS, "juan"), []);
  assert.deepEqual(erroresMaestro("  "), ["Escribe el nombre del maestro."]);
});

test("meses contados dos veces (antigua + por maestro) y Maestros sin horas", () => {
  const todas = [...LIQ, liq("la", "ant", "2026-11", 3_000_000, 700), liq("lb", "ant", "2026-10", 3_000_000, 700)];
  assert.deepEqual(mesesContadosDosVeces(todas, MAESTROS), ["2026-11"]);
  const lista = maestrosSinHoras(
    [int(), int({ id: "i2" }), int({ id: "i3", ejecutor: "proveedor_externo" })],
    [h("h1", "lj", 4)],
  );
  assert.deepEqual(lista.map((i) => i.id), ["i2"]);
});

test("mano de obra oculta: no se muestra ni se cuenta, pero se sabe que hay algo escrito", () => {
  const [a, b, c] = conManoObra(
    [int(), int({ id: "i2", ejecutor: "proveedor_externo" }), int({ id: "i3" })],
    [
      { intervencion_id: "i1", costo_mano_obra: null, oculto: true, tiene_monto: true },
      { intervencion_id: "i2", costo_mano_obra: "900000", oculto: false, tiene_monto: true },
    ],
  );
  assert.equal(a.costoManoObra, 0);
  assert.equal(a.costoManoObraOculto, true);
  assert.equal(a.tieneManoObraEscrita, true);
  assert.equal(b.costoManoObra, 900_000);
  assert.equal(b.costoManoObraOculto, undefined);
  assert.equal(c.costoManoObra, 0);
});
