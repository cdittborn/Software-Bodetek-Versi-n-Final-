/**
 * Letreros de locales: subir fotos a R2 y guardar en la base (navegador).
 * Usa lo mismo que Fachadas: URL firmada (/api/storage/presign), compresión en el navegador
 * (reducirImagenMaxLado) y miniatura (generarMiniatura).
 */
import { createClient } from "@/lib/supabase/client";
import {
  derivarThumbnailKey,
  generarMiniatura,
  reducirImagenMaxLado,
} from "@/lib/media/thumbnail";
import { esErrorDeConexion, MENSAJE_SIN_CONEXION } from "@/lib/fachadas/errorConexion";
import { leerFechaExifDeArchivo } from "@/lib/letreros/exif";
import {
  carpetaLetreros,
  LETRERO_FOTO_MAX_LADO_PX,
  type Etapa,
  type Letrero,
  type TipoFotoLetrero,
} from "@/lib/letreros/reglas";

export type FotoSubida = {
  objectKey: string;
  thumbnailKey: string | null;
  nombreArchivo: string;
  exifFecha: string | null;
  /** Vista previa local (la dirección pública la arma el servidor al recargar). */
  previewUrl: string;
};

type ErrorBase = { message?: string; code?: string; details?: string | null } | null;

/** Mensaje claro para la persona a partir del error de la base. */
export function mensajeErrorLetreros(error: ErrorBase | unknown, porDefecto: string): string {
  if (esErrorDeConexion(error)) return MENSAJE_SIN_CONEXION;
  const e = (error ?? null) as ErrorBase;
  const code = e?.code ?? "";
  const msg = e?.message ?? (error instanceof Error ? error.message : "");
  if (code === "23505") {
    return "Este registro ya estaba guardado (quizás otra persona lo guardó recién). Recarga la página.";
  }
  if (code === "42501" || /row-level security/i.test(msg)) {
    return "No tienes permiso para hacer esto en Letreros de locales.";
  }
  if (code === "42P01" || code === "PGRST205" || code === "PGRST202") {
    return "Falta aplicar en la base el SQL de Letreros de locales.";
  }
  // Los avisos de las reglas de la base vienen en castellano: se muestran tal cual.
  if (code === "23514" || code === "P0001") return msg || porDefecto;
  return msg ? `${porDefecto}: ${msg}` : porDefecto;
}

async function pedirUrlFirmada(body: {
  nombreArchivo: string;
  tipoArchivo: string;
  carpeta: string;
  keyObjetivo?: string;
}): Promise<{ url: string; key: string }> {
  const res = await fetch("/api/storage/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; key?: string; error?: string };
  if (!res.ok || !data.url || !data.key) {
    throw new Error(data.error ?? `No se pudo preparar la subida (${res.status})`);
  }
  return { url: data.url, key: data.key };
}

function subirConProgreso(
  url: string,
  body: Blob,
  contentType: string,
  onProgress?: (fraccion: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (ev) => {
      if (onProgress && ev.lengthComputable && ev.total > 0) onProgress(ev.loaded / ev.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`El almacenamiento rechazó la foto (${xhr.status})`));
    };
    xhr.onerror = () => reject(new TypeError("Failed to fetch"));
    xhr.send(body);
  });
}

export function esFoto(file: { type: string; name: string }): boolean {
  if (file.type.startsWith("image/")) return true;
  return !file.type && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
}

/**
 * Comprime (lado largo 1600 px), sube la foto y su miniatura a letreros/<recinto>/ y devuelve las llaves.
 * La fecha EXIF se lee del archivo original, antes de comprimir.
 */
export async function subirFotoLetrero(input: {
  file: File;
  recintoId: string;
  onProgress?: (fraccion: number) => void;
}): Promise<FotoSubida> {
  const { file, recintoId, onProgress } = input;
  if (!esFoto(file)) throw new Error(`«${file.name || "archivo"}» no es una foto.`);
  const carpeta = carpetaLetreros(recintoId);
  onProgress?.(0.02);
  const exifFecha = await leerFechaExifDeArchivo(file);
  let reducida: File;
  try {
    reducida = await reducirImagenMaxLado(file, LETRERO_FOTO_MAX_LADO_PX);
  } catch {
    throw new Error(`No se pudo leer «${file.name || "la foto"}». Prueba con una foto JPG.`);
  }
  onProgress?.(0.12);
  const tipo = reducida.type || "image/jpeg";
  const nombre = reducida.name || file.name || "foto.jpg";
  const { url, key } = await pedirUrlFirmada({ nombreArchivo: nombre, tipoArchivo: tipo, carpeta });
  await subirConProgreso(url, reducida, tipo, (f) => onProgress?.(0.12 + f * 0.7));

  let thumbnailKey: string | null = null;
  const previewUrl = URL.createObjectURL(reducida);
  try {
    const mini = await generarMiniatura(reducida);
    const objetivo = derivarThumbnailKey(key);
    const firmada = await pedirUrlFirmada({
      nombreArchivo: "thumb.jpg",
      tipoArchivo: "image/jpeg",
      carpeta,
      keyObjetivo: objetivo,
    });
    await subirConProgreso(firmada.url, mini, "image/jpeg");
    thumbnailKey = firmada.key;
  } catch (err) {
    // Sin miniatura la foto igual sirve: se muestra la grande.
    console.error("[letreros miniatura]", err instanceof Error ? err.message : err);
    thumbnailKey = null;
  }
  onProgress?.(1);
  return {
    objectKey: key,
    thumbnailKey,
    nombreArchivo: file.name || nombre,
    exifFecha,
    previewUrl,
  };
}

export async function guardarRegistroLetrero(input: {
  recintoId: string;
  letrero: Letrero;
  etapa: Etapa;
  fechaFoto: string;
  sinLetreroExistente: boolean;
  observaciones: string;
  fotos: ReadonlyArray<FotoSubida & { tipo: TipoFotoLetrero }>;
}): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("letrero_guardar_registro", {
    p_recinto_id: input.recintoId,
    p_letrero: input.letrero,
    p_etapa: input.etapa,
    p_fecha_foto: input.fechaFoto,
    p_sin_letrero_existente: input.letrero === "numero" && input.etapa === "antes" && input.sinLetreroExistente,
    p_observaciones: input.observaciones.trim() || null,
    p_fotos: input.fotos.map((f) => ({
      object_key: f.objectKey,
      thumbnail_key: f.thumbnailKey ?? "",
      nombre_archivo: f.nombreArchivo,
      tipo: f.tipo,
      exif_fecha: f.exifFecha ?? "",
    })),
  });
  if (error || !data) throw new Error(mensajeErrorLetreros(error, "No se pudo guardar el registro"));
  return data as string;
}

export async function agregarFotoARegistro(input: {
  registroId: string;
  foto: FotoSubida;
  tipo: TipoFotoLetrero;
  orden: number;
}): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("letrero_fotos")
    .insert({
      registro_id: input.registroId,
      object_key: input.foto.objectKey,
      thumbnail_key: input.foto.thumbnailKey,
      nombre_archivo: input.foto.nombreArchivo,
      tipo: input.tipo,
      orden: input.orden,
      exif_fecha: input.foto.exifFecha,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(mensajeErrorLetreros(error, "No se pudo agregar la foto"));
  return data.id as string;
}

export async function cambiarTipoFoto(fotoId: string, tipo: TipoFotoLetrero): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("letrero_fotos")
    .update({ tipo })
    .eq("id", fotoId)
    .select("id");
  if (error) throw new Error(mensajeErrorLetreros(error, "No se pudo cambiar el tipo"));
  if (!data?.length) throw new Error("No tienes permiso para cambiar el tipo de esta foto.");
}

export async function marcarFotoPrincipal(fotoId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("letrero_marcar_principal", { p_foto_id: fotoId });
  if (error) throw new Error(mensajeErrorLetreros(error, "No se pudo cambiar la foto principal"));
}

export async function editarRegistroLetrero(
  registroId: string,
  cambios: { fechaFoto: string; observaciones: string; sinLetreroExistente?: boolean },
): Promise<void> {
  const supabase = createClient();
  const fila: Record<string, unknown> = {
    fecha_foto: cambios.fechaFoto,
    observaciones: cambios.observaciones.trim() || null,
  };
  if (cambios.sinLetreroExistente !== undefined) fila.sin_letrero_existente = cambios.sinLetreroExistente;
  const { data, error } = await supabase
    .from("letrero_registros")
    .update(fila)
    .eq("id", registroId)
    .select("id");
  if (error) throw new Error(mensajeErrorLetreros(error, "No se pudo guardar el cambio"));
  if (!data?.length) throw new Error("No tienes permiso para editar este registro.");
}

async function postBorrar(ruta: string, body: Record<string, string>, porDefecto: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(ruta, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new Error(mensajeErrorLetreros(err, porDefecto));
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? porDefecto);
}

export function borrarFotoLetrero(fotoId: string): Promise<void> {
  return postBorrar("/api/letreros/borrar-foto", { fotoId }, "No se pudo borrar la foto");
}

export function borrarRegistroLetrero(registroId: string): Promise<void> {
  return postBorrar("/api/letreros/borrar-registro", { registroId }, "No se pudo borrar el registro");
}
