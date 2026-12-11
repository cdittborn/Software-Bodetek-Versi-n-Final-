import { subtipoHref } from "@/lib/trabajos";

export function fachadaHref(
  categoriaId: string,
  subtipoId: string,
  fachadaId: string,
): string {
  return `${subtipoHref(categoriaId, subtipoId)}/f/${fachadaId}`;
}

export function reporteHref(categoriaId: string, subtipoId: string): string {
  return `${subtipoHref(categoriaId, subtipoId)}/reporte`;
}

/** Página "Costos de Fachadas" (…/costos). */
export function costosHref(categoriaId: string, subtipoId: string): string {
  return `${subtipoHref(categoriaId, subtipoId)}/costos`;
}

export function intervencionHref(
  categoriaId: string,
  subtipoId: string,
  fachadaId: string,
  intervencionId: string,
): string {
  return `${fachadaHref(categoriaId, subtipoId, fachadaId)}/i/${intervencionId}`;
}
