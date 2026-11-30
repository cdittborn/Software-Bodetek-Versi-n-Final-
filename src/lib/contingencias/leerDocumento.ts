/**
 * Lee datos de una factura, boleta o cotización a partir del TEXTO del PDF
 * (sin IA: patrones de los documentos tributarios chilenos).
 * Lo que no encuentra queda vacío; nunca inventa un valor.
 */
import type { TipoDocumento } from "@/lib/contingencias/gastos";

export type CampoLeido = "empresa" | "fecha" | "tipoDocumento" | "numeroDocumento" | "neto" | "iva" | "total";

export type DatosDocumento = {
  empresa?: string;
  /** YYYY-MM-DD */
  fecha?: string;
  tipoDocumento?: TipoDocumento;
  numeroDocumento?: string;
  neto?: number;
  iva?: number;
  total?: number;
  leidos: CampoLeido[];
};

export type DatosCotizacion = {
  numero?: string;
  monto?: number;
  /** Quien emite la cotización (mismo criterio que en la factura). */
  empresa?: string;
  /** YYYY-MM-DD */
  fecha?: string;
  leidos: ("numeroCotizacion" | "montoCotizacion" | "empresa" | "fecha")[];
};

// ---------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------

function limpiarLineas(texto: string | string[]): string[] {
  const lineas = Array.isArray(texto) ? texto : texto.split(/\r?\n/);
  return lineas.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
}

function sinTildes(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Quita porcentajes ("19%", "13,75 %") para que no se confundan con montos. */
function sinPorcentajes(s: string): string {
  return s.replace(/\d+(?:[.,]\d+)?\s*%/g, " ");
}

const MONTO_RE = /\$?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?(?![\d.])/g;

/** Montos de una línea en pesos enteros ("$ 1.234.567" → 1234567). */
export function montosEnLinea(linea: string): number[] {
  const out: number[] = [];
  for (const m of sinPorcentajes(linea).matchAll(MONTO_RE)) {
    const n = Number(m[1]!.replace(/\./g, ""));
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

/** Monto que sigue a una etiqueta: en la misma línea, después de la etiqueta, o en la siguiente. */
function montoTrasEtiqueta(lineas: string[], etiqueta: RegExp, excluir?: RegExp): number | undefined {
  for (let i = lineas.length - 1; i >= 0; i--) {
    const linea = lineas[i]!;
    const m = etiqueta.exec(sinTildes(linea));
    if (!m || (excluir && excluir.test(sinTildes(linea)))) continue;
    const despues = linea.slice(m.index + m[0].length);
    const enLinea = montosEnLinea(despues);
    if (enLinea.length) return enLinea[enLinea.length - 1];
    const siguiente = lineas[i + 1];
    if (siguiente) {
      const sig = montosEnLinea(siguiente);
      if (sig.length) return sig[0];
    }
  }
  return undefined;
}

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

function fechaValida(a: number, m: number, d: number): string | undefined {
  if (a < 2000 || a > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCMonth() !== m - 1) return undefined;
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Primera fecha de una línea, en cualquiera de los formatos habituales. */
export function fechaEnLinea(linea: string): string | undefined {
  const s = sinTildes(linea).toLowerCase();
  const larga = /(\d{1,2})\s+de\s+([a-z]+)\s+(?:de|del)\s+(\d{4})/.exec(s);
  if (larga && MESES[larga[2]!]) return fechaValida(+larga[3]!, MESES[larga[2]!]!, +larga[1]!);
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return fechaValida(+iso[1]!, +iso[2]!, +iso[3]!);
  const corta = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  if (corta) return fechaValida(+corta[3]!, +corta[2]!, +corta[1]!);
  return undefined;
}

function buscarFecha(lineas: string[]): string | undefined {
  for (const l of lineas) {
    if (/fecha/i.test(l) && /emisi|fecha\s*:/i.test(sinTildes(l))) {
      const f = fechaEnLinea(l);
      if (f) return f;
    }
  }
  for (const l of lineas) {
    if (/fecha/i.test(l)) {
      const f = fechaEnLinea(l);
      if (f) return f;
    }
  }
  for (const l of lineas) {
    const f = fechaEnLinea(l);
    if (f) return f;
  }
  return undefined;
}

const NUMERO_RE = /(?:N\s*[°ºo]\.?|Nro\.?|Numero|Folio)\s*:?\s*(\d{1,10})\b/i;

const PALABRAS_NO_EMPRESA =
  /factura|boleta|r\.?\s*u\.?\s*t|giro|direcci|fono|tel[eé]f|e-?mail|correo|www\.|fecha|electr[oó]nica|s\.?\s*i\.?\s*i\.?|comuna|ciudad|casa matriz|sucursal|n\s*[°º]|folio|se[ñn]or|cotizaci|p[aá]gina|timbre|resoluci/i;
const SUFIJO_EMPRESA = /\b(s\.?\s?p\.?\s?a\.?|ltda\.?|limitada|s\.\s?a\.?|e\.?\s?i\.?\s?r\.?\s?l\.?|cia\.?)(?=\s|$|,)/i;

/** Razón social del emisor: está antes de los datos del cliente ("Señor(es)", "Receptor"). */
function buscarEmpresa(lineas: string[]): string | undefined {
  const finEmisor = lineas.findIndex((l) => /se[ñn]or(?:\(?es\)?)?\s*:|receptor|cliente\s*:|raz[oó]n social receptor/i.test(l));
  const zona = (finEmisor > 0 ? lineas.slice(0, finEmisor) : lineas.slice(0, 15)).map((l) =>
    l.replace(/^raz[oó]n social\s*(del emisor)?\s*:?\s*/i, "").trim(),
  );
  const candidatas = zona.filter(
    (l) => l.length >= 3 && l.length <= 80 && /[a-záéíóúñ]{3}/i.test(l) && !PALABRAS_NO_EMPRESA.test(l),
  );
  return candidatas.find((l) => SUFIJO_EMPRESA.test(l)) ?? (zona.some((l) => SUFIJO_EMPRESA.test(l)) ? undefined : candidatas[0]);
}

// ---------------------------------------------------------------------------
// Factura / boleta
// ---------------------------------------------------------------------------

export function leerFactura(texto: string | string[]): DatosDocumento {
  const lineas = limpiarLineas(texto);
  const todo = sinTildes(lineas.join("\n"));
  const datos: DatosDocumento = { leidos: [] };
  if (lineas.length === 0) return datos;

  const esBoleta = /boleta\s+de\s+(honorarios|prestacion\s+de\s+servicios)/i.test(todo);
  const esFactura = /factura/i.test(todo);
  if (esBoleta) datos.tipoDocumento = "boleta_honorarios";
  else if (esFactura) datos.tipoDocumento = "factura";

  // Número: el que acompaña al título del documento; si no, el primero que aparezca.
  const idxTitulo = lineas.findIndex((l) => /factura|boleta/i.test(l));
  const zonaNumero = idxTitulo >= 0 ? lineas.slice(idxTitulo, idxTitulo + 4) : [];
  for (const l of [...zonaNumero, ...lineas]) {
    const m = NUMERO_RE.exec(sinTildes(l));
    if (m) {
      datos.numeroDocumento = m[1];
      break;
    }
  }

  datos.fecha = buscarFecha(lineas);
  datos.empresa = buscarEmpresa(lineas);

  if (esBoleta) {
    const honorarios =
      montoTrasEtiqueta(lineas, /total\s+honorarios/i) ?? montoTrasEtiqueta(lineas, /honorarios/i);
    if (honorarios != null) {
      datos.neto = honorarios;
      datos.iva = 0;
      datos.total = honorarios;
    }
  } else {
    const neto = montoTrasEtiqueta(lineas, /(monto\s+neto|total\s+neto|valor\s+neto|neto|sub\s*-?\s*total|afecto)/i, /exento/i);
    const iva = montoTrasEtiqueta(lineas, /\bi\.?\s?v\.?\s?a\.?(?![a-z])/i, /exento|retenido/i);
    const total = montoTrasEtiqueta(lineas, /(monto\s+total|total\s+a\s+pagar|\btotal\b)/i, /neto|exento|sub\s*-?\s*total|honorarios|items?\b/i);
    datos.neto = neto;
    datos.iva = iva;
    datos.total = total;
    // Completar el que falte si los otros dos están.
    if (datos.neto == null && datos.total != null && datos.iva != null && datos.total >= datos.iva) {
      datos.neto = datos.total - datos.iva;
    }
    if (datos.iva == null && datos.neto != null && datos.total != null && datos.total >= datos.neto) {
      datos.iva = datos.total - datos.neto;
    }
    if (datos.total == null && datos.neto != null && datos.iva != null) {
      datos.total = datos.neto + datos.iva;
    }
  }

  const leidos: CampoLeido[] = [];
  if (datos.empresa) leidos.push("empresa");
  if (datos.fecha) leidos.push("fecha");
  if (datos.tipoDocumento) leidos.push("tipoDocumento");
  if (datos.numeroDocumento) leidos.push("numeroDocumento");
  if (datos.neto != null) leidos.push("neto");
  if (datos.iva != null) leidos.push("iva");
  if (datos.total != null) leidos.push("total");
  datos.leidos = leidos;
  return datos;
}

/** ¿Se leyó lo mínimo para que valga la pena (número o algún monto)? */
export function lecturaUtil(d: DatosDocumento): boolean {
  return d.numeroDocumento != null || d.neto != null || d.total != null;
}

// ---------------------------------------------------------------------------
// Cotización
// ---------------------------------------------------------------------------

export function leerCotizacion(texto: string | string[]): DatosCotizacion {
  const lineas = limpiarLineas(texto);
  const datos: DatosCotizacion = { leidos: [] };
  if (lineas.length === 0) return datos;

  for (const l of lineas) {
    const s = sinTildes(l);
    const m =
      /cotizacion\s*(?:N\s*[°ºo]\.?|Nro\.?|numero|#)?\s*:?\s*([A-Z0-9][A-Z0-9-]{0,15})\b/i.exec(s) ??
      (/cotizacion/i.test(s) ? NUMERO_RE.exec(s) : null);
    if (m && /\d/.test(m[1]!)) {
      datos.numero = m[1];
      break;
    }
  }
  if (!datos.numero) {
    const m = NUMERO_RE.exec(sinTildes(lineas.join("\n")));
    if (m) datos.numero = m[1];
  }

  const neto = montoTrasEtiqueta(lineas, /(monto\s+neto|total\s+neto|valor\s+neto|neto|sub\s*-?\s*total)/i, /exento/i);
  if (neto != null) {
    datos.monto = neto;
  } else {
    const iva = montoTrasEtiqueta(lineas, /\bi\.?\s?v\.?\s?a\.?(?![a-z])/i);
    const total = montoTrasEtiqueta(lineas, /(monto\s+total|\btotal\b)/i, /neto|sub\s*-?\s*total/i);
    if (total != null && iva != null && total >= iva) datos.monto = total - iva;
  }

  datos.empresa = buscarEmpresa(lineas);
  datos.fecha = buscarFecha(lineas);

  if (datos.numero) datos.leidos.push("numeroCotizacion");
  if (datos.monto != null) datos.leidos.push("montoCotizacion");
  if (datos.empresa) datos.leidos.push("empresa");
  if (datos.fecha) datos.leidos.push("fecha");
  return datos;
}
