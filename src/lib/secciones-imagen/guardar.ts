/**
 * Jardines y Banderas: guardar en la base y subir archivos a R2 (navegador).
 * Igual que el Pórtico: URL firmada (/api/storage/presign), compresión y miniatura de las fotos,
 * mensajes de error de conexión y la creación de proveedores en la lista general.
 */
import { createClient } from "@/lib/supabase/client";
import { derivarThumbnailKey, generarMiniatura, reducirImagenMaxLado } from "@/lib/media/thumbnail";
import { FOTO_MAX_LADO_PX } from "@/lib/fachadas/cola-subida";
import { esErrorDeConexion, MENSAJE_SIN_CONEXION } from "@/lib/fachadas/errorConexion";
import { crearProveedor } from "@/lib/fachadas/vista/guardarReal";
import type { ConfigSeccion } from "@/lib/secciones-imagen/config";
import type { ProveedorOpcion } from "@/lib/secciones-imagen/cargar";
import { carpetaSeccion } from "@/lib/secciones-imagen/rutas";
import {
  limpiarCodigo,
  type DatosDocumento,
  type DatosElemento,
  type DatosIntervencion,
  type Foto,
  type Frecuencias,
  type Intervencion,
  type MomentoFoto,
  type Rect,
} from "@/lib/secciones-imagen/logica";

type ErrorBase = { message?: string; code?: string } | null;
type Config = Pick<ConfigSeccion, "seccion" | "titulo" | "singular" | "plural" | "articulo" | "campos">;

/** Mensaje claro para la persona a partir del error de la base. */
export function mensajeErrorSeccion(config: Pick<ConfigSeccion, "titulo">, error: ErrorBase | unknown, porDefecto: string): string {
  if (esErrorDeConexion(error)) return MENSAJE_SIN_CONEXION;
  const e = (error ?? null) as ErrorBase;
  const code = e?.code ?? "";
  const msg = e?.message ?? (error instanceof Error ? error.message : "");
  if (code === "42501" || /row-level security/i.test(msg)) return `No tienes permiso para hacer esto en ${config.titulo}.`;
  if (code === "42P01" || code === "PGRST205") return `Falta aplicar en la base el SQL de Jardines y Banderas.`;
  if (code === "23514") return `${porDefecto}: algún dato no es válido.`;
  if (code === "23503") return `${porDefecto}: lo que elegiste ya no existe.`;
  return msg ? `${porDefecto}: ${msg}` : porDefecto;
}

/** Si el cambio no tocó ninguna fila, es porque la base no dejó (permisos). */
function exigirFila(data: unknown[] | null, accion: string) {
  if (!data?.length) throw new Error(`No tienes permiso para ${accion}.`);
}

const tabla = (config: Pick<ConfigSeccion, "seccion">, que: string) => `${config.seccion}_${que}`;

// ---------------------------------------------------------------------------------------------
// Jardines y banderas
// ---------------------------------------------------------------------------------------------

/** Crea o edita un jardín (o bandera). Devuelve su id. */
export async function guardarElemento(
  config: Config,
  datos: DatosElemento,
  id: string | null,
  extra: { forma?: Rect | null; orden?: number } = {},
): Promise<string> {
  const supabase = createClient();
  const fila: Record<string, unknown> = {
    codigo: limpiarCodigo(datos.codigo),
    nombre: datos.nombre.trim(),
    ubicacion: datos.ubicacion.trim() || null,
    notas: datos.notas.trim() || null,
    actualizado_en: new Date().toISOString(),
  };
  for (const c of config.campos) {
    const v = datos.datos[c.columna];
    fila[c.columna] = typeof v === "string" ? v.trim() || null : (v ?? null);
    if (c.tipo === "si_no" && c.columna === "activa") fila[c.columna] = v !== false;
  }
  if (extra.orden != null) fila.orden = extra.orden;
  if (extra.forma !== undefined) Object.assign(fila, filaForma(extra.forma));

  const porDefecto = `No se pudo guardar ${config.articulo} ${config.singular}`;
  const repetido = (error: ErrorBase) =>
    error?.code === "23505" ? new Error(`Ya hay otro${config.articulo === "la" ? "a" : ""} ${config.singular} con el código ${fila.codigo}.`) : null;

  if (id) {
    const { data, error } = await supabase.from(tabla(config, "elementos")).update(fila).eq("id", id).select("id");
    if (error) throw repetido(error) ?? new Error(mensajeErrorSeccion(config, error, porDefecto));
    exigirFila(data, `editar ${config.articulo === "la" ? "esta" : "este"} ${config.singular}`);
    return id;
  }
  const { data, error } = await supabase.from(tabla(config, "elementos")).insert(fila).select("id").single();
  if (error || !data) throw repetido(error) ?? new Error(mensajeErrorSeccion(config, error, porDefecto));
  return data.id as string;
}

function filaForma(r: Rect | null) {
  return {
    plano_x: r ? r.x : null,
    plano_y: r ? r.y : null,
    plano_ancho: r ? r.ancho : null,
    plano_alto: r ? r.alto : null,
  };
}

/** Mueve o cambia de tamaño el jardín en el plano (null = quitarlo del plano). */
export async function guardarForma(config: Config, id: string, forma: Rect | null): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from(tabla(config, "elementos"))
    .update({ ...filaForma(forma), actualizado_en: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(mensajeErrorSeccion(config, error, "No se pudo guardar el lugar en el plano"));
  exigirFila(data, "mover en el plano");
}

/** Borra un jardín (o bandera). Solo se puede si no tiene trabajos. */
export async function borrarElemento(config: Config, id: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase.from(tabla(config, "elementos")).delete().eq("id", id).select("id");
  if (error?.code === "23503") {
    throw new Error(
      `No se puede borrar: ${config.articulo === "la" ? "esta" : "este"} ${config.singular} tiene trabajos registrados. Bórralos o quítal${config.articulo === "la" ? "a" : "o"} de esos trabajos primero.`,
    );
  }
  if (error) throw new Error(mensajeErrorSeccion(config, error, `No se pudo borrar ${config.articulo} ${config.singular}`));
  exigirFila(data, `borrar ${config.articulo === "la" ? "esta" : "este"} ${config.singular}`);
}

// ---------------------------------------------------------------------------------------------
// Frecuencias
// ---------------------------------------------------------------------------------------------

export async function guardarFrecuencias(config: Config, f: Frecuencias): Promise<void> {
  const supabase = createClient();
  for (const [tipo, meses] of Object.entries(f)) {
    const { data, error } = await supabase.from(tabla(config, "frecuencias")).update({ meses }).eq("tipo", tipo).select("tipo");
    if (error) throw new Error(mensajeErrorSeccion(config, error, "No se pudieron guardar las frecuencias"));
    exigirFila(data, "editar las frecuencias");
  }
}

// ---------------------------------------------------------------------------------------------
// Trabajos
// ---------------------------------------------------------------------------------------------

async function proveedorId(nombre: string | null, proveedores: ProveedorOpcion[]): Promise<string | null> {
  const limpio = nombre?.trim().replace(/\s+/g, " ") ?? "";
  if (!limpio) return null;
  const existente = proveedores.find((p) => p.nombre.toLocaleLowerCase("es") === limpio.toLocaleLowerCase("es"));
  return existente?.id ?? crearProveedor(limpio, []);
}

/**
 * Crea o edita un trabajo y deja anotados exactamente los jardines (o banderas) que cubre.
 * `antes`: los que tenía al abrir el formulario (al editar).
 */
export async function guardarIntervencion(
  config: Config,
  datos: DatosIntervencion,
  proveedores: ProveedorOpcion[],
  id: string | null,
  antes: string[] = [],
): Promise<string> {
  if (datos.elementoIds.length === 0) throw new Error(`Elige al menos un${config.articulo === "la" ? "a" : ""} ${config.singular}.`);
  const supabase = createClient();
  const fila = {
    tipos: datos.tipos,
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
  let trabajoId = id;
  if (trabajoId) {
    const { data, error } = await supabase.from(tabla(config, "intervenciones")).update(fila).eq("id", trabajoId).select("id");
    if (error) throw new Error(mensajeErrorSeccion(config, error, "No se pudo guardar el trabajo"));
    exigirFila(data, "editar este trabajo");
  } else {
    const { data, error } = await supabase.from(tabla(config, "intervenciones")).insert(fila).select("id").single();
    if (error || !data) throw new Error(mensajeErrorSeccion(config, error, "No se pudo guardar el trabajo"));
    trabajoId = data.id as string;
  }

  const agregar = datos.elementoIds.filter((e) => !antes.includes(e));
  const quitar = antes.filter((e) => !datos.elementoIds.includes(e));
  if (agregar.length) {
    const { error } = await supabase
      .from(tabla(config, "intervencion_elementos"))
      .insert(agregar.map((elemento_id) => ({ intervencion_id: trabajoId, elemento_id })));
    if (error) {
      throw new Error(
        mensajeErrorSeccion(config, error, `El trabajo se guardó, pero no se pudieron anotar ${config.plural === "jardines" ? "los jardines" : "las banderas"}. Ábrelo y edítalo`),
      );
    }
  }
  if (quitar.length) {
    const { error } = await supabase
      .from(tabla(config, "intervencion_elementos"))
      .delete()
      .eq("intervencion_id", trabajoId)
      .in("elemento_id", quitar);
    if (error) throw new Error(mensajeErrorSeccion(config, error, "No se pudo actualizar qué cubre el trabajo"));
  }
  return trabajoId;
}

/** Marca como hecho: termina hoy (o en su fecha de término, si ya pasó). */
export async function marcarHecho(config: Config, i: Intervencion, hoy: string): Promise<void> {
  const termino = i.fechaTermino && i.fechaTermino <= hoy ? i.fechaTermino : hoy < i.fechaInicio ? i.fechaInicio : hoy;
  const supabase = createClient();
  const { data, error } = await supabase
    .from(tabla(config, "intervenciones"))
    .update({ estado: "terminada", fecha_termino: termino })
    .eq("id", i.id)
    .select("id");
  if (error) throw new Error(mensajeErrorSeccion(config, error, "No se pudo marcar como hecho"));
  exigirFila(data, "editar este trabajo");
}

// ---------------------------------------------------------------------------------------------
// Archivos
// ---------------------------------------------------------------------------------------------

async function pedirUrlFirmada(
  config: Config,
  body: { nombreArchivo: string; tipoArchivo: string; carpeta: string; keyObjetivo?: string },
): Promise<{ url: string; key: string }> {
  let res: Response;
  try {
    res = await fetch("/api/storage/presign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new Error(mensajeErrorSeccion(config, err, "No se pudo preparar la subida"));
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
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`El almacenamiento rechazó el archivo (${xhr.status})`));
    xhr.onerror = () => reject(new Error(MENSAJE_SIN_CONEXION));
    xhr.send(body);
  });
}

export function esFoto(file: { type: string; name: string }): boolean {
  if (file.type.startsWith("image/")) return true;
  return !file.type && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
}

/** Comprime la foto, la sube con su miniatura a <seccion>/<trabajo>/ y la guarda al final de su grupo. */
export async function subirFoto(
  config: Config,
  input: { file: File; intervencionId: string; momento: MomentoFoto; orden: number; onProgress?: (f: number) => void },
): Promise<void> {
  const { file, intervencionId, momento, orden, onProgress } = input;
  if (!esFoto(file)) throw new Error(`«${file.name || "archivo"}» no es una foto.`);
  const carpeta = carpetaSeccion(config.seccion, intervencionId);
  onProgress?.(0.02);
  let reducida: File;
  try {
    reducida = await reducirImagenMaxLado(file, FOTO_MAX_LADO_PX);
  } catch {
    throw new Error(`No se pudo leer «${file.name || "la foto"}». Prueba con una foto JPG.`);
  }
  onProgress?.(0.1);
  const tipo = reducida.type || "image/jpeg";
  const { url, key } = await pedirUrlFirmada(config, { nombreArchivo: reducida.name || file.name || "foto.jpg", tipoArchivo: tipo, carpeta });
  await subirConProgreso(url, reducida, tipo, (f) => onProgress?.(0.1 + f * 0.75));

  let thumbnailKey: string | null = null;
  try {
    const mini = await generarMiniatura(reducida);
    const firmada = await pedirUrlFirmada(config, {
      nombreArchivo: "thumb.jpg",
      tipoArchivo: "image/jpeg",
      carpeta,
      keyObjetivo: derivarThumbnailKey(key),
    });
    await subirConProgreso(firmada.url, mini, "image/jpeg");
    thumbnailKey = firmada.key;
  } catch (err) {
    // Sin miniatura la foto igual sirve: se muestra la grande.
    console.error("[secciones-imagen miniatura]", err instanceof Error ? err.message : err);
  }

  const supabase = createClient();
  const { error } = await supabase.from(tabla(config, "fotos")).insert({
    intervencion_id: intervencionId,
    momento,
    object_key: key,
    thumbnail_key: thumbnailKey,
    nombre_archivo: (file.name || "foto").slice(0, 300),
    orden,
  });
  if (error) throw new Error(mensajeErrorSeccion(config, error, "La foto se subió pero no se pudo guardar"));
  onProgress?.(1);
}

export async function moverFoto(config: Config, grupo: Foto[], id: string, delta: -1 | 1): Promise<void> {
  const pos = grupo.findIndex((f) => f.id === id);
  const destino = pos + delta;
  if (pos < 0 || destino < 0 || destino >= grupo.length) return;
  const nuevo = [...grupo];
  [nuevo[pos], nuevo[destino]] = [nuevo[destino]!, nuevo[pos]!];
  const supabase = createClient();
  for (const [orden, f] of nuevo.entries()) {
    const { data, error } = await supabase.from(tabla(config, "fotos")).update({ orden }).eq("id", f.id).select("id");
    if (error) throw new Error(mensajeErrorSeccion(config, error, "No se pudo mover la foto"));
    exigirFila(data, "mover fotos");
  }
}

export async function cambiarMomentoFoto(config: Config, id: string, momento: MomentoFoto, orden: number): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase.from(tabla(config, "fotos")).update({ momento, orden }).eq("id", id).select("id");
  if (error) throw new Error(mensajeErrorSeccion(config, error, "No se pudo mover la foto"));
  exigirFila(data, "mover fotos");
}

const TIPOS_DOC_OK = /^(application\/pdf|image\/)/;

export async function guardarDocumento(
  config: Config,
  input: { intervencionId: string; datos: DatosDocumento; archivo: File | null; documentoId: string | null },
): Promise<void> {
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
    const { data, error } = await supabase.from(tabla(config, "documentos")).update(fila).eq("id", documentoId).select("id");
    if (error) throw new Error(mensajeErrorSeccion(config, error, "No se pudo guardar el documento"));
    exigirFila(data, "editar este documento");
    return;
  }
  let objectKey: string | null = null;
  if (archivo) {
    if (!TIPOS_DOC_OK.test(archivo.type)) throw new Error("El archivo debe ser un PDF o una foto.");
    const tipo = archivo.type || "application/pdf";
    const { url, key } = await pedirUrlFirmada(config, {
      nombreArchivo: archivo.name || "documento.pdf",
      tipoArchivo: tipo,
      carpeta: carpetaSeccion(config.seccion, intervencionId),
    });
    await subirConProgreso(url, archivo, tipo);
    objectKey = key;
  }
  const { error } = await supabase.from(tabla(config, "documentos")).insert({
    ...fila,
    intervencion_id: intervencionId,
    object_key: objectKey,
    nombre_archivo: archivo ? (archivo.name || "documento").slice(0, 300) : null,
  });
  if (error) throw new Error(mensajeErrorSeccion(config, error, "No se pudo guardar el documento"));
}

// ---------------------------------------------------------------------------------------------
// Borrar trabajos, documentos y fotos (en el servidor, para borrar también los archivos de R2)
// ---------------------------------------------------------------------------------------------

export async function borrarEnSeccion(config: Config, que: "intervencion" | "documento" | "foto", id: string): Promise<void> {
  const porDefecto =
    que === "foto" ? "No se pudo borrar la foto" : que === "documento" ? "No se pudo borrar el documento" : "No se pudo borrar el trabajo";
  let res: Response;
  try {
    res = await fetch("/api/secciones-imagen/borrar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seccion: config.seccion, que, id }),
    });
  } catch (err) {
    throw new Error(mensajeErrorSeccion(config, err, porDefecto));
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? porDefecto);
}
