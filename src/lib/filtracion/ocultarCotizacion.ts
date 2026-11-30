/**
 * PROPUESTA (pendiente del OK de Cristóbal): las cotizaciones viven solo en la
 * pestaña Gastos. En Filtraciones se OCULTAN la columna Cotización, el contador
 * "Sin cotiz." y los pendientes de cotización en "Falta por llenar".
 * No se borra ningún dato: solo no se muestra.
 *
 * Para revertir: no pasar `ocultarCotizacion` a EventoFiltracionConsolidado
 * (o borrar este archivo y sus usos).
 */
import type { ProyectoFiltracionEnriquecido } from "@/lib/filtracion/completitud";
import type { KpiFiltro } from "@/lib/filtracion/filtrosEvento";

/** Los pendientes de cotización de cada problema tienen id "cotizacion_<problema>". */
export function esItemCotizacion(id: string): boolean {
  return id.startsWith("cotizacion_");
}

export const KPIS_COTIZACION: KpiFiltro[] = ["sin_cotizacion"];

/** La misma filtración, con el % de avance y "Falta por llenar" calculados sin la cotización. */
export function sinCotizacionEnCompletitud(p: ProyectoFiltracionEnriquecido): ProyectoFiltracionEnriquecido {
  const items = p.completitud.items.filter((i) => !esItemCotizacion(i.id));
  const aplicables = p.completitud.aplicables.filter((i) => !esItemCotizacion(i.id));
  const completos = aplicables.filter((i) => i.completo).length;
  const faltantes = aplicables.filter((i) => !i.completo);
  return {
    ...p,
    completitud: {
      items,
      aplicables,
      completos,
      total: aplicables.length,
      faltantes,
      porcentaje: aplicables.length === 0 ? 100 : Math.round((completos / aplicables.length) * 100),
      todoCompleto: faltantes.length === 0,
    },
  };
}
