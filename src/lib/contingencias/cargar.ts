/** Carga de Contingencias desde el servidor (categoría Contingencias del menú). */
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
import { CLAVE_CATEGORIA, CLAVE_SUBTIPO, contingenciaHref, subtipoHref } from "@/lib/trabajos";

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

/** Contingencias de una subcategoría (Lluvias, Robos…). */
export async function cargarContingencias(
  supabase: SupabaseClient,
  subtipoId: string,
): Promise<ResultadoListado> {
  const { data, error } = await supabase
    .from("contingencias")
    .select(SELECT_CONTINGENCIA)
    .eq("subtipo_id", subtipoId)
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

/** Evento de Lluvias y temporales que se puede enlazar al crear una contingencia. */
export type OpcionEvento = {
  id: string;
  nombre: string;
  fecha: string | null;
  /** Ya está enlazado a otra contingencia (cada evento va con una sola). */
  ocupado: boolean;
};

export async function cargarEventosLluvias(supabase: SupabaseClient): Promise<OpcionEvento[]> {
  const { data: subtipos } = await supabase
    .from("trabajo_subtipos")
    .select("id")
    .eq("clave", CLAVE_SUBTIPO.lluviasTemporales);
  const ids = (subtipos ?? []).map((s) => s.id as string);
  if (ids.length === 0) return [];
  const [{ data: eventos }, { data: enlazados }] = await Promise.all([
    supabase.from("eventos").select("id, nombre, fecha").in("subtipo_id", ids).order("fecha", { ascending: false }),
    supabase.from("contingencias").select("evento_id").not("evento_id", "is", null),
  ]);
  const ocupados = new Set((enlazados ?? []).map((c) => c.evento_id as string));
  return (eventos ?? []).map((e) => ({
    id: e.id as string,
    nombre: e.nombre as string,
    fecha: (e.fecha as string | null) ?? null,
    ocupado: ocupados.has(e.id as string),
  }));
}

/** Enlace "Ver gastos de la contingencia" desde un evento de Lluvias (null si no hay o no se ve). */
export async function hrefContingenciaDeEvento(
  supabase: SupabaseClient,
  eventoId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("contingencias")
    .select("id, subtipo_id, subtipo:trabajo_subtipos!contingencias_subtipo_id_fkey ( categoria_id )")
    .eq("evento_id", eventoId)
    .maybeSingle();
  if (error || !data) return null;
  const sub = Array.isArray(data.subtipo) ? data.subtipo[0] : data.subtipo;
  const categoriaId = (sub as { categoria_id?: string } | null)?.categoria_id;
  return categoriaId ? contingenciaHref(categoriaId, data.subtipo_id as string, data.id as string) : null;
}

/**
 * Para las direcciones antiguas /contingencias y /contingencias/[id]: a dónde ir
 * dentro del menú. null = la categoría todavía no existe (migración pendiente)
 * o la contingencia no se encontró.
 */
export async function hrefCategoriaContingencias(supabase: SupabaseClient): Promise<string | null> {
  const { data: categoria } = await supabase
    .from("trabajo_categorias")
    .select("id")
    .eq("clave", CLAVE_CATEGORIA.contingencias)
    .maybeSingle();
  if (!categoria) return null;
  const { data: subtipos } = await supabase
    .from("trabajo_subtipos")
    .select("id, orden, nombre")
    .eq("categoria_id", categoria.id)
    .order("orden", { ascending: true, nullsFirst: false })
    .order("nombre", { ascending: true })
    .limit(1);
  const primero = subtipos?.[0];
  return primero ? subtipoHref(categoria.id as string, primero.id as string) : null;
}

export async function hrefContingencia(supabase: SupabaseClient, id: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("contingencias")
    .select("id, subtipo_id, subtipo:trabajo_subtipos!contingencias_subtipo_id_fkey ( categoria_id )")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  const sub = Array.isArray(data.subtipo) ? data.subtipo[0] : data.subtipo;
  const categoriaId = (sub as { categoria_id?: string } | null)?.categoria_id;
  return categoriaId ? contingenciaHref(categoriaId, data.subtipo_id as string, data.id as string) : null;
}
