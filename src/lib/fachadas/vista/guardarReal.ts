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
import type { CategoriaDocumento, TipoDocumento } from "@/lib/fachadas/vista/costos";
import type { EvaluacionDemo, MomentoArchivo, Orientacion } from "@/lib/fachadas/vista/logica";
import { diasDeTrabajo, estadoAlGuardar, type EstadoGuardado } from "@/lib/fachadas/vista/real";
import { conReintento, esErrorDeConexion, MENSAJE_SIN_CONEXION } from "@/lib/fachadas/errorConexion";

function mensaje(error: { message?: string; code?: string } | null, porDefecto: string): string {
  if (!error) return porDefecto;
  // "TypeError: Failed to fetch": no llegó respuesta del servidor (no es un error de datos ni de permisos).
  if (esErrorDeConexion(error)) return MENSAJE_SIN_CONEXION;
  if (error.code === "42501" || /row-level security/i.test(error.message ?? "")) {
    return "No tienes permiso para guardar esto.";
  }
  // La base no deja borrar una intervención que recibe parte de una factura o tiene horas de remuneración.
  if (
    error.code === "23503" &&
    /fachada_documento_repartos|fachada_remuneracion_horas|fachada_liquidacion_horas/.test(error.message ?? "")
  ) {
    return (
      "No se puede borrar: esta intervención recibe parte de una factura repartida o tiene horas de una liquidación. " +
      "Primero quítala de ahí (Costos › «Facturas y repartos» o «Remuneración Bodetek»)."
    );
  }
  if (error.code === "23503" && /fachada_liquidaciones_maestro/.test(error.message ?? "")) {
    return "Ese maestro tiene liquidaciones: no se puede borrar. Puedes marcarlo como inactivo.";
  }
  if (error.code === "23505" && /fachada_liquidaciones_maestro_mes_unica/.test(error.message ?? "")) {
    return "Ese maestro ya tiene liquidación en ese mes.";
  }
  if (error.code === "23505" && /fachada_maestros_nombre_unico/.test(error.message ?? "")) {
    return "Ya hay un maestro con ese nombre.";
  }
  if (error.code === "23505" && /fachada_remuneraciones_mes_unico/.test(error.message ?? "")) {
    return "Ese mes ya tiene remuneración ingresada.";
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

/**
 * Edita una intervención ya registrada: tipos, fechas, estado, ejecutor, costos y nota.
 * No toca sus documentos, fotos, proveedores ni pintura.
 * Tipos: primero agrega o actualiza los nuevos y después quita los que ya no van
 * (quitar solo lo pueden el Gerente General y el Administrador).
 */
export async function editarIntervencion(input: {
  id: string;
  datos: DatosIntervencion;
  estado: EstadoGuardado;
  tiposAntes: string[];
}): Promise<void> {
  const supabase = createClient();
  const { datos } = input;
  const { data, error } = await supabase
    .from("fachada_intervenciones")
    .update({
      estado: input.estado,
      fecha_inicio: datos.fechaInicio,
      fecha_termino: datos.fechaTermino,
      ejecutado_por: datos.ejecutor,
      notas: datos.nota || null,
      // Oculta para quien edita (Maestros Bodetek): no se envía, así se mantiene la guardada.
      ...(datos.costoManoObraOculto ? {} : { costo_mano_obra: datos.costoManoObra }),
      costo_materiales: datos.costoMateriales,
      requiere_hojalateria: datos.tipos.includes("hojalateria"),
      sin_materiales: datos.costoMateriales <= 0,
    })
    .eq("id", input.id)
    .select("id");
  if (error) throw new Error(mensaje(error, "No se pudo guardar la intervención."));
  if (!data?.length) throw new Error("No tienes permiso para editar esta intervención.");

  const dias = diasDeTrabajo(datos.fechaInicio, datos.fechaTermino);
  const { error: errTipos } = await supabase
    .from("fachada_intervencion_tipos")
    .upsert(
      datos.tipos.map((tipo) => ({ intervencion_id: input.id, tipo, dias })),
      { onConflict: "intervencion_id,tipo" },
    );
  if (errTipos) throw new Error(mensaje(errTipos, "Se guardó la intervención, pero no los tipos de trabajo."));

  const quitar = input.tiposAntes.filter((t) => !(datos.tipos as string[]).includes(t));
  if (quitar.length) {
    const { error: errQuitar, count } = await supabase
      .from("fachada_intervencion_tipos")
      .delete({ count: "exact" })
      .eq("intervencion_id", input.id)
      .in("tipo", quitar);
    if (errQuitar || count !== quitar.length) {
      throw new Error(
        "Se guardó la intervención, pero no se pudo quitar un tipo de trabajo (solo el Gerente General y el Administrador pueden quitarlos).",
      );
    }
  }
}

export async function marcarIntervencionHecha(input: {
  id: string;
  fechaInicio: string;
  fechaTermino: string;
  /** Vacío = no se cambia (oculta para quien la marca). */
  costoManoObra?: number;
  costoMateriales: number;
}): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("fachada_intervenciones")
    .update({
      estado: "terminada",
      fecha_inicio: input.fechaInicio > input.fechaTermino ? input.fechaTermino : input.fechaInicio,
      fecha_termino: input.fechaTermino,
      ...(input.costoManoObra === undefined ? {} : { costo_mano_obra: input.costoManoObra }),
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

/**
 * Borra una intervención. Si sus propias facturas están repartidas, primero se quitan esas partes
 * (si no, la base no deja borrarla: la intervención también recibe su propia parte).
 * Quien llama ya avisó y revisó que no reciba partes de otras facturas ni tenga horas de remuneración.
 */
export async function borrarIntervencion(id: string, documentosConReparto: string[] = []): Promise<void> {
  const supabase = createClient();
  if (documentosConReparto.length) {
    const { error: errRepartos } = await supabase
      .from("fachada_documento_repartos")
      .delete()
      .in("documento_id", documentosConReparto);
    if (errRepartos) throw new Error(mensaje(errRepartos, "No se pudieron quitar los repartos de sus facturas."));
  }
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

/** Borra un documento (cotización, factura o boleta) y su archivo. Solo Gerente General y Administrador. */
export async function borrarDocumentoCosto(id: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/fachadas/borrar-documento", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentoId: id }),
    });
  } catch {
    throw new Error("No hay conexión. Intenta de nuevo.");
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "No se pudo borrar el documento.");
  }
}

// ===================== Fase 2: proveedores, documentos con montos, pintura y frecuencias =====================

/** Proveedor elegido en un formulario: uno de la lista, uno nuevo (por nombre) o ninguno. */
export type EleccionProveedor = { proveedorId: string | null; nuevo: string | null };

const RUBROS_VALIDOS = ["limpieza", "reparacion", "pintura", "hojalateria", "materiales"];

/**
 * Crea un proveedor en la lista general (módulo Proveedores) solo con su nombre.
 * Si ya hay uno con el mismo nombre (sin importar mayúsculas), usa ese.
 * Rubros: se agregan si se puede (si no, el proveedor queda igual creado).
 */
export async function crearProveedor(nombre: string, rubros: string[]): Promise<string> {
  const limpio = nombre.trim().replace(/\s+/g, " ");
  if (!limpio) throw new Error("Escribe el nombre del proveedor.");
  if (limpio.length > 200) throw new Error("El nombre del proveedor es demasiado largo.");
  const supabase = createClient();
  const patron = limpio.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data: existentes, error: errBuscar } = await supabase
    .from("proveedores")
    .select("id")
    .ilike("nombre_empresa", patron)
    .limit(1);
  if (errBuscar) throw new Error(mensaje(errBuscar, "No se pudo revisar la lista de proveedores."));
  let id = existentes?.[0]?.id as string | undefined;
  if (!id) {
    const { data, error } = await supabase.from("proveedores").insert({ nombre_empresa: limpio }).select("id").single();
    if (error || !data) {
      if (error?.code === "42501" || /row-level security/i.test(error?.message ?? "")) {
        throw new Error("No tienes permiso para crear proveedores. Pídele a Administración que lo agregue.");
      }
      throw new Error(mensaje(error, "No se pudo crear el proveedor."));
    }
    id = data.id as string;
  }
  const validos = [...new Set(rubros)].filter((r) => RUBROS_VALIDOS.includes(r));
  if (validos.length) {
    // Si no se puede (por ejemplo, sin permiso), el proveedor queda igual creado.
    await supabase
      .from("proveedor_rubros")
      .upsert(
        validos.map((rubro) => ({ proveedor_id: id, rubro })),
        { onConflict: "proveedor_id,rubro", ignoreDuplicates: true },
      );
  }
  return id;
}

async function resolverProveedor(eleccion: EleccionProveedor, rubros: string[]): Promise<string | null> {
  if (eleccion.nuevo?.trim()) return crearProveedor(eleccion.nuevo, rubros);
  return eleccion.proveedorId || null;
}

/**
 * Proveedor de un bloque de la intervención.
 *   principal (limpieza / reparación / pintura): fachada_intervenciones.proveedor_id.
 *   hojalatería: la fila de fachada_hojalateria de la intervención (se crea si no existe, con montos 0:
 *   los montos van en los documentos).
 */
export async function guardarProveedorBloque(input: {
  intervencionId: string;
  bloque: "principal" | "hojalateria";
  tipos: string[];
  eleccion: EleccionProveedor;
}): Promise<void> {
  const supabase = createClient();
  const rubros = input.bloque === "hojalateria" ? ["hojalateria"] : input.tipos.filter((t) => t !== "hojalateria");
  const proveedorId = await resolverProveedor(input.eleccion, rubros);

  if (input.bloque === "principal") {
    const { data, error } = await supabase
      .from("fachada_intervenciones")
      .update({ proveedor_id: proveedorId })
      .eq("id", input.intervencionId)
      .select("id");
    if (error) throw new Error(mensaje(error, "No se pudo guardar el proveedor."));
    if (!data?.length) throw new Error("No tienes permiso para editar esta intervención.");
    return;
  }

  const { data: filas, error: errLeer } = await supabase
    .from("fachada_hojalateria")
    .select("id")
    .eq("intervencion_id", input.intervencionId);
  if (errLeer) throw new Error(mensaje(errLeer, "No se pudo leer la hojalatería."));
  if (filas?.length) {
    const { data, error } = await supabase
      .from("fachada_hojalateria")
      .update({ proveedor_id: proveedorId })
      .eq("intervencion_id", input.intervencionId)
      .select("id");
    if (error) throw new Error(mensaje(error, "No se pudo guardar el proveedor."));
    if (!data?.length) throw new Error("No tienes permiso para editar esta intervención.");
    return;
  }
  if (!proveedorId) return;
  const { data: usuario } = await supabase.auth.getUser();
  const { error } = await supabase.from("fachada_hojalateria").insert({
    intervencion_id: input.intervencionId,
    proveedor_id: proveedorId,
    valor_neto: 0,
    valor_iva: 0,
    valor_bruto: 0,
    created_by: usuario.user?.id ?? null,
  });
  if (error) throw new Error(mensaje(error, "No se pudo guardar el proveedor."));
}

export type DatosDocumentoCosto = {
  intervencionId: string;
  tipoDocumento: TipoDocumento;
  categoria: CategoriaDocumento;
  numero: string | null;
  fecha: string | null;
  valorNeto: number;
  estado: string;
  proveedor: EleccionProveedor;
  /** Obligatorio al subir uno nuevo; al editar, solo si se cambia el archivo. */
  archivo: File | null;
  /** Nota libre. undefined = no se guarda (SQL 20261210120000 sin aplicar). */
  nota?: string | null;
  /** Hojalatería: servicio o materiales. undefined = no se guarda (SQL 20261212120000 sin aplicar). */
  hojalateriaTipo?: "servicio" | "materiales" | null;
};

/** Columna hojalateria_tipo: solo en hojalatería (en otra categoría queda vacía, lo exige la base). */
function columnaHojalateriaTipo(datos: DatosDocumentoCosto): Record<string, unknown> {
  if (datos.hojalateriaTipo === undefined) return {};
  return { hojalateria_tipo: datos.categoria === "hojalateria" ? datos.hojalateriaTipo : null };
}

function rubrosDeCategoria(categoria: CategoriaDocumento, tipos: string[]): string[] {
  if (categoria === "hojalateria") return ["hojalateria"];
  if (categoria === "materiales") return ["materiales"];
  return tipos.filter((t) => t !== "hojalateria");
}

/** Sube un documento con su N°, fecha, monto neto, proveedor y estado. */
export async function subirDocumentoCosto(input: {
  fachadaId: string;
  tipos: string[];
  datos: DatosDocumentoCosto;
}): Promise<void> {
  const { datos } = input;
  const archivo = datos.archivo;
  if (!archivo) throw new Error("Elige el archivo.");
  const proveedorId = await resolverProveedor(datos.proveedor, rubrosDeCategoria(datos.categoria, input.tipos));
  const supabase = createClient();
  const { data: usuario } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("fachada_documentos")
    .insert({
      intervencion_id: datos.intervencionId,
      tipo_documento: datos.tipoDocumento,
      categoria: datos.categoria,
      numero: datos.numero?.trim() || null,
      fecha: datos.fecha || null,
      valor_neto: datos.valorNeto,
      estado: datos.estado,
      proveedor_id: proveedorId,
      created_by: usuario.user?.id ?? null,
      ...(datos.nota !== undefined ? { nota: datos.nota } : {}),
      ...columnaHojalateriaTipo(datos),
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(mensaje(error, "No se pudo guardar el documento."));
  try {
    const subido = await subirArchivoFachada({
      file: archivo,
      carpeta: carpetaIntervencionDocs(input.fachadaId, datos.intervencionId),
    });
    await guardarArchivoDocumento(data.id as string, subido.key, subido.nombre);
  } catch (e) {
    // Sin archivo, el documento no sirve: se quita la fila recién creada.
    await borrarDocumento(data.id as string).catch(() => undefined);
    throw e;
  }
}

/** Corrige los datos de un documento ya subido (y, si se elige, cambia su archivo). */
export async function editarDocumentoCosto(input: {
  id: string;
  fachadaId: string;
  tipos: string[];
  datos: DatosDocumentoCosto;
}): Promise<void> {
  const { datos } = input;
  const proveedorId = await resolverProveedor(datos.proveedor, rubrosDeCategoria(datos.categoria, input.tipos));
  const cambios: Record<string, unknown> = {
    tipo_documento: datos.tipoDocumento,
    categoria: datos.categoria,
    numero: datos.numero?.trim() || null,
    fecha: datos.fecha || null,
    valor_neto: datos.valorNeto,
    estado: datos.estado,
    proveedor_id: proveedorId,
  };
  if (datos.nota !== undefined) cambios.nota = datos.nota;
  Object.assign(cambios, columnaHojalateriaTipo(datos));
  if (datos.archivo) {
    const subido = await subirArchivoFachada({
      file: datos.archivo,
      carpeta: carpetaIntervencionDocs(input.fachadaId, datos.intervencionId),
    });
    cambios.archivo_key = subido.key;
    cambios.archivo_nombre = subido.nombre;
  }
  const supabase = createClient();
  const { data, error } = await supabase.from("fachada_documentos").update(cambios).eq("id", input.id).select("id");
  if (error) throw new Error(mensaje(error, "No se pudo guardar el documento."));
  if (!data?.length) throw new Error("No tienes permiso para editar este documento.");
}

export type DatosPintura = {
  marca: string;
  color: string;
  unidad: string;
  cantidad: number;
  precioUnitario: number;
};

/**
 * Pintura usada en una intervención (fachada_materiales, tipo pintura).
 * Solo informativa: los montos de la fila quedan en 0 para que no se sume dos veces con las facturas.
 */
export async function agregarPintura(intervencionId: string, datos: DatosPintura): Promise<void> {
  const supabase = createClient();
  const { data: usuario } = await supabase.auth.getUser();
  const resumen = [datos.marca, datos.color].map((t) => t.trim()).filter(Boolean).join(" · ") || "Pintura";
  const { error } = await supabase.from("fachada_materiales").insert({
    intervencion_id: intervencionId,
    tipo: "pintura",
    material: resumen,
    marca: datos.marca.trim() || null,
    color: datos.color.trim() || null,
    unidad: datos.unidad.trim() || null,
    cantidad: datos.cantidad,
    precio_unitario: datos.precioUnitario,
    valor_neto: 0,
    valor_iva: 0,
    valor_bruto: 0,
    created_by: usuario.user?.id ?? null,
  });
  if (error) throw new Error(mensaje(error, "No se pudo guardar la pintura."));
}

/** Borra una pintura usada. Solo Gerente General y Administrador (RLS). */
export async function borrarPintura(id: string): Promise<void> {
  const supabase = createClient();
  const { error, count } = await supabase
    .from("fachada_materiales")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("tipo", "pintura");
  if (error) throw new Error(mensaje(error, "No se pudo borrar."));
  if (count === 0) throw new Error("No tienes permiso para borrar la pintura.");
}

/**
 * Cada cuántos meses toca cada trabajo en una fachada.
 * Hojalatería puede quedar vacía; solo se guarda si el SQL de la fase 2 está aplicado.
 */
export async function guardarFrecuencias(input: {
  fachadaId: string;
  limpieza: number;
  reparacion: number;
  pintura: number;
  hojalateria: number | null;
  fase2Disponible: boolean;
}): Promise<void> {
  const supabase = createClient();
  const cambios: Record<string, unknown> = {
    frecuencia_limpieza_meses: input.limpieza,
    frecuencia_reparacion_meses: input.reparacion,
    frecuencia_pintura_meses: input.pintura,
  };
  if (input.fase2Disponible) cambios.frecuencia_hojalateria_meses = input.hojalateria;
  // Guardar los mismos valores dos veces deja todo igual: si se corta la conexión, se reintenta.
  const { data, error } = await conReintento(() =>
    supabase.from("fachadas").update(cambios).eq("id", input.fachadaId).select("id"),
  );
  if (error) throw new Error(mensaje(error, "No se pudieron guardar las frecuencias."));
  if (!data?.length) throw new Error("No tienes permiso para editar esta fachada.");
}

// ---------------------------------------------------------------------------------------------
// Costos (SQL 20261211120000): repartos, m² trabajados y remuneración
// ---------------------------------------------------------------------------------------------

type LineaRepartoGuardar = { intervencionId: string | null; detalleFuera: string | null; montoNeto: number };

/**
 * Guarda el reparto de una factura o boleta: actualiza las partes que siguen, agrega las nuevas y quita
 * las que ya no están. Quitar partes: solo Gerente General y Administrador (RLS de borrar).
 * Antes de llamar, el formulario revisó que cuadre (erroresReparto).
 */
export async function guardarReparto(documentoId: string, lineas: LineaRepartoGuardar[]): Promise<void> {
  const supabase = createClient();
  const { data: actuales, error: errLeer } = await supabase
    .from("fachada_documento_repartos")
    .select("id, intervencion_id")
    .eq("documento_id", documentoId);
  if (errLeer) throw new Error(mensaje(errLeer, "No se pudo leer el reparto actual."));
  const existentes = (actuales ?? []) as { id: string; intervencion_id: string | null }[];
  const { data: usuario } = await supabase.auth.getUser();

  const mismaParte = (e: { intervencion_id: string | null }, l: LineaRepartoGuardar) => e.intervencion_id === l.intervencionId;
  const quitar = existentes.filter((e) => !lineas.some((l) => mismaParte(e, l)));
  if (quitar.length) {
    const { error, count } = await supabase
      .from("fachada_documento_repartos")
      .delete({ count: "exact" })
      .in(
        "id",
        quitar.map((q) => q.id),
      );
    if (error) throw new Error(mensaje(error, "No se pudo quitar una parte del reparto."));
    if (count !== quitar.length) {
      throw new Error("Solo el Gerente General y el Administrador pueden quitar destinos de un reparto. No se cambió nada.");
    }
  }
  for (const l of lineas) {
    const previa = existentes.find((e) => mismaParte(e, l));
    const fila = { monto_neto: l.montoNeto, detalle_fuera: l.intervencionId ? null : (l.detalleFuera?.trim() ?? null) };
    if (previa) {
      const { error, count } = await supabase
        .from("fachada_documento_repartos")
        .update(fila, { count: "exact" })
        .eq("id", previa.id);
      if (error) throw new Error(mensaje(error, "No se pudo guardar el reparto."));
      if (count === 0) throw new Error("No tienes permiso para cambiar este reparto.");
    } else {
      const { error } = await supabase.from("fachada_documento_repartos").insert({
        ...fila,
        documento_id: documentoId,
        intervencion_id: l.intervencionId,
        created_by: usuario.user?.id ?? null,
      });
      if (error) throw new Error(mensaje(error, "No se pudo guardar el reparto."));
    }
  }
}

/** Deja una factura sin repartir (vuelve a contar 100% para su intervención). Gerente General y Administrador. */
export async function quitarReparto(documentoId: string): Promise<void> {
  const supabase = createClient();
  const { error, count } = await supabase
    .from("fachada_documento_repartos")
    .delete({ count: "exact" })
    .eq("documento_id", documentoId);
  if (error) throw new Error(mensaje(error, "No se pudo quitar el reparto."));
  if (count === 0) throw new Error("Solo el Gerente General y el Administrador pueden quitar un reparto.");
}

/** m² trabajados de una intervención (null = usar los m² de la fachada). */
export async function guardarM2Trabajados(intervencionId: string, m2: number | null): Promise<void> {
  const supabase = createClient();
  const { error, count } = await supabase
    .from("fachada_intervenciones")
    .update({ m2_trabajados: m2 }, { count: "exact" })
    .eq("id", intervencionId);
  if (error) throw new Error(mensaje(error, "No se pudieron guardar los m²."));
  if (count === 0) throw new Error("No tienes permiso para cambiar los m².");
}

// ---------------------------------------------------------------------------------------------
// Liquidaciones de sueldo por maestro (pedido de Cristóbal, 2026-12-15).
// Solo Gerente General y Administrador (RLS en las tablas y en el almacenamiento de los PDF).
// ---------------------------------------------------------------------------------------------

/** Almacenamiento PRIVADO de Supabase para los PDF de liquidaciones (no tiene enlace público). */
export const BUCKET_LIQUIDACIONES = "fachadas-liquidaciones";
const MAX_PDF_LIQUIDACION = 20 * 1024 * 1024;

/** Lo que impide subir el PDF de una liquidación. null si está bien. */
export function problemaPdfLiquidacion(archivo: Pick<File, "name" | "type" | "size">): string | null {
  const esPdf = archivo.type === "application/pdf" || /\.pdf$/i.test(archivo.name);
  if (!esPdf) return "La liquidación debe ser un PDF.";
  if (archivo.size > MAX_PDF_LIQUIDACION) return "El PDF pesa más de 20 MB.";
  return null;
}

/** Ruta del PDF: carpeta del maestro, mes y un código único (el nombre original se guarda aparte). */
export function rutaPdfLiquidacion(maestroId: string, mes: string, codigo: string): string {
  return `${maestroId}/${mes}-${codigo}.pdf`;
}

/** Crea o renombra un maestro. */
export async function guardarMaestro(nombre: string, id?: string): Promise<void> {
  const supabase = createClient();
  const limpio = nombre.trim();
  if (id) {
    const { error, count } = await supabase.from("fachada_maestros").update({ nombre: limpio }, { count: "exact" }).eq("id", id);
    if (error) throw new Error(mensaje(error, "No se pudo guardar el maestro."));
    if (count === 0) throw new Error("Solo el Gerente General y el Administrador pueden cambiar los maestros.");
    return;
  }
  const { data: usuario } = await supabase.auth.getUser();
  const { error } = await supabase.from("fachada_maestros").insert({ nombre: limpio, created_by: usuario.user?.id ?? null });
  if (error) throw new Error(mensaje(error, "No se pudo guardar el maestro."));
}

/** Activa o desactiva un maestro (los inactivos no aparecen al crear liquidaciones; no se borra nada). */
export async function cambiarActivoMaestro(id: string, activo: boolean): Promise<void> {
  const supabase = createClient();
  const { error, count } = await supabase.from("fachada_maestros").update({ activo }, { count: "exact" }).eq("id", id);
  if (error) throw new Error(mensaje(error, "No se pudo cambiar el maestro."));
  if (count === 0) throw new Error("Solo el Gerente General y el Administrador pueden cambiar los maestros.");
}

export type DatosLiquidacion = {
  maestroId: string;
  /** "2026-11" */
  mes: string;
  montoTotal: number;
  horasTotales: number;
  nota: string | null;
};

/**
 * Crea o corrige una liquidación. Con `archivo`, sube el PDF (privado) y reemplaza el anterior.
 * Si la base rechaza el guardado, el PDF recién subido se quita para no dejar archivos sueltos.
 */
export async function guardarLiquidacion(
  datos: DatosLiquidacion,
  archivo: File | null,
  id?: string,
  archivoAnterior?: string | null,
): Promise<void> {
  const supabase = createClient();
  let subido: { path: string; nombre: string } | null = null;
  if (archivo) {
    const problema = problemaPdfLiquidacion(archivo);
    if (problema) throw new Error(problema);
    const path = rutaPdfLiquidacion(datos.maestroId, datos.mes, crypto.randomUUID());
    const { error } = await supabase.storage
      .from(BUCKET_LIQUIDACIONES)
      .upload(path, archivo, { contentType: "application/pdf", upsert: false });
    if (error) {
      if (esErrorDeConexion(error)) throw new Error(MENSAJE_SIN_CONEXION);
      throw new Error(
        /bucket not found/i.test(error.message)
          ? "Falta aplicar el SQL del almacenamiento de liquidaciones."
          : /row-level security|unauthorized|403/i.test(error.message)
            ? "Solo el Gerente General y el Administrador pueden subir liquidaciones."
            : `No se pudo subir el PDF: ${error.message}`,
      );
    }
    subido = { path, nombre: archivo.name.slice(0, 200) };
  }
  const fila = {
    maestro_id: datos.maestroId,
    mes: `${datos.mes}-01`,
    monto: datos.montoTotal,
    horas_totales: datos.horasTotales,
    nota: datos.nota?.trim() || null,
    ...(subido ? { archivo_path: subido.path, archivo_nombre: subido.nombre } : {}),
  };
  const quitarSubido = async () => {
    if (subido) await supabase.storage.from(BUCKET_LIQUIDACIONES).remove([subido.path]);
  };
  if (id) {
    const { error, count } = await supabase.from("fachada_liquidaciones").update(fila, { count: "exact" }).eq("id", id);
    if (error || count === 0) {
      await quitarSubido();
      if (error) throw new Error(mensaje(error, "No se pudo guardar la liquidación."));
      throw new Error("Solo el Gerente General y el Administrador pueden cambiar liquidaciones.");
    }
    // El PDF anterior se reemplazó: se quita del almacenamiento (si falla, solo queda un archivo sin uso).
    if (subido && archivoAnterior) await supabase.storage.from(BUCKET_LIQUIDACIONES).remove([archivoAnterior]);
    return;
  }
  const { data: usuario } = await supabase.auth.getUser();
  const { error } = await supabase.from("fachada_liquidaciones").insert({ ...fila, created_by: usuario.user?.id ?? null });
  if (error) {
    await quitarSubido();
    throw new Error(mensaje(error, "No se pudo guardar la liquidación."));
  }
}

/** Borra una liquidación (y sus horas) y su PDF. Solo Gerente General y Administrador. */
export async function borrarLiquidacion(id: string, archivoPath: string | null | undefined): Promise<void> {
  const supabase = createClient();
  const { error, count } = await supabase.from("fachada_liquidaciones").delete({ count: "exact" }).eq("id", id);
  if (error) throw new Error(mensaje(error, "No se pudo borrar la liquidación."));
  if (count === 0) throw new Error("Solo el Gerente General y el Administrador pueden borrar liquidaciones.");
  if (archivoPath) await supabase.storage.from(BUCKET_LIQUIDACIONES).remove([archivoPath]);
}

/** Enlace temporal (2 minutos) para abrir el PDF privado de una liquidación. */
export async function enlacePdfLiquidacion(archivoPath: string): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.storage.from(BUCKET_LIQUIDACIONES).createSignedUrl(archivoPath, 120);
  if (error || !data?.signedUrl) {
    if (error && esErrorDeConexion(error)) throw new Error(MENSAJE_SIN_CONEXION);
    throw new Error("No se pudo abrir el PDF (solo lo ven el Gerente General y el Administrador).");
  }
  return data.signedUrl;
}

/** Horas por intervención de una liquidación: actualiza, agrega y quita para que quede igual a la lista. */
export async function guardarHorasLiquidacion(
  liquidacionId: string,
  lineas: { intervencionId: string; horas: number }[],
): Promise<void> {
  const supabase = createClient();
  const { data: actuales, error: errLeer } = await supabase
    .from("fachada_liquidacion_horas")
    .select("id, intervencion_id")
    .eq("liquidacion_id", liquidacionId);
  if (errLeer) throw new Error(mensaje(errLeer, "No se pudieron leer las horas."));
  const existentes = (actuales ?? []) as { id: string; intervencion_id: string }[];
  const quitar = existentes.filter((e) => !lineas.some((l) => l.intervencionId === e.intervencion_id));
  if (quitar.length) {
    const { error } = await supabase
      .from("fachada_liquidacion_horas")
      .delete()
      .in(
        "id",
        quitar.map((q) => q.id),
      );
    if (error) throw new Error(mensaje(error, "No se pudieron quitar horas."));
  }
  const { data: usuario } = await supabase.auth.getUser();
  for (const l of lineas) {
    const previa = existentes.find((e) => e.intervencion_id === l.intervencionId);
    if (previa) {
      const { error, count } = await supabase
        .from("fachada_liquidacion_horas")
        .update({ horas: l.horas }, { count: "exact" })
        .eq("id", previa.id);
      if (error) throw new Error(mensaje(error, "No se pudieron guardar las horas."));
      if (count === 0) throw new Error("Solo el Gerente General y el Administrador pueden cambiar las horas.");
    } else {
      const { error } = await supabase.from("fachada_liquidacion_horas").insert({
        liquidacion_id: liquidacionId,
        intervencion_id: l.intervencionId,
        horas: l.horas,
        created_by: usuario.user?.id ?? null,
      });
      if (error) throw new Error(mensaje(error, "No se pudieron guardar las horas."));
    }
  }
}
