import { test } from "node:test";
import assert from "node:assert/strict";
import { FACHADAS_DEL_PLANO } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import {
  asignarTitulos,
  empresaCorta,
  filtrarFachadas,
  nombreFachada,
  textoEmpresas,
  type FachadaVista,
  type Orientacion,
} from "@/lib/fachadas/vista/logica";

/** La orientación que propone el SQL 20261209120000 (sacada del plano). Las 7 que faltan quedan para Pablo. */
const PROPUESTA =
  "01=O 02=N 03=O 04=P 05=O 06=O 07=S 08=P 09=P 10=N 11=S 12=P 13=P 14=N 15=S 16=S 17=P 18=S 19=P 20=N " +
  "21=O 22=P 23=N 24=O 25=P 26=O 27=P 28=O 29=P 30=O 32=P 33=O 34=S 35=P 36=O 40=O 41=P 42=N 43=P 44=P " +
  "45=P 46=N 47=P 49=O 50=N 51=O 52=P 53=N 54=O 55=N 56=O 58=P 59=N 60=P 61=S 62=P 63=P 64=S 65=S 66=S 67=S 68=O";
const LETRA: Record<string, Orientacion> = { O: "oriente", P: "poniente", N: "norte", S: "sur" };
const orientacionDe = new Map<string, Orientacion>(
  PROPUESTA.split(" ").map((par) => {
    const [n, l] = par.split("=");
    return [`F-${n}`, LETRA[l]] as const;
  }),
);

function conPropuesta(): FachadaVista[] {
  return FACHADAS_DEL_PLANO.map((f) => ({ ...f, orientacion: orientacionDe.get(f.codigo) ?? null }));
}

const titulos = (lista: FachadaVista[]) => Object.fromEntries(asignarTitulos(lista).map((f) => [f.codigo, nombreFachada(f)]));

test("propuesta: 62 con orientación y 7 vacías", () => {
  assert.equal(orientacionDe.size, 62);
  const vacias = FACHADAS_DEL_PLANO.filter((f) => !orientacionDe.has(f.codigo)).map((f) => f.codigo);
  assert.deepEqual(vacias, ["F-31", "F-37", "F-38", "F-39", "F-48", "F-57", "F-69"]);
});

test("título: unidad y orientación; sin orientación queda 'Fachada N'", () => {
  const t = titulos(conPropuesta());
  assert.equal(t["F-21"], "Local 1 · Oriente");
  assert.equal(t["F-02"], "Bodega 1A · Norte");
  assert.equal(t["F-68"], "Bodega de maestros · Oriente");
  assert.equal(t["F-38"], "Taller de maestros · Fachada 1");
  assert.equal(t["F-48"], "Bodega S-1 · Fachada 1");
});

test("título: los 69 quedan distintos entre sí", () => {
  const t = Object.values(titulos(conPropuesta()));
  assert.equal(t.length, 69);
  assert.equal(new Set(t).size, 69);
});

test("repetidos: distinto sitio lleva '· Sitio N'", () => {
  const t = titulos(conPropuesta());
  assert.equal(t["F-27"], "Local 4 · Poniente · Sitio 1");
  assert.equal(t["F-62"], "Local 4 · Poniente · Sitio 2");
  assert.equal(t["F-29"], "Local 5 · Poniente · Sitio 1");
  assert.equal(t["F-63"], "Local 5 · Poniente · Sitio 2");
  // Los que no chocan no llevan sitio.
  assert.equal(t["F-26"], "Local 4 · Oriente");
});

test("repetidos: misma unidad y orientación se numeran por código", () => {
  const t = titulos(conPropuesta());
  assert.equal(t["F-44"], "Bodega S-3 · Poniente 1");
  assert.equal(t["F-45"], "Bodega S-3 · Poniente 2");
  assert.equal(t["F-46"], "Bodega S-3 · Norte");
  assert.deepEqual(
    ["F-64", "F-65", "F-66", "F-67"].map((c) => t[c]),
    ["Cierre Calle Huasco · Sur 1", "Cierre Calle Huasco · Sur 2", "Cierre Calle Huasco · Sur 3", "Cierre Calle Huasco · Sur 4"],
  );
});

test("repetidos: si solo una da a un andén, esa lleva '· andén' y no se numera", () => {
  const lista = conPropuesta().map((f) => (f.codigo === "F-45" ? { ...f, daAAnden: true } : f));
  const t = titulos(lista);
  assert.equal(t["F-44"], "Bodega S-3 · Poniente");
  assert.equal(t["F-45"], "Bodega S-3 · Poniente · andén");
});

test("sin orientación: hoy 'Local 4 · Fachada 1' de los dos sitios también se distingue", () => {
  const t = titulos(FACHADAS_DEL_PLANO.map((f) => ({ ...f })));
  assert.equal(t["F-26"], "Local 4 · Fachada 1 · Sitio 1");
  assert.equal(t["F-62"], "Local 4 · Fachada 1 · Sitio 2");
  assert.equal(new Set(Object.values(t)).size, 69);
});

test("sin asignarTitulos (demo): el nombre se arma igual", () => {
  const f = { ...FACHADAS_DEL_PLANO[20], orientacion: "oriente" as const };
  assert.equal(nombreFachada(f), "Local 1 · Oriente");
  assert.equal(nombreFachada(FACHADAS_DEL_PLANO[20]), "Local 1 · Fachada 1");
});

test("empresas: todas con coma (ficha) y la primera con +N (tabla y plano)", () => {
  const empresas = [
    { recintoId: "1", recinto: "S5", empresa: "IDIEM" },
    { recintoId: "2", recinto: "S4", empresa: null },
    { recintoId: "3", recinto: "S3", empresa: "SINSEF" },
    { recintoId: "4", recinto: "S2", empresa: "ACME" },
  ];
  assert.equal(textoEmpresas({ empresas }), "IDIEM, SINSEF, ACME");
  assert.equal(empresaCorta({ empresas }), "IDIEM +2");
  assert.equal(empresaCorta({ empresas: [empresas[0]] }), "IDIEM");
  assert.equal(empresaCorta({ empresas: [empresas[1]] }), "");
  assert.equal(empresaCorta({}), "");
});

test("búsqueda: encuentra por el nombre nuevo", () => {
  const lista = asignarTitulos(conPropuesta());
  assert.deepEqual(
    filtrarFachadas(lista, "local 1 · oriente", "todas").map((f) => f.codigo),
    ["F-21"],
  );
});
