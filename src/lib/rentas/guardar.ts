/**
 * Rentas: guardar en la base y subir documentos a R2 (navegador). La base exige los permisos:
 * solo el Gerente General (rol admin) puede cambiar algo.
 */
import { createClient } from "@/lib/supabase/client";
import { esErrorDeConexion, MENSAJE_SIN_CONEXION } from "@/lib/fachadas/errorConexion";
import { contratoAFila, mapearDocumento, mapearRevision, type FilaDocumento, type FilaRevision } from "@/lib/rentas/mapear";
import { carpetaRentas, MENSAJE_FALTA_SQL_RENTAS } from "@/lib/rentas/rutas";
import type {
  CampoRevisado,
  Contacto,
  Contrato,
  DecisionDiferencia,
  Documento,
  RevisionIA,
  TipoDocumento,
} from "@/lib/rentas/tipos";

type ErrorBase = { message?: string; code?: string } | null;

export function mensajeErrorRentas(error: ErrorBase | unknown, porDefecto: string): string {
  if (esErrorDeConexion(error)) return MENSAJE_SIN_CONEXION;
  const e = (error ?? null) as ErrorBase;
  const code = e?.code ?? "";
  const msg = e?.message ?? (error instanceof Error ? error.message : "");
  if (code === "42501" || /row-level security|permission denied/i.test(msg)) return "No tienes permiso para cambiar Rentas.";
  if (code === "42P01" || code === "PGRST205") return MENSAJE_FALTA_SQL_RENTAS;
  if (code === "23514") return `${porDefecto}: algún dato no es válido.`;
  return msg ? `${porDefecto}: ${msg}` : porDefecto;
}

/** Si el cambio no tocó ninguna fila, es porque la base no dejó (permisos). */
function exigirFila(data: unknown[] | null, accion: string) {
  if (!data?.length) throw new Error(`No tienes permiso para ${accion}.`);
}

export async function guardarContrato(c: Contrato): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase.from("rentas_contratos").update(contratoAFila(c)).eq("id", c.id).select("id");
  if (error) throw new Error(mensajeErrorRentas(error, "No se pudo guardar el contrato"));
  exigirFila(data, "editar este contrato");
}

export async function guardarContactos(arrendatarioId: string, contactos: Contacto[]): Promise<void> {
  const supabase = createClient();
  const filas = contactos.map((c) => ({
    arrendatario_id: arrendatarioId,
    tipo: c.tipo,
    nombre: c.nombre.trim(),
    cargo: c.cargo.trim(),
    mail: c.mail.trim(),
    celular: c.celular.trim(),
  }));
  const { data, error } = await supabase
    .from("rentas_contactos")
    .upsert(filas, { onConflict: "arrendatario_id,tipo" })
    .select("id");
  if (error) throw new Error(mensajeErrorRentas(error, "No se pudieron guardar los contactos"));
  exigirFila(data, "editar los contactos");
}

export async function guardarMetaConservadora(uf: number | null): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("rentas_config")
    .update({ meta_conservadora_uf: uf })
    .eq("id", true)
    .select("id");
  if (error) throw new Error(mensajeErrorRentas(error, "No se pudo guardar la meta"));
  exigirFila(data, "editar la meta 2027");
}

export async function guardarDecision(
  revision: RevisionIA,
  campo: CampoRevisado,
  decision: DecisionDiferencia | null,
): Promise<RevisionIA> {
  const decisiones = { ...revision.decisiones };
  if (decision) decisiones[campo] = decision;
  else delete decisiones[campo];
  const supabase = createClient();
  const { data, error } = await supabase
    .from("rentas_revisiones")
    .update({ decisiones })
    .eq("id", revision.id)
    .select("id");
  if (error) throw new Error(mensajeErrorRentas(error, "No se pudo guardar la decisión"));
  exigirFila(data, "cambiar la revisión");
  return { ...revision, decisiones };
}

// ---------------------------------------------------------------------------------------------
// Documentos
// ---------------------------------------------------------------------------------------------

export const TAMANO_MAXIMO_DOCUMENTO = 30 * 1024 * 1024;

async function pedirSubida(archivo: File, carpeta: string): Promise<{ url: string; key: string }> {
  const res = await fetch("/api/storage/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombreArchivo: archivo.name, tipoArchivo: archivo.type || "application/pdf", carpeta }),
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; key?: string; error?: string };
  if (!res.ok || !data.url || !data.key) throw new Error(data.error ?? "No se pudo preparar la subida");
  return { url: data.url, key: data.key };
}

export async function subirDocumento(contratoId: string, tipo: TipoDocumento, archivo: File): Promise<Documento> {
  if (archivo.size > TAMANO_MAXIMO_DOCUMENTO) throw new Error("El archivo pesa más de 30 MB.");
  try {
    const { url, key } = await pedirSubida(archivo, carpetaRentas(contratoId));
    const put = await fetch(url, {
      method: "PUT",
      body: archivo,
      headers: { "Content-Type": archivo.type || "application/pdf" },
    });
    if (!put.ok) throw new Error(`No se pudo subir el archivo (${put.status}).`);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("rentas_documentos")
      .insert({ contrato_id: contratoId, tipo, nombre_archivo: archivo.name, object_key: key })
      .select("id, contrato_id, tipo, nombre_archivo, object_key, creado_en")
      .single();
    if (error) throw new Error(mensajeErrorRentas(error, "No se pudo registrar el documento"));
    return mapearDocumento(data as FilaDocumento);
  } catch (err) {
    if (esErrorDeConexion(err)) throw new Error(MENSAJE_SIN_CONEXION);
    throw err;
  }
}

export async function borrarDocumento(documentoId: string): Promise<void> {
  try {
    const res = await fetch("/api/rentas/borrar-documento", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: documentoId }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(data.error ?? "No se pudo borrar el documento");
  } catch (err) {
    if (esErrorDeConexion(err)) throw new Error(MENSAJE_SIN_CONEXION);
    throw err;
  }
}

/** "Revisar con IA": la lectura la hace el servidor. Si falta la clave, avisa y no hace nada más. */
export async function revisarConIA(contratoId: string): Promise<RevisionIA> {
  try {
    const res = await fetch("/api/rentas/revisar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contratoId }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; revision?: FilaRevision };
    if (!res.ok || !data.revision) throw new Error(data.error ?? "No se pudo revisar con IA");
    return mapearRevision(data.revision);
  } catch (err) {
    if (esErrorDeConexion(err)) throw new Error(MENSAJE_SIN_CONEXION);
    throw err;
  }
}
