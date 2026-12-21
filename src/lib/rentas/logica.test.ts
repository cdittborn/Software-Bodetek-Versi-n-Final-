import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizarLecturas } from "@/lib/rentas/ia";
import {
  alzaEntre,
  aniosParaLograr,
  cambiosDeArrendatario,
  cambiosPorAnio,
  mediana,
  mesDisponible,
  origenAlza,
  resumirCambios,
  serieMensual,
  tiempoAntesParaSubir,
  UNIDAD_PATIO,
} from "@/lib/rentas/indicadores";
import {
  alertasContratos,
  cambioPorValorDocumento,
  compararRevision,
  contarDiferencias,
  fechasClave,
  formatoCanon,
  leerNumero,
  meta2027,
  mesesEntre,
  sumarMeses,
  SUPERFICIES_VACIAS,
  totalSuperficie,
  ufM2Contrato,
} from "@/lib/rentas/logica";
import { contratoAFila, leerDecisiones, leerLecturas, mapearContrato, mapearHistorial, type FilaContrato } from "@/lib/rentas/mapear";
import { carpetaRentas, contratoDeCarpetaRentas } from "@/lib/rentas/rutas";
import type { Contrato, FilaHistorial, LecturaCampo } from "@/lib/rentas/tipos";

function contrato(p: Partial<Contrato> = {}): Contrato {
  return {
    id: "c1",
    numero: 1,
    arrendatarioId: "a1",
    recintoIds: ["r1"],
    unidadHistorial: "Bodega 1",
    descripcion: "",
    direccion: "",
    superficies: { ...SUPERFICIES_VACIAS, bodegaP1: 100, oficinaP2: 20 },
    canonUf: 30,
    garantiaUf: 30,
    historialAlzas: "",
    proximoReajusteTexto: "5% anual",
    proximoReajusteFecha: "2027-04-01",
    inicioPlazo: "01-04-2020 1 año",
    vencimiento: "31-03-2027",
    prorroga: "Automática",
    avisoTermino: "60 días",
    notas: "",
    porConfirmar: false,
    duda: "",
    estado2027: null,
    rentaObjetivo2027: null,
    ...p,
  };
}

function fila(mes: string, unidad: string, arrendatario: string, rentaUf: number, extra: Partial<FilaHistorial> = {}): FilaHistorial {
  return {
    mes,
    unidad,
    arrendatario,
    clave: arrendatario.toLowerCase(),
    rentaUf,
    vacante: false,
    estimado: false,
    nota: "",
    ...extra,
  };
}
const vacio = (mes: string, unidad: string) => fila(mes, unidad, "", 0, { vacante: true, clave: "" });

describe("rentas · formato y fechas", () => {
  it("lee números escritos a la chilena", () => {
    assert.equal(leerNumero("UF 109,914"), 109.914);
    assert.equal(leerNumero("1.184,55"), 1184.55);
    assert.equal(leerNumero("38.606"), 38.606);
    assert.equal(leerNumero("1.234.567"), 1234567);
    assert.equal(leerNumero("sin número"), null);
  });
  it("muestra el canon con sus decimales", () => {
    assert.equal(formatoCanon(null), "—");
    assert.match(formatoCanon(109.914), /^UF 109,914$/);
  });
  it("suma meses ajustando fin de mes", () => {
    assert.equal(sumarMeses("2027-03-31", -1), "2027-02-28");
    assert.equal(sumarMeses("2027-04-01", -4), "2026-12-01");
    assert.equal(mesesEntre("2024-09", "2026-12"), 27);
  });
});

describe("rentas · contratos", () => {
  it("superficie total y UF/m²", () => {
    const c = contrato();
    assert.equal(totalSuperficie(c.superficies), 120);
    assert.equal(ufM2Contrato(c), 0.25);
    assert.equal(ufM2Contrato(contrato({ canonUf: null })), null);
  });
  it("fechas clave: negociación 4 meses antes y aviso 3 meses antes", () => {
    assert.deepEqual(fechasClave(contrato()), {
      proximaRenovacion: "2027-04-01",
      inicioNegociacion: "2026-12-01",
      avisoRenegociacion: "2027-01-01",
    });
    assert.equal(fechasClave(contrato({ proximoReajusteFecha: null })), null);
  });
  it("alertas en los próximos 120 días, con el aviso pasado como vencida", () => {
    const a = alertasContratos([contrato()], "2027-01-15");
    assert.deepEqual(
      a.map((x) => [x.que, x.nivel]),
      [
        ["Aviso de renegociación", "vencida"],
        ["Próximo reajuste", "proxima"],
      ],
    );
    assert.equal(alertasContratos([contrato()], "2027-05-01").length, 0);
  });
  it("meta 2027: asegurado, optimista y avance", () => {
    const m = meta2027(
      [
        contrato({ id: "a", estado2027: "valor_acordado", rentaObjetivo2027: 40 }),
        contrato({ id: "b", estado2027: "sin_propuesta", rentaObjetivo2027: 50 }),
        contrato({ id: "c", estado2027: null, rentaObjetivo2027: 99 }),
      ],
      20,
    );
    assert.equal(m.conDatos, 2);
    assert.equal(m.aseguradoUf, 10);
    assert.equal(m.optimistaUf, 30);
    assert.equal(m.avanceConservadora, 0.5);
    assert.equal(meta2027([contrato()], null).avanceConservadora, null);
  });
});

describe("rentas · Anotado vs. Contrato", () => {
  const lectura = (p: Partial<LecturaCampo>): LecturaCampo => ({
    campo: "canonUf",
    estado: "coincide",
    valorDocumento: "",
    valorNumero: null,
    documento: "contrato.pdf",
    pagina: 1,
    cita: "",
    comentario: "",
    ...p,
  });
  it("revisa la cuenta en los datos con número", () => {
    const filas = compararRevision(contrato(), [
      lectura({ campo: "canonUf", estado: "diferente", valorDocumento: "UF 30,00", valorNumero: 30 }),
      lectura({ campo: "garantiaUf", estado: "coincide", valorDocumento: "UF 45", valorNumero: 45 }),
      lectura({ campo: "vencimiento", estado: "diferente", valorDocumento: "31-03-2028" }),
    ]);
    assert.deepEqual(
      filas.map((f) => f.estado),
      ["coincide", "diferente", "diferente"],
    );
    assert.equal(contarDiferencias(filas), 2);
  });
  it("la superficie no se corrige sola", () => {
    const [f] = compararRevision(contrato(), [lectura({ campo: "superficieTotal", estado: "diferente", valorDocumento: "130", valorNumero: 130 })]);
    assert.equal(f!.aplicable, false);
    assert.equal(cambioPorValorDocumento("superficieTotal", "130"), null);
  });
  it("usar valor del contrato", () => {
    assert.deepEqual(cambioPorValorDocumento("canonUf", "UF 31,5"), { canonUf: 31.5 });
    assert.deepEqual(cambioPorValorDocumento("vencimiento", " 31-03-2028 "), { vencimiento: "31-03-2028" });
    assert.equal(cambioPorValorDocumento("garantiaUf", "no dice"), null);
  });
  it("completa y ordena lo que devuelve la IA", () => {
    const l = normalizarLecturas([
      {
        campo: "garantiaUf",
        estado: "coincide",
        valorDocumento: " 30 ",
        valorNumero: 30,
        documento: "a.pdf",
        pagina: 0,
        cita: "x",
        comentario: "",
      },
    ]);
    assert.equal(l.length, 8);
    assert.equal(l[0]!.campo, "canonUf");
    assert.equal(l[0]!.estado, "no_encontrado");
    assert.equal(l[1]!.valorDocumento, "30");
    assert.equal(l[1]!.pagina, null);
  });
});

describe("rentas · base de datos", () => {
  it("mapea un contrato y lo vuelve a fila", () => {
    const f = {
      id: "c1",
      numero: 3,
      arrendatario_id: "a1",
      unidad_historial: "Bodega 3",
      descripcion: "",
      direccion: "Huasco 55",
      bodega_p1: "100.50",
      bodega_p2: 0,
      local_p1: null,
      oficina_p1: "0",
      oficina_p2: "0",
      canon_uf: "38.6060",
      garantia_uf: null,
      historial_alzas: "",
      proximo_reajuste_texto: "",
      proximo_reajuste_fecha: "2027-04-01",
      inicio_plazo: "",
      vencimiento: "",
      prorroga: "",
      aviso_termino: "",
      notas: "",
      por_confirmar: true,
      duda: "¿Local 4 o 5?",
      estado_2027: "otro",
      renta_objetivo_2027: null,
    } as FilaContrato;
    const c = mapearContrato(f, [{ contrato_id: "c1", recinto_id: "r2" }, { contrato_id: "c1", recinto_id: "r1" }, { contrato_id: "x", recinto_id: "r9" }], (id) =>
      id === "r1" ? 1 : 2,
    );
    assert.deepEqual(c.recintoIds, ["r1", "r2"]);
    assert.equal(c.canonUf, 38.606);
    assert.equal(c.garantiaUf, null);
    assert.equal(c.superficies.bodegaP1, 100.5);
    assert.equal(c.superficies.localP1, 0);
    assert.equal(c.estado2027, null);
    assert.equal(c.porConfirmar, true);
    const fila = contratoAFila(c);
    assert.equal(fila.canon_uf, 38.606);
    assert.equal(fila.por_confirmar, true);
    assert.equal("numero" in fila, false);
  });
  it("historial: mes como YYYY-MM y renta numérica", () => {
    const h = mapearHistorial({
      mes: "2024-09-01",
      unidad: "Bodega 1",
      arrendatario: "Fertec",
      arrendatario_clave: "fertec",
      renta_uf: "110.4100",
      vacante: false,
      estimado: false,
      nota: "",
    });
    assert.equal(h.mes, "2024-09");
    assert.equal(h.rentaUf, 110.41);
  });
  it("descarta lecturas y decisiones con forma rara", () => {
    assert.equal(leerLecturas([{ campo: "canonUf", estado: "coincide" }, { campo: "otro", estado: "coincide" }, null]).length, 1);
    assert.deepEqual(leerDecisiones({ canonUf: "ignorar", garantiaUf: "borrar", x: "ignorar" }), { canonUf: "ignorar" });
    assert.deepEqual(leerDecisiones([]), {});
  });
  it("carpeta de documentos de un contrato", () => {
    const id = "0b4bd5e2-4f6e-4a43-9a3b-1f1f8f1f1f1f";
    assert.equal(carpetaRentas(id), `rentas/${id}`);
    assert.equal(contratoDeCarpetaRentas(`rentas/${id}`), id);
    assert.equal(contratoDeCarpetaRentas(`rentas/${id}/x`), null);
    assert.equal(contratoDeCarpetaRentas("rentas/no-es-uuid"), null);
    assert.equal(contratoDeCarpetaRentas(`portico/${id}`), null);
  });
});

describe("rentas · indicadores del historial", () => {
  // Bodega 1: A paga 100 → reajuste 5% → renegocia a 120 (más de 7,5%).
  // Bodega 2: B paga 50 → se va (2 meses vacía) → entra C a 80.
  // Bodega 3: D paga 20 → se va y queda vacía.
  // Patio: nunca cuenta como vacante.
  const historial: FilaHistorial[] = [
    fila("2024-01", "Bodega 1", "A", 100),
    fila("2024-01", "Bodega 2", "B", 50),
    fila("2024-01", "Bodega 3", "D", 20),
    vacio("2024-01", UNIDAD_PATIO),
    fila("2024-02", "Bodega 1", "A", 105),
    vacio("2024-02", "Bodega 2"),
    fila("2024-02", "Bodega 3", "D", 20),
    vacio("2024-02", UNIDAD_PATIO),
    fila("2024-03", "Bodega 1", "A", 105),
    vacio("2024-03", "Bodega 2"),
    vacio("2024-03", "Bodega 3"),
    vacio("2024-03", UNIDAD_PATIO),
    fila("2024-04", "Bodega 1", "A", 120),
    fila("2024-04", "Bodega 2", "C", 80),
    vacio("2024-04", "Bodega 3"),
    vacio("2024-04", UNIDAD_PATIO),
  ];

  it("serie mensual: renta y vacantes sin contar el patio", () => {
    const s = serieMensual(historial);
    assert.deepEqual(
      s.map((r) => [r.mes, r.rentaUf, r.vacantes, r.completo]),
      [
        ["2024-01", 170, 0, true],
        ["2024-02", 125, 1, false],
        ["2024-03", 105, 2, false],
        ["2024-04", 200, 1, false],
      ],
    );
    assert.equal(mesDisponible(s, "2024-02")!.mes, "2024-02");
    assert.equal(mesDisponible(s, "2025-01")!.mes, "2024-04");
    assert.equal(mesDisponible(s, "2023-12"), null);
  });

  it("alza entre dos meses", () => {
    const s = serieMensual(historial);
    const a = alzaEntre(s[0]!, s[3]!);
    assert.equal(a.difUf, 30);
    assert.equal(a.meses, 3);
    assert.equal(a.difAnualUf, 360);
    assert.ok(Math.abs(a.pct - 30 / 170) < 1e-9);
  });

  it("de dónde viene el alza: la suma calza con la diferencia", () => {
    const o = Object.fromEntries(origenAlza(historial, "2024-01", "2024-04").map((x) => [x.tipo, x]));
    // Bodega 1: +5 reajuste, luego 105→120 (+14,3%): 5,25 reajuste base + 9,75 renegociación.
    assert.equal(o.reajuste!.uf, 10.25);
    assert.equal(o.renegociacion!.uf, 9.75);
    // Bodega 2: B (50) → C (80) = +30, aunque estuvo 2 meses vacía.
    assert.equal(o.nuevo_arrendatario!.uf, 30);
    assert.equal(o.nuevo_arrendatario!.cantidad, 1);
    // Bodega 3: D se fue y nadie entró.
    assert.equal(o.vacancia!.uf, -20);
    const total = Object.values(o).reduce((t, x) => t + x.uf, 0);
    assert.equal(total, 30);
  });

  it("cambios de arrendatario con meses vacíos", () => {
    const c = cambiosDeArrendatario(historial);
    assert.equal(c.length, 1);
    assert.equal(c[0]!.unidad, "Bodega 2");
    assert.equal(c[0]!.mesesVacio, 2);
    assert.equal(c[0]!.alzaUf, 30);
    assert.equal(c[0]!.alzaPct, 0.6);
    const r = resumirCambios(c);
    assert.equal(r.subieron, 1);
    assert.equal(cambiosPorAnio(c)[0]!.anio, "2024");
  });

  it("mediana, años al ritmo anterior y tiempo antes", () => {
    assert.equal(mediana([3, 1, 2]), 2);
    assert.equal(mediana([1, 2, 3, 4]), 2.5);
    assert.equal(mediana([]), 0);
    assert.equal(aniosParaLograr(0.1, 0), null);
    assert.ok(Math.abs(aniosParaLograr(0.21, 0.1)! - 2) < 1e-9);
    const s = serieMensual([
      fila("2020-01", "Bodega 1", "A", 100),
      fila("2021-01", "Bodega 1", "A", 110),
      fila("2022-01", "Bodega 1", "A", 121),
    ]);
    const t = tiempoAntesParaSubir(s, s[2]!, 0.2);
    assert.equal(t!.desde.mes, "2020-01");
    assert.equal(t!.meses, 24);
    assert.equal(tiempoAntesParaSubir(s, s[2]!, 0.5), null);
  });
});
