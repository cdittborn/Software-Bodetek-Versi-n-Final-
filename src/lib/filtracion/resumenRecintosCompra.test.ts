import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resumenRecintosCompra } from "@/lib/filtracion/materiales";

const proyectos = ["a", "b", "c", "d"].map((id) => ({ id, etiqueta: `Recinto ${id.toUpperCase()}` }));
const etiqueta = (id: string) => proyectos.find((p) => p.id === id)?.etiqueta ?? id;

describe("resumenRecintosCompra", () => {
  it("si va a todos los recintos del evento, lo dice", () => {
    const r = resumenRecintosCompra(["d", "c", "b", "a"], proyectos, etiqueta);
    assert.equal(r.todos, true);
    assert.equal(r.total, 4);
  });
  it("si son varios, muestra 2 y cuenta el resto", () => {
    const r = resumenRecintosCompra(["a", "b", "c"], proyectos, etiqueta);
    assert.deepEqual([r.todos, r.primeros, r.resto], [false, ["Recinto A", "Recinto B"], 1]);
    assert.equal(r.lista.length, 3);
  });
  it("uno o dos: sin '+N más'; repetidos no cuentan dos veces", () => {
    const r = resumenRecintosCompra(["a", "a"], proyectos, etiqueta);
    assert.deepEqual([r.total, r.resto, r.todos], [1, 0, false]);
  });
});
