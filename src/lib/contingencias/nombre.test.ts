import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nombreContingencia } from "@/lib/contingencias/nombre";

describe("nombreContingencia", () => {
  it("usa la subcategoría, el mes y el año", () => {
    assert.equal(nombreContingencia("Lluvias", "2026-08-16", []), "Lluvias · Agosto 2026");
    assert.equal(nombreContingencia("Robos", "2027-03-02", []), "Robos · Marzo 2027");
  });

  it("si ya hay una ese mes, agrega el día", () => {
    assert.equal(
      nombreContingencia("Lluvias", "2026-08-28", ["Lluvias · Agosto 2026"]),
      "Lluvias · 28 de agosto 2026",
    );
  });

  it("si también coincide el día, agrega un número", () => {
    const existentes = ["Lluvias · Agosto 2026", "Lluvias · 16 de agosto 2026"];
    assert.equal(nombreContingencia("Lluvias", "2026-08-16", existentes), "Lluvias · 16 de agosto 2026 (2)");
    assert.equal(
      nombreContingencia("Lluvias", "2026-08-16", [...existentes, "Lluvias · 16 de agosto 2026 (2)"]),
      "Lluvias · 16 de agosto 2026 (3)",
    );
  });

  it("no le afectan mayúsculas ni espacios de los nombres existentes", () => {
    assert.equal(
      nombreContingencia("Lluvias", "2026-08-20", ["  lluvias · agosto 2026 "]),
      "Lluvias · 20 de agosto 2026",
    );
  });

  it("una subcategoría nueva arranca con el nombre por mes", () => {
    assert.equal(nombreContingencia("Sismos", "2026-08-16", ["Lluvias · Agosto 2026"]), "Sismos · Agosto 2026");
  });

  it("sin fecha válida, solo la subcategoría", () => {
    assert.equal(nombreContingencia("Lluvias", "", []), "Lluvias");
  });
});
