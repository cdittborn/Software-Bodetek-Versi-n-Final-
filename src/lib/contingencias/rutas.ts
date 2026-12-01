/**
 * Links antiguos de "Techumbres y canales › Lluvias y temporales": la subcategoría pasó a
 * Contingencias con su mismo id, así que basta cambiar el id de la categoría en la dirección.
 * Sin consultar la base (ids fijos de la migración 20261128120000_contingencias).
 */
import { CATEGORIA_CONTINGENCIAS_ID, CATEGORIA_TECHUMBRES_ID, SUBTIPO_LLUVIAS_ID } from "@/lib/trabajos";

const ANTIGUA = `/trabajos/c/${CATEGORIA_TECHUMBRES_ID}/s/${SUBTIPO_LLUVIAS_ID}`;

/** Nueva dirección para un link antiguo de Lluvias; null si no es uno. */
export function redireccionLluviasAntigua(pathname: string): string | null {
  const ruta = pathname.toLowerCase();
  if (ruta !== ANTIGUA && !ruta.startsWith(`${ANTIGUA}/`)) return null;
  return `/trabajos/c/${CATEGORIA_CONTINGENCIAS_ID}/s/${SUBTIPO_LLUVIAS_ID}${pathname.slice(ANTIGUA.length)}`;
}
