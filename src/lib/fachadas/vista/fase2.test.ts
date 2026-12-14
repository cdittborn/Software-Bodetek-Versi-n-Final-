import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FACHADAS_DEL_PLANO } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import {
  bloqueCosto,
  costosIntervencion,
  leerCantidad,
  leerPesos,
  tieneBloqueHojalateria,
  totalPintura,
  type DocumentoCosto,
} from "@/lib/fachadas/vista/costos";
import {
  indicadoresDemo,
  proximaMasCercana,
  proximasFachada,
  textoProxima,
  type FachadaVista,
  type IntervencionDemo,
  type ProximaVista,
} from "@/lib/fachadas/vista/logica";
import { aDatosVista, type FilaFachadaDb } from "@/lib/fachadas/vista/real";

const url = (key: string) => `https://r2.example/${key}`;
const HOY = "2026-12-07";

function intervencion(extra: Partial<IntervencionDemo> = {}): IntervencionDemo {
  return {
    id: "i1",
    codigo: "F-01",
    origen: "registrada",
    hecha: false,
    tipos: ["limpieza"],
    fechaInicio: "2026-10-01",
    fechaTermino: "2026-10-05",
    ejecutor: "proveedor_externo",
    costoManoObra: 500_000,
    costoMateriales: 100_000,
    nota: "",
    ...extra,
  } as IntervencionDemo;
}

function doc(extra: Partial<DocumentoCosto>): DocumentoCosto {
  return {
    id: "d",
    intervencionId: "i1",
    tipo: "factura",
    categoria: "mano_de_obra",
    estado: "pendiente",
    valorNeto: 0,
    numero: null,
    fecha: "2026-10-05",
    proveedorId: null,
    nombre: "doc.pdf",
    url: "",
    ...extra,
  };
}

test("costo: sin facturas ni boletas se usa lo escrito a mano como estimado", () => {
  const c = costosIntervencion(intervencion(), [doc({ tipo: "cotizacion", valorNeto: 9_999_999 })]);
  assert.deepEqual(c, {
    fuente: "estimado",
    manoObra: 500_000,
    materiales: 100_000,
    hojalateria: 0,
    remuneracion: 0,
    remuneracionOrigen: null,
    remuneracionAviso: null,
    total: 600_000,
  });
});

test("costo: con facturas o boletas sale de ellas (las cotizaciones no suman)", () => {
  const docs = [
    doc({
      id: "a",
      tipo: "factura",
      categoria: "mano_de_obra",
      valorNeto: 1_720_000,
    }),
    doc({
      id: "b",
      tipo: "boleta",
      categoria: "materiales",
      valorNeto: 80_000,
    }),
    doc({
      id: "c",
      tipo: "factura",
      categoria: "hojalateria",
      valorNeto: 300_000,
    }),
    doc({
      id: "d",
      tipo: "cotizacion",
      categoria: "mano_de_obra",
      valorNeto: 2_000_000,
    }),
    doc({ id: "e", tipo: "factura", intervencionId: "otra", valorNeto: 5 }),
  ];
  assert.deepEqual(costosIntervencion(intervencion(), docs), {
    fuente: "facturas",
    manoObra: 1_720_000,
    materiales: 80_000,
    hojalateria: 300_000,
    remuneracion: 0,
    remuneracionOrigen: null,
    remuneracionAviso: null,
    total: 2_100_000,
  });
});

test("bloques: cada uno con sus documentos; cotizado sin las rechazadas", () => {
  const docs = [
    doc({
      id: "a",
      tipo: "cotizacion",
      categoria: "mano_de_obra",
      valorNeto: 1_000,
      estado: "aprobada",
    }),
    doc({
      id: "b",
      tipo: "cotizacion",
      categoria: "materiales",
      valorNeto: 500,
      estado: "rechazada",
    }),
    doc({ id: "c", tipo: "factura", categoria: "hojalateria", valorNeto: 300 }),
  ];
  const principal = bloqueCosto("principal", docs, "p1");
  assert.deepEqual(
    principal.documentos.map((d) => d.id),
    ["a", "b"],
  );
  assert.equal(principal.cotizado, 1_000);
  assert.equal(principal.hayFacturas, false);
  assert.equal(principal.proveedorId, "p1");
  const hoja = bloqueCosto("hojalateria", docs, null);
  assert.deepEqual(
    hoja.documentos.map((d) => d.id),
    ["c"],
  );
  assert.equal(hoja.facturado, 300);
  assert.equal(hoja.hayFacturas, true);

  assert.equal(tieneBloqueHojalateria(intervencion(), []), false);
  assert.equal(tieneBloqueHojalateria(intervencion({ tipos: ["limpieza", "hojalateria"] }), []), true);
  assert.equal(tieneBloqueHojalateria(intervencion({ proveedorHojalateriaId: "p2" }), []), true);
  assert.equal(tieneBloqueHojalateria(intervencion(), [doc({ categoria: "hojalateria" })]), true);
});

test("indicadores: el costo total usa facturas si hay, y lo escrito a mano si no", () => {
  const fachadas = FACHADAS_DEL_PLANO.map((f) => ({ ...f }));
  const ints = [intervencion({ id: "i1" }), intervencion({ id: "i2", codigo: "F-02" })];
  const sinDocs = indicadoresDemo(fachadas, ints, {}, HOY);
  const conDocs = indicadoresDemo(fachadas, ints, {}, HOY, [doc({ intervencionId: "i1", valorNeto: 1_000_000 })]);
  assert.equal(sinDocs.costoTotal, 1_200_000);
  assert.equal(conDocs.costoTotal, 1_000_000 + 600_000);
});

test("pintura: montos y cantidades escritos a mano; total = cantidad × precio", () => {
  assert.deepEqual(leerPesos(""), { ok: true, valor: 0 });
  assert.deepEqual(leerPesos("1.720.000"), { ok: true, valor: 1_720_000 });
  assert.deepEqual(leerPesos("$ 25.990"), { ok: true, valor: 25_990 });
  assert.equal(leerPesos("abc").ok, false);
  assert.equal(leerPesos("-5").ok, false);
  assert.deepEqual(leerCantidad("2,5"), { ok: true, valor: 2.5 });
  assert.deepEqual(leerCantidad("4"), { ok: true, valor: 4 });
  assert.equal(leerCantidad("0").ok, false);
  assert.equal(leerCantidad("").ok, false);
  assert.equal(totalPintura({ cantidad: 2.5, precioUnitario: 25_990 }), 64_975);
});

function fachada(codigo: string, extra: Partial<FachadaVista> = {}): FachadaVista {
  const base = FACHADAS_DEL_PLANO.find((f) => f.codigo === codigo)!;
  return {
    ...base,
    frecuencias: {
      limpieza: 6,
      reparacion: 24,
      pintura: 24,
      hojalateria: null,
    },
    ...extra,
  };
}

test("próximas: sin evaluar ni trabajos no inventa fechas", () => {
  const p = proximasFachada(fachada("F-01"), [], null, HOY);
  assert.deepEqual(
    p.map((x) => x.tipo),
    ["limpieza", "reparacion", "pintura", "hojalateria"],
  );
  assert.ok(p.every((x) => x.estado === "sin_dato" && x.proximaFecha == null));
  assert.equal(textoProxima(p[0]), "Sin evaluar");
  assert.equal(textoProxima(p[3]), "Sin frecuencia");
  assert.equal(proximaMasCercana(p), null);
});

test("próximas: limpieza = último trabajo terminado + frecuencia", () => {
  const p = proximasFachada(fachada("F-01"), [intervencion()], null, HOY);
  const limpieza = p.find((x) => x.tipo === "limpieza")!;
  assert.equal(limpieza.frecuenciaMeses, 6);
  assert.equal(limpieza.ultimaFecha, "2026-10-05");
  assert.equal(limpieza.proximaFecha, "2027-04-05");
  assert.equal(limpieza.estado, "al_dia");
});

test("próximas: hojalatería solo con frecuencia escrita y un trabajo de hojalatería terminado", () => {
  const conHoja = intervencion({
    tipos: ["reparacion", "hojalateria"],
    fechaInicio: "2025-01-10",
    fechaTermino: "2025-01-20",
  });
  const sinFrecuencia = proximasFachada(fachada("F-01"), [conHoja], null, HOY).find((x) => x.tipo === "hojalateria")!;
  assert.equal(sinFrecuencia.estado, "sin_dato");
  assert.equal(sinFrecuencia.ultimaFecha, "2025-01-20");

  const f = fachada("F-01", {
    frecuencias: { limpieza: 6, reparacion: 24, pintura: 24, hojalateria: 12 },
  });
  const sinTrabajos = proximasFachada(f, [intervencion()], null, HOY).find((x) => x.tipo === "hojalateria")!;
  assert.equal(textoProxima(sinTrabajos), "Sin trabajos de hojalatería");

  const hoja = proximasFachada(f, [conHoja], null, HOY).find((x) => x.tipo === "hojalateria")!;
  assert.equal(hoja.proximaFecha, "2026-01-20");
  assert.equal(hoja.estado, "vencido");
  assert.match(textoProxima(hoja), /^Vencido hace \d+ días$/);
});

test("tabla: la próxima más urgente (vencidas primero, luego la fecha más cercana)", () => {
  const p = (
    tipo: ProximaVista["tipo"],
    estado: ProximaVista["estado"],
    proximaFecha: string | null,
  ): ProximaVista => ({
    tipo,
    frecuenciaMeses: 6,
    ultimaFecha: null,
    proximaFecha,
    estado,
    diasHasta: null,
  });
  assert.equal(
    proximaMasCercana([p("limpieza", "al_dia", "2027-03-01"), p("pintura", "vence_pronto", "2027-01-10")])?.tipo,
    "pintura",
  );
  assert.equal(
    proximaMasCercana([
      p("limpieza", "vencido", "2026-11-01"),
      p("pintura", "vencido", null),
      p("reparacion", "vence_pronto", "2026-12-20"),
    ])?.tipo,
    "pintura",
  );
  assert.equal(proximaMasCercana([p("hojalateria", "sin_dato", null)]), null);
});

const FILA: FilaFachadaDb = {
  id: "id-01",
  svg_id: "s1",
  superficie_m2: null,
  evaluada_en: null,
  ultima_limpieza_fecha: null,
  ultima_reparacion_fecha: null,
  ultima_pintura_fecha: null,
  frecuencia_limpieza_meses: 6,
  frecuencia_reparacion_meses: 24,
  frecuencia_pintura_meses: 24,
  frecuencia_hojalateria_meses: 12,
  fachadas_plano: {
    codigo: "F-01",
    unidad: "S1",
    numero_fachada: 1,
    tipo: "Exterior",
    hacia: "calle",
    m2_estimado: 90,
  },
};

test("desde la base: proveedores de los dos bloques, documentos con montos y pintura", () => {
  const d = aDatosVista(
    {
      fachadas: [FILA],
      intervenciones: [
        {
          id: "i1",
          fachada_id: "id-01",
          estado: "terminada",
          fecha_inicio: "2026-10-01",
          fecha_termino: "2026-10-05",
          ejecutado_por: "proveedor_externo",
          notas: null,
          costo_mano_obra: 0,
          costo_materiales: 0,
          proveedor_id: "p1",
          created_at: "2026-10-01T00:00:00Z",
          fachada_intervencion_tipos: [
            { tipo: "pintura", dias: 3 },
            { tipo: "hojalateria", dias: 1 },
          ],
        },
      ],
      archivos: [],
      documentos: [
        {
          id: "d1",
          intervencion_id: "i1",
          tipo_documento: "factura",
          categoria: "hojalateria",
          archivo_key: "fachadas/id-01/x.pdf",
          archivo_nombre: "x.pdf",
          fecha: "2026-10-06",
          created_at: "2026-10-06T00:00:00Z",
          proveedor_id: "p2",
          numero: " 123 ",
          valor_neto: 300000,
          estado: "pagada",
        },
        {
          id: "d2",
          intervencion_id: "i1",
          tipo_documento: "otro",
          categoria: "mano_de_obra",
          archivo_key: null,
          archivo_nombre: null,
          fecha: null,
          created_at: "2026-10-06T00:00:00Z",
        },
      ],
      hojalateria: [{ id: "h1", intervencion_id: "i1", proveedor_id: "p2" }],
      pinturas: [
        {
          id: "m1",
          intervencion_id: "i1",
          marca: "Sherwin",
          color: "Blanco",
          unidad: "galón",
          cantidad: "4.00",
          precio_unitario: 25990,
        },
        {
          id: "m2",
          intervencion_id: "otra",
          marca: null,
          color: null,
          unidad: null,
          cantidad: null,
          precio_unitario: null,
        },
      ],
      proveedores: [
        { id: "p2", nombre_empresa: "Hojalatería Norte" },
        { id: "p1", nombre_empresa: " Andamios SpA " },
      ],
    },
    url,
  );
  assert.equal(d.fachadas[0].frecuencias?.hojalateria, 12);
  assert.equal(d.intervenciones[0].proveedorId, "p1");
  assert.equal(d.intervenciones[0].proveedorHojalateriaId, "p2");
  assert.deepEqual(d.proveedores, [
    { id: "p1", nombre: "Andamios SpA" },
    { id: "p2", nombre: "Hojalatería Norte" },
  ]);
  assert.equal(d.documentosCosto.length, 1);
  assert.deepEqual(
    { ...d.documentosCosto[0] },
    {
      id: "d1",
      intervencionId: "i1",
      tipo: "factura",
      categoria: "hojalateria",
      estado: "pagada",
      valorNeto: 300000,
      numero: "123",
      fecha: "2026-10-06",
      proveedorId: "p2",
      nombre: "x.pdf",
      url: "https://r2.example/fachadas/id-01/x.pdf",
      nota: null,
      // Sin indicar (o sin el SQL 20261212120000): cuenta como servicio.
      hojalateriaTipo: null,
    },
  );
  assert.match(
    d.documentos.find((x) => x.id === "d1")?.detalle ?? "",
    /N° 123 · Hojalatería · \$\s?300\.000 neto · Hojalatería Norte/,
  );
  assert.deepEqual(d.pinturas, [
    {
      id: "m1",
      intervencionId: "i1",
      marca: "Sherwin",
      color: "Blanco",
      unidad: "galón",
      cantidad: 4,
      precioUnitario: 25990,
    },
  ]);
});

test("desde la base: sin el SQL de la fase 2 todo sigue funcionando", () => {
  const { frecuencia_hojalateria_meses: _omitida, ...sinFase2 } = FILA;
  void _omitida;
  const d = aDatosVista({ fachadas: [sinFase2], intervenciones: [], archivos: [], documentos: [] }, url);
  assert.equal(d.fachadas[0].frecuencias?.hojalateria, null);
  assert.deepEqual(d.pinturas, []);
  assert.deepEqual(d.proveedores, []);
  assert.deepEqual(d.documentosCosto, []);
});

test("SQL para el editor: contiene la migración y el deshacer de la fase 2 sin cambios", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");
  const migracion = leer("supabase/migrations/20261208120000_fachadas_fase2.sql");
  const rollback = leer("supabase/rollback/20261208120000_fachadas_fase2_down.sql");
  assert.ok(leer("scripts/aplicar-fachadas-fase2-editor-supabase.sql").includes(migracion.trimEnd()));
  assert.ok(leer("scripts/deshacer-fachadas-fase2-editor-supabase.sql").includes(rollback.trimEnd()));
});
