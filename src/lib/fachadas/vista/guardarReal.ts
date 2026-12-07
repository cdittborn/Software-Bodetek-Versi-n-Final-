/**
 * Guardados de Imagen › Fachadas (desde el navegador).
 * Quién puede guardar lo decide la base (RLS): Gerente General, Administrador y "Ver y editar".
 * Borrar: solo Gerente General y Administrador.
 */

import { createClient } from "@/lib/supabase/client";
import { asMedidaNullable, copiarSnapshotAlCrear } from "@/lib/fachadas/indicadores";
import { carpetaIntervencionDocs } from "@/lib/fachadas/carpetas";
import { validarArchivoFachada } from "@/lib/fachadas/cola-subida";
import { guardarArchivoDocumento, insertarDocumento, borrarDocumento } from "@/lib/fachadas/guardar";
import { subirArchivoEstadoFachada, subirArchivoFachada } from "@/lib/fachadas/upload";
import type { DatosDocumento, DatosIntervencion, ModoIntervencion } from "@/components/fachadas/vista/Formularios";
import type { EvaluacionDemo, MomentoArchivo, Orientacion } from "@/lib/fachadas/vista/logica";
import { diasDeTrabajo, estadoAlGuardar } from "@/lib/fachadas/vista/real";

function mensaje(error: { message?: string; code?: string } | null, porDefecto: string): string {
  if (!error) return porDefecto;
  if (error.code === "42501" || /row-level security/i.test(error.message ?? "")) {
    return "No tienes permiso para guardar esto.";
  }
  return error.message || porDefecto;
}

export async function registrarIntervencion(input: {
  fachadaId: string;
  modo: ModoIntervencion;
  datos: DatosIntervencion;
  hoy: string;
}): Promise<void> {
  const supabase = createClient();
  const { datos } = input;
  const { data: fachada, error: errFachada } = await supabase
    .from("fachadas")
    .select("alto_m, ancho_m, superficie_m2")
    .eq("id", input.fachadaId)
    .maybeSingle();
  if (errFachada || !fachada) throw new Error(mensaje(errFachada, "No encontré la fachada."));
  const snap = copiarSnapshotAlCrear({
    altoM: asMedidaNullable(fachada.alto_m),
    anchoM: asMedidaNullable(fachada.ancho_m),
    superficieM2: asMedidaNullable(fachada.superficie_m2),
    superficieManual: true,
  });
  const { data: usuario } = await supabase.auth.getUser();

  const { data: creada, error } = await supabase
    .from("fachada_intervenciones")
    .insert({
      fachada_id: input.fachadaId,
      estado: estadoAlGuardar(input.modo, datos.fechaTermino, input.hoy),
      fecha_inicio: datos.fechaInicio,
      fecha_termino: datos.fechaTermino,
      ejecutado_por: datos.ejecutor,
      notas: datos.nota || null,
      costo_mano_obra: datos.costoManoObra,
      costo_materiales: datos.costoMateriales,
      requiere_hojalateria: datos.tipos.includes("hojalateria"),
      sin_materiales: datos.costoMateriales <= 0,
      alto_m_snapshot: snap.altoMSnapshot,
      ancho_m_snapshot: snap.anchoMSnapshot,
      superficie_m2_snapshot: snap.superficieM2Snapshot,
      created_by: usuario.user?.id ?? null,
    })
    .select("id")
    .single();
  if (error || !creada) throw new Error(mensaje(error, "No se pudo guardar la intervención."));

  const dias = diasDeTrabajo(datos.fechaInicio, datos.fechaTermino);
  const { error: errTipos } = await supabase
    .from("fachada_intervencion_tipos")
    .insert(datos.tipos.map((tipo) => ({ intervencion_id: creada.id, tipo, dias })));
  if (errTipos) {
    // Sin tipos la intervención queda incompleta: se deshace.
    await supabase.from("fachada_intervenciones").delete().eq("id", creada.id);
    throw new Error(mensaje(errTipos, "No se pudieron guardar los tipos de trabajo."));
  }
}

export async function marcarIntervencionHecha(input: {
  id: string;
  fechaInicio: string;
  fechaTermino: string;
  costoManoObra: number;
  costoMateriales: number;
}): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("fachada_intervenciones")
    .update({
      estado: "terminada",
      fecha_inicio: input.fechaInicio > input.fechaTermino ? input.fechaTermino : input.fechaInicio,
      fecha_termino: input.fechaTermino,
      costo_mano_obra: input.costoManoObra,
      costo_materiales: input.costoMateriales,
      sin_materiales: input.costoMateriales <= 0,
    })
    .eq("id", input.id);
  if (error) throw new Error(mensaje(error, "No se pudo marcar como hecha."));
}

export async function guardarEvaluacion(fachadaId: string, datos: EvaluacionDemo): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("fachadas")
    .update({
      evaluada_en: datos.fecha,
      ultima_limpieza_fecha: datos.ultimaLimpieza,
      ultima_reparacion_fecha: datos.ultimaReparacion,
      ultima_pintura_fecha: datos.ultimaPintura,
    })
    .eq("id", fachadaId);
  if (error) throw new Error(mensaje(error, "No se pudo guardar la evaluación."));
}

/** Sube fotos o videos de a uno. Si alguno no se puede, sigue con los demás y avisa al final. */
export async function subirFotosYVideos(fachadaId: string, momento: MomentoArchivo, archivos: File[]): Promise<void> {
  const fallidos: string[] = [];
  for (const file of archivos) {
    const v = validarArchivoFachada(file);
    if (!v.ok) {
      fallidos.push(v.mensaje);
      continue;
    }
    try {
      await subirArchivoEstadoFachada({ file, fachadaId, momento, esPortada: false });
    } catch (e) {
      fallidos.push(`${file.name}: ${e instanceof Error ? e.message : "no se pudo subir"}`);
    }
  }
  if (fallidos.length) {
    throw new Error(`No se pudieron subir ${fallidos.length} archivo(s). ${fallidos.join(" · ")}`);
  }
}

export async function subirDocumento(fachadaId: string, datos: DatosDocumento): Promise<void> {
  const id = await insertarDocumento({
    intervencionId: datos.intervencionId,
    tipoDocumento: datos.tipoDocumento,
    categoria: datos.categoria,
  });
  try {
    const subido = await subirArchivoFachada({
      file: datos.archivo,
      carpeta: carpetaIntervencionDocs(fachadaId, datos.intervencionId),
    });
    await guardarArchivoDocumento(id, subido.key, subido.nombre);
  } catch (e) {
    // Sin archivo, el documento no sirve: se quita la fila recién creada.
    await borrarDocumento(id).catch(() => undefined);
    throw e;
  }
}

export async function borrarIntervencion(id: string): Promise<void> {
  const supabase = createClient();
  const { error, count } = await supabase
    .from("fachada_intervenciones")
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) throw new Error(mensaje(error, "No se pudo borrar."));
  if (count === 0) throw new Error("No tienes permiso para borrar intervenciones.");
}

/**
 * m² reales, orientación y andén de una fachada.
 * Sin orientacionDisponible (SQL 20261207120000 sin aplicar) solo guarda los m².
 */
export async function guardarDatosFachada(input: {
  fachadaId: string;
  m2Medido: number | null;
  orientacion: Orientacion | null;
  daAAnden: boolean;
  orientacionDisponible: boolean;
}): Promise<void> {
  const supabase = createClient();
  const cambios: Record<string, unknown> = { superficie_m2: input.m2Medido };
  if (input.orientacionDisponible) {
    cambios.orientacion = input.orientacion;
    cambios.da_a_anden = input.daAAnden;
  }
  const { data, error } = await supabase.from("fachadas").update(cambios).eq("id", input.fachadaId).select("id");
  if (error) throw new Error(mensaje(error, "No se pudieron guardar los datos."));
  if (!data?.length) throw new Error("No tienes permiso para editar esta fachada.");
}

/**
 * Empresa usuaria de cada bodega o local. Se guarda en Recintos (recintos.arrendatario_actual):
 * es el mismo dato que se ve en el módulo Recintos. Solo Gerente General y Administrador (RLS).
 */
export async function guardarEmpresasUsuarias(cambios: { recintoId: string; empresa: string | null }[]): Promise<void> {
  const supabase = createClient();
  for (const c of cambios) {
    const { data, error } = await supabase
      .from("recintos")
      .update({ arrendatario_actual: c.empresa?.trim() || null })
      .eq("id", c.recintoId)
      .select("id");
    if (error) throw new Error(mensaje(error, "No se pudo guardar la empresa usuaria."));
    if (!data?.length) throw new Error("No tienes permiso para cambiar la empresa usuaria.");
  }
}

/** Pasa una foto o video de "antes" a "después" (o al revés). Deja de ser portada al moverse. */
export async function moverArchivo(id: string, momento: MomentoArchivo): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("fachada_archivos")
    .update({ momento, es_portada: false })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(mensaje(error, "No se pudo mover el archivo."));
  if (!data?.length) throw new Error("No tienes permiso para mover este archivo.");
}

/** Borra una foto o video de la ficha (fila y archivo). Solo Gerente General y Administrador. */
export async function borrarArchivo(id: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/fachadas/borrar-archivo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archivoId: id }),
    });
  } catch {
    throw new Error("No hay conexión. Intenta de nuevo.");
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "No se pudo borrar el archivo.");
  }
}
