/**
 * Lee una planilla de gastos de contingencia (.xlsx) con el formato de
 * "DAÑOS LLUVIAS …": hojas CONTRATISTAS REPARACIONES, INSUMOS,
 * SERVICIOS ADICIONALES y PERSONAL BODETEK.
 *
 * Solo lectura y solo servidor (usa zlib). No trae datos: los lee del
 * archivo que se le pase. Muestra la planilla TAL COMO VIENE, sin corregir.
 */
import { inflateRawSync } from "node:zlib";
import { cuotaDesdeDetalle } from "@/lib/contingencias/alertas";
import {
  normalizarDestino,
  type Contingencia,
  type GastoContingencia,
  type OpcionDestino,
  type RepartoGasto,
  type TipoDocumento,
  type TipoGasto,
} from "@/lib/contingencias/gastos";

// ---------------------------------------------------------------------------
// .xlsx = zip con XML adentro
// ---------------------------------------------------------------------------

function leerZip(buf: Buffer): Map<string, Buffer> {
  const archivos = new Map<string, Buffer>();
  let fin = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new Error("El archivo no es un Excel (.xlsx) válido.");
  const total = buf.readUInt16LE(fin + 10);
  let p = buf.readUInt32LE(fin + 16);
  for (let k = 0; k < total; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const metodo = buf.readUInt16LE(p + 10);
    const tamComprimido = buf.readUInt32LE(p + 20);
    const largoNombre = buf.readUInt16LE(p + 28);
    const largoExtra = buf.readUInt16LE(p + 30);
    const largoComentario = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nombre = buf.toString("utf8", p + 46, p + 46 + largoNombre);
    const inicio = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const datos = buf.subarray(inicio, inicio + tamComprimido);
    archivos.set(nombre, metodo === 8 ? inflateRawSync(datos) : Buffer.from(datos));
    p += 46 + largoNombre + largoExtra + largoComentario;
  }
  return archivos;
}

function decodificar(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

function atributos(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:]+)="([^"]*)"/g)) out[m[1]!] = decodificar(m[2]!);
  return out;
}

function textos(xml: string): string {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodificar(m[1]!)).join("");
}

type Celda = string | number | null;
type Hoja = Map<string, Celda>;

function leerHojas(buf: Buffer): Map<string, Hoja> {
  const zip = leerZip(buf);
  const texto = (n: string) => zip.get(n)?.toString("utf8") ?? "";

  const compartidos = [...texto("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    textos(m[1]!),
  );
  const rels = new Map<string, string>();
  for (const m of texto("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s[^>]*>/g)) {
    const a = atributos(m[0]);
    if (a.Id && a.Target) rels.set(a.Id, a.Target.replace(/^\/?(xl\/)?/, "xl/"));
  }

  const hojas = new Map<string, Hoja>();
  for (const m of texto("xl/workbook.xml").matchAll(/<sheet\s[^>]*>/g)) {
    const a = atributos(m[0]);
    const ruta = rels.get(a["r:id"] ?? "");
    if (!a.name || !ruta) continue;
    const hoja: Hoja = new Map();
    for (const c of texto(ruta).matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const at = atributos(c[1]!);
      const interior = c[2] ?? "";
      const v = /<v>([\s\S]*?)<\/v>/.exec(interior)?.[1];
      let valor: Celda = null;
      if (at.t === "s" && v != null) valor = compartidos[Number(v)] ?? null;
      else if (at.t === "inlineStr") valor = textos(interior);
      else if (at.t === "str" || at.t === "e") valor = v != null ? decodificar(v) : null;
      else if (v != null) valor = Number(v);
      if (at.r) hoja.set(at.r, valor);
    }
    hojas.set(normalizarDestino(a.name).toUpperCase(), hoja);
  }
  return hojas;
}

// ---------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------

function columna(letra: string, desplazamiento: number): string {
  let n = 0;
  for (const ch of letra) n = n * 26 + (ch.charCodeAt(0) - 64);
  n += desplazamiento;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function num(v: Celda): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const t = v.trim().replace(/\./g, "").replace(",", ".");
    if (!t || !/^-?\d+(\.\d+)?$/.test(t)) return null;
    return Number(t);
  }
  return null;
}

/** Texto para mostrar: 92142.0 → "92142"; "-", "S/N" y vacíos → null. */
function texto(v: Celda): string | null {
  if (v == null) return null;
  const s = typeof v === "number" ? (Number.isInteger(v) ? String(v) : String(v)) : normalizarDestino(v);
  if (!s || s === "-" || /^s\/n$/i.test(s) || /^sin cotizaci[oó]n$/i.test(s)) return null;
  return s;
}

/** Fecha serial de Excel → YYYY-MM-DD. */
function fecha(v: Celda): string | null {
  const n = num(v);
  if (n == null || n < 1) return null;
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86_400_000);
  return d.toISOString().slice(0, 10);
}

const SIN_RECINTO = new Set(["ESPACIO COMUN", "ESPACIO COMÚN", "ADMINISTRACION", "ADMINISTRACIÓN", "GARITA P1"]);

/**
 * Redondea a pesos los montos del reparto (la planilla tiene divisiones como
 * neto/9). Si la suma sin redondear coincide con el neto, ajusta el resto para
 * que cuadre exacto; si no coincide, lo deja como viene para que la diferencia
 * se vea en "Sin repartir".
 */
export function redondearReparto(montos: number[], neto: number): number[] {
  const suma = montos.reduce((s, m) => s + m, 0);
  if (Math.abs(suma - neto) >= 1 || montos.length === 0) return montos.map((m) => Math.round(m));
  const base = montos.map((m) => Math.floor(m));
  let resto = Math.round(neto - base.reduce((s, m) => s + m, 0));
  const orden = montos
    .map((m, i) => ({ i, frac: m - Math.floor(m) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of orden) {
    if (resto <= 0) break;
    base[i]! += 1;
    resto -= 1;
  }
  return base;
}

// ---------------------------------------------------------------------------
// Hojas → gastos
// ---------------------------------------------------------------------------

type Formato = {
  hoja: string;
  tipo: TipoGasto;
  col: {
    empresa: string;
    detalle: string;
    fecha?: string;
    documento: string;
    neto: string;
    iva: string;
    cotizacion?: string;
    montoCotizacion?: string;
  };
  primerDestino: string;
  destinos: number;
};

const FORMATOS: Formato[] = [
  {
    hoja: "CONTRATISTAS REPARACIONES",
    tipo: "contratista",
    col: { empresa: "C", detalle: "D", cotizacion: "E", montoCotizacion: "F", documento: "G", neto: "H", iva: "I" },
    primerDestino: "L",
    destinos: 4,
  },
  {
    hoja: "INSUMOS",
    tipo: "insumo",
    col: { empresa: "C", fecha: "D", detalle: "E", documento: "F", neto: "G", iva: "H" },
    primerDestino: "K",
    destinos: 9,
  },
  {
    hoja: "SERVICIOS ADICIONALES",
    tipo: "servicio",
    col: { empresa: "C", fecha: "D", detalle: "E", documento: "F", neto: "G", iva: "H" },
    primerDestino: "K",
    destinos: 8,
  },
];

function leerGastos(hoja: Hoja, f: Formato): GastoContingencia[] {
  const out: GastoContingencia[] = [];
  for (let fila = 4; fila < 1000; fila++) {
    const item = num(hoja.get(`B${fila}`) ?? null);
    if (item == null) {
      if (out.length > 0) break;
      continue;
    }
    const v = (c: string) => hoja.get(`${c}${fila}`) ?? null;
    const neto = Math.round(num(v(f.col.neto)) ?? 0);
    const iva = Math.round(num(v(f.col.iva)) ?? 0);
    const documento = texto(v(f.col.documento));
    const tipoDocumento: TipoDocumento = /^bh/i.test(documento ?? "") ? "boleta_honorarios" : "factura";

    const crudos: { destino: string; monto: number }[] = [];
    for (let k = 0; k < f.destinos; k++) {
      const cDest = columna(f.primerDestino, k * 3);
      const nombre = texto(v(cDest));
      const monto = num(v(columna(cDest, 1))) ?? 0;
      if (nombre || monto) crudos.push({ destino: nombre ?? "(sin nombre)", monto });
    }
    const montos = redondearReparto(
      crudos.map((c) => c.monto),
      neto,
    );
    const repartos: RepartoGasto[] = crudos
      .map((c, i) => {
        const destino = normalizarDestino(c.destino);
        return {
          recintoId: SIN_RECINTO.has(destino.toUpperCase()) ? null : `excel:${destino.toUpperCase()}`,
          destino,
          montoNeto: montos[i] ?? 0,
        };
      })
      .filter((r) => r.montoNeto !== 0);

    out.push({
      id: `excel-${f.tipo}-${fila}`,
      tipo: f.tipo,
      empresa: texto(v(f.col.empresa)) ?? "",
      fecha: f.col.fecha ? fecha(v(f.col.fecha)) : null,
      detalle: texto(v(f.col.detalle)) ?? "",
      tipoDocumento,
      numeroDocumento: documento,
      numeroCotizacion: f.col.cotizacion ? texto(v(f.col.cotizacion)) : null,
      montoCotizacion: f.col.montoCotizacion ? num(v(f.col.montoCotizacion)) : null,
      valorNeto: neto,
      valorIva: iva,
      valorTotal: neto + iva,
      tieneDocumentoAdjunto: false,
      tieneCotizacionAdjunta: false,
      // "50% …" / "100% …" del detalle pasan a ser la cuota 1 de 2 / 2 de 2.
      cuota: f.tipo === "contratista" ? cuotaDesdeDetalle(texto(v(f.col.detalle)) ?? "") : null,
      repartos,
    });
  }
  return out;
}

/**
 * La planilla anota la cotización solo en la cuota del 50%; la cuota del 100%
 * de la misma empresa (fila siguiente) muestra esa misma cotización.
 */
function heredarCotizacion(gastos: GastoContingencia[]): GastoContingencia[] {
  return gastos.map((g, i) => {
    const prev = gastos[i - 1];
    if (
      g.tipo === "contratista" &&
      !g.numeroCotizacion &&
      g.montoCotizacion == null &&
      /^100\s*%/.test(g.detalle) &&
      prev &&
      prev.empresa === g.empresa &&
      /^50\s*%/.test(prev.detalle)
    ) {
      const notas = (prev.notasCorreccion ?? []).map((n) => `${n} (cotización de la cuota del 50%)`);
      const historial = (prev.historial ?? []).map((e) => ({
        ...e,
        id: `${e.id}-cuota`,
        nota: `${e.nota ?? "Corrección"} (cotización de la cuota del 50%)`,
      }));
      return {
        ...g,
        numeroCotizacion: prev.numeroCotizacion,
        montoCotizacion: prev.montoCotizacion,
        ...(notas.length ? { notasCorreccion: [...(g.notasCorreccion ?? []), ...notas] } : {}),
        ...(historial.length ? { historial: [...(g.historial ?? []), ...historial] } : {}),
      };
    }
    return g;
  });
}

// ---------------------------------------------------------------------------
// Correcciones confirmadas (archivo aparte; la planilla original no se edita)
// ---------------------------------------------------------------------------

const CAMPOS_CORREGIBLES = {
  montoCotizacion: "monto cotizado",
  numeroCotizacion: "N° de cotización",
  numeroDocumento: "N° de documento",
  valorNeto: "neto",
  valorIva: "IVA",
  empresa: "empresa",
  detalle: "detalle",
  fecha: "fecha",
} as const;

type CampoCorregible = keyof typeof CAMPOS_CORREGIBLES;

export type Correccion = {
  id: string;
  estado: "confirmada" | "pendiente" | string;
  /**
   * "confirmacion": confirma cómo se lee la planilla, sin cambiar ningún valor.
   * "agregar_gasto": agrega un gasto que no está en la planilla (campo `gasto`).
   */
  tipo?: "confirmacion" | "agregar_gasto" | string;
  /** Solo para "agregar_gasto": el gasto que se agrega. */
  gasto?: {
    tipo: TipoGasto;
    empresa: string;
    detalle: string;
    valorNeto: number;
    valorIva?: number;
    fecha?: string | null;
    numeroDocumento?: string | null;
  };
  /** Solo para "agregar_gasto": compra de "Materiales comprados" de la que se completan fecha, N°, IVA y recintos. */
  completarDesdeCompra?: { proveedor: string; material: string };
  hoja: string;
  fila?: number | number[];
  campo?: string;
  valorPlanilla?: string | number | null;
  valorCorregido?: string | number | null;
  motivo?: string;
  confirmadaPor?: string;
  /** YYYY-MM-DD */
  fecha?: string;
};

const TIPO_POR_HOJA: Record<string, TipoGasto> = {
  "CONTRATISTAS REPARACIONES": "contratista",
  INSUMOS: "insumo",
  "SERVICIOS ADICIONALES": "servicio",
  "PERSONAL BODETEK": "personal",
};

function mostrarValor(campo: CampoCorregible, v: unknown): string {
  if (typeof v === "number" && campo !== "numeroCotizacion" && campo !== "numeroDocumento") {
    return `$${v.toLocaleString("es-CL")}`;
  }
  return v == null || v === "" ? "vacío" : String(v);
}

/**
 * Aplica las correcciones "confirmadas" a los gastos leídos. Solo corrige si el
 * valor actual coincide con `valorPlanilla` (seguro ante filas movidas o planilla
 * cambiada); si no, deja el gasto igual y devuelve un aviso.
 */
export function aplicarCorrecciones(
  gastos: GastoContingencia[],
  correcciones: Correccion[],
): { gastos: GastoContingencia[]; aplicadas: string[]; confirmaciones: string[]; avisos: string[] } {
  const aplicadas: string[] = [];
  const confirmaciones: string[] = [];
  const avisos: string[] = [];
  const porId = new Map(gastos.map((g) => [g.id, g]));
  const agregados: GastoContingencia[] = [];

  for (const c of correcciones) {
    if (c.estado !== "confirmada") continue;
    if (c.tipo === "confirmacion") {
      confirmaciones.push(c.id);
      continue;
    }
    if (c.tipo === "agregar_gasto") {
      const nuevo = gastoAgregado(c);
      if (!nuevo) {
        avisos.push(`La corrección “${c.id}” no se aplicó: falta el gasto a agregar (tipo, empresa y neto).`);
        continue;
      }
      agregados.push(nuevo);
      aplicadas.push(c.id);
      continue;
    }
    const tipo = TIPO_POR_HOJA[normalizarDestino(c.hoja).toUpperCase()];
    const campo = c.campo as CampoCorregible | undefined;
    if (!tipo || typeof c.fila !== "number" || !campo || !(campo in CAMPOS_CORREGIBLES)) {
      avisos.push(`La corrección “${c.id}” no se aplicó: falta hoja, fila o campo válidos.`);
      continue;
    }
    const id = `excel-${tipo}-${c.fila}`;
    const g = porId.get(id);
    if (!g) {
      avisos.push(`La corrección “${c.id}” no se aplicó: no hay gasto en la fila ${c.fila} de ${c.hoja}.`);
      continue;
    }
    const actual = g[campo];
    if (c.valorPlanilla !== undefined && String(actual ?? "") !== String(c.valorPlanilla ?? "")) {
      avisos.push(
        `La corrección “${c.id}” no se aplicó: la planilla dice ${mostrarValor(campo, actual)} y se esperaba ${mostrarValor(campo, c.valorPlanilla)}.`,
      );
      continue;
    }
    const nuevo = { ...g, [campo]: c.valorCorregido ?? null } as GastoContingencia;
    if (campo === "valorNeto" || campo === "valorIva") nuevo.valorTotal = nuevo.valorNeto + nuevo.valorIva;
    nuevo.historial = [
      ...(g.historial ?? []),
      {
        id: `correccion-${c.id}`,
        fecha: `${c.fecha ?? "2026-11-28"}T15:00:00Z`,
        autor: c.confirmadaPor ?? "Corrección confirmada",
        accion: "editado",
        nota: "Corrección de la planilla",
        cambios: [
          {
            campo: CAMPOS_CORREGIBLES[campo].replace(/^./, (l) => l.toUpperCase()),
            antes: mostrarValor(campo, actual),
            despues: mostrarValor(campo, c.valorCorregido),
          },
        ],
      },
    ];
    nuevo.notasCorreccion = [
      ...(g.notasCorreccion ?? []),
      `Corregido: ${CAMPOS_CORREGIBLES[campo]} ${mostrarValor(campo, actual)} → ${mostrarValor(campo, c.valorCorregido)}${c.motivo ? `. ${c.motivo}` : ""}`,
    ];
    porId.set(id, nuevo);
    aplicadas.push(c.id);
  }
  return { gastos: [...gastos.map((g) => porId.get(g.id) ?? g), ...agregados], aplicadas, confirmaciones, avisos };
}

/** Gasto que no estaba en la planilla, agregado por una corrección confirmada. */
function gastoAgregado(c: Correccion): GastoContingencia | null {
  const d = c.gasto;
  if (!d || !d.tipo || !d.empresa?.trim() || typeof d.valorNeto !== "number") return null;
  const valorIva = d.valorIva ?? (d.tipo === "personal" ? 0 : Math.round(d.valorNeto * 0.19));
  return {
    id: `correccion-${c.id}`,
    tipo: d.tipo,
    empresa: d.empresa.trim(),
    fecha: d.fecha ?? null,
    detalle: d.detalle ?? "",
    tipoDocumento: "factura",
    numeroDocumento: d.numeroDocumento ?? null,
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: d.valorNeto,
    valorIva,
    valorTotal: d.valorNeto + valorIva,
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: false,
    repartos: [],
    ...(c.completarDesdeCompra ? { origenCompra: c.completarDesdeCompra } : {}),
    notasCorreccion: [`Agregado: no estaba en la planilla${c.motivo ? `. ${c.motivo}` : ""}`],
    historial: [
      {
        id: `correccion-${c.id}`,
        fecha: `${c.fecha ?? "2026-12-01"}T15:00:00Z`,
        autor: c.confirmadaPor ?? "Corrección confirmada",
        accion: "creado",
        nota: "Agregado a la planilla",
        cambios: [],
      },
    ],
  };
}

function leerPersonal(hoja: Hoja): GastoContingencia[] {
  const out: GastoContingencia[] = [];
  const periodos = [texto(hoja.get("D3") ?? null), texto(hoja.get("E3") ?? null)]
    .filter(Boolean)
    .map((s) => s!.replace(/^COSTO EMPRESA\s*/i, "").toLowerCase());
  for (let fila = 4; fila < 100; fila++) {
    if (num(hoja.get(`B${fila}`) ?? null) == null) {
      if (out.length > 0) break;
      continue;
    }
    const meses = [num(hoja.get(`D${fila}`) ?? null) ?? 0, num(hoja.get(`E${fila}`) ?? null) ?? 0];
    const total = Math.round(num(hoja.get(`F${fila}`) ?? null) ?? meses[0]! + meses[1]!);
    out.push({
      id: `excel-personal-${fila}`,
      tipo: "personal",
      empresa: texto(hoja.get(`C${fila}`) ?? null) ?? "",
      fecha: null,
      detalle: periodos.length ? `Costo empresa ${periodos.join(" y ")}` : "Costo empresa",
      tipoDocumento: "otro",
      numeroDocumento: null,
      numeroCotizacion: null,
      montoCotizacion: null,
      valorNeto: total,
      valorIva: 0,
      valorTotal: total,
      tieneDocumentoAdjunto: false,
      tieneCotizacionAdjunta: false,
      repartos: [],
    });
  }
  return out;
}

export type ContingenciaDesdeExcel = {
  contingencia: Contingencia;
  destinos: OpcionDestino[];
  /** Ids de las correcciones confirmadas: las que cambian un valor y las que solo confirman la lectura. */
  correccionesAplicadas: string[];
  /** Correcciones confirmadas que no se pudieron aplicar. */
  avisosCorrecciones: string[];
};

export function contingenciaDesdeExcel(
  buf: Buffer,
  datos: Pick<
    Contingencia,
    "id" | "nombre" | "subtipoId" | "subcategoria" | "evento" | "fechaInicio" | "fechaFin" | "descripcion"
  >,
  correcciones: Correccion[] = [],
): ContingenciaDesdeExcel {
  const hojas = leerHojas(buf);
  const leidos: GastoContingencia[] = [];
  for (const f of FORMATOS) {
    const hoja = hojas.get(f.hoja);
    if (!hoja) throw new Error(`Falta la hoja "${f.hoja}" en el Excel.`);
    leidos.push(...leerGastos(hoja, f));
  }
  const personal = hojas.get("PERSONAL BODETEK");
  if (personal) leidos.push(...leerPersonal(personal));

  // Las correcciones van antes de heredar la cotización, para que la cuota del 100% herede el valor corregido.
  const corregido = aplicarCorrecciones(leidos, correcciones);
  const contratistas = heredarCotizacion(corregido.gastos.filter((g) => g.tipo === "contratista"));
  const gastos = [...contratistas, ...corregido.gastos.filter((g) => g.tipo !== "contratista")];

  const destinos = new Map<string, OpcionDestino>();
  for (const g of gastos) {
    for (const r of g.repartos) destinos.set(r.recintoId ?? r.destino, { recintoId: r.recintoId, destino: r.destino });
  }

  return {
    contingencia: { ...datos, aprendizajes: "", gastos },
    destinos: [...destinos.values()].sort(
      (a, b) => Number(a.recintoId == null) - Number(b.recintoId == null) || a.destino.localeCompare(b.destino, "es"),
    ),
    correccionesAplicadas: [...corregido.aplicadas, ...corregido.confirmaciones],
    avisosCorrecciones: corregido.avisos,
  };
}
