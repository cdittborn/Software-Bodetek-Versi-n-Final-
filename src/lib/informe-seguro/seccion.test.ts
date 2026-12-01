import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { borradorDemo, fuenteDemo } from "@/lib/informe-seguro/demo-datos";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";
import { mediaEnSeccion, resumenPantalla, seccionDe } from "@/lib/informe-seguro/vista";

const recinto = fuenteDemo.find((p) => p.media.some((m) => m.momento === "despues"))!;
const despues = recinto.media.find((m) => m.momento === "despues")!;

function con(seccion: "antes" | "despues" | undefined, incluido = true): BorradorInforme {
  return {
    ...borradorDemo,
    media: borradorDemo.media.map((m) => (m.trabajoMediaId === despues.id ? { ...m, incluido, seccion } : m)),
  };
}

describe("sección del informe (ANTES / DESPUÉS) elegida en el informe", () => {
  it("sin elegir, va donde se subió en Lluvias (igual que hoy)", () => {
    assert.equal(seccionDe(con(undefined), despues), "despues");
    assert.equal(mediaEnSeccion(con(undefined), despues, "despues"), true);
  });

  it("si se elige ANTES, va solo en ANTES (nunca en las dos)", () => {
    const b = con("antes");
    assert.equal(seccionDe(b, despues), "antes");
    assert.equal(mediaEnSeccion(b, despues, "antes"), true);
    assert.equal(mediaEnSeccion(b, despues, "despues"), false);
  });

  it("fuera del informe no está en ninguna sección", () => {
    const b = con("antes", false);
    assert.equal(mediaEnSeccion(b, despues, "antes"), false);
    assert.equal(mediaEnSeccion(b, despues, "despues"), false);
  });

  it("el resumen 'con fotos de después' usa la sección elegida", () => {
    const soloEsta: BorradorInforme = {
      ...borradorDemo,
      media: borradorDemo.media.map((m) => ({ ...m, incluido: m.trabajoMediaId === despues.id })),
    };
    assert.equal(resumenPantalla(fuenteDemo, soloEsta).conDespues, 1);
    const movida: BorradorInforme = {
      ...soloEsta,
      media: soloEsta.media.map((m) => (m.trabajoMediaId === despues.id ? { ...m, seccion: "antes" } : m)),
    };
    assert.equal(resumenPantalla(fuenteDemo, movida).conDespues, 0);
  });
});

describe("guardar la sección elegida", () => {
  it("cambiar solo la sección (ANTES ↔ DESPUÉS) cuenta como cambio del recinto", async () => {
    const { firmaRecinto } = await import("@/lib/informe-seguro/parcial");
    const id = recinto.trabajoId;
    assert.notEqual(firmaRecinto(fuenteDemo, con("antes"), id), firmaRecinto(fuenteDemo, con("despues"), id));
    assert.equal(firmaRecinto(fuenteDemo, con("despues"), id), firmaRecinto(fuenteDemo, con("despues"), id));
  });
});
