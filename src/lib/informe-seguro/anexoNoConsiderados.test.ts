import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { borradorDemo, fuenteDemo } from "@/lib/informe-seguro/demo-datos";
import type { MarcaLiquidador } from "@/lib/informe-seguro/marcasLiquidador";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";
import { datosAnexo, fotoDeZona, nombreArchivoAnexo } from "@/lib/informe-seguro/anexoNoConsiderados";

const validado = fuenteDemo.find((p) =>
  borradorDemo.recintos.some((r) => r.trabajoId === p.trabajoId && r.descripcionValidada),
)!;
const conTexto = (tipo: string) =>
  borradorDemo.subproyectos.some((s) => s.trabajoId === validado.trabajoId && s.tipo === tipo && s.descripcionSeguro.trim());
const zona = validado.subproyectos.find((s) => conTexto(s.tipo))!.tipo;
const noValidado = fuenteDemo.find((p) => !borradorDemo.recintos.some((r) => r.trabajoId === p.trabajoId && r.descripcionValidada));

const zonaMarca = (trabajoId: string, z = zona, porRevisar = false): MarcaLiquidador => ({
  trabajoId, zona: z, motivo: "zona_no_anotada", porRevisar,
});

describe("anexo de daños no considerados", () => {
  it("sin marcas no hay nada", () => {
    const d = datosAnexo(fuenteDemo, borradorDemo, null);
    assert.equal(d.hay, false);
    assert.deepEqual(d.resumen, { noLevantados: 0, soloFotos: 0, zonasNoAnotadas: 0 });
  });

  it("una zona no anotada de un recinto inspeccionado va a la tabla, con su texto del informe", () => {
    const d = datosAnexo(fuenteDemo, borradorDemo, [zonaMarca(validado.trabajoId)]);
    assert.equal(d.zonas.length, 1);
    assert.equal(d.resumen.zonasNoAnotadas, 1);
    const z = d.zonas[0]!;
    assert.equal(z.zona, zona);
    assert.ok(z.texto.length > 0);
    assert.ok(z.recinto.startsWith(validado.recintoCodigo));
  });

  it("con marca de recinto, sus zonas van en su sección (no levantado / solo fotos) y no en la tabla", () => {
    const noLev = datosAnexo(fuenteDemo, borradorDemo, [
      { trabajoId: validado.trabajoId, zona: null, motivo: "no_levantado", porRevisar: false },
      zonaMarca(validado.trabajoId),
    ]);
    assert.equal(noLev.noLevantados.length, 1);
    assert.equal(noLev.noLevantados[0]!.zonas.length, 1);
    assert.equal(noLev.zonas.length, 0);
    assert.deepEqual(noLev.resumen, { noLevantados: 1, soloFotos: 0, zonasNoAnotadas: 0 });

    const fotos = datosAnexo(fuenteDemo, borradorDemo, [
      { trabajoId: validado.trabajoId, zona: null, motivo: "solo_fotos", porRevisar: false },
    ]);
    assert.equal(fotos.soloFotos.length, 1);
    assert.equal(fotos.soloFotos[0]!.zonas.length, 0, "sin zonas marcadas, el recinto va sin zonas");
  });

  it("solo marcas confirmadas, recintos validados y zonas con texto en el informe", () => {
    assert.equal(datosAnexo(fuenteDemo, borradorDemo, [zonaMarca(validado.trabajoId, zona, true)]).hay, false, "por revisar");
    if (noValidado) {
      const z = noValidado.subproyectos[0]!.tipo;
      assert.equal(datosAnexo(fuenteDemo, borradorDemo, [zonaMarca(noValidado.trabajoId, z)]).hay, false, "sin validar");
    }
    const sinTexto: BorradorInforme = {
      ...borradorDemo,
      subproyectos: borradorDemo.subproyectos.map((s) => (s.trabajoId === validado.trabajoId && s.tipo === zona ? { ...s, descripcionSeguro: "" } : s)),
    };
    assert.equal(datosAnexo(fuenteDemo, sinTexto, [zonaMarca(validado.trabajoId)]).zonas.length, 0, "sin texto");
  });

  it("fotos: ANTES de la zona y, al lado, DESPUÉS; solo las elegidas para el informe", () => {
    const d = datosAnexo(fuenteDemo, borradorDemo, [zonaMarca(validado.trabajoId)]);
    const z = d.zonas[0]!;
    const elegidas = new Set(borradorDemo.media.filter((m) => m.incluido).map((m) => m.trabajoMediaId));
    for (const f of [z.antes, z.despues]) if (f) assert.ok(elegidas.has(f.id));
    assert.ok(z.antes || z.despues, "la zona del demo tiene al menos una foto");
  });

  it("si ninguna foto tiene la zona, usa las del recinto", () => {
    const sinZona = { ...validado, media: validado.media.map((m) => ({ ...m, problemaTipo: null })) };
    const conAntes = sinZona.media.find((m) => borradorDemo.media.some((x) => x.trabajoMediaId === m.id && x.incluido) && m.momento === "antes");
    if (conAntes) assert.ok(fotoDeZona(sinZona, borradorDemo, zona, "antes"));
  });

  it("nombre del archivo sin tildes", () => {
    assert.equal(nombreArchivoAnexo("Lluvias · Agosto 2026"), "anexo-danos-no-considerados-lluvias-agosto-2026.pdf");
  });
});
