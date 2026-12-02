import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { borradorDemo, fuenteDemo, marcasDemo, previewsDemo } from "@/lib/informe-seguro/demo-datos";
import { datosPdfRecintos, nombreArchivoPdfRecintos } from "@/lib/informe-seguro/pdfRecintos";

describe("datos del PDF de recintos (lo que ve el liquidador)", () => {
  const d = datosPdfRecintos(fuenteDemo, borradorDemo, previewsDemo);

  it("solo recintos validados, con zonas y textos pasados al informe", () => {
    const validados = borradorDemo.recintos.filter((r) => r.descripcionValidada).length;
    assert.equal(d.recintos.length, validados);
    const r = d.recintos[0]!;
    assert.ok(r.titulo.startsWith("1B"));
    assert.ok(r.zonas.length > 0);
    assert.ok(r.textos.every((t) => t.texto.length > 0));
    assert.ok(!JSON.stringify(d).includes("NOTA-INTERNA"), "no lleva notas internas");
  });

  it("solo las fotos elegidas, separadas en ANTES y DESPUÉS; el video lleva su miniatura", () => {
    const r = d.recintos[0]!;
    const elegidas = new Set(borradorDemo.media.filter((m) => m.incluido).map((m) => m.trabajoMediaId));
    for (const a of [...r.antes, ...r.despues]) assert.ok(elegidas.has(a.id));
    const video = [...r.antes, ...r.despues].find((a) => a.video);
    if (video) assert.equal(video.url, previewsDemo["demo/video-thumb"] ?? null);
  });

  it("portada con el nombre del evento y las fechas", () => {
    assert.equal(d.nombreEvento, borradorDemo.encabezado.nombreEvento);
    assert.equal(d.fechaEvento, borradorDemo.encabezado.fechaEvento);
  });

  it("nombre de archivo sin tildes ni espacios", () => {
    assert.equal(nombreArchivoPdfRecintos("Lluvias · Agosto 2026", true), "informe-seguro-lluvias-agosto-2026-completo.pdf");
  });
});

describe("PDF con marcas 'No incluido en su inspección'", () => {
  it("sin marcas, no hay aviso ni etiquetas", () => {
    const d = datosPdfRecintos(fuenteDemo, borradorDemo, previewsDemo);
    assert.equal(d.avisoFaltantes, null);
    assert.ok(d.recintos.every((r) => !r.faltante));
  });

  it("solo las confirmadas: aviso en la portada, etiqueta en el recinto y en la zona", () => {
    const d = datosPdfRecintos(fuenteDemo, borradorDemo, previewsDemo, marcasDemo);
    const confirmadasZona = marcasDemo.filter((m) => m.zona && !m.porRevisar);
    const marcadas = d.recintos.flatMap((r) => r.textos.filter((t) => t.faltante));
    assert.ok(d.avisoFaltantes);
    assert.ok(marcadas.length > 0 && marcadas.length <= confirmadasZona.length);
    assert.match(d.avisoFaltantes!.texto, /no aparecen? en su inspección/);
    assert.ok(d.recintos.some((r) => r.faltante?.includes("solo con fotos")));
  });
});
