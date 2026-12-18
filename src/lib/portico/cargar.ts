/**
 * Pórtico de entrada: carga desde la base (servidor). Son pocos datos (un solo pórtico): se carga todo.
 */
import type { createClient } from "@/lib/supabase/server";
import { construirUrlPublica } from "@/lib/r2/utils";
import {
  FRECUENCIA_INICIAL,
  PARTES_PORTICO,
  TIPOS_PORTICO,
  type DocumentoPortico,
  type Ejecutor,
  type EstadoIntervencionPortico,
  type FotoPortico,
  type IntervencionPortico,
  type MomentoFoto,
  type PartePortico,
  type Portico,
  type TipoDocumento,
  type TipoPortico,
} from "@/lib/portico/logica";

type Cliente = Awaited<ReturnType<typeof createClient>>;

export type ProveedorOpcion = { id: string; nombre: string };

export type DatosPorticoReal = {
  portico: Portico;
  intervenciones: IntervencionPortico[];
  documentos: DocumentoPortico[];
  fotos: FotoPortico[];
  proveedores: ProveedorOpcion[];
};

export type CargaPortico = ({ ok: true } & DatosPorticoReal) | { ok: false; faltaSql: boolean; error: string };

type ErrorDb = { code?: string; message?: string } | null;

function faltaTabla(error: ErrorDb): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (/portico_/.test(error.message ?? "") && /does not exist|could not find/i.test(error.message ?? ""))
  );
}

function urlPublica(key: string | null): string | null {
  if (!key) return null;
  try {
    return construirUrlPublica(key);
  } catch (err) {
    console.error("[portico url]", err instanceof Error ? err.message : err);
    return null;
  }
}

const esTipo = (x: string): x is TipoPortico => (TIPOS_PORTICO as readonly string[]).includes(x);
const esParte = (x: string): x is PartePortico => (PARTES_PORTICO as readonly string[]).includes(x);

export async function cargarPortico(supabase: Cliente): Promise<CargaPortico> {
  const [ficha, frecuencias, intervenciones, documentos, fotos, proveedores] = await Promise.all([
    supabase
      .from("portico_ficha")
      .select("nombre, ubicacion, medidas, materiales, fecha_instalacion, notas")
      .maybeSingle(),
    supabase.from("portico_frecuencias").select("tipo, meses"),
    supabase
      .from("portico_intervenciones")
      .select(
        "id, tipos, partes, fecha_inicio, fecha_termino, estado, ejecutor, proveedor_id, maestros, mano_obra_neto, costo_estimado_neto, descripcion",
      ),
    supabase
      .from("portico_documentos")
      .select("id, intervencion_id, tipo, numero, fecha, monto_neto, nota, object_key, nombre_archivo, creado_en")
      .order("fecha", { ascending: true })
      .order("creado_en", { ascending: true }),
    supabase
      .from("portico_fotos")
      .select("id, intervencion_id, momento, object_key, thumbnail_key, nombre_archivo, orden, creado_en")
      .order("orden", { ascending: true })
      .order("creado_en", { ascending: true }),
    supabase.from("proveedores").select("id, nombre_empresa").order("nombre_empresa"),
  ]);

  const error = ficha.error ?? frecuencias.error ?? intervenciones.error ?? documentos.error ?? fotos.error;
  if (error) return { ok: false, faltaSql: faltaTabla(error), error: error.message };
  if (!ficha.data) {
    // Con el SQL aplicado la ficha siempre tiene su fila; si no se ve, es falta de permiso o de visibilidad.
    return { ok: false, faltaSql: false, error: "No se encontró la ficha del pórtico (o no tienes acceso)." };
  }
  if (proveedores.error) console.error("[portico proveedores]", proveedores.error.message);

  const listaProveedores: ProveedorOpcion[] = (proveedores.data ?? [])
    .filter((p) => typeof p.nombre_empresa === "string" && p.nombre_empresa.trim())
    .map((p) => ({ id: p.id as string, nombre: (p.nombre_empresa as string).trim() }));
  const nombreProveedor = new Map(listaProveedores.map((p) => [p.id, p.nombre]));

  const frec = { ...FRECUENCIA_INICIAL };
  for (const f of frecuencias.data ?? []) {
    if (esTipo(f.tipo)) frec[f.tipo] = f.meses ?? null;
  }

  const portico: Portico = {
    nombre: ficha.data.nombre,
    ubicacion: ficha.data.ubicacion ?? "",
    medidas: ficha.data.medidas ?? "",
    materiales: ficha.data.materiales ?? "",
    fechaInstalacion: ficha.data.fecha_instalacion ?? null,
    notas: ficha.data.notas ?? "",
    frecuencias: frec,
  };

  const listaIntervenciones: IntervencionPortico[] = (intervenciones.data ?? []).map((i) => ({
    id: i.id,
    tipos: ((i.tipos ?? []) as string[]).filter(esTipo),
    partes: ((i.partes ?? []) as string[]).filter(esParte),
    fechaInicio: i.fecha_inicio,
    fechaTermino: i.fecha_termino ?? null,
    estado: i.estado as EstadoIntervencionPortico,
    ejecutor: i.ejecutor as Ejecutor,
    proveedor: i.proveedor_id ? (nombreProveedor.get(i.proveedor_id) ?? "Proveedor") : null,
    maestros: i.maestros ?? null,
    manoObra: i.mano_obra_neto ?? null,
    costoEstimado: i.costo_estimado_neto ?? null,
    descripcion: i.descripcion ?? "",
  }));

  const listaDocumentos: DocumentoPortico[] = (documentos.data ?? []).map((d) => ({
    id: d.id,
    intervencionId: d.intervencion_id,
    tipo: d.tipo as TipoDocumento,
    numero: d.numero ?? "",
    fecha: d.fecha,
    monto: d.monto_neto,
    nota: d.nota ?? "",
    archivoNombre: d.object_key ? (d.nombre_archivo ?? "archivo") : null,
    archivoUrl: urlPublica(d.object_key),
  }));

  const listaFotos: FotoPortico[] = [];
  for (const f of fotos.data ?? []) {
    const grande = urlPublica(f.object_key);
    const mini = urlPublica(f.thumbnail_key) ?? grande;
    if (!mini) continue;
    listaFotos.push({
      id: f.id,
      intervencionId: f.intervencion_id,
      momento: f.momento as MomentoFoto,
      src: mini,
      srcGrande: grande,
      nombre: f.nombre_archivo ?? "foto",
    });
  }

  return {
    ok: true,
    portico,
    intervenciones: listaIntervenciones,
    documentos: listaDocumentos,
    fotos: listaFotos,
    proveedores: listaProveedores,
  };
}
