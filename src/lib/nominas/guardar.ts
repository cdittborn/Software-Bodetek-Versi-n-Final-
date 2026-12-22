/**
 * Nóminas: guardar en la base y subir archivos (navegador). La base exige los permisos y los bloqueos por
 * etapa: aunque la pantalla se equivoque, una nómina aprobada no se puede cambiar.
 */
import { createClient } from "@/lib/supabase/client";
import { esErrorDeConexion, MENSAJE_SIN_CONEXION } from "@/lib/fachadas/errorConexion";
import { cargarNominas, MENSAJE_FALTA_SQL_NOMINAS } from "@/lib/nominas/cargar";
import { CARPETA_NOMINAS, MAX_MB, TIPOS_ARCHIVO } from "@/lib/nominas/rutas";
import type { AccionFlujo, Caja, Cuenta, DatosNominas, Doc, Mov, Proveedor, Regla } from "@/lib/nominas/tipos";

type ErrorBase = { message?: string; code?: string } | null;

export function mensajeErrorNominas(error: ErrorBase | unknown, porDefecto: string): string {
  if (esErrorDeConexion(error)) return MENSAJE_SIN_CONEXION;
  const e = (error ?? null) as ErrorBase;
  const code = e?.code ?? "";
  const msg = e?.message ?? (error instanceof Error ? error.message : "");
  // Los mensajes de la base para los bloqueos ya están en español simple.
  if (code === "P0001" && msg) return msg;
  if (code === "42501" && msg && !/row-level security|permission denied/i.test(msg)) return msg;
  if (code === "42501" || /row-level security|permission denied/i.test(msg)) return "No tienes permiso para hacer este cambio en Nóminas.";
  if (code === "42P01" || code === "PGRST205" || code === "PGRST202") return MENSAJE_FALTA_SQL_NOMINAS;
  if (code === "23505") return `${porDefecto}: ya existe.`;
  if (code === "23514") return `${porDefecto}: algún dato no es válido.`;
  return msg ? `${porDefecto}: ${msg}` : porDefecto;
}

async function hacer<T>(fn: () => PromiseLike<{ data: T; error: ErrorBase }>, porDefecto: string): Promise<T> {
  try {
    const { data, error } = await fn();
    if (error) throw new Error(mensajeErrorNominas(error, porDefecto));
    return data;
  } catch (err) {
    if (esErrorDeConexion(err)) throw new Error(MENSAJE_SIN_CONEXION);
    throw err;
  }
}

/** Si el cambio no tocó ninguna fila, es porque la base no dejó (permisos). */
function exigirFila(data: unknown[] | null) {
  if (!data?.length) throw new Error("No tienes permiso para hacer este cambio en Nóminas.");
}

export const recargar = (): Promise<DatosNominas> => cargarNominas(createClient());

// ---- Documentos ------------------------------------------------------------------------------

/** Solo los enlaces de Drive van en la fila; los archivos subidos están en nomina_archivos. */
const soloDrive = (L: Doc["links"]) => L.filter((l) => l.u && /^https:\/\//.test(l.u)).map((l) => ({ t: l.t, u: l.u }));

export function docAFila(f: Doc) {
  return {
    quincena_id: f.p,
    estado_pago: f.estado,
    seccion: f.sec,
    proveedor: f.prov.trim().toUpperCase(),
    rut: f.rut,
    tipo: f.tipo,
    folio: f.folio,
    oc: f.oc,
    fecha: f.fecha || null,
    vence: f.vence || null,
    glosa: f.glosa,
    neto: Math.round(f.neto || 0),
    iva: Math.round(f.iva || 0),
    bruto: Math.round(f.bruto || 0),
    nc: Math.round(f.nc || 0),
    cc: f.cc === "GGCC" || f.cc === "BODETEK" || f.cc === "POR DEFINIR" ? f.cc : "",
    pm: f.pm,
    cat: f.cat,
    sub: f.sub,
    rec: f.rec,
    r1: f.r1,
    r2: f.r2,
    comentario: f.com,
    oks: Object.fromEntries(Object.entries(f.ok || {}).filter(([, v]) => v)),
    links: soloDrive(f.links),
    caja_n: f.caja,
  };
}

/** Agrega documentos nuevos (devuelve sus id). */
export async function agregarDocs(L: Doc[]): Promise<string[]> {
  const supabase = createClient();
  const data = await hacer(() => supabase.from("nomina_documentos").insert(L.map(docAFila)).select("id"), "No se pudo guardar");
  exigirFila(data);
  return (data as { id: string }[]).map((x) => x.id);
}

/** Guarda cambios de documentos que ya existen. */
export async function cambiarDocs(L: Doc[]): Promise<void> {
  const supabase = createClient();
  for (const f of L) {
    const fila = docAFila(f);
    const data = await hacer(() => supabase.from("nomina_documentos").update(fila).eq("id", f.id).select("id"), "No se pudo guardar");
    exigirFila(data);
  }
}

export async function borrarDoc(id: string): Promise<void> {
  const supabase = createClient();
  const data = await hacer(() => supabase.from("nomina_documentos").delete().eq("id", id).select("id"), "No se pudo eliminar");
  exigirFila(data);
}

// ---- Caja chica ------------------------------------------------------------------------------

function movAFila(m: Mov) {
  return {
    caja_n: m.caja,
    n: m.n,
    fecha: m.fecha || null,
    doc: m.doc,
    tipo: m.tipo,
    empresa: m.empresa.trim().toUpperCase(),
    glosa: m.glosa,
    monto: Math.round(m.monto || 0),
    cc: m.cc === "GGCC" || m.cc === "BODETEK" || m.cc === "POR DEFINIR" ? m.cc : "",
    cat: m.cat,
    sub: m.sub,
    rec: m.rec,
    comentario: m.com,
    oks: Object.fromEntries(Object.entries(m.ok || {}).filter(([, v]) => v)),
    links: soloDrive(m.links),
  };
}

export async function guardarMov(m: Mov, nuevo: boolean): Promise<string> {
  const supabase = createClient();
  const fila = movAFila(m);
  const data = nuevo
    ? await hacer(() => supabase.from("nomina_caja_movimientos").insert(fila).select("id"), "No se pudo guardar el movimiento")
    : await hacer(() => supabase.from("nomina_caja_movimientos").update(fila).eq("id", m.id).select("id"), "No se pudo guardar el movimiento");
  exigirFila(data);
  return (data as { id: string }[])[0]!.id;
}

export async function borrarMov(id: string): Promise<void> {
  const supabase = createClient();
  const data = await hacer(() => supabase.from("nomina_caja_movimientos").delete().eq("id", id).select("id"), "No se pudo eliminar");
  exigirFila(data);
}

export async function guardarCaja(c: Caja, nueva: boolean): Promise<void> {
  const supabase = createClient();
  const fila = { n: c.n, fecha: c.fecha, asignado: Math.round(c.asignado || 0), nombre: c.nombre, url: c.url };
  const data = nueva
    ? await hacer(() => supabase.from("nomina_cajas").insert(fila).select("n"), "No se pudo crear la caja chica")
    : await hacer(() => supabase.from("nomina_cajas").update({ fecha: fila.fecha, asignado: fila.asignado }).eq("n", c.n).select("n"), "No se pudo guardar la caja chica");
  exigirFila(data);
}

// ---- Quincenas y flujo -----------------------------------------------------------------------

export async function abrirQuincena(id: string): Promise<void> {
  const supabase = createClient();
  const data = await hacer(() => supabase.from("nomina_quincenas").insert({ id, estado: "preparacion" }).select("id"), "No se pudo abrir la quincena");
  exigirFila(data);
}

export async function pasoFlujo(p: string, accion: AccionFlujo, nota = ""): Promise<string> {
  const supabase = createClient();
  return hacer(
    () => supabase.rpc("nomina_flujo", { p_quincena: p, p_accion: accion, p_nota: nota }) as unknown as PromiseLike<{ data: string; error: ErrorBase }>,
    "No se pudo hacer el cambio",
  );
}

// ---- Observaciones ---------------------------------------------------------------------------

export async function observar(objeto: string, esMov: boolean, nota: string, obsId?: string): Promise<void> {
  const supabase = createClient();
  const data = obsId
    ? await hacer(() => supabase.from("nomina_observaciones").update({ nota }).eq("id", obsId).select("id"), "No se pudo guardar la observación")
    : await hacer(
        () => supabase.from("nomina_observaciones").insert({ [esMov ? "movimiento_id" : "documento_id"]: objeto, nota }).select("id"),
        "No se pudo guardar la observación",
      );
  exigirFila(data);
}

export async function resolverObs(obsId: string): Promise<void> {
  const supabase = createClient();
  const data = await hacer(
    () => supabase.from("nomina_observaciones").update({ resuelta_en: new Date().toISOString() }).eq("id", obsId).select("id"),
    "No se pudo marcar resuelta",
  );
  exigirFila(data);
}

export async function responderObs(obsId: string, respuesta: string): Promise<void> {
  const supabase = createClient();
  const data = await hacer(
    () => supabase.from("nomina_observaciones").update({ respuesta, respuesta_en: new Date().toISOString() }).eq("id", obsId).select("id"),
    "No se pudo guardar la respuesta",
  );
  exigirFila(data);
}

// ---- Proveedores y reglas --------------------------------------------------------------------

export async function guardarProv(p: Proveedor, nuevo: boolean): Promise<void> {
  const supabase = createClient();
  const fila = { nombre: p.nombre.trim().toUpperCase(), rut: p.rut, recurrente: p.recurrente, por_caja: p.caja, nota: p.nota };
  const data = nuevo
    ? await hacer(() => supabase.from("nomina_proveedores").insert(fila).select("id"), "No se pudo guardar el proveedor")
    : await hacer(() => supabase.from("nomina_proveedores").update(fila).eq("id", p.id).select("id"), "No se pudo guardar el proveedor");
  exigirFila(data);
}

/** Agrega los proveedores que no existen todavía (al guardar o importar documentos). */
export async function asegurarProvs(L: { nombre: string; rut: string }[]): Promise<void> {
  if (!L.length) return;
  const supabase = createClient();
  const filas = [...new Map(L.map((p) => [p.nombre.trim().toUpperCase(), p])).values()].map((p) => ({
    nombre: p.nombre.trim().toUpperCase(),
    rut: p.rut,
  }));
  await hacer(() => supabase.from("nomina_proveedores").upsert(filas, { onConflict: "nombre", ignoreDuplicates: true }).select("id"), "No se pudo agregar el proveedor");
}

export async function guardarRegla(r: Regla): Promise<void> {
  const supabase = createClient();
  const fila = {
    id: r.id,
    eje: r.eje,
    nombre: r.nombre,
    destino: r.destino,
    palabras: r.palabras,
    proveedores: r.proveedores,
    excepto: r.excepto,
    modo: r.modo,
    activa: r.activa,
    orden: r.orden,
    texto: r.texto,
    origen: r.origen,
  };
  const data = await hacer(() => supabase.from("nomina_reglas").upsert(fila, { onConflict: "id" }).select("id"), "No se pudo guardar la regla");
  exigirFila(data);
}

export async function borrarRegla(id: string): Promise<void> {
  const supabase = createClient();
  const data = await hacer(() => supabase.from("nomina_reglas").delete().eq("id", id).select("id"), "No se pudo eliminar la regla");
  exigirFila(data);
}

export async function ordenarReglas(L: { id: string; orden: number }[]): Promise<void> {
  const supabase = createClient();
  for (const r of L) {
    const data = await hacer(() => supabase.from("nomina_reglas").update({ orden: r.orden }).eq("id", r.id).select("id"), "No se pudo mover la regla");
    exigirFila(data);
  }
}

// ---- Archivos --------------------------------------------------------------------------------

export function revisarArchivo(f: File): string | null {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  if (!TIPOS_ARCHIVO[ext]) return `“${f.name}” no se puede adjuntar. Usa PDF, JPG, PNG o WEBP.`;
  if (f.size > MAX_MB * 1048576) return `“${f.name}” pesa más de ${MAX_MB} MB.`;
  return null;
}

/** Sube un PDF o foto y lo deja en el documento o movimiento. Devuelve el id del archivo. */
export async function subirArchivo(objeto: string, esMov: boolean, f: File): Promise<{ id: string; nombre: string }> {
  const malo = revisarArchivo(f);
  if (malo) throw new Error(malo);
  const tipo = TIPOS_ARCHIVO[f.name.split(".").pop()!.toLowerCase()]!;
  try {
    const res = await fetch("/api/storage/presign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombreArchivo: f.name, tipoArchivo: tipo, carpeta: CARPETA_NOMINAS }),
    });
    const firma = (await res.json().catch(() => ({}))) as { url?: string; key?: string; error?: string };
    if (!res.ok || !firma.url || !firma.key) throw new Error(firma.error ?? "No se pudo preparar la subida");
    const put = await fetch(firma.url, { method: "PUT", body: f, headers: { "Content-Type": tipo } });
    if (!put.ok) throw new Error(`No se pudo subir “${f.name}” (${put.status}).`);
    const supabase = createClient();
    const nombre = f.name.slice(0, 120);
    const data = await hacer(
      () =>
        supabase
          .from("nomina_archivos")
          .insert({ [esMov ? "movimiento_id" : "documento_id"]: objeto, nombre_archivo: nombre, object_key: firma.key })
          .select("id"),
      "No se pudo adjuntar el archivo",
    );
    exigirFila(data);
    return { id: (data as { id: string }[])[0]!.id, nombre };
  } catch (err) {
    if (esErrorDeConexion(err)) throw new Error(MENSAJE_SIN_CONEXION);
    throw err;
  }
}

export async function quitarArchivo(id: string): Promise<void> {
  try {
    const res = await fetch("/api/nominas/borrar-archivo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(data.error ?? "No se pudo quitar el archivo");
  } catch (err) {
    if (esErrorDeConexion(err)) throw new Error(MENSAJE_SIN_CONEXION);
    throw err;
  }
}

// ---- Cuentas bancarias (pasan por el servidor, que cifra el número) ----------------------------

export async function leerCuentas(): Promise<{ cuentas: (Cuenta & { ilegible: boolean })[]; claveConfigurada: boolean }> {
  const res = await fetch("/api/nominas/cuentas", { cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as { cuentas?: (Cuenta & { ilegible: boolean })[]; claveConfigurada?: boolean; error?: string };
  if (!res.ok) throw new Error(data.error ?? "No se pudieron leer las cuentas");
  return { cuentas: data.cuentas ?? [], claveConfigurada: !!data.claveConfigurada };
}

export async function guardarCuenta(c: Omit<Cuenta, "ultimos">): Promise<void> {
  const res = await fetch("/api/nominas/cuentas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(c),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? "No se pudo guardar la cuenta");
}
