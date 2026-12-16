import { test } from "node:test";
import assert from "node:assert/strict";
import {
  carpetaLetreros,
  despuesHabilitado,
  estadoLetrero,
  fechaFotoSugerida,
  fechaFotoValida,
  filtrarRecintos,
  formatFecha,
  formatFechaHora,
  fotoPrincipal,
  hoyChile,
  indicadores,
  MIN_FOTOS_POR_BLOQUE,
  puedeBorrarRegistro,
  puedeCambiarTipo,
  puedeQuitarFoto,
  recintoDeCarpetaLetreros,
  revisarBloque,
  siguienteTipoSugerido,
  textoRegistro,
  TEXTO_AYUDA_SUBIDA,
  ultimoRegistro,
  type FotoLetrero,
  type RecintoLetreros,
  type RegistroLetrero,
  type TipoFotoLetrero,
} from "@/lib/letreros/reglas";

const foto = (id: string, tipo: TipoFotoLetrero, orden = 0, esPrincipal = false): FotoLetrero => ({
  id,
  objectKey: `letreros/x/${id}.jpg`,
  thumbnailKey: null,
  url: null,
  thumbnailUrl: null,
  nombreArchivo: null,
  tipo,
  esPrincipal,
  orden,
  exifFecha: null,
});

const cinco = (): FotoLetrero[] => [
  foto("a", "frontis", 0),
  foto("b", "letrero", 1),
  foto("c", "detalle", 2),
  foto("d", "detalle", 3),
  foto("e", "detalle", 4),
];

const registro = (etapa: "antes" | "despues", fechaRegistro: string): RegistroLetrero => ({
  id: `${etapa}-${fechaRegistro}`,
  letrero: "marca",
  etapa,
  fechaFoto: fechaRegistro.slice(0, 10),
  fechaRegistro,
  registradoPor: "Cristóbal Dittborn",
  sinLetreroExistente: false,
  observaciones: null,
  fotos: cinco(),
});

function recinto(
  codigo: string,
  tipo: "local" | "bodega",
  marca: [boolean, boolean],
  numero: [boolean, boolean],
  arrendatario: string | null = null,
): RecintoLetreros {
  return {
    id: codigo,
    codigo,
    nombre: codigo,
    tipo,
    arrendatario,
    letreros: {
      marca: {
        antes: marca[0] ? registro("antes", "2026-11-04T12:00:00Z") : null,
        despues: marca[1] ? registro("despues", "2026-12-02T15:30:00Z") : null,
      },
      numero: {
        antes: numero[0] ? registro("antes", "2026-11-05T12:00:00Z") : null,
        despues: numero[1] ? registro("despues", "2026-12-03T12:00:00Z") : null,
      },
    },
  };
}

test("letreros: el mínimo por bloque es 5 y el texto de ayuda es el de la especificación", () => {
  assert.equal(MIN_FOTOS_POR_BLOQUE, 5);
  assert.equal(
    TEXTO_AYUDA_SUBIDA,
    "Suba muchas fotos: mínimo 5 por registro. Incluya una foto del frontis completo del local o bodega y una foto específica del letrero.",
  );
});

test("letreros: un bloque exige 5 fotos, 1 de frontis y 1 del letrero", () => {
  assert.equal(revisarBloque(cinco()).cumple, true);
  const cuatro = revisarBloque(cinco().slice(0, 4));
  assert.equal(cuatro.cumple, false);
  assert.deepEqual(cuatro.faltan, ["1 foto más"]);
  const sinFrontis = revisarBloque(cinco().map((f) => (f.tipo === "frontis" ? { ...f, tipo: "detalle" as const } : f)));
  assert.equal(sinFrontis.cumple, false);
  assert.deepEqual(sinFrontis.faltan, ["1 foto del frontis completo"]);
  const sinLetrero = revisarBloque(cinco().map((f) => (f.tipo === "letrero" ? { ...f, tipo: "detalle" as const } : f)));
  assert.deepEqual(sinLetrero.faltan, ["1 foto específica del letrero"]);
  assert.deepEqual(revisarBloque([]).faltan, ["5 fotos más", "1 foto del frontis completo", "1 foto específica del letrero"]);
  // 10 fotos de frontis no bastan sin una del letrero.
  assert.equal(revisarBloque(Array.from({ length: 10 }, (_, i) => foto(`f${i}`, "frontis"))).cumple, false);
});

test("letreros: quitar o cambiar una foto no puede romper las reglas del bloque", () => {
  const f = cinco();
  assert.equal(puedeQuitarFoto(f, "c"), false, "quedarían 4");
  const seis = [...f, foto("g", "detalle", 5)];
  assert.equal(puedeQuitarFoto(seis, "c"), true);
  assert.equal(puedeQuitarFoto(seis, "a"), false, "es la única de frontis");
  assert.equal(puedeQuitarFoto(seis, "b"), false, "es la única del letrero");
  assert.equal(puedeQuitarFoto(seis, "no-existe"), false);
  assert.equal(puedeCambiarTipo(f, "a", "detalle"), false);
  assert.equal(puedeCambiarTipo(f, "c", "letrero"), true);
  assert.equal(puedeCambiarTipo(f, "b", "frontis"), false);
});

test("letreros: tipo sugerido para las próximas fotos (frontis → letrero → detalle)", () => {
  assert.equal(siguienteTipoSugerido([]), "frontis");
  assert.equal(siguienteTipoSugerido([{ tipo: "frontis" }]), "letrero");
  assert.equal(siguienteTipoSugerido([{ tipo: "frontis" }, { tipo: "letrero" }]), "detalle");
  assert.equal(siguienteTipoSugerido([{ tipo: "letrero" }]), "frontis");
});

test("letreros: foto principal = la marcada; si no, la primera de letrero; si no, la primera", () => {
  assert.equal(fotoPrincipal(cinco())?.id, "b");
  assert.equal(fotoPrincipal([...cinco().map((f) => (f.id === "d" ? { ...f, esPrincipal: true } : f))])?.id, "d");
  assert.equal(fotoPrincipal([foto("z", "detalle", 3), foto("y", "frontis", 1)])?.id, "y");
  assert.equal(fotoPrincipal([foto("x", "letrero", 9), foto("w", "letrero", 2)])?.id, "w");
  assert.equal(fotoPrincipal([]), null);
});

test("letreros: estados, Después bloqueado sin Antes y Antes no se borra con Después", () => {
  const sin = { antes: null, despues: null };
  const pendiente = { antes: registro("antes", "2026-11-01T00:00:00Z"), despues: null };
  const reparado = { ...pendiente, despues: registro("despues", "2026-12-01T00:00:00Z") };
  assert.equal(estadoLetrero(sin), "sin_registro");
  assert.equal(estadoLetrero(pendiente), "pendiente");
  assert.equal(estadoLetrero(reparado), "reparado");
  assert.equal(despuesHabilitado(sin), false);
  assert.equal(despuesHabilitado(pendiente), true);
  assert.equal(puedeBorrarRegistro(pendiente, "antes"), true);
  assert.equal(puedeBorrarRegistro(reparado, "antes"), false);
  assert.equal(puedeBorrarRegistro(reparado, "despues"), true);
  assert.equal(puedeBorrarRegistro(sin, "antes"), false);
});

test("letreros: indicadores cuentan letreros (2 por recinto) y recintos por tipo", () => {
  const lista = [
    recinto("19", "local", [true, true], [true, false]),
    recinto("1A", "bodega", [false, false], [false, false]),
    recinto("2", "bodega", [true, false], [true, true]),
  ];
  assert.deepEqual(indicadores(lista), {
    recintos: 3,
    locales: 1,
    bodegas: 2,
    sinRegistro: 2,
    pendientes: 2,
    reparados: 2,
  });
});

test("letreros: filtros por tipo, estado (cualquiera de los 2 letreros) y búsqueda sin tildes", () => {
  const lista = [
    recinto("19", "local", [true, true], [true, false], "Ferretería El Perno"),
    recinto("1A", "bodega", [false, false], [false, false], "BUPA"),
    recinto("2", "bodega", [true, false], [true, true], "Óptica Sur"),
  ];
  const codigos = (f: Parameters<typeof filtrarRecintos>[1]) => filtrarRecintos(lista, f).map((r) => r.codigo);
  assert.deepEqual(codigos({ q: "", tipo: "bodega", estado: "" }), ["1A", "2"]);
  assert.deepEqual(codigos({ q: "", tipo: "", estado: "reparado" }), ["19", "2"]);
  assert.deepEqual(codigos({ q: "", tipo: "", estado: "pendiente" }), ["19", "2"]);
  assert.deepEqual(codigos({ q: "", tipo: "", estado: "sin_registro" }), ["1A"]);
  assert.deepEqual(codigos({ q: "ferreteria", tipo: "", estado: "" }), ["19"]);
  assert.deepEqual(codigos({ q: "optica", tipo: "bodega", estado: "" }), ["2"]);
  assert.deepEqual(codigos({ q: "1a", tipo: "", estado: "" }), ["1A"]);
});

test("letreros: fechas en formato chileno y texto del registro", () => {
  assert.equal(formatFecha("2026-12-14"), "14-12-2026");
  assert.equal(formatFecha(null), "—");
  // 14-12-2026 13:05 UTC = 10:05 en Santiago (horario de verano, UTC-3).
  assert.equal(formatFechaHora("2026-12-14T13:05:00Z"), "14-12-2026 10:05");
  assert.equal(
    textoRegistro("antes", "2026-12-14T13:05:00Z", "Cristóbal Dittborn"),
    "Antes · registrado el 14-12-2026 10:05 por Cristóbal Dittborn",
  );
  assert.equal(textoRegistro("despues", "2026-12-14T13:05:00Z", null), "Después · registrado el 14-12-2026 10:05");
  assert.equal(hoyChile(new Date("2026-12-15T02:00:00Z")), "2026-12-14");
  assert.equal(
    ultimoRegistro(recinto("19", "local", [true, true], [true, false])),
    "2026-12-02T15:30:00Z",
  );
  assert.equal(ultimoRegistro(recinto("1A", "bodega", [false, false], [false, false])), null);
});

test("letreros: fecha de la foto = EXIF de la primera foto que lo traiga, si no hoy; nunca futura", () => {
  assert.equal(fechaFotoSugerida([], "2026-12-16"), "2026-12-16");
  assert.equal(
    fechaFotoSugerida([{ exifFecha: null }, { exifFecha: "2026-12-10T09:30:00" }, { exifFecha: "2026-12-01T00:00:00" }], "2026-12-16"),
    "2026-12-10",
  );
  assert.equal(fechaFotoValida("2026-12-16", "2026-12-16"), true);
  assert.equal(fechaFotoValida("2026-12-17", "2026-12-16"), false);
  assert.equal(fechaFotoValida("", "2026-12-16"), false);
  assert.equal(fechaFotoValida("1999-12-31", "2026-12-16"), false);
});

test("letreros: carpeta en R2 por recinto", () => {
  const id = "3f2b6c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f";
  assert.equal(carpetaLetreros(id), `letreros/${id}`);
  assert.equal(recintoDeCarpetaLetreros(`letreros/${id}`), id);
  assert.equal(recintoDeCarpetaLetreros(`letreros/${id}/otra`), null);
  assert.equal(recintoDeCarpetaLetreros("letreros/no-es-uuid"), null);
  assert.equal(recintoDeCarpetaLetreros(`fachadas/${id}`), null);
});
