import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import {
  SELECT_CONTINGENCIA,
  SELECT_HISTORIAL,
  conHistorial,
  mapearHistorial,
  type FilaHistorial,
  etiquetaDestinoRecinto,
  filasReparto,
  mapearContingencia,
  opcionesDestino,
  tablaNoExiste,
  type FilaContingencia,
} from "./filas";
import { isProtectedDashboardPath, moduloFromPathname } from "@/lib/modulos";
import { contingenciaHref, isCategoriaContingencias } from "@/lib/trabajos";

const fila: FilaContingencia = {
  id: "c1",
  nombre: "Lluvias · Agosto 2026",
  subtipo_id: "sub-lluvias",
  subtipo: { id: "sub-lluvias", nombre: "Lluvias", categoria_id: "cat-contingencias" },
  evento_id: "ev-1",
  evento: [
    {
      id: "ev-1",
      nombre: "Temporal 16 ago 2026",
      fecha: "2026-08-16",
      subtipo_id: "sub-lluvias-temporales",
      evento_subtipo: { categoria_id: "cat-techumbres" },
    },
  ],
  fecha_inicio: "2026-08-16",
  fecha_fin: null,
  descripcion: null,
  aprendizajes: null,
  contingencia_gastos: [
    {
      id: "g2",
      tipo_gasto: "insumo",
      empresa: "Ferretería",
      fecha: "2026-09-02",
      detalle: "Planchas",
      tipo_documento: "factura",
      numero_documento: "10",
      numero_cotizacion: null,
      monto_cotizacion: null,
      valor_neto: 1000,
      valor_iva: 190,
      valor_total: 1190,
      documento_key: "contingencias/c1/gastos/a.pdf",
      documento_nombre: "a.pdf",
      cotizacion_key: null,
      cotizacion_nombre: null,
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
      numero_cotizacion: null,
      monto_cotizacion: null,
      valor_neto: 500,
      valor_iva: 0,
      valor_total: 500,
      documento_key: null,
      documento_nombre: null,
      cotizacion_key: null,
      cotizacion_nombre: null,
      contingencia_gasto_repartos: [],
    },
  ],
};

describe("filas de la base → pantalla", () => {
  it("ordena gastos por fecha y repartos por creación, y arma la URL del PDF", () => {
    const c = mapearContingencia(fila, (k) => `https://archivos/${k}`);
    assert.deepEqual(c.gastos.map((g) => g.id), ["g1", "g2"]);
    const g = c.gastos[1]!;
    assert.equal(g.tieneDocumentoAdjunto, true);
    assert.equal(g.documentoUrl, "https://archivos/contingencias/c1/gastos/a.pdf");
    assert.equal(g.tieneCotizacionAdjunta, false);
    assert.deepEqual(
      g.repartos.map((r) => [r.recintoId, r.montoNeto]),
      [
        ["rec-1", 600],
        [null, 400],
      ],
    );
    assert.equal(c.descripcion, "");
    assert.equal(c.gastos[0]!.detalle, "");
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
  it("sigue protegida y con el permiso de Trabajos (ahora redirige al menú)", () => {
    assert.equal(moduloFromPathname("/contingencias"), "trabajos");
    assert.equal(moduloFromPathname("/contingencias/abc"), "trabajos");
    assert.equal(isProtectedDashboardPath("/contingencias"), true);
    assert.equal(moduloFromPathname("/contingenciasx"), null);
  });
});

describe("columnas nuevas e historial de la base", () => {
  it("lee cuota y quién paga; si viene un valor raro, queda por definir", () => {
    const base = fila.contingencia_gastos![0]!;
    const c = mapearContingencia(
      {
        ...fila,
        contingencia_gastos: [
          { ...base, id: "a", cuota_numero: 1, cuota_total: 2, quien_paga: "seguro" },
          { ...base, id: "b", cuota_numero: 1, cuota_total: null, quien_paga: "otro" },
        ],
      },
      () => null,
    );
    const a = c.gastos.find((g) => g.id === "a")!;
    const b = c.gastos.find((g) => g.id === "b")!;
    assert.deepEqual(a.cuota, { numero: 1, de: 2 });
    assert.equal(a.quienPaga, "seguro");
    assert.equal(b.cuota, null);
    assert.equal(b.quienPaga, "por_definir");
  });

  it("convierte el historial de la base a palabras y lo une a cada gasto", () => {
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
    const c = conHistorial(mapearContingencia(fila, () => null), filasH);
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
    for (const col of [...columnas(SELECT_CONTINGENCIA), ...columnas(SELECT_HISTORIAL)]) {
      if (["perfiles", "nombre", "autor"].includes(col)) continue;
      assert.ok(new RegExp("\\b" + col + "\\b").test(migracion), `falta la columna ${col}`);
    }
  });

  it("el archivo para el editor de Supabase trae la migración idéntica", () => {
    const editor = readFileSync("scripts/aplicar-contingencias-editor-supabase.sql", "utf8");
    assert.ok(editor.includes(migracion.trim()), "regenera scripts/aplicar-contingencias-editor-supabase.sql");
    assert.match(editor, /^BEGIN;$/m);
    assert.match(editor, /^COMMIT;$/m);
    assert.doesNotMatch(editor, /^\s*ROLLBACK\s*;/m);
  });
});

describe("subcategoría y evento enlazado", () => {
  it("lee la subcategoría y arma el enlace al evento de Lluvias", () => {
    const c = mapearContingencia(fila, () => null);
    assert.equal(c.subtipoId, "sub-lluvias");
    assert.equal(c.subcategoria, "Lluvias");
    assert.deepEqual(c.evento, {
      id: "ev-1",
      nombre: "Temporal 16 ago 2026",
      fecha: "2026-08-16",
      href: "/trabajos/c/cat-techumbres/s/sub-lluvias-temporales/e/ev-1",
    });
  });

  it("sin evento queda en null; sin datos de la subcategoría muestra 'Contingencia'", () => {
    const c = mapearContingencia({ ...fila, evento: null, evento_id: null, subtipo: null }, () => null);
    assert.equal(c.evento, null);
    assert.equal(c.subcategoria, "Contingencia");
  });

  it("el enlace a la ficha queda dentro de la subcategoría del menú", () => {
    assert.equal(contingenciaHref("cat", "sub", "c1"), "/trabajos/c/cat/s/sub/contingencia/c1");
    assert.equal(isCategoriaContingencias("contingencias"), true);
    assert.equal(isCategoriaContingencias("techumbres"), false);
  });
});
