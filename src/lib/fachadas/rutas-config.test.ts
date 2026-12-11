import { test } from "node:test";
import assert from "node:assert/strict";
import nextConfig from "../../../next.config";
import { costosHref, reporteHref } from "@/lib/fachadas/rutas";

const SUBTIPO = "58af02ea-84d4-4ec1-b537-3f7bad8f33cf";

/** Aplica los desvíos "beforeFiles" como Next (el primero que calza gana). */
async function destino(ruta: string): Promise<string | null> {
  const r = await nextConfig.rewrites!();
  const lista = Array.isArray(r) ? r : (r.beforeFiles ?? []);
  for (const { source, destination } of lista) {
    const nombres: string[] = [];
    const patron = source.replace(/:(\w+)(\*)?/g, (_m, n: string, estrella?: string) => {
      nombres.push(n);
      return estrella ? "(.*)" : "([^/]+)";
    });
    const m = new RegExp(`^${patron}$`).exec(ruta);
    if (!m) continue;
    return nombres.reduce((d, n, i) => d.replace(`:${n}`, m[i + 1]), destination);
  }
  return null;
}

test("Fachadas: Costos y Reporte general llegan a sus páginas en producción (sin 404)", async () => {
  assert.equal(await destino(costosHref("cat1", SUBTIPO)), `/trabajos/fachadas/cat1/${SUBTIPO}/costos`);
  assert.equal(await destino(reporteHref("cat1", SUBTIPO)), `/trabajos/fachadas/cat1/${SUBTIPO}/reporte`);
  assert.equal(await destino(`/trabajos/c/cat1/s/${SUBTIPO}`), `/trabajos/fachadas/cat1/${SUBTIPO}`);
});
