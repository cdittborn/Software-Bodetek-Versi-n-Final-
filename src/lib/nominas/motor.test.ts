import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { controles, dte, etiqueta, fechaIso, has, norm, pegado, plata, rutFmt, rutOk, siguiente, sugerir } from "@/lib/nominas/motor";
import type { Doc, Regla } from "@/lib/nominas/tipos";

const regla = (r: Partial<Regla>): Regla => ({
  id: "r",
  eje: "cc",
  nombre: "R",
  destino: "GGCC",
  palabras: [],
  proveedores: [],
  excepto: [],
  modo: "o",
  activa: true,
  orden: 10,
  texto: "",
  origen: "propia",
  ...r,
});

const doc = (d: Partial<Doc>): Doc => ({
  id: "x",
  p: "2026-12-2",
  orden: 1,
  estado: "Pendiente",
  sec: "spot",
  prov: "PROV",
  rut: "",
  tipo: "FACTURA",
  folio: "1",
  oc: "",
  fecha: "2026-12-20",
  vence: "",
  glosa: "algo",
  neto: 1000,
  iva: 190,
  bruto: 1190,
  nc: 0,
  cc: "",
  pm: "",
  cat: "",
  sub: "",
  rec: null,
  r1: "",
  r2: "",
  com: "",
  ok: {},
  links: [],
  caja: null,
  ...d,
});

describe("nóminas: motor", () => {
  it("normaliza sin perder la Ñ y calza palabras solo al inicio", () => {
    assert.equal(norm("  Señalética  bodéga "), "SEÑALETICA BODEGA");
    assert.ok(has("REPARACION DE REJA", "reja"));
    assert.ok(!has("BANDEREJA", "reja"));
  });

  it("usa la primera regla que calza, respeta excepciones y modo 'y'", () => {
    const R = [
      regla({ id: "a", nombre: "Techos", destino: "GGCC", palabras: ["TECHUMBRE"], excepto: ["BODEGA"], orden: 10 }),
      regla({ id: "b", nombre: "Bodega", destino: "BODETEK", palabras: ["BODEGA"], orden: 20 }),
      regla({ id: "c", nombre: "Doble", destino: "GGCC", palabras: ["PINTURA"], proveedores: ["SODIMAC"], modo: "y", orden: 30 }),
    ];
    assert.equal(sugerir({ glosa: "techumbre nave 2" }, R, "cc").destino, "GGCC");
    assert.equal(sugerir({ glosa: "techumbre bodega MK" }, R, "cc").destino, "BODETEK");
    assert.equal(sugerir({ glosa: "pintura", prov: "OTRO" }, R, "cc").destino, "POR DEFINIR");
    assert.equal(sugerir({ glosa: "pintura", prov: "SODIMAC SA" }, R, "cc").id, "c");
  });

  it("RUT, plata, fechas y quincenas", () => {
    assert.equal(rutFmt("76.123.456-0".replace(/\D/g, "")), rutFmt("761234560"));
    assert.ok(rutOk("11.111.111-1"));
    assert.ok(!rutOk("11.111.111-2"));
    assert.equal(plata("$1.234.567"), 1234567);
    assert.equal(fechaIso("05-12-2026"), "2026-12-05");
    assert.equal(siguiente("2026-12-1"), "2026-12-2");
    assert.equal(siguiente("2026-12-2"), "2027-01-1");
    assert.match(etiqueta("2026-12-2"), /Dic 2026/);
  });

  it("controles: detecta documentos duplicados y montos que no cuadran", () => {
    const F = {
      a: doc({ id: "a", folio: "55", rut: "11.111.111-1" }),
      b: doc({ id: "b", folio: "55", rut: "11.111.111-1" }),
      c: doc({ id: "c", folio: "56", neto: 1000, iva: 190, bruto: 5000 }),
    };
    const A = controles(F, []);
    assert.ok((A.a ?? []).some((x) => x.n === "a"), "duplicado");
    assert.ok((A.c ?? []).length > 0, "monto");
  });

  it("lee filas pegadas desde la planilla (con encabezados)", () => {
    const t = "Proveedor\tRut\tN° Factura\tDetalle/Glosa\tMonto Neto\nACME\t11111111-1\t123\tTornillos\t$10.000\nTOTAL\t\t\t\t10.000";
    const L = pegado(t);
    assert.equal(L.length, 1);
    assert.equal(L[0]!.prov, "ACME");
    assert.equal(L[0]!.neto, 10000);
    assert.equal(L[0]!.iva, 1900);
    assert.equal(L[0]!.bruto, 11900);
  });

  it("lee el XML de una factura del SII, con o sin prefijo de namespace", () => {
    const xml = `<?xml version="1.0"?><EnvioDTE xmlns="http://www.sii.cl/SiiDte"><SetDTE><DTE><Documento ID="F1"><Encabezado>
      <IdDoc><TipoDTE>33</TipoDTE><Folio>987</Folio><FchEmis>2026-12-18</FchEmis></IdDoc>
      <Emisor><RUTEmisor>11111111-1</RUTEmisor><RznSoc>FERRETERIA &amp; CIA</RznSoc></Emisor>
      <Totales><MntNeto>10000</MntNeto><IVA>1900</IVA><MntTotal>11900</MntTotal></Totales></Encabezado>
      <Detalle><NmbItem>Clavos</NmbItem></Detalle></Documento></DTE></SetDTE></EnvioDTE>`;
    for (const x of [xml, xml.replace(/<(\/?)(\w)/g, "<$1ns:$2").replace("<?ns:", "<?")]) {
      const L = dte(x);
      assert.equal(L.length, 1);
      assert.equal(L[0]!.folio, "987");
      assert.equal(L[0]!.prov, "FERRETERIA & CIA");
      assert.equal(L[0]!.bruto, 11900);
      assert.equal(L[0]!.fecha, "2026-12-18");
    }
  });
});
