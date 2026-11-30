/**
 * Nombre automático de una contingencia: "{Subcategoría} · {Mes} {Año}".
 *
 * - "Lluvias · Agosto 2026"
 * - Si ya hay una ese mes en la misma subcategoría: "Lluvias · 16 de agosto 2026"
 * - Si también coincide el día: "Lluvias · 16 de agosto 2026 (2)", "(3)"…
 *
 * El nombre no se escribe a mano: la base exige que no se repita dentro de la
 * subcategoría (contingencias_nombre_unico).
 */
const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

function partes(fecha: string): { dia: number; mes: string; anio: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  if (!m) return null;
  const mes = MESES[Number(m[2]) - 1];
  if (!mes) return null;
  return { dia: Number(m[3]), mes, anio: Number(m[1]) };
}

const normalizar = (s: string) => s.trim().toLocaleLowerCase("es");

/**
 * @param subcategoria nombre de la subcategoría del menú ("Lluvias", "Robos"…)
 * @param fechaInicio fecha de inicio en formato AAAA-MM-DD
 * @param existentes nombres de las otras contingencias de la misma subcategoría
 */
export function nombreContingencia(
  subcategoria: string,
  fechaInicio: string,
  existentes: string[],
): string {
  const sub = subcategoria.trim() || "Contingencia";
  const p = partes(fechaInicio);
  if (!p) return sub;
  const usados = new Set(existentes.map(normalizar));
  const libre = (n: string) => !usados.has(normalizar(n));

  const porMes = `${sub} · ${p.mes[0]!.toUpperCase()}${p.mes.slice(1)} ${p.anio}`;
  if (libre(porMes)) return porMes;

  const porDia = `${sub} · ${p.dia} de ${p.mes} ${p.anio}`;
  if (libre(porDia)) return porDia;

  for (let n = 2; ; n++) {
    const conNumero = `${porDia} (${n})`;
    if (libre(conNumero)) return conNumero;
  }
}
