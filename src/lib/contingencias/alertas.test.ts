import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  alertasContingencia,
  bodegasMencionadas,
  cuotaDesdeDetalle,
  empresaParecida,
  normalizarEmpresa,
} from "./alertas";
import type { GastoContingencia } from "./gastos";

function gasto(extra: Partial<GastoContingencia> & Pick<GastoContingencia, "id">): GastoContingencia {
  const neto = extra.valorNeto ?? 1000;
  const iva = extra.valorIva ?? Math.round(neto * 0.19);
  return {
    tipo: "contratista",
    empresa: "Empresa A",
    fecha: null,
    detalle: "",
    tipoDocumento: "factura",
    // Cada gasto con su propia factura (si no, todos serían "la misma factura").
    numeroDocumento: `10${extra.id.replace(/\D/g, "")}`,
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: neto,
    valorIva: iva,
    valorTotal: neto + iva,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: true,
    repartos: [],
    ...extra,
  };
}

const BODEGAS = ["Bodega Norte", "Frigorífico Sur", "FLUITEK", "FLUITEK MARCO", "Espacio común"];
const tipos = (gs: GastoContingencia[]) => alertasContingencia(gs, { nombresBodegas: BODEGAS }).map((a) => a.tipo);
const mensajes = (gs: GastoContingencia[]) => alertasContingencia(gs, { nombresBodegas: BODEGAS }).map((a) => a.mensaje);

describe("boleta de honorarios", () => {
  it("avisa si una boleta tiene IVA", () => {
    assert.deepEqual(tipos([gasto({ id: "1", tipoDocumento: "boleta_honorarios", valorIva: 190 })]), ["boleta_con_iva"]);
    assert.deepEqual(tipos([gasto({ id: "1", tipoDocumento: "boleta_honorarios", valorIva: 0 })]), []);
  });
});

describe("cotización y pagos", () => {
  it("cotización con IVA: dos cuotas que suman el neto, cotizado = neto + 19%", () => {
    const gs = [
      gasto({ id: "1", valorNeto: 500, montoCotizacion: 1190, cuota: { numero: 1, de: 2 } }),
      gasto({ id: "2", valorNeto: 500, montoCotizacion: 1190, cuota: { numero: 2, de: 2 } }),
    ];
    assert.deepEqual(tipos(gs), ["cotizacion_con_iva"]);
    assert.match(mensajes(gs)[0]!, /^¿El monto cotizado incluye IVA\? Debe ir neto/);
  });

  it("sin cuotas: falta pagar", () => {
    const gs = [gasto({ id: "1", valorNeto: 800, montoCotizacion: 1000 })];
    assert.deepEqual(mensajes(gs), ["Pagado $800 de $1.000 cotizado. Falta $200."]);
  });

  it("se pagó de más", () => {
    const gs = [gasto({ id: "1", valorNeto: 1200, montoCotizacion: 1000 })];
    assert.deepEqual(mensajes(gs), ["Pagado $1.200 de $1.000 cotizado. Se pagó $200 de más."]);
  });

  it("pagos que completan la cotización: sin alerta", () => {
    const gs = [
      gasto({ id: "1", valorNeto: 500, montoCotizacion: 1000, cuota: { numero: 1, de: 2 } }),
      gasto({ id: "2", valorNeto: 500, montoCotizacion: 1000, cuota: { numero: 2, de: 2 } }),
    ];
    assert.deepEqual(tipos(gs), []);
  });

  it("cuota 1 de 2 sola: pago en curso, sin alerta", () => {
    assert.deepEqual(tipos([gasto({ id: "1", valorNeto: 500, montoCotizacion: 1000, cuota: { numero: 1, de: 2 } })]), []);
  });

  it("la última cuota no completa la cotización", () => {
    const gs = [gasto({ id: "1", valorNeto: 500, montoCotizacion: 1000, numeroCotizacion: "28", cuota: { numero: 2, de: 2 } })];
    assert.deepEqual(tipos(gs), ["cuota_incompleta"]);
    assert.match(mensajes(gs)[0]!, /cotización N° 28.*Falta \$500/);
  });

  it("agrupa por empresa y monto aunque el nombre tenga espacios o sufijos distintos", () => {
    const gs = [
      gasto({ id: "1", empresa: "Techos SpA", valorNeto: 500, montoCotizacion: 1000 }),
      gasto({ id: "2", empresa: "TECHOS  ", valorNeto: 500, montoCotizacion: 1000 }),
    ];
    assert.ok(!tipos(gs).includes("pagos_vs_cotizacion"));
  });
});

describe("bodegas mencionadas en el detalle", () => {
  it("avisa si el detalle nombra una bodega que no está en el reparto", () => {
    const gs = [
      gasto({
        id: "1",
        tipo: "insumo",
        detalle: "Remaches para reparación techumbre Frigorífico Sur",
        repartos: [{ recintoId: null, destino: "Espacio común", montoNeto: 1000 }],
      }),
    ];
    assert.deepEqual(mensajes(gs), ["El detalle menciona Frigorífico Sur pero no está en el reparto."]);
  });

  it("prefiere el nombre más largo: FLUITEK MARCO no cuenta como FLUITEK", () => {
    assert.deepEqual(bodegasMencionadas("Techumbre FLUITEK MARCO", BODEGAS), ["FLUITEK MARCO"]);
    assert.deepEqual(bodegasMencionadas("Canaleta FLUITEK MARCO y FLUITEK", BODEGAS).sort(), ["FLUITEK", "FLUITEK MARCO"]);
  });

  it("acepta el nombre con código ('GMS · B-12') y sin tildes", () => {
    assert.deepEqual(bodegasMencionadas("techumbre gms", ["GMS · B-12"]), ["GMS"]);
    assert.deepEqual(bodegasMencionadas("FRIGORIFICO SUR", BODEGAS), ["Frigorífico Sur"]);
  });

  it("no avisa si la bodega está en el reparto", () => {
    const gs = [
      gasto({
        id: "1",
        detalle: "Techumbre Bodega Norte",
        repartos: [{ recintoId: "r1", destino: "Bodega Norte · B-1", montoNeto: 1000 }],
        valorNeto: 1000,
      }),
    ];
    assert.deepEqual(tipos(gs), []);
  });
});

describe("empresas", () => {
  it("quita espacios sobrantes", () => {
    assert.equal(normalizarEmpresa("  Techos   Ríos  "), "Techos Ríos");
  });
  it("sugiere la empresa parecida ya registrada", () => {
    assert.equal(empresaParecida("Servipro spa", ["SERVIPRO"]), "SERVIPRO");
    assert.equal(empresaParecida("Ferreteria Grandon", ["FERRETERIA GRANDÓN"]), "FERRETERIA GRANDÓN");
    assert.equal(empresaParecida("Ferretería Prat", ["FERRETERIA GRANDON"]), null);
    assert.equal(empresaParecida("SERVIPRO", ["SERVIPRO"]), null);
  });
  it("no confunde nombres que solo cambian una letra suelta o un número", () => {
    assert.equal(empresaParecida("Maestro B", ["Maestro A"]), null);
    assert.equal(empresaParecida("Bodega 2", ["Bodega 1"]), null);
  });
  it("no compara nombres de personal", () => {
    assert.deepEqual(
      tipos([gasto({ id: "1", tipo: "personal", empresa: "Juan Perez" }), gasto({ id: "2", tipo: "personal", empresa: "Juan Peres" })]),
      [],
    );
  });
  it("avisa en la contingencia cuando dos gastos usan nombres parecidos", () => {
    assert.deepEqual(
      tipos([gasto({ id: "1", empresa: "SERVIPRO" }), gasto({ id: "2", empresa: "Servipro SpA" })]),
      ["empresa_parecida"],
    );
  });
});

describe("cuotas en la planilla", () => {
  it("50% = 1 de 2; 100% = 2 de 2", () => {
    assert.deepEqual(cuotaDesdeDetalle("50% TECHUMBRE FLUITEK"), { numero: 1, de: 2 });
    assert.deepEqual(cuotaDesdeDetalle("100% TECHUMBRE FLUITEK"), { numero: 2, de: 2 });
    assert.equal(cuotaDesdeDetalle("TECHUMBRE MK"), null);
  });
});

describe("factura registrada dos veces", () => {
  it("avisa si el mismo proveedor y N° de factura aparecen dos veces", () => {
    const a = alertasContingencia(
      [
        gasto({ id: "1", tipo: "insumo", empresa: "Suminco SpA", numeroDocumento: "00455" }),
        gasto({ id: "2", tipo: "insumo", empresa: "SUMINCO", numeroDocumento: "455" }),
      ],
      { nombresBodegas: BODEGAS },
    ).filter((x) => x.tipo === "factura_repetida");
    assert.equal(a.length, 1);
    assert.deepEqual(a[0]!.gastoIds, ["1", "2"]);
    assert.match(a[0]!.mensaje, /2 veces/);
  });

  it("no avisa con otro proveedor, sin N° o en el personal", () => {
    assert.ok(
      !tipos([
        gasto({ id: "1", empresa: "Uno", numeroDocumento: "9" }),
        gasto({ id: "2", empresa: "Otro", numeroDocumento: "9" }),
        gasto({ id: "3", numeroDocumento: null }),
        gasto({ id: "4", numeroDocumento: null }),
        gasto({ id: "5", tipo: "personal", empresa: "Persona", numeroDocumento: "7" }),
        gasto({ id: "6", tipo: "personal", empresa: "Persona", numeroDocumento: "7" }),
      ]).includes("factura_repetida"),
    );
  });
});
