import { test } from "node:test";
import assert from "node:assert/strict";
import { tipoSugerido } from "@/lib/fachadas/vista/costos";
import { esFaltaNotaDocumentos } from "@/lib/fachadas/vista/cargarReal";
import { aDocumentos, aDocumentosCosto, type FilaDocumentoDb } from "@/lib/fachadas/vista/real";
import type { IntervencionDemo } from "@/lib/fachadas/vista/logica";

const intervencion: IntervencionDemo = {
  id: "i1",
  codigo: "F-18",
  origen: "registrada",
  hecha: false,
  tipos: ["pintura"],
  fechaInicio: "2026-12-01",
  fechaTermino: null,
  ejecutor: "maestros_bodetek",
  costoManoObra: 0,
  costoMateriales: 0,
  nota: "",
};
const fila = (nota?: string | null): FilaDocumentoDb => ({
  id: "d1",
  intervencion_id: "i1",
  tipo_documento: "factura",
  categoria: "materiales",
  archivo_key: null,
  archivo_nombre: "f.pdf",
  fecha: "2026-12-03",
  created_at: "2026-12-03T10:00:00Z",
  estado: "pagada",
  valor_neto: 500000,
  nota,
});
const url = () => null;

test("nota: se ve en el documento (intervención y sección Documentos)", () => {
  const texto = "Incluye materiales de F-18 y F-19: $300.000 para F-18 y $200.000 para F-19";
  assert.equal(aDocumentosCosto([fila(texto)], [intervencion], url)[0].nota, texto);
  assert.equal(aDocumentos([fila(texto)], [intervencion], url)[0].nota, texto);
});

test("nota: vacía o sin el SQL aplicado queda en null", () => {
  assert.equal(aDocumentosCosto([fila("   ")], [intervencion], url)[0].nota, null);
  assert.equal(aDocumentosCosto([fila(undefined)], [intervencion], url)[0].nota, null);
});

test("nota: reconoce el error de columna faltante (SQL sin aplicar)", () => {
  assert.equal(esFaltaNotaDocumentos("column fachada_documentos.nota does not exist"), true);
  assert.equal(esFaltaNotaDocumentos("permission denied"), false);
});

test("cotización no se sugiere para materiales ni hojalatería", () => {
  assert.equal(tipoSugerido("mano_de_obra"), "cotizacion");
  assert.equal(tipoSugerido("materiales"), "factura");
  assert.equal(tipoSugerido("hojalateria"), "factura");
});
