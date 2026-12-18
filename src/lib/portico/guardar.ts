/**
 * Pórtico de entrada: guardar en la base y subir archivos a R2 (navegador).
 * Usa lo mismo que Fachadas: URL firmada (/api/storage/presign), compresión y miniatura de las fotos,
 * mensajes de error de conexión y la creación de proveedores en la lista general.
 */
import { createClient } from "@/lib/supabase/client";
import { derivarThumbnailKey, generarMiniatura, reducirImagenMaxLado } from "@/lib/media/thumbnail";
import { FOTO_MAX_LADO_PX } from "@/lib/fachadas/cola-subida";
import { esErrorDeConexion, MENSAJE_SIN_CONEXION } from "@/lib/fachadas/errorConexion";
import { crearProveedor } from "@/lib/fachadas/vista/guardarReal";
import type { DatosDocumento, DatosIntervencion } from "@/components/portico/Formularios";
import type { ProveedorOpcion } from "@/lib/portico/cargar";
import { carpetaPortico } from "@/lib/portico/rutas";
import type { FotoPortico, IntervencionPortico, MomentoFoto, Portico } from "@/lib/portico/logica";

type ErrorBase = { message?: string; code?: string } | null;

/** Mensaje claro para la persona a partir del error de la base. */
export function mensajeErrorPortico(error: ErrorBase | unknown, porDefecto: string): string {
  if (esErrorDeConexion(error)) return MENSAJE_SIN_CONEXION;
  const e = (error ?? null) as ErrorBase;
  const code = e?.code ?? "";
  const msg = e?.message ?? (error instanceof Error ? error.message : "");
  if (code === "42501" || /row-level security/i.test(msg)) return "No tienes permiso para hacer esto en el Pórtico de entrada.";
  if (code === "42P01" || code === "PGRST205") return "Falta aplicar en la base el SQL del Pórtico de entrada.";
  if (code === "23514") return `${porDefecto}: algún dato no es válido.`;
  if (code === "23503") return `${porDefecto}: el proveedor elegido ya no existe.`;
  return msg ? `${porDefecto}: ${msg}` : porDefecto;
}

/** Si el update no tocó ninguna fila, es porque la base no dejó (permisos). */
function exigirFila(data: unknown[] | null, accion: string) {
  if (!data?.length) throw new Error(`No tienes permiso para ${accion}.`);
}

// ---------------------------------------------------------------------------------------------
// Ficha y frecuencias
// ---------------------------------------------------------------------------------------------

export async function guardarDatosPortico(d: Omit<Portico, "frecuencias">): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("portico_ficha")
    .update({
      nombre: d.nombre,
      ubicacion: d.ubicacion || null,
      medidas: d.medidas || null,
      materiales: d.materiales || null,
      fecha_instalacion: d.fechaInstalacion,
      notas: d.notas || null,
      actualizado_en: new Date().toISOString(),
    })
    .eq("id", true)
    .select("id");
  if (error) throw new Error(mensajeErrorPortico(error, "No se pudieron guardar los datos"));
  exigirFila(data, "editar los datos del pórtico");
}

export async function guardarFrecuencias(f: Portico["frecuencias"]): Promise<void> {
  const supabase = createClient();
  for (const [tipo, meses] of Object.entries(f)) {
    const { data, error } = await supabase.from("portico_frecuencias").update({ meses }).eq("tipo", tipo).select("tipo");
    if (error) throw new Error(mensajeErrorPortico(error, "No se pudieron guardar las frecuencias"));
    exigirFila(data, "editar las frecuencias");
  }
}

// ---------------------------------------------------------------------------------------------
// Trabajos
// ---------------------------------------------------------------------------------------------

/** Proveedor por nombre: si ya está en la lista lo usa; si no, lo agrega a Proveedores (como Fachadas). */
async function proveedorId(nombre: string | null, proveedores: ProveedorOpcion[]): Promise<string | null> {
  const limpio = nombre?.trim().replace(/\s+/g, " ") ?? "";
  if (!limpio) return null;
  const existente = proveedores.find((p) => p.nombre.toLocaleLowerCase("es") === limpio.toLocaleLowerCase("es"));
  return existente?.id ?? crearProveedor(limpio, []);
}

export async function guardarIntervencion(
  datos: DatosIntervencion,
  proveedores: ProveedorOpcion[],
  id: string | null,
): Promise<string> {
  const supabase = createClient();
  const fila = {
    tipos: datos.tipos,
    partes: datos.partes,
    fecha_inicio: datos.fechaInicio,
    fecha_termino: datos.fechaTermino,
    estado: datos.estado,
    ejecutor: datos.ejecutor,
    proveedor_id: datos.ejecutor === "proveedor" ? await proveedorId(datos.proveedor, proveedores) : null,
    maestros: datos.ejecutor === "maestros" ? datos.maestros : null,
    mano_obra_neto: datos.ejecutor === "maestros" ? datos.manoObra : null,
    costo_estimado_neto: datos.costoEstimado,
    descripcion: datos.descripcion || null,
  };
  if (id) {
    const { data, error } = await supabase.from("portico_intervenciones").update(fila).eq("id", id).select("id");
    if (error) throw new Error(mensajeErrorPortico(error, "No se pudo guardar el trabajo"));
    exigirFila(data, "editar este trabajo");
    return id;
  }
  const { data, error } = await supabase.from("portico_intervenciones").insert(fila).select("id").single();
  if (error || !data) throw new Error(mensajeErrorPortico(error, "No se pudo guardar el trabajo"));
  return data.id as string;
}

/** Marca como hecho: termina hoy (o en su fecha de término, si ya pasó). */
export async function marcarHecho(i: IntervencionPortico, hoy: string): Promise<void> {
  const termino = i.fechaTermino && i.fechaTermino <= hoy ? i.fechaTermino : hoy < i.fechaInicio ? i.fechaInicio : hoy;
  const supabase = createClient();
  const { data, error } = await supabase
    .from("portico_intervenciones")
    .update({ estado: "terminada", fecha_termino: termino })
    .eq("id", i.id)
    .select("id");
  if (error) throw new Error(mensajeErrorPortico(error, "No se pudo marcar como hecho"));
  exigirFila(data, "editar este trabajo");
}

// ---------------------------------------------------------------------------------------------
// Archivos
// ---------------------------------------------------------------------------------------------

async function pedirUrlFirmada(body: {
  nombreArchivo: string;
  tipoArchivo: string;
  carpeta: string;
  keyObjetivo?: string;
}): Promise<{ url: string; key: string }> {
  let res: Response;
  try {
    res = await fetch("/api/storage/presign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new Error(mensajeErrorPortico(err, "No se pudo preparar la subida"));
  }
  const data = (await res.json().catch(() => ({}))) as { url?: string; key?: string; error?: string };
  if (!res.ok || !data.url || !data.key) {
    throw new Error(data.error ?? `No se pudo preparar la subida (${res.status})`);
  }
  return { url: data.url, key: data.key };
}

function subirConProgreso(url: string, body: Blob, contentType: string, onProgress?: (f: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (ev) => {
      if (onProgress && ev.lengthComputable && ev.total > 0) onProgress(ev.loaded / ev.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`El almacenamiento rechazó el archivo (${xhr.status})`)));
    xhr.onerror = () => reject(new Error(MENSAJE_SIN_CONEXION));
    xhr.send(body);
  });
}

export function esFoto(file: { type: string; name: string }): boolean {
  if (file.type.startsWith("image/")) return true;
  return !file.type && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
}

/** Comprime la foto, la sube con su miniatura a portico/<trabajo>/ y la guarda al final de su grupo. */
export async function subirFotoPortico(input: {
  file: File;
  intervencionId: string;
  momento: MomentoFoto;
  orden: number;
  onProgress?: (f: number) => void;
}): Promise<void> {
  const { file, intervencionId, momento, orden, onProgress } = input;
  if (!esFoto(file)) throw new Error(`«${file.name || "archivo"}» no es una foto.`);
  const carpeta = carpetaPortico(intervencionId);
  onProgress?.(0.02);
  let reducida: File;
  try {
    reducida = await reducirImagenMaxLado(file, FOTO_MAX_LADO_PX);
  } catch {
    throw new Error(`No se pudo leer «${file.name || "la foto"}». Prueba con una foto JPG.`);
  }
  onProgress?.(0.1);
  const tipo = reducida.type || "image/jpeg";
  const { url, key } = await pedirUrlFirmada({ nombreArchivo: reducida.name || file.name || "foto.jpg", tipoArchivo: tipo, carpeta });
  await subirConProgreso(url, reducida, tipo, (f) => onProgress?.(0.1 + f * 0.75));

  let thumbnailKey: string | null = null;
  try {
    const mini = await generarMiniatura(reducida);
    const firmada = await pedirUrlFirmada({
      nombreArchivo: "thumb.jpg",
      tipoArchivo: "image/jpeg",
      carpeta,
      keyObjetivo: derivarThumbnailKey(key),
    });
    await subirConProgreso(firmada.url, mini, "image/jpeg");
    thumbnailKey = firmada.key;
  } catch (err) {
    // Sin miniatura la foto igual sirve: se muestra la grande.
    console.error("[portico miniatura]", err instanceof Error ? err.message : err);
  }

  const supabase = createClient();
  const { error } = await supabase.from("portico_fotos").insert({
    intervencion_id: intervencionId,
    momento,
    object_key: key,
    thumbnail_key: thumbnailKey,
    nombre_archivo: (file.name || "foto").slice(0, 300),
    orden,
  });
  if (error) throw new Error(mensajeErrorPortico(error, "La foto se subió pero no se pudo guardar"));
  onProgress?.(1);
}

/** Reordena el grupo (Antes o Después) de la foto, moviéndola un lugar. `grupo` en el orden que se ve. */
export async function moverFotoPortico(grupo: FotoPortico[], id: string, delta: -1 | 1): Promise<void> {
  const pos = grupo.findIndex((f) => f.id === id);
  const destino = pos + delta;
  if (pos < 0 || destino < 0 || destino >= grupo.length) return;
  const nuevo = [...grupo];
  [nuevo[pos], nuevo[destino]] = [nuevo[destino]!, nuevo[pos]!];
  const supabase = createClient();
  for (const [orden, f] of nuevo.entries()) {
    const { data, error } = await supabase.from("portico_fotos").update({ orden }).eq("id", f.id).select("id");
    if (error) throw new Error(mensajeErrorPortico(error, "No se pudo mover la foto"));
    exigirFila(data, "mover fotos");
  }
}

/** Pasa la foto de Antes a Después (o al revés); queda al final del otro grupo. */
export async function cambiarMomentoFoto(id: string, momento: MomentoFoto, orden: number): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase.from("portico_fotos").update({ momento, orden }).eq("id", id).select("id");
  if (error) throw new Error(mensajeErrorPortico(error, "No se pudo mover la foto"));
  exigirFila(data, "mover fotos");
}

const TIPOS_DOC_OK = /^(application\/pdf|image\/)/;

export async function guardarDocumento(input: {
  intervencionId: string;
  datos: DatosDocumento;
  archivo: File | null;
  documentoId: string | null;
}): Promise<void> {
  const { intervencionId, datos, archivo, documentoId } = input;
  const supabase = createClient();
  const fila = {
    tipo: datos.tipo,
    numero: datos.numero || null,
    fecha: datos.fecha,
    monto_neto: datos.monto,
    nota: datos.nota || null,
  };
  if (documentoId) {
    const { data, error } = await supabase.from("portico_documentos").update(fila).eq("id", documentoId).select("id");
    if (error) throw new Error(mensajeErrorPortico(error, "No se pudo guardar el documento"));
    exigirFila(data, "editar este documento");
    return;
  }
  let objectKey: string | null = null;
  if (archivo) {
    if (!TIPOS_DOC_OK.test(archivo.type)) throw new Error("El archivo debe ser un PDF o una foto.");
    const tipo = archivo.type || "application/pdf";
    const { url, key } = await pedirUrlFirmada({
      nombreArchivo: archivo.name || "documento.pdf",
      tipoArchivo: tipo,
      carpeta: carpetaPortico(intervencionId),
    });
    await subirConProgreso(url, archivo, tipo);
    objectKey = key;
  }
  const { error } = await supabase.from("portico_documentos").insert({
    ...fila,
    intervencion_id: intervencionId,
    object_key: objectKey,
    nombre_archivo: archivo ? (archivo.name || "documento").slice(0, 300) : null,
  });
  if (error) throw new Error(mensajeErrorPortico(error, "No se pudo guardar el documento"));
}

// ---------------------------------------------------------------------------------------------
// Borrar (en el servidor, para borrar también los archivos de R2)
// ---------------------------------------------------------------------------------------------

export async function borrarEnPortico(que: "intervencion" | "documento" | "foto", id: string): Promise<void> {
  const porDefecto =
    que === "foto" ? "No se pudo borrar la foto" : que === "documento" ? "No se pudo borrar el documento" : "No se pudo borrar el trabajo";
  let res: Response;
  try {
    res = await fetch("/api/portico/borrar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ que, id }),
    });
  } catch (err) {
    throw new Error(mensajeErrorPortico(err, porDefecto));
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? porDefecto);
}
