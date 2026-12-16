import { test } from "node:test";
import assert from "node:assert/strict";
import { leerFechaExif } from "@/lib/letreros/exif";

/** Arma un JPEG mínimo con un bloque EXIF (sin imagen real: solo cabeceras). */
function jpegConExif(
  etiquetas: { ifd0?: Record<number, string>; exif?: Record<number, string> },
  le = true,
): Uint8Array {
  const tiff: number[] = [];
  const w16 = (v: number) => (le ? tiff.push(v & 0xff, v >> 8) : tiff.push(v >> 8, v & 0xff));
  const w32 = (v: number) =>
    le
      ? tiff.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff)
      : tiff.push((v >>> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff);
  const ifd0 = Object.entries(etiquetas.ifd0 ?? {}).map(([k, v]) => [Number(k), v] as const);
  const exif = Object.entries(etiquetas.exif ?? {}).map(([k, v]) => [Number(k), v] as const);
  const tieneExif = exif.length > 0;
  const n0 = ifd0.length + (tieneExif ? 1 : 0);
  const tamIfd0 = 2 + n0 * 12 + 4;
  const tamIfdExif = tieneExif ? 2 + exif.length * 12 + 4 : 0;
  const inicioIfdExif = 8 + tamIfd0;
  let datos = 8 + tamIfd0 + tamIfdExif;
  const textos: string[] = [];
  const offsetDe = (s: string) => {
    const off = datos;
    datos += s.length + 1;
    textos.push(s);
    return off;
  };
  tiff.push(...(le ? [0x49, 0x49] : [0x4d, 0x4d]));
  w16(42);
  w32(8);
  w16(n0);
  for (const [tag, v] of ifd0) {
    w16(tag);
    w16(2);
    w32(v.length + 1);
    w32(offsetDe(v));
  }
  if (tieneExif) {
    w16(0x8769);
    w16(4);
    w32(1);
    w32(inicioIfdExif);
  }
  w32(0);
  if (tieneExif) {
    w16(exif.length);
    for (const [tag, v] of exif) {
      w16(tag);
      w16(2);
      w32(v.length + 1);
      w32(offsetDe(v));
    }
    w32(0);
  }
  for (const s of textos) tiff.push(...[...s].map((c) => c.charCodeAt(0)), 0);
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const largo = app1.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, largo >> 8, largo & 0xff, ...app1, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
}

test("exif: lee DateTimeOriginal (little endian)", () => {
  const jpg = jpegConExif({
    ifd0: { 0x0132: "2026:12:20 08:00:00" },
    exif: { 0x9003: "2026:12:14 10:22:05", 0x9004: "2026:12:15 11:00:00" },
  });
  assert.equal(leerFechaExif(jpg), "2026-12-14T10:22:05");
});

test("exif: big endian y, sin DateTimeOriginal, usa DateTimeDigitized o DateTime", () => {
  assert.equal(leerFechaExif(jpegConExif({ exif: { 0x9004: "2026:11:03 09:15:00" } }, false)), "2026-11-03T09:15:00");
  assert.equal(leerFechaExif(jpegConExif({ ifd0: { 0x0132: "2025:01:31 23:59:59" } })), "2025-01-31T23:59:59");
});

test("exif: sin EXIF, fechas vacías o archivos que no son JPEG → null (no revienta)", () => {
  assert.equal(leerFechaExif(jpegConExif({})), null);
  assert.equal(leerFechaExif(jpegConExif({ exif: { 0x9003: "0000:00:00 00:00:00" } })), null);
  assert.equal(leerFechaExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), null);
  assert.equal(leerFechaExif(new Uint8Array([])), null);
  const cortado = jpegConExif({ exif: { 0x9003: "2026:12:14 10:22:05" } }).slice(0, 30);
  assert.equal(leerFechaExif(cortado), null);
});
