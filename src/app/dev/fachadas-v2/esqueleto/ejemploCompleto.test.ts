import { test } from "node:test";
import assert from "node:assert/strict";
import { FACHADAS_DEL_PLANO } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import { eventosCalendario, proximosDias, sumarDias } from "@/app/dev/fachadas-v2/esqueleto/calendario";
import { ejemploCompletoDemo, INICIO_EJEMPLO, REPARTO_EJEMPLO } from "@/app/dev/fachadas-v2/esqueleto/ejemploCompleto";
import { estadoFachadaDemo, estadoIntervencionDemo, indicadoresDemo } from "@/app/dev/fachadas-v2/esqueleto/logica";

for (const HOY of ["2026-12-03", "2027-01-20"]) {
  test(`ejemplo completo (${HOY}): el reparto de estados calza`, () => {
    const e = ejemploCompletoDemo(HOY);
    const conteo: Record<string, number> = {};
    const porSitio: Record<number, Set<string>> = { 1: new Set(), 2: new Set() };
    for (const f of FACHADAS_DEL_PLANO) {
      const estado = estadoFachadaDemo(f, e.intervenciones, e.evaluaciones[f.codigo] ?? null, HOY);
      conteo[estado] = (conteo[estado] ?? 0) + 1;
      porSitio[f.sitio].add(estado);
    }
    assert.deepEqual(conteo, { ...REPARTO_EJEMPLO });
    assert.ok(porSitio[1].size >= 4 && porSitio[2].size >= 3, "colorido en ambos sitios");
  });
}

test("ejemplo completo: intervenciones, fechas, tipos, ejecutores y costos razonables", () => {
  const HOY = "2026-12-03";
  const e = ejemploCompletoDemo(HOY);
  const tipos = new Set(e.intervenciones.flatMap((i) => i.tipos));
  assert.deepEqual([...tipos].sort(), ["hojalateria", "limpieza", "pintura", "reparacion"]);
  assert.deepEqual(new Set(e.intervenciones.map((i) => i.ejecutor)).size, 2);
  for (const i of e.intervenciones) {
    assert.ok(i.fechaInicio >= INICIO_EJEMPLO, `${i.codigo} empieza ${i.fechaInicio}`);
    if (i.origen === "registrada") assert.ok(i.fechaInicio <= HOY, `${i.codigo}: registrada con fecha futura`);
    assert.ok(i.fechaInicio <= sumarDias(HOY, 60), `${i.codigo} dentro de 2 meses`);
    assert.ok(i.costoManoObra >= 90_000 && i.costoManoObra <= 8_000_000, `${i.codigo} MO ${i.costoManoObra}`);
    assert.ok(i.costoMateriales >= 15_000 && i.costoMateriales <= 3_000_000);
    assert.ok(i.nota.length > 0);
    if (i.fechaTermino) assert.ok(i.fechaTermino >= i.fechaInicio);
  }
  const terminadas = e.intervenciones.filter((i) => estadoIntervencionDemo(i, HOY) === "terminada");
  assert.ok(terminadas.length >= 30, `terminadas: ${terminadas.length}`);
  const ind = indicadoresDemo(FACHADAS_DEL_PLANO, e.intervenciones, e.evaluaciones, HOY);
  assert.equal(ind.intervenidas, 25);
  assert.ok(ind.costoTotal > 10_000_000);
  assert.ok(ind.costoPorM2 != null && ind.costoPorM2 > 1_000 && ind.costoPorM2 < 20_000, `costo/m² ${ind.costoPorM2}`);
});

test("ejemplo completo: calendario con terminadas, atrasadas y varias programadas; fotos y documentos", () => {
  const HOY = "2026-12-03";
  const e = ejemploCompletoDemo(HOY);
  const eventos = eventosCalendario(e.intervenciones, HOY);
  const cuenta = (s: string) => eventos.filter((v) => v.situacion === s).length;
  assert.ok(cuenta("terminada") >= 30);
  assert.ok(cuenta("atrasada") >= 2);
  assert.ok(cuenta("programada") >= 10);
  assert.ok(cuenta("en_curso") >= 5);
  const proximos2Meses = eventos.filter((v) => v.situacion === "programada" && v.desde <= sumarDias(HOY, 60));
  assert.ok(proximos2Meses.length >= 10);
  assert.ok(proximosDias(eventos, HOY).length >= 8);
  assert.ok(e.intervenciones.some((i) => i.origen === "programada" && i.hecha), "hay programadas marcadas como hechas");
  assert.ok(e.archivos.some((a) => a.momento === "antes") && e.archivos.some((a) => a.momento === "despues"));
  assert.ok(e.documentos.length >= 6);
  // Mismo ejemplo cada vez.
  assert.deepEqual(ejemploCompletoDemo(HOY), e);
});
