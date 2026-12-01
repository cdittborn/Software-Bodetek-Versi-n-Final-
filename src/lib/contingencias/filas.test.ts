import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import {
  SELECT_COTIZACION,
  SELECT_GASTO,
  SELECT_HISTORIAL,
  conHistorial,
  contingenciaDeEvento,
  etiquetaDestinoRecinto,
  filasBodegasCotizacion,
  filasReparto,
  mapearCotizaciones,
  mapearGastos,
  mapearHistorial,
  opcionesDestino,
  tablaNoExiste,
  type FilaCotizacion,
  type FilaGasto,
  type FilaHistorial,
} from "./filas";
import { isProtectedDashboardPath, moduloFromPathname } from "@/lib/modulos";
import { isCategoriaContingencias } from "@/lib/trabajos";

const cotizaciones: FilaCotizacion[] = [
  {
    id: "cot-1",
    evento_id: "ev-1",
    tipo_gasto: "contratista",
    empresa: "Techos Sur",
    numero: "77",
    fecha: "2026-08-20",
    monto_neto: 2000,
    estado: "aprobada",
    pdf_key: "eventos/ev-1/cotizaciones/c.pdf",
    pdf_nombre: "c.pdf",
    contingencia_cotizacion_bodegas: [
      { id: "b2", recinto_id: null, destino_texto: "Espacio común" },
      { id: "b1", recinto_id: "rec-1", destino_texto: "Arrendatario A" },
    ],
  },
  {
    id: "cot-2",
    tipo_gasto: "insumo",
    empresa: "Ferretería",
    numero: null,
    fecha: null,
    monto_neto: 500,
    estado: "raro",
    pdf_key: null,
    pdf_nombre: null,
  },
];

const gastos: FilaGasto[] = [
  {
    id: "g2",
    evento_id: "ev-1",
    tipo_gasto: "contratista",
    empresa: "Techos Sur",
    fecha: "2026-09-02",
    detalle: "Cambio de planchas",
    tipo_documento: "factura",
    numero_documento: "10",
    cotizacion_id: "cot-1",
    cuota_numero: 1,
    cuota_total: 2,
    quien_paga: "seguro",
    valor_neto: 1000,
    valor_iva: 190,
    valor_total: 1190,
    documento_key: "eventos/ev-1/gastos/a.pdf",
    documento_nombre: "a.pdf",
    contingencia_gasto_repartos: [
      { id: "r2", recinto_id: null, destino_texto: "Espacio común", monto_neto: 400, created_at: "2026-09-02T10:00:01Z" },
      { id: "r1", recinto_id: "rec-1", destino_texto: "Arrendatario A", monto_neto: 600, created_at: "2026-09-02T10:00:00Z" },
    ],
  },
  {
    id: "g1",
    tipo_gasto: "personal",
    empresa: "Maestro",
    fecha: "2026-08-30",
    detalle: null,
    tipo_documento: "otro",
    numero_documento: null,
    quien_paga: "otro",
    valor_neto: 500,
    valor_iva: 0,
    valor_total: 500,
    documento_key: null,
    documento_nombre: null,
    contingencia_gasto_repartos: [],
  },
];

const url = (k: string) => `https://archivos/${k}`;

describe("cotizaciones de la base → pantalla", () => {
  const cots = mapearCotizaciones(cotizaciones, url);

  it("ordena por fecha, lee bodegas y el PDF; un estado raro queda pendiente", () => {
    assert.deepEqual(cots.map((c) => c.id), ["cot-2", "cot-1"]);
    const c = cots.find((x) => x.id === "cot-1")!;
    assert.deepEqual(c.bodegas.map((b) => b.destino), ["Arrendatario A", "Espacio común"]);
    assert.equal(c.tienePdf, true);
    assert.equal(c.pdfUrl, "https://archivos/eventos/ev-1/cotizaciones/c.pdf");
    assert.equal(cots.find((x) => x.id === "cot-2")!.estado, "pendiente");
  });

  it("las bodegas de una cotización no se repiten y se recortan", () => {
    assert.deepEqual(
      filasBodegasCotizacion("c", [
        { recintoId: "r", destino: " GMS " },
        { recintoId: "r", destino: "GMS" },
        { recintoId: null, destino: "Espacio común" },
        { recintoId: null, destino: " " },
      ]),
      [
        { cotizacion_id: "c", recinto_id: "r", destino_texto: "GMS" },
        { cotizacion_id: "c", recinto_id: null, destino_texto: "Espacio común" },
      ],
    );
  });
});

describe("gastos de la base → pantalla", () => {
  const cots = mapearCotizaciones(cotizaciones, url);
  const lista = mapearGastos(gastos, url, cots);

  it("ordena por fecha, repartos por creación y arma la URL de la factura", () => {
    assert.deepEqual(lista.map((g) => g.id), ["g1", "g2"]);
    const g = lista[1]!;
    assert.equal(g.documentoUrl, "https://archivos/eventos/ev-1/gastos/a.pdf");
    assert.deepEqual(
      g.repartos.map((r) => [r.recintoId, r.montoNeto]),
      [
        ["rec-1", 600],
        [null, 400],
      ],
    );
    assert.equal(lista[0]!.detalle, "");
  });

  it("N° y monto de la cotización salen de la cotización asociada", () => {
    const g = lista[1]!;
    assert.equal(g.cotizacionId, "cot-1");
    assert.equal(g.numeroCotizacion, "77");
    assert.equal(g.montoCotizacion, 2000);
    assert.equal(g.tieneCotizacionAdjunta, true);
    assert.deepEqual(g.cuota, { numero: 1, de: 2 });
    const p = lista[0]!;
    assert.equal(p.cotizacionId, null);
    assert.equal(p.numeroCotizacion, null);
    assert.equal(p.cuota, null);
  });

  it("quién paga: un valor raro queda por definir", () => {
    assert.equal(lista[1]!.quienPaga, "seguro");
    assert.equal(lista[0]!.quienPaga, "por_definir");
  });

  it("el evento es la contingencia: mismo id, nombre, fecha y aprendizajes", () => {
    const c = contingenciaDeEvento(
      { id: "ev-1", nombre: "Lluvias · Agosto 2026", fecha: "2026-08-16", descripcion: null, aprendizajes: "Revisar canaletas" },
      "sub",
      "Lluvias",
      lista,
    );
    assert.equal(c.id, "ev-1");
    assert.equal(c.subcategoria, "Lluvias");
    assert.equal(c.fechaInicio, "2026-08-16");
    assert.equal(c.descripcion, "");
    assert.equal(c.aprendizajes, "Revisar canaletas");
    assert.equal(c.gastos.length, 2);
  });
});

describe("destinos del reparto", () => {
  it("usa arrendatario y código, y agrega los espacios sin recinto al final", () => {
    assert.equal(
      etiquetaDestinoRecinto({ id: "1", codigo: "B-12", nombre: "Bodega 12", arrendatario_actual: "GMS" }),
      "GMS · B-12",
    );
    assert.equal(
      etiquetaDestinoRecinto({ id: "1", codigo: "B-12", nombre: null, arrendatario_actual: " " }),
      "B-12",
    );
    const op = opcionesDestino([
      { id: "2", codigo: "B-2", nombre: null, arrendatario_actual: "Zeta" },
      { id: "1", codigo: "B-1", nombre: null, arrendatario_actual: "Alfa" },
    ]);
    assert.deepEqual(op.map((o) => o.destino).slice(0, 2), ["Alfa · B-1", "Zeta · B-2"]);
    assert.ok(op.slice(2).every((o) => o.recintoId === null));
  });

  it("no guarda repartos en 0 y recorta el nombre", () => {
    assert.deepEqual(
      filasReparto("g", [
        { recintoId: "r", destino: " GMS ", montoNeto: 100 },
        { recintoId: null, destino: "Espacio común", montoNeto: 0 },
      ]),
      [{ gasto_id: "g", recinto_id: "r", destino_texto: "GMS", monto_neto: 100 }],
    );
  });
});

describe("migración pendiente", () => {
  it("reconoce el error de tabla inexistente", () => {
    assert.equal(tablaNoExiste({ code: "PGRST205", message: "Could not find the table" }), true);
    assert.equal(tablaNoExiste({ code: "42501", message: "permission denied" }), false);
    assert.equal(tablaNoExiste(null), false);
  });
});

describe("ruta /contingencias", () => {
  it("sigue protegida y con el permiso de Trabajos (redirige a Contingencias › Lluvias)", () => {
    assert.equal(moduloFromPathname("/contingencias"), "trabajos");
    assert.equal(isProtectedDashboardPath("/contingencias"), true);
    assert.equal(moduloFromPathname("/contingenciasx"), null);
    assert.equal(isCategoriaContingencias("contingencias"), true);
    assert.equal(isCategoriaContingencias("techumbres"), false);
  });
});

describe("historial de la base", () => {
  it("convierte el historial a palabras y lo une a cada gasto", () => {
    const filasH: FilaHistorial[] = [
      {
        id: "h1",
        gasto_id: "g2",
        ocurrido_at: "2026-11-28T17:00:00Z",
        accion: "editado",
        cambios: [
          { campo: "valor_neto", antes: "1000000", despues: "1200000" },
          { campo: "quien_paga", antes: "por_definir", despues: "seguro" },
          { campo: "reparto", antes: null, despues: "GMS · B-12 200000" },
          { campo: "fecha", antes: "2026-08-22", despues: null },
        ],
        autor: { nombre: "Administrador" },
      },
    ];
    const c = conHistorial(
      contingenciaDeEvento({ id: "ev-1", nombre: "x", fecha: null }, "s", "Lluvias", mapearGastos(gastos, () => null)),
      filasH,
    );
    const h = c.gastos.find((g) => g.id === "g2")!.historial!;
    assert.equal(h[0]!.autor, "Administrador");
    assert.deepEqual(h[0]!.cambios.map((x) => `${x.campo}: ${x.antes} → ${x.despues}`), [
      "Neto: $1.000.000 → $1.200.000",
      "¿Quién paga?: Por definir → Seguro",
      "Reparto: — → GMS · B-12 $200.000",
      "Fecha: 22-08-2026 → Sin fecha",
    ]);
    assert.deepEqual(c.gastos.find((g) => g.id === "g1")!.historial, []);
  });

  it("sin nombre del autor muestra 'Usuario'", () => {
    assert.equal(
      mapearHistorial({ id: "x", gasto_id: "g", ocurrido_at: "2026-11-28T17:00:00Z", accion: "creado", cambios: null, autor: null }).autor,
      "Usuario",
    );
  });
});

describe("la app y la migración calzan", () => {
  const migracion = readFileSync("supabase/migrations/20261128120000_contingencias.sql", "utf8");
  const columnas = (select: string) =>
    select
      .replace(/\w+\s*\(/g, ",")
      .replace(/[()]/g, ",")
      .split(",")
      .map((s) => s.trim().split(":").pop()!.trim())
      .filter((s) => /^[a-z_]+$/.test(s));

  it("toda columna que lee la app existe en la migración", () => {
    for (const col of [...columnas(SELECT_GASTO), ...columnas(SELECT_COTIZACION), ...columnas(SELECT_HISTORIAL)]) {
      if (["perfiles", "nombre", "autor"].includes(col)) continue;
      assert.ok(new RegExp("\\b" + col + "\\b").test(migracion), `falta la columna ${col}`);
    }
  });

  it("los gastos y cotizaciones cuelgan del evento; la tabla contingencias ya no existe", () => {
    assert.match(migracion, /contingencia_gastos[\s\S]*evento_id uuid not null references public\.eventos/);
    assert.match(migracion, /contingencia_cotizaciones[\s\S]*evento_id uuid not null references public\.eventos/);
    assert.doesNotMatch(migracion, /create table public\.contingencias\b/);
    assert.match(migracion, /add column mostrar_gastos boolean not null default false/);
    assert.match(migracion, /add column seccion text/);
  });

  it("el archivo para el editor de Supabase trae la migración idéntica", () => {
    const editor = readFileSync("scripts/aplicar-contingencias-editor-supabase.sql", "utf8").replace(/\r\n/g, "\n");
    assert.ok(editor.includes(migracion.replace(/\r\n/g, "\n").trim()), "regenera scripts/aplicar-contingencias-editor-supabase.sql");
    assert.match(editor, /^BEGIN;$/m);
    assert.match(editor, /^COMMIT;$/m);
    assert.doesNotMatch(editor, /^\s*ROLLBACK\s*;/m);
  });
});
