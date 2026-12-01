/**
 * Carga de los gastos y cotizaciones de un evento (Contingencias › Lluvias) desde el servidor.
 * El evento es la contingencia: todo cuelga de evento_id.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  SELECT_COTIZACION,
  SELECT_GASTO,
  SELECT_HISTORIAL,
  conHistorial,
  contingenciaDeEvento,
  mapearCotizaciones,
  mapearGastos,
  opcionesDestino,
  tablaNoExiste,
  type FilaCotizacion,
  type FilaEventoContingencia,
  type FilaGasto,
  type FilaHistorial,
  type FilaRecintoDestino,
} from "@/lib/contingencias/filas";
import type { Cotizacion } from "@/lib/contingencias/cotizaciones";
import type { Contingencia, GastoContingencia, OpcionDestino } from "@/lib/contingencias/gastos";
import { construirUrlPublica } from "@/lib/r2/utils";
import { CATEGORIA_CONTINGENCIAS_ID, SUBTIPO_LLUVIAS_ID, subtipoHref } from "@/lib/trabajos";

function urlPublica(key: string): string | null {
  try {
    return construirUrlPublica(key);
  } catch {
    return null;
  }
}

export type GastosEvento = {
  gastos: GastoContingencia[];
  cotizaciones: Cotizacion[];
  /** Las tablas todavía no están en la base (SQL sin aplicar). */
  tablasPendientes: boolean;
  error: string | null;
};

/**
 * Gastos (con su reparto) y cotizaciones de un evento. Sirve con la sesión de la persona
 * (respeta los permisos) y con el cliente de administración (link del liquidador).
 */
export async function cargarGastosEvento(
  supabase: SupabaseClient,
  eventoId: string,
  opciones: { historial?: boolean; urls?: boolean } = {},
): Promise<GastosEvento> {
  const urlDe = opciones.urls === false ? () => null : urlPublica;
  const [gastos, cotizaciones, historial] = await Promise.all([
    supabase.from("contingencia_gastos").select(SELECT_GASTO).eq("evento_id", eventoId),
    supabase.from("contingencia_cotizaciones").select(SELECT_COTIZACION).eq("evento_id", eventoId),
    opciones.historial
      ? supabase
          .from("contingencia_gasto_historial")
          .select(SELECT_HISTORIAL)
          .eq("evento_id", eventoId)
          .order("ocurrido_at", { ascending: true })
      : Promise.resolve({ data: [] as FilaHistorial[], error: null }),
  ]);
  for (const res of [gastos, cotizaciones, historial]) {
    if (res.error) {
      if (tablaNoExiste(res.error)) return { gastos: [], cotizaciones: [], tablasPendientes: true, error: null };
      return { gastos: [], cotizaciones: [], tablasPendientes: false, error: res.error.message };
    }
  }
  const cots = mapearCotizaciones((cotizaciones.data ?? []) as unknown as FilaCotizacion[], urlDe);
  let lista = mapearGastos((gastos.data ?? []) as unknown as FilaGasto[], urlDe, cots);
  if (opciones.historial) {
    lista = conHistorial(
      { id: eventoId, nombre: "", subtipoId: "", subcategoria: "", evento: null, fechaInicio: "", fechaFin: null, descripcion: "", aprendizajes: "", gastos: lista },
      (historial.data ?? []) as unknown as FilaHistorial[],
    ).gastos;
  }
  return { gastos: lista, cotizaciones: cots, tablasPendientes: false, error: null };
}

export type FichaGastos = {
  contingencia: Contingencia | null;
  cotizaciones: Cotizacion[];
  destinos: OpcionDestino[];
  tablasPendientes: boolean;
  error: string | null;
};

/** Todo lo de la pestaña "Gastos": el evento como contingencia, sus cotizaciones y los destinos del reparto. */
export async function cargarFichaGastos(
  supabase: SupabaseClient,
  input: { eventoId: string; subtipoId: string; subcategoria: string },
): Promise<FichaGastos> {
  const [evento, recintos, gastos] = await Promise.all([
    supabase
      .from("eventos")
      .select("id, nombre, fecha, descripcion, aprendizajes")
      .eq("id", input.eventoId)
      .maybeSingle(),
    supabase
      .from("recintos")
      .select("id, codigo, nombre, arrendatario_actual")
      .order("codigo", { ascending: true }),
    cargarGastosEvento(supabase, input.eventoId, { historial: true }),
  ]);
  const destinos = opcionesDestino((recintos.data ?? []) as FilaRecintoDestino[]);
  const vacia = { contingencia: null, cotizaciones: [], destinos };
  if (evento.error) {
    // Columnas descripcion/aprendizajes sin crear: el SQL todavía no se aplicó.
    if (evento.error.code === "42703" || tablaNoExiste(evento.error)) {
      return { ...vacia, tablasPendientes: true, error: null };
    }
    return { ...vacia, tablasPendientes: false, error: evento.error.message };
  }
  if (gastos.tablasPendientes || gastos.error) {
    return { ...vacia, tablasPendientes: gastos.tablasPendientes, error: gastos.error };
  }
  if (!evento.data) return { ...vacia, tablasPendientes: false, error: null };
  return {
    contingencia: contingenciaDeEvento(
      evento.data as FilaEventoContingencia,
      input.subtipoId,
      input.subcategoria,
      gastos.gastos,
    ),
    cotizaciones: gastos.cotizaciones,
    destinos,
    tablasPendientes: false,
    error: null,
  };
}

/** Permiso del módulo Trabajos, que es el que usan los gastos. */
export async function permisoContingencias(
  supabase: SupabaseClient,
  rol: string,
): Promise<{ puedeVer: boolean; puedeEditar: boolean }> {
  const { data } = await supabase
    .from("modulo_permisos")
    .select("puede_ver, puede_editar")
    .eq("rol", rol)
    .eq("modulo", "trabajos")
    .maybeSingle();
  return { puedeVer: data?.puede_ver === true, puedeEditar: data?.puede_editar === true };
}

/** Contingencias › Lluvias (ids fijos de la migración). */
export function hrefContingenciasLluvias(): string {
  return subtipoHref(CATEGORIA_CONTINGENCIAS_ID, SUBTIPO_LLUVIAS_ID);
}

export type ResumenEncabezadoEvento = {
  fechaEvento: string;
  primerGasto: string | null;
  ultimoGasto: string | null;
  /** null si las tablas de gastos todavía no existen. */
  gastos: number | null;
  compras: number;
};

/** Datos livianos para el encabezado con pestañas: período y contadores. */
export async function cargarResumenEncabezado(
  supabase: SupabaseClient,
  eventoId: string,
): Promise<ResumenEncabezadoEvento> {
  const [evento, gastos, compras] = await Promise.all([
    supabase.from("eventos").select("fecha").eq("id", eventoId).maybeSingle(),
    supabase.from("contingencia_gastos").select("fecha").eq("evento_id", eventoId),
    supabase.from("compras_materiales").select("id", { count: "exact", head: true }).eq("evento_id", eventoId),
  ]);
  const fechas = gastos.error
    ? []
    : ((gastos.data ?? []) as { fecha: string | null }[])
        .map((g) => g.fecha)
        .filter((f): f is string => !!f)
        .sort();
  return {
    fechaEvento: (evento.data?.fecha as string | null) ?? "",
    primerGasto: fechas[0] ?? null,
    ultimoGasto: fechas[fechas.length - 1] ?? null,
    gastos: gastos.error ? null : (gastos.data ?? []).length,
    compras: compras.error ? 0 : (compras.count ?? 0),
  };
}
