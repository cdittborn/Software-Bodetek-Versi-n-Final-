import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ejemploPortico, PORTICO_VACIO } from "@/lib/portico/ejemplo";
import {
  cambiarMomento,
  costoIntervencion,
  eventosPortico,
  historial,
  moverFoto,
  proximasMantenciones,
  proximosDias,
  resumenCostos,
  situacionIntervencion,
  sumarMeses,
  type FotoPortico,
  type IntervencionPortico,
} from "@/lib/portico/logica";

const HOY = "2026-12-17";

function intervencion(parcial: Partial<IntervencionPortico>): IntervencionPortico {
  return {
    id: "i",
    tipos: ["limpieza"],
    partes: ["estructura"],
    fechaInicio: "2026-01-10",
    fechaTermino: "2026-01-10",
    estado: "terminada",
    ejecutor: "proveedor",
    proveedor: "X",
    maestros: null,
    manoObra: null,
    costoEstimado: null,
    descripcion: "",
    ...parcial,
  };
}

describe("pórtico: fechas", () => {
  it("suma meses y ajusta al último día del mes", () => {
    assert.equal(sumarMeses("2026-01-31", 1), "2026-02-28");
    assert.equal(sumarMeses("2026-06-15", 6), "2026-12-15");
    assert.equal(sumarMeses("2026-03-10", -3), "2025-12-10");
  });
});

describe("pórtico: situación de un trabajo", () => {
  it("terminada, atrasada, en curso y programada", () => {
    assert.equal(situacionIntervencion(intervencion({ estado: "terminada", fechaInicio: "2027-01-01" }), HOY), "terminada");
    assert.equal(
      situacionIntervencion(intervencion({ estado: "programada", fechaInicio: "2026-12-01", fechaTermino: "2026-12-05" }), HOY),
      "atrasada",
    );
    assert.equal(
      situacionIntervencion(intervencion({ estado: "programada", fechaInicio: "2026-12-15", fechaTermino: "2026-12-20" }), HOY),
      "en_curso",
    );
    assert.equal(
      situacionIntervencion(intervencion({ estado: "programada", fechaInicio: "2027-01-05", fechaTermino: null }), HOY),
      "programada",
    );
  });
});

describe("pórtico: costos", () => {
  it("costo real = facturas + boletas + mano de obra; la cotización solo es estimado", () => {
    const i = intervencion({ id: "a", ejecutor: "maestros", manoObra: 50_000 });
    const docs = [
      { id: "1", intervencionId: "a", tipo: "cotizacion" as const, numero: "", fecha: HOY, monto: 999, nota: "", archivoNombre: null, archivoUrl: null },
      { id: "2", intervencionId: "a", tipo: "boleta" as const, numero: "", fecha: HOY, monto: 10_000, nota: "", archivoNombre: null, archivoUrl: null },
    ];
    assert.deepEqual(costoIntervencion(i, docs), { real: 60_000, estimado: 999, faltaRespaldo: false });
  });

  it("la mano de obra solo cuenta si lo hicieron los Maestros Bodetek", () => {
    const i = intervencion({ ejecutor: "proveedor", manoObra: 50_000 });
    assert.equal(costoIntervencion(i, []).real, 0);
    assert.equal(costoIntervencion(i, []).faltaRespaldo, true);
  });

  it("solo los terminados suman; los desgloses cuadran con el total", () => {
    const { intervenciones, documentos } = ejemploPortico(HOY);
    const r = resumenCostos(intervenciones, documentos);
    // 1.380.000 + 180.000 + (90.000 + 25.000) + 60.000
    assert.equal(r.total, 1_735_000);
    assert.equal(r.terminados, 4);
    // Cotización de 240.000 (atrasado) + estimado de 300.000 (programado).
    assert.equal(r.estimadoPendiente, 540_000);
    const suma = (xs: { monto: number }[]) => xs.reduce((s, x) => s + x.monto, 0);
    assert.equal(suma(r.porAnio), r.total);
    assert.equal(suma(r.porTipo), r.total);
    assert.equal(suma(r.porParte), r.total);
    assert.equal(suma(r.porEjecutor), r.total);
  });

  it("reparte en pesos enteros sin perder el resto", () => {
    const i = intervencion({ id: "b", tipos: ["limpieza", "pintura", "reparacion"], ejecutor: "maestros", manoObra: 100 });
    const r = resumenCostos([i], []);
    assert.deepEqual(r.porTipo.map((x) => x.monto), [34, 33, 33]);
  });
});

describe("pórtico: próximas mantenciones", () => {
  it("calcula la próxima fecha y su estado con el ejemplo", () => {
    const { portico, intervenciones } = ejemploPortico(HOY);
    const porTipo = Object.fromEntries(proximasMantenciones(portico, intervenciones, HOY).map((m) => [m.tipo, m]));
    assert.equal(porTipo.limpieza.estado, "vencida");
    assert.equal(porTipo.iluminacion.estado, "pronto");
    assert.equal(porTipo.pintura.estado, "al_dia");
    assert.equal(porTipo.porton.estado, "al_dia");
    assert.equal(porTipo.reparacion.estado, "programada");
    assert.equal(porTipo.pintura.proxima, sumarMeses(porTipo.pintura.ultima as string, 24));
  });

  it("sin registro y sin frecuencia", () => {
    const m = proximasMantenciones({ frecuencias: { ...PORTICO_VACIO.frecuencias, pintura: null } }, [], HOY);
    const porTipo = Object.fromEntries(m.map((x) => [x.tipo, x.estado]));
    assert.equal(porTipo.limpieza, "sin_registro");
    assert.equal(porTipo.pintura, "sin_frecuencia");
    assert.equal(porTipo.reparacion, "sin_frecuencia");
  });

  it("cambiar la frecuencia cambia la próxima fecha", () => {
    const i = intervencion({ tipos: ["limpieza"], fechaTermino: "2026-06-01", fechaInicio: "2026-06-01" });
    const con3 = proximasMantenciones({ frecuencias: { ...PORTICO_VACIO.frecuencias, limpieza: 3 } }, [i], HOY);
    assert.equal(con3[0].proxima, "2026-09-01");
    assert.equal(con3[0].estado, "vencida");
    const con12 = proximasMantenciones({ frecuencias: { ...PORTICO_VACIO.frecuencias, limpieza: 12 } }, [i], HOY);
    assert.equal(con12[0].proxima, "2027-06-01");
    assert.equal(con12[0].estado, "al_dia");
  });
});

describe("pórtico: calendario e historial", () => {
  it("una barra por tipo; los atrasados van primero en la lista", () => {
    const { intervenciones } = ejemploPortico(HOY);
    const eventos = eventosPortico(intervenciones, HOY);
    assert.equal(eventos.length, 7); // pi-1 tiene 2 tipos
    const lista = proximosDias(eventos, HOY);
    assert.equal(lista[0].situacion, "atrasada");
    assert.ok(lista.some((e) => e.intervencionId === "pi-6"));
  });

  it("historial de lo más nuevo a lo más antiguo, filtrable por parte", () => {
    const { intervenciones } = ejemploPortico(HOY);
    assert.equal(historial(intervenciones)[0].id, "pi-6");
    assert.deepEqual(
      historial(intervenciones, "porton").map((i) => i.id),
      ["pi-5", "pi-4"],
    );
  });
});

describe("pórtico: fotos", () => {
  const fotos: FotoPortico[] = [
    { id: "a", intervencionId: "x", momento: "antes", src: "", nombre: "a" },
    { id: "d", intervencionId: "x", momento: "despues", src: "", nombre: "d" },
    { id: "b", intervencionId: "x", momento: "antes", src: "", nombre: "b" },
  ];

  it("mueve dentro de su grupo, saltándose las del otro grupo", () => {
    assert.deepEqual(moverFoto(fotos, "a", 1).map((f) => f.id), ["b", "d", "a"]);
    assert.equal(moverFoto(fotos, "a", -1), fotos);
  });

  it("pasa de Antes a Después", () => {
    const r = cambiarMomento(fotos, "a");
    assert.equal(r.find((f) => f.id === "a")?.momento, "despues");
    assert.equal(r.at(-1)?.id, "a");
  });
});
