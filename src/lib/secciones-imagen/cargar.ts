/**
 * Jardines y Banderas: carga desde la base (servidor). Son pocos datos: se carga toda la sección.
 */
import type { createClient } from "@/lib/supabase/server";
import { construirUrlPublica } from "@/lib/r2/utils";
import type { ConfigSeccion } from "@/lib/secciones-imagen/config";
import {
  ordenarElementos,
  type Documento,
  type Ejecutor,
  type Elemento,
  type EstadoIntervencion,
  type Foto,
  type Frecuencias,
  type Intervencion,
  type MomentoFoto,
  type TipoDocumento,
  type ValorCampo,
} from "@/lib/secciones-imagen/logica";

type Cliente = Awaited<ReturnType<typeof createClient>>;

export type ProveedorOpcion = { id: string; nombre: string };

export type DatosSeccion = {
  elementos: Elemento[];
  frecuencias: Frecuencias;
  intervenciones: Intervencion[];
  documentos: Documento[];
  fotos: Foto[];
  proveedores: ProveedorOpcion[];
};

export type CargaSeccion = ({ ok: true } & DatosSeccion) | { ok: false; faltaSql: boolean; error: string };

type ErrorDb = { code?: string; message?: string } | null;

function faltaTabla(error: ErrorDb): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (/(jardines|banderas)_/.test(error.message ?? "") && /does not exist|could not find/i.test(error.message ?? ""))
  );
}

function urlPublica(key: string | null): string | null {
  if (!key) return null;
  try {
    return construirUrlPublica(key);
  } catch (err) {
    console.error("[secciones-imagen url]", err instanceof Error ? err.message : err);
    return null;
  }
}

function numero(x: unknown): number | null {
  if (x == null || x === "") return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

/** Convierte una fila de <seccion>_elementos en un Elemento. */
export function elementoDeFila(config: ConfigSeccion, f: Record<string, unknown>): Elemento {
  const datos: Record<string, ValorCampo> = {};
  for (const c of config.campos) {
    const v = f[c.columna];
    datos[c.columna] = c.tipo === "m2" ? numero(v) : c.tipo === "si_no" ? (typeof v === "boolean" ? v : null) : ((v as string | null) ?? null);
  }
  const x = numero(f.plano_x);
  const y = numero(f.plano_y);
  const ancho = numero(f.plano_ancho);
  const alto = numero(f.plano_alto);
  return {
    id: f.id as string,
    codigo: (f.codigo as string) ?? "",
    nombre: (f.nombre as string) ?? "",
    ubicacion: (f.ubicacion as string | null) ?? "",
    notas: (f.notas as string | null) ?? "",
    orden: numero(f.orden) ?? 0,
    datos,
    activo: config.columnaActivo ? f[config.columnaActivo] !== false : true,
    forma: config.conPlano && x != null && y != null && ancho != null && alto != null ? { x, y, ancho, alto } : null,
  };
}

export async function cargarSeccion(supabase: Cliente, config: ConfigSeccion): Promise<CargaSeccion> {
  const s = config.seccion;
  const [elementos, frecuencias, intervenciones, enlaces, documentos, fotos, proveedores] = await Promise.all([
    supabase.from(`${s}_elementos`).select("*"),
    supabase.from(`${s}_frecuencias`).select("tipo, meses"),
    supabase
      .from(`${s}_intervenciones`)
      .select("id, tipos, fecha_inicio, fecha_termino, estado, ejecutor, proveedor_id, maestros, mano_obra_neto, costo_estimado_neto, descripcion"),
    supabase.from(`${s}_intervencion_elementos`).select("intervencion_id, elemento_id"),
    supabase
      .from(`${s}_documentos`)
      .select("id, intervencion_id, tipo, numero, fecha, monto_neto, nota, object_key, nombre_archivo, creado_en")
      .order("fecha", { ascending: true })
      .order("creado_en", { ascending: true }),
    supabase
      .from(`${s}_fotos`)
      .select("id, intervencion_id, momento, object_key, thumbnail_key, nombre_archivo, orden, creado_en")
      .order("orden", { ascending: true })
      .order("creado_en", { ascending: true }),
    supabase.from("proveedores").select("id, nombre_empresa").order("nombre_empresa"),
  ]);

  const error =
    elementos.error ?? frecuencias.error ?? intervenciones.error ?? enlaces.error ?? documentos.error ?? fotos.error;
  if (error) return { ok: false, faltaSql: faltaTabla(error), error: error.message };
  if (proveedores.error) console.error("[secciones-imagen proveedores]", proveedores.error.message);

  const listaProveedores: ProveedorOpcion[] = (proveedores.data ?? [])
    .filter((p) => typeof p.nombre_empresa === "string" && p.nombre_empresa.trim())
    .map((p) => ({ id: p.id as string, nombre: (p.nombre_empresa as string).trim() }));
  const nombreProveedor = new Map(listaProveedores.map((p) => [p.id, p.nombre]));

  const frec: Frecuencias = { ...config.frecuenciaInicial };
  for (const f of (frecuencias.data ?? []) as { tipo: string; meses: number | null }[]) {
    if (config.tipos.includes(f.tipo)) frec[f.tipo] = f.meses ?? null;
  }

  const porTrabajo = new Map<string, string[]>();
  for (const e of (enlaces.data ?? []) as { intervencion_id: string; elemento_id: string }[]) {
    porTrabajo.set(e.intervencion_id, [...(porTrabajo.get(e.intervencion_id) ?? []), e.elemento_id]);
  }

  const listaElementos = ordenarElementos(((elementos.data ?? []) as Record<string, unknown>[]).map((f) => elementoDeFila(config, f)));
  const orden = new Map(listaElementos.map((e, i) => [e.id, i]));

  const listaIntervenciones: Intervencion[] = ((intervenciones.data ?? []) as Record<string, unknown>[]).map((i) => ({
    id: i.id as string,
    tipos: ((i.tipos ?? []) as string[]).filter((t) => config.tipos.includes(t)),
    elementoIds: (porTrabajo.get(i.id as string) ?? []).sort((a, b) => (orden.get(a) ?? 0) - (orden.get(b) ?? 0)),
    fechaInicio: i.fecha_inicio as string,
    fechaTermino: (i.fecha_termino as string | null) ?? null,
    estado: i.estado as EstadoIntervencion,
    ejecutor: i.ejecutor as Ejecutor,
    proveedor: i.proveedor_id ? (nombreProveedor.get(i.proveedor_id as string) ?? "Proveedor") : null,
    maestros: (i.maestros as string | null) ?? null,
    manoObra: (i.mano_obra_neto as number | null) ?? null,
    costoEstimado: (i.costo_estimado_neto as number | null) ?? null,
    descripcion: (i.descripcion as string | null) ?? "",
  }));

  const listaDocumentos: Documento[] = ((documentos.data ?? []) as Record<string, unknown>[]).map((d) => ({
    id: d.id as string,
    intervencionId: d.intervencion_id as string,
    tipo: d.tipo as TipoDocumento,
    numero: (d.numero as string | null) ?? "",
    fecha: d.fecha as string,
    monto: d.monto_neto as number,
    nota: (d.nota as string | null) ?? "",
    archivoNombre: d.object_key ? ((d.nombre_archivo as string | null) ?? "archivo") : null,
    archivoUrl: urlPublica((d.object_key as string | null) ?? null),
  }));

  const listaFotos: Foto[] = [];
  for (const f of (fotos.data ?? []) as Record<string, unknown>[]) {
    const grande = urlPublica(f.object_key as string);
    const mini = urlPublica((f.thumbnail_key as string | null) ?? null) ?? grande;
    if (!mini) continue;
    listaFotos.push({
      id: f.id as string,
      intervencionId: f.intervencion_id as string,
      momento: f.momento as MomentoFoto,
      src: mini,
      srcGrande: grande,
      nombre: (f.nombre_archivo as string | null) ?? "foto",
    });
  }

  return {
    ok: true,
    elementos: listaElementos,
    frecuencias: frec,
    intervenciones: listaIntervenciones,
    documentos: listaDocumentos,
    fotos: listaFotos,
    proveedores: listaProveedores,
  };
}
