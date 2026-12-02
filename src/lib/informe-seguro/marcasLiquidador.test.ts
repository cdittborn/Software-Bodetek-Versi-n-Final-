import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { borradorDemo, fuenteDemo } from "@/lib/informe-seguro/demo-datos";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";
import {
  aplicarCambioMarca,
  etiquetaRecinto,
  marcasConfirmadas,
  puntosFaltantes,
  puntosPorRecinto,
  recintoConFaltante,
  resolverMarcasIniciales,
  textoAviso,
  type MarcaLiquidador,
} from "@/lib/informe-seguro/marcasLiquidador";

// Un recinto validado con al menos una zona con texto en el informe.
const validado = fuenteDemo.find((p) =>
  borradorDemo.recintos.some((r) => r.trabajoId === p.trabajoId && r.descripcionValidada),
)!;
const zonaConTexto = validado.subproyectos.find((s) =>
  borradorDemo.subproyectos.some((x) => x.trabajoId === validado.trabajoId && x.tipo === s.tipo && x.descripcionSeguro.trim()),
)!.tipo;

function con(marcas: MarcaLiquidador[], b: BorradorInforme = borradorDemo) {
  return puntosFaltantes(fuenteDemo, b, marcas);
}

describe("marcas 'No incluido en su inspección'", () => {
  const marca: MarcaLiquidador = { trabajoId: validado.trabajoId, zona: zonaConTexto, motivo: "zona_no_anotada", porRevisar: false };

  it("una zona marcada, confirmada, de un recinto validado y con texto: el liquidador la ve", () => {
    const p = con([marca]);
    assert.equal(p.length, 1);
    assert.equal(p[0]!.visible, true);
    assert.equal(puntosPorRecinto(p, true).get(validado.trabajoId), 1);
    assert.equal(recintoConFaltante(validado.trabajoId, p, [marca], true), true);
  });

  it("por revisar: se ve en la edición, no en el liquidador", () => {
    const m = { ...marca, porRevisar: true };
    const p = con([m]);
    assert.equal(p[0]!.visible, false);
    assert.equal(p[0]!.motivoOculta, "por_revisar");
    assert.equal(puntosPorRecinto(p, true).get(validado.trabajoId), undefined);
    assert.equal(puntosPorRecinto(p, false).get(validado.trabajoId), 1);
    assert.deepEqual(marcasConfirmadas([m]), []);
  });

  it("recinto sin validar o zona sin texto en el informe: el liquidador no la ve", () => {
    const sinValidar: BorradorInforme = {
      ...borradorDemo,
      recintos: borradorDemo.recintos.map((r) => ({ ...r, descripcionValidada: false })),
    };
    assert.equal(con([marca], sinValidar)[0]!.motivoOculta, "sin_validar");
    const sinTexto: BorradorInforme = {
      ...borradorDemo,
      subproyectos: borradorDemo.subproyectos.map((s) => ({ ...s, descripcionSeguro: "" })),
    };
    assert.equal(con([marca], sinTexto)[0]!.motivoOculta, "sin_texto");
  });

  it("marca de recinto: etiqueta con el motivo; si no, cuántas zonas", () => {
    const r: MarcaLiquidador = { trabajoId: "t", zona: null, motivo: "solo_fotos", porRevisar: false };
    assert.equal(etiquetaRecinto([r], "t", 3), "No incluido en su inspección · Inspeccionado solo con fotos");
    assert.equal(etiquetaRecinto([], "t", 2), "No incluido en su inspección · 2 zonas");
    assert.equal(etiquetaRecinto([], "t", 0), null);
    assert.equal(textoAviso(1), "1 punto levantado por Bodetek no aparece en su inspección.");
    assert.equal(textoAviso(21), "21 puntos levantados por Bodetek no aparecen en su inspección.");
  });

  it("poner, quitar y confirmar marcas", () => {
    let m = aplicarCambioMarca([], { tipo: "zona", trabajoId: "t", zona: "cielo", marcada: true });
    assert.equal(m.length, 1);
    m = aplicarCambioMarca(m, { tipo: "recinto", trabajoId: "t", motivo: "no_levantado" });
    assert.equal(m.length, 2);
    m = aplicarCambioMarca(m, { tipo: "recinto", trabajoId: "t", motivo: "solo_fotos" });
    assert.equal(m.filter((x) => x.zona === null).length, 1);
    m = aplicarCambioMarca(m, { tipo: "zona", trabajoId: "t", zona: "cielo", marcada: false });
    assert.deepEqual(m.map((x) => x.zona), [null]);
    const revisar: MarcaLiquidador[] = [{ trabajoId: "t", zona: "techumbre", motivo: "zona_no_anotada", porRevisar: true }];
    assert.equal(aplicarCambioMarca(revisar, { tipo: "confirmar", trabajoId: "t", zona: "techumbre" })[0]!.porRevisar, false);
  });

  it("la lista inicial se cruza por código, y por arrendatario si el código se repite", () => {
    const a = { ...validado, trabajoId: "a", recintoCodigo: "LOCAL 4", arrendatario: "WURTH LTDA." };
    const b = { ...validado, trabajoId: "b", recintoCodigo: "LOCAL 4", arrendatario: "CASA ROSSIER" };
    const c = { ...validado, trabajoId: "c", recintoCodigo: "BAÑO ADMINISTRACION", arrendatario: "" };
    const { marcas, sinRecinto } = resolverMarcasIniciales([a, b, c], [
      { codigo: "Local 4", arrendatario: "Casa Rossier", zona: "techumbre", motivo: "zona_no_anotada", porRevisar: true },
      { codigo: "BAÑO ADMINISTRACION", arrendatario: null, zona: "electrico", motivo: "zona_no_anotada" },
      { codigo: "9", arrendatario: "X", zona: null, motivo: "no_levantado" },
    ]);
    assert.deepEqual(marcas.map((m) => [m.trabajoId, m.zona, m.porRevisar]), [
      ["b", "techumbre", true],
      ["c", "electrico", false],
    ]);
    assert.equal(sinRecinto.length, 1);
  });
});

describe("la app y el SQL de las marcas calzan", () => {
  const sinCR = (t: string) => t.split("\r").join("");
  const migracion = sinCR(readFileSync("supabase/migrations/20261202120000_informe_marcas_liquidador.sql", "utf8"));

  it("el archivo para el editor de Supabase trae la migración idéntica, entre BEGIN y COMMIT", () => {
    const editor = sinCR(readFileSync("scripts/aplicar-marcas-liquidador-editor-supabase.sql", "utf8"));
    assert.ok(editor.includes(migracion.trim()), "regenera scripts/aplicar-marcas-liquidador-editor-supabase.sql");
    assert.match(editor, /^BEGIN;$/m);
    assert.match(editor, /^COMMIT;$/m);
  });

  it("las columnas que lee y escribe la app existen en la migración", () => {
    for (const col of ["informe_id", "trabajo_id", "tipo_problema", "motivo", "por_revisar"]) {
      assert.match(migracion, new RegExp(`\\b${col}\\b`), col);
    }
    for (const m of ["no_levantado", "solo_fotos", "zona_no_anotada"]) assert.ok(migracion.includes(`'${m}'`), m);
  });
});
