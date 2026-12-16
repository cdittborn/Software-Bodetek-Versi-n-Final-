/**
 * Lee la fecha en que se tomó una foto JPEG (EXIF DateTimeOriginal; si no, DateTimeDigitized o DateTime).
 * Sin librerías ni DOM: recibe los bytes del archivo. Devuelve "YYYY-MM-DDTHH:MM:SS" o null.
 * Hay que leerla del archivo ORIGINAL: al comprimir en el navegador (canvas) el EXIF se pierde.
 */

const TAG_EXIF_IFD = 0x8769;
const TAG_DATETIME = 0x0132;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_DATETIME_DIGITIZED = 0x9004;
const TIPO_ASCII = 2;

/** Cuántos bytes del comienzo del archivo bastan para encontrar el EXIF (va al principio del JPEG). */
export const BYTES_CABECERA_EXIF = 256 * 1024;

function aIso(texto: string): string | null {
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(texto.trim());
  if (!m) return null;
  const [, a, mes, d, h, mi, s] = m;
  const anio = Number(a);
  const nMes = Number(mes);
  const dia = Number(d);
  if (anio < 1990 || anio > 2100 || nMes < 1 || nMes > 12 || dia < 1 || dia > 31) return null;
  if (Number(h) > 23 || Number(mi) > 59 || Number(s) > 59) return null;
  return `${a}-${mes}-${d}T${h}:${mi}:${s}`;
}

type LectorTiff = {
  vista: DataView;
  inicio: number;
  fin: number;
  le: boolean;
};

function u16(t: LectorTiff, pos: number): number | null {
  if (pos < t.inicio || pos + 2 > t.fin) return null;
  return t.vista.getUint16(pos, t.le);
}

function u32(t: LectorTiff, pos: number): number | null {
  if (pos < t.inicio || pos + 4 > t.fin) return null;
  return t.vista.getUint32(pos, t.le);
}

/** Lee las etiquetas de un IFD: etiqueta → { tipo, cuenta, posición del valor }. */
function leerIfd(t: LectorTiff, offset: number): Map<number, { tipo: number; cuenta: number; pos: number }> {
  const out = new Map<number, { tipo: number; cuenta: number; pos: number }>();
  const base = t.inicio + offset;
  const n = u16(t, base);
  if (n == null || n > 1000) return out;
  for (let i = 0; i < n; i++) {
    const e = base + 2 + i * 12;
    const tag = u16(t, e);
    const tipo = u16(t, e + 2);
    const cuenta = u32(t, e + 4);
    if (tag == null || tipo == null || cuenta == null) break;
    out.set(tag, { tipo, cuenta, pos: e + 8 });
  }
  return out;
}

function leerAscii(t: LectorTiff, entrada: { tipo: number; cuenta: number; pos: number }): string | null {
  if (entrada.tipo !== TIPO_ASCII || entrada.cuenta < 19 || entrada.cuenta > 64) return null;
  const off = u32(t, entrada.pos);
  if (off == null) return null;
  const desde = t.inicio + off;
  if (desde < t.inicio || desde + entrada.cuenta > t.fin) return null;
  let s = "";
  for (let i = 0; i < entrada.cuenta; i++) {
    const c = t.vista.getUint8(desde + i);
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
}

function fechaDeTiff(vista: DataView, inicio: number, fin: number): string | null {
  if (inicio + 8 > fin) return null;
  const orden = vista.getUint16(inicio, false);
  const le = orden === 0x4949;
  if (!le && orden !== 0x4d4d) return null;
  const t: LectorTiff = { vista, inicio, fin, le };
  if (u16(t, inicio + 2) !== 42) return null;
  const ifd0 = u32(t, inicio + 4);
  if (ifd0 == null) return null;
  const tags0 = leerIfd(t, ifd0);
  let original: string | null = null;
  let digitalizada: string | null = null;
  const exifPtr = tags0.get(TAG_EXIF_IFD);
  if (exifPtr) {
    const off = u32(t, exifPtr.pos);
    if (off != null) {
      const tagsExif = leerIfd(t, off);
      const o = tagsExif.get(TAG_DATETIME_ORIGINAL);
      const d = tagsExif.get(TAG_DATETIME_DIGITIZED);
      original = o ? aIso(leerAscii(t, o) ?? "") : null;
      digitalizada = d ? aIso(leerAscii(t, d) ?? "") : null;
    }
  }
  const dt = tags0.get(TAG_DATETIME);
  const general = dt ? aIso(leerAscii(t, dt) ?? "") : null;
  return original ?? digitalizada ?? general;
}

export function leerFechaExif(datos: ArrayBuffer | Uint8Array): string | null {
  try {
    const bytes = datos instanceof Uint8Array ? datos : new Uint8Array(datos);
    const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 4 || vista.getUint16(0, false) !== 0xffd8) return null;
    let pos = 2;
    while (pos + 4 <= bytes.length) {
      if (vista.getUint8(pos) !== 0xff) return null;
      const marcador = vista.getUint8(pos + 1);
      // Inicio de la imagen comprimida o fin: ya no hay más cabeceras.
      if (marcador === 0xda || marcador === 0xd9) return null;
      const largo = vista.getUint16(pos + 2, false);
      if (largo < 2) return null;
      const fin = Math.min(bytes.length, pos + 2 + largo);
      if (
        marcador === 0xe1 &&
        pos + 10 <= fin &&
        vista.getUint32(pos + 4, false) === 0x45786966 && // "Exif"
        vista.getUint16(pos + 8, false) === 0
      ) {
        const fecha = fechaDeTiff(vista, pos + 10, fin);
        if (fecha) return fecha;
      }
      pos += 2 + largo;
    }
    return null;
  } catch {
    return null;
  }
}

/** En el navegador: lee solo el comienzo del archivo. */
export async function leerFechaExifDeArchivo(file: Blob): Promise<string | null> {
  try {
    const buf = await file.slice(0, BYTES_CABECERA_EXIF).arrayBuffer();
    return leerFechaExif(buf);
  } catch {
    return null;
  }
}
