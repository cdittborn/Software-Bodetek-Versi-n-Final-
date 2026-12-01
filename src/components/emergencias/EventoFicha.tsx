import type { SupabaseClient } from "@supabase/supabase-js";
import { EventoPestanas, type SeccionEvento } from "@/components/emergencias/EventoPestanas";
import { cargarResumenEncabezado } from "@/lib/contingencias/cargar";
import { leerCategoria, leerSubtipo } from "@/lib/categorias/lectura";
import type { DatosEventoFiltracion } from "@/lib/filtracion/cargarDatosEventoFiltracion";
import { eventoInformeHref } from "@/lib/informe-seguro/rutas";
import {
  eventoDashboardHref,
  eventoGastosHref,
  eventoHref,
  eventoMaterialesHref,
  subtipoHref,
} from "@/lib/trabajos";

type Props = {
  supabase: SupabaseClient;
  datos: DatosEventoFiltracion;
  activa: SeccionEvento;
  /** Contenido de la pestaña. */
  children: React.ReactNode;
};

/**
 * Ficha de un evento de Contingencias › Lluvias: encabezado (categoría › subcategoría,
 * nombre, período) con las pestañas Filtraciones, Gastos, Materiales y Visualización de
 * informe, y el botón DASHBOARD GENERAL. Debajo va el contenido de la pestaña.
 */
export async function EventoFicha({ supabase, datos, activa, children }: Props) {
  const { categoriaId, subtipoId, eventoId } = datos;
  const [categoria, subtipo, resumen] = await Promise.all([
    leerCategoria(supabase, categoriaId),
    leerSubtipo(supabase, subtipoId),
    cargarResumenEncabezado(supabase, eventoId),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-10">
      <EventoPestanas
        categoria={categoria?.nombre ?? "Contingencias"}
        subcategoria={subtipo?.nombre ?? "Lluvias"}
        hrefSubcategoria={subtipoHref(categoriaId, subtipoId)}
        nombre={datos.eventoNombre}
        fechaEvento={resumen.fechaEvento}
        primerGasto={resumen.primerGasto}
        ultimoGasto={resumen.ultimoGasto}
        activa={activa}
        hrefs={{
          filtraciones: eventoHref(categoriaId, subtipoId, eventoId),
          gastos: eventoGastosHref(categoriaId, subtipoId, eventoId),
          materiales: eventoMaterialesHref(categoriaId, subtipoId, eventoId),
          informe: eventoInformeHref(categoriaId, subtipoId, eventoId),
        }}
        contadores={{
          filtraciones: datos.emergencias.length,
          ...(resumen.gastos != null ? { gastos: resumen.gastos } : {}),
          materiales: resumen.compras,
        }}
        hrefsExtra={{ dashboard: eventoDashboardHref(categoriaId, subtipoId, eventoId) }}
      />
      {children}
    </main>
  );
}

/** Aviso amarillo dentro de una pestaña. */
export function AvisoPestana({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{children}</p>
  );
}
