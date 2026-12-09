import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoGuardadoDe, origenDesdeEstado, validarEstadoEditado } from "@/lib/fachadas/vista/real";

const HOY = "2026-12-09";

test("editar: el formulario parte con el estado que tiene guardado", () => {
  for (const estado of ["programada", "en_ejecucion", "terminada"] as const) {
    const { origen, hecha } = origenDesdeEstado(estado);
    assert.equal(estadoGuardadoDe({ origen, hecha, fechaTermino: null }, HOY), estado);
  }
});

test("editar: terminada necesita fecha de término (no futura)", () => {
  assert.match(validarEstadoEditado("terminada", { fechaInicio: "2026-12-01", fechaTermino: null }, HOY) ?? "", /fecha de término/);
  assert.match(
    validarEstadoEditado("terminada", { fechaInicio: "2026-12-01", fechaTermino: "2026-12-20" }, HOY) ?? "",
    /futura/,
  );
  assert.equal(validarEstadoEditado("terminada", { fechaInicio: "2026-12-01", fechaTermino: HOY }, HOY), null);
});

test("editar: en curso no puede empezar en el futuro; programada acepta cualquier fecha", () => {
  assert.match(validarEstadoEditado("en_ejecucion", { fechaInicio: "2026-12-20", fechaTermino: null }, HOY) ?? "", /en curso/);
  assert.equal(validarEstadoEditado("en_ejecucion", { fechaInicio: "2026-12-01", fechaTermino: null }, HOY), null);
  assert.equal(validarEstadoEditado("programada", { fechaInicio: "2026-11-01", fechaTermino: null }, HOY), null);
});
