/**
 * Rentas: lectura de todas las tablas (en el servidor). La base solo entrega filas a quien puede ver Rentas.
 */
import type { createClient } from "@/lib/supabase/server";
import {
  COLUMNAS_CONTRATO,
  aNumero,
  mapearArrendatarios,
  mapearContrato,
  mapearDocumento,
  mapearHistorial,
  mapearRecintos,
  mapearRevision,
  type FilaArrendatario,
  type FilaContacto,
  type FilaContrato,
  type FilaContratoRecinto,
  type FilaDocumento,
  type FilaHistorialBase,
  type FilaRecinto,
  type FilaRevision,
} from "@/lib/rentas/mapear";
import type { Arrendatario, Contrato, Documento, FilaHistorial, RecintoRenta, RevisionIA } from "@/lib/rentas/tipos";

type Cliente = Awaited<ReturnType<typeof createClient>>;

export type DatosRentas = {
  arrendatarios: Arrendatario[];
  recintos: RecintoRenta[];
  contratos: Contrato[];
  historial: FilaHistorial[];
  documentos: Documento[];
  /** La última revisión con IA de cada contrato. */
  revisiones: RevisionIA[];
  metaConservadoraUf: number | null;
};

const PAGINA = 1000;

/** El historial tiene miles de filas y la base entrega de a 1000: se pide por partes. */
async function leerHistorial(supabase: Cliente): Promise<FilaHistorialBase[]> {
  const filas: FilaHistorialBase[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .from("rentas_historial")
      .select("mes, unidad, arrendatario, arrendatario_clave, renta_uf, vacante, estimado, nota")
      .order("mes", { ascending: true })
      .order("unidad", { ascending: true })
      .range(desde, desde + PAGINA - 1);
    if (error) throw new Error(`No se pudo leer el historial de rentas: ${error.message}`);
    filas.push(...((data ?? []) as FilaHistorialBase[]));
    if (!data || data.length < PAGINA) break;
  }
  return filas;
}

export async function cargarRentas(supabase: Cliente): Promise<DatosRentas> {
  const [arr, con, rec, ctr, cr, doc, rev, cfg, historial] = await Promise.all([
    supabase.from("rentas_arrendatarios").select("id, nombre"),
    supabase.from("rentas_contactos").select("arrendatario_id, tipo, nombre, cargo, mail, celular"),
    supabase.from("rentas_recintos").select("id, nombre, sitio, grupo, calle, recinto_id, orden"),
    supabase.from("rentas_contratos").select(COLUMNAS_CONTRATO).order("numero", { ascending: true }),
    supabase.from("rentas_contrato_recintos").select("contrato_id, recinto_id"),
    supabase
      .from("rentas_documentos")
      .select("id, contrato_id, tipo, nombre_archivo, object_key, creado_en")
      .order("creado_en", { ascending: true }),
    supabase
      .from("rentas_revisiones")
      .select("id, contrato_id, creado_en, modelo, documento_ids, lecturas, decisiones")
      .order("creado_en", { ascending: false }),
    supabase.from("rentas_config").select("meta_conservadora_uf").maybeSingle(),
    leerHistorial(supabase),
  ]);
  for (const r of [arr, con, rec, ctr, cr, doc, rev, cfg]) {
    if (r.error) throw new Error(`No se pudieron leer los datos de Rentas: ${r.error.message}`);
  }

  const recintos = mapearRecintos((rec.data ?? []) as FilaRecinto[]);
  const orden = new Map(recintos.map((r) => [r.id, r.orden]));
  const ultimas = new Map<string, RevisionIA>();
  for (const r of (rev.data ?? []) as FilaRevision[]) {
    if (!ultimas.has(r.contrato_id)) ultimas.set(r.contrato_id, mapearRevision(r));
  }

  return {
    arrendatarios: mapearArrendatarios((arr.data ?? []) as FilaArrendatario[], (con.data ?? []) as FilaContacto[]),
    recintos,
    contratos: ((ctr.data ?? []) as FilaContrato[]).map((c) =>
      mapearContrato(c, (cr.data ?? []) as FilaContratoRecinto[], (id) => orden.get(id) ?? 0),
    ),
    historial: historial.map(mapearHistorial),
    documentos: ((doc.data ?? []) as FilaDocumento[]).map(mapearDocumento),
    revisiones: [...ultimas.values()],
    metaConservadoraUf: aNumero((cfg.data as { meta_conservadora_uf: number | string | null } | null)?.meta_conservadora_uf ?? null),
  };
}
