/** Carga de Contingencias desde el servidor (páginas /contingencias). */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  SELECT_CONTINGENCIA,
  SELECT_HISTORIAL,
  conHistorial,
  mapearContingencia,
  opcionesDestino,
  tablaNoExiste,
  type FilaContingencia,
  type FilaHistorial,
  type FilaRecintoDestino,
} from "@/lib/contingencias/filas";
import type { Contingencia, OpcionDestino } from "@/lib/contingencias/gastos";
import { construirUrlPublica } from "@/lib/r2/utils";

function urlPublica(key: string): string | null {
  try {
    return construirUrlPublica(key);
  } catch {
    return null;
  }
}

export type ResultadoListado = {
  contingencias: Contingencia[];
  tablasPendientes: boolean;
  error: string | null;
};

export async function cargarContingencias(supabase: SupabaseClient): Promise<ResultadoListado> {
  const { data, error } = await supabase
    .from("contingencias")
    .select(SELECT_CONTINGENCIA)
    .order("fecha_inicio", { ascending: false });
  if (error) {
    if (tablaNoExiste(error)) return { contingencias: [], tablasPendientes: true, error: null };
    return { contingencias: [], tablasPendientes: false, error: error.message };
  }
  return {
    contingencias: ((data ?? []) as unknown as FilaContingencia[]).map((f) => mapearContingencia(f, urlPublica)),
    tablasPendientes: false,
    error: null,
  };
}

export type ResultadoFicha = {
  contingencia: Contingencia | null;
  destinos: OpcionDestino[];
  tablasPendientes: boolean;
  error: string | null;
};

export async function cargarFichaContingencia(
  supabase: SupabaseClient,
  id: string,
): Promise<ResultadoFicha> {
  const [{ data, error }, { data: recintos }, { data: historial }] = await Promise.all([
    supabase.from("contingencias").select(SELECT_CONTINGENCIA).eq("id", id).maybeSingle(),
    supabase
      .from("recintos")
      .select("id, codigo, nombre, arrendatario_actual")
      .order("codigo", { ascending: true }),
    supabase
      .from("contingencia_gasto_historial")
      .select(SELECT_HISTORIAL)
      .eq("contingencia_id", id)
      .order("ocurrido_at", { ascending: true }),
  ]);
  const destinos = opcionesDestino((recintos ?? []) as FilaRecintoDestino[]);
  if (error) {
    if (tablaNoExiste(error)) return { contingencia: null, destinos, tablasPendientes: true, error: null };
    return { contingencia: null, destinos, tablasPendientes: false, error: error.message };
  }
  return {
    contingencia: data
      ? conHistorial(
          mapearContingencia(data as unknown as FilaContingencia, urlPublica),
          (historial ?? []) as unknown as FilaHistorial[],
        )
      : null,
    destinos,
    tablasPendientes: false,
    error: null,
  };
}

/** Permiso del módulo Trabajos, que es el que usa Contingencias. */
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
