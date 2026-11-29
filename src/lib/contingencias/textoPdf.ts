/**
 * Extrae el texto de un PDF en el navegador con pdf.js (Mozilla, gratis).
 * El archivo no se envía a ningún servicio: se lee en el equipo de quien lo sube.
 * Solo navegador (se importa de forma diferida desde componentes cliente).
 */

type ItemTexto = { str: string; transform: number[] };

/**
 * Devuelve el texto del PDF por líneas (agrupa por altura en la página).
 * Un escaneo o una foto devuelven [] porque no tienen texto.
 */
export async function lineasDePdf(file: File, maxPaginas = 3): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  const global = globalThis as { pdfjsWorker?: unknown };
  if (!global.pdfjsWorker) {
    // Procesador de pdf.js en la misma página: no requiere publicar un archivo worker aparte.
    // @ts-expect-error -- el worker de pdf.js no trae declaración de tipos
    global.pdfjsWorker = await import("pdfjs-dist/build/pdf.worker.min.mjs");
  }

  const datos = new Uint8Array(await file.arrayBuffer());
  const tarea = pdfjs.getDocument({ data: datos });
  const doc = await tarea.promise;
  const lineas: string[] = [];
  try {
    for (let p = 1; p <= Math.min(doc.numPages, maxPaginas); p++) {
      const pagina = await doc.getPage(p);
      const contenido = await pagina.getTextContent();
      const filas = new Map<number, { x: number; s: string }[]>();
      for (const item of contenido.items as ItemTexto[]) {
        if (!("str" in item) || !item.str.trim()) continue;
        const y = Math.round(item.transform[5]! / 3) * 3;
        const x = item.transform[4]!;
        const fila = filas.get(y) ?? [];
        fila.push({ x, s: item.str });
        filas.set(y, fila);
      }
      const ordenadas = [...filas.entries()].sort((a, b) => b[0] - a[0]);
      for (const [, items] of ordenadas) {
        lineas.push(
          items
            .sort((a, b) => a.x - b.x)
            .map((i) => i.s)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim(),
        );
      }
    }
  } finally {
    await tarea.destroy();
  }
  return lineas.filter(Boolean);
}
