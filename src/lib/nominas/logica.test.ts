import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { construirIndice, ET, PASOS, pasosHechos, textoAviso } from "@/lib/nominas/logica";
import type { DatosNominas, Doc, Mov } from "@/lib/nominas/tipos";

const doc = (d: Partial<Doc>): Doc => ({
  id: "d1", p: "2026-12-2", orden: 1, estado: "Pendiente", sec: "spot", prov: "ACME", rut: "", tipo: "FACTURA", folio: "1", oc: "",
  fecha: "2026-12-20", vence: "", glosa: "tornillos", neto: 1000, iva: 190, bruto: 1190, nc: 0, cc: "GGCC", pm: "", cat: "", sub: "",
  rec: null, r1: "", r2: "", com: "", ok: {}, links: [], caja: null, ...d,
});
const mov = (m: Partial<Mov>): Mov => ({
  id: "m1", caja: 22, n: 1, fecha: "2026-12-10", doc: "", tipo: "BOLETA", empresa: "COPEC", glosa: "bencina", monto: 100, cc: "GGCC",
  cat: "", sub: "", rec: null, com: "", ok: {}, links: [], ...m,
});
const datos = (x: Partial<DatosNominas>): DatosNominas => ({
  quincenas: [{ id: "2026-12-1", estado: "revision" }, { id: "2026-12-2", estado: "preparacion" }, { id: "2026-11-2", estado: "historica" }],
  docs: [], movs: [], cajas: [{ n: 22, fecha: "2026-12-15", asignado: 500000, nombre: "", url: "" }], provs: [], reglas: [], obs: [], eventos: [],
  archivos: [], personas: [], ...x,
});

describe("nóminas: lógica de pantalla", () => {
  it("bloqueos por etapa según el papel", () => {
    const D = datos({});
    const pablo = construirIndice(D, "prepara"), cris = construirIndice(D, "gerente"), ve = construirIndice(D, "ve");
    assert.equal(pablo.cerrada("2026-12-2"), false);
    assert.equal(pablo.cerrada("2026-12-1"), true, "presentada: Pablo no edita");
    assert.equal(pablo.cerrada("2026-12-1", true), false, "pero sí comenta");
    assert.equal(cris.cerrada("2026-12-1"), false, "Cristóbal sí corrige en revisión");
    assert.equal(ve.cerrada("2026-12-2"), true, "quien solo ve no arma la nómina");
    assert.deepEqual(pablo.pers(), ["2026-12-2", "2026-12-1", "2026-11-2"]);
  });

  it("caja chica conectada: reparte por centro de costo y agrega los archivos subidos", () => {
    const D = datos({
      docs: [doc({ id: "c", tipo: "CAJA CHICA", prov: "CAJA CHICA PABLO RODRIGUEZ JARA", caja: 22, neto: 300, bruto: 300, iva: 0, cc: "" })],
      movs: [mov({ id: "m1", monto: 100, cc: "GGCC" }), mov({ id: "m2", n: 2, monto: 200, cc: "BODETEK" })],
      archivos: [{ id: "a1", objeto: "m1", nombre: "boleta.pdf" }],
    });
    const I = construirIndice(D, "prepara");
    assert.deepEqual(I.F.c!.split, { GGCC: 100, BODETEK: 200, "": 0 });
    assert.equal(I.M.m1!.p, "2026-12-2");
    assert.deepEqual(I.M.m1!.links, [{ t: "boleta.pdf", a: "a1" }]);
    assert.equal(I.parte([I.F.c!], "BODETEK"), 200);
  });

  it("aprobada = cerrada (los pagos se hacen fuera del software)", () => {
    const D = datos({ quincenas: [{ id: "2026-12-1", estado: "con_jessica" }] });
    for (const papel of ["prepara", "gerente"] as const) assert.equal(construirIndice(D, papel).cerrada("2026-12-1"), true, papel);
    assert.equal(ET[construirIndice(D, "gerente").etapa("2026-12-1")], "Aprobada");
    assert.equal(PASOS.length, 2);
  });

  it("pasos del flujo y textos de aviso", () => {
    const ev = (id: number, accion: "presentar" | "devolver_pablo" | "aprobar", nota = "") =>
      ({ id, p: "2026-12-1", accion, estado: "revision" as const, nota, total: null, documentos: null, por: null, en: "2026-12-22T15:00:00Z" });
    const h = pasosHechos([ev(1, "presentar"), ev(2, "devolver_pablo", "falta folio")], "2026-12-1");
    assert.equal(h.devuelta?.nota, "falta folio");
    assert.match(textoAviso("aprobar", "2026-12-1", "3 documentos").txt, /^Pablo, .*aprobó.*Quedó cerrada/);
    assert.equal(textoAviso("pagar", "2026-12-1", "x").txt, "", "ya no hay pasos de pago");
  });
});
