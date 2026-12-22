/**
 * Nóminas: leer todo de la base (sirve en el servidor y en el navegador). La base solo entrega lo que la
 * persona puede ver; las cuentas completas no se leen aquí (solo banco, tipo y últimos dígitos).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AccionFlujo,
  Archivo,
  Caja,
  CentroCosto,
  CuentaResumen,
  DatosNominas,
  Doc,
  Enlace,
  EstadoQuincena,
  Evento,
  Mov,
  Observacion,
  Papel,
  Persona,
  Pm,
  Proveedor,
  Quincena,
  Regla,
  TipoDoc,
  TipoMov,
} from "@/lib/nominas/tipos";

type Fila = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v));
const n = (v: unknown) => Number(v) || 0;
const enlaces = (v: unknown): Enlace[] =>
  Array.isArray(v) ? v.filter((l) => l && typeof l === "object" && /^https:\/\//.test(String((l as Enlace).u ?? ""))).map((l) => ({ t: s((l as Enlace).t), u: s((l as Enlace).u) })) : [];
const oks = (v: unknown): Record<string, boolean> =>
  v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Fila).filter(([, x]) => x === true).map(([k]) => [k, true])) : {};

export function mapDoc(r: Fila): Doc {
  return {
    id: s(r.id),
    p: s(r.quincena_id),
    orden: n(r.orden),
    estado: r.estado_pago === "Pagada" ? "Pagada" : "Pendiente",
    sec: r.seccion === "recurrente" ? "recurrente" : "spot",
    prov: s(r.proveedor),
    rut: s(r.rut),
    tipo: s(r.tipo) as TipoDoc,
    folio: s(r.folio),
    oc: s(r.oc),
    fecha: s(r.fecha),
    vence: s(r.vence),
    glosa: s(r.glosa),
    neto: n(r.neto),
    iva: n(r.iva),
    bruto: n(r.bruto),
    nc: n(r.nc),
    cc: s(r.cc) as CentroCosto,
    pm: s(r.pm) as Pm,
    cat: s(r.cat),
    sub: s(r.sub),
    rec: typeof r.rec === "boolean" ? r.rec : null,
    r1: s(r.r1),
    r2: s(r.r2),
    com: s(r.comentario),
    ok: oks(r.oks),
    links: enlaces(r.links),
    caja: r.caja_n == null ? null : n(r.caja_n),
  };
}

export function mapMov(r: Fila): Mov {
  return {
    id: s(r.id),
    caja: n(r.caja_n),
    n: n(r.n),
    fecha: s(r.fecha),
    doc: s(r.doc),
    tipo: s(r.tipo) as TipoMov,
    empresa: s(r.empresa),
    glosa: s(r.glosa),
    monto: n(r.monto),
    cc: s(r.cc) as CentroCosto,
    cat: s(r.cat),
    sub: s(r.sub),
    rec: typeof r.rec === "boolean" ? r.rec : null,
    com: s(r.comentario),
    ok: oks(r.oks),
    links: enlaces(r.links),
  };
}

const mapCaja = (r: Fila): Caja => ({ n: n(r.n), fecha: s(r.fecha), asignado: n(r.asignado), nombre: s(r.nombre), url: s(r.url) });
const mapProv = (r: Fila): Proveedor => ({
  id: s(r.id),
  nombre: s(r.nombre),
  rut: s(r.rut),
  recurrente: r.recurrente === true,
  caja: r.por_caja === true,
  nota: s(r.nota),
});
const mapRegla = (r: Fila): Regla => ({
  id: s(r.id),
  eje: s(r.eje) as Regla["eje"],
  nombre: s(r.nombre),
  destino: s(r.destino),
  palabras: Array.isArray(r.palabras) ? r.palabras.map(s) : [],
  proveedores: Array.isArray(r.proveedores) ? r.proveedores.map(s) : [],
  excepto: Array.isArray(r.excepto) ? r.excepto.map(s) : [],
  modo: r.modo === "y" ? "y" : "o",
  activa: r.activa !== false,
  orden: n(r.orden),
  texto: s(r.texto),
  origen: s(r.origen),
});
export const mapObs = (r: Fila): Observacion => ({
  id: s(r.id),
  objeto: s(r.documento_id || r.movimiento_id),
  nota: s(r.nota),
  respuesta: s(r.respuesta),
  respuestaEn: r.respuesta_en ? s(r.respuesta_en) : null,
  creadoPor: r.creado_por ? s(r.creado_por) : null,
  creadoEn: s(r.creado_en),
});
export const mapEvento = (r: Fila): Evento => ({
  id: n(r.id),
  p: s(r.quincena_id),
  accion: s(r.accion) as AccionFlujo,
  estado: s(r.estado) as EstadoQuincena,
  nota: s(r.nota),
  total: r.total == null ? null : n(r.total),
  documentos: r.documentos == null ? null : n(r.documentos),
  por: r.por ? s(r.por) : null,
  en: s(r.en),
});
export const mapArchivo = (r: Fila): Archivo => ({ id: s(r.id), objeto: s(r.documento_id || r.movimiento_id), nombre: s(r.nombre_archivo) });

export const MENSAJE_FALTA_SQL_NOMINAS = "Falta aplicar en la base el SQL de Nóminas.";

/** Todas las filas de una tabla (de a 1000, que es el máximo por consulta). */
async function todas(supabase: SupabaseClient, tabla: string, columnas: string, ordenPor: string): Promise<Fila[]> {
  const out: Fila[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from(tabla).select(columnas).order(ordenPor).range(desde, desde + 999);
    if (error) throw new Error(error.code === "42P01" || error.code === "PGRST205" ? MENSAJE_FALTA_SQL_NOMINAS : error.message);
    out.push(...((data ?? []) as unknown as Fila[]));
    if (!data || data.length < 1000) return out;
  }
}

export async function cargarNominas(supabase: SupabaseClient): Promise<DatosNominas> {
  const [quincenas, docs, movs, cajas, provs, reglas, obs, eventos, archivos, cuentas, personas] = await Promise.all([
    todas(supabase, "nomina_quincenas", "id, estado", "id"),
    todas(supabase, "nomina_documentos", "*", "orden"),
    todas(supabase, "nomina_caja_movimientos", "*", "n"),
    todas(supabase, "nomina_cajas", "n, fecha, asignado, nombre, url", "n"),
    todas(supabase, "nomina_proveedores", "*", "nombre"),
    todas(supabase, "nomina_reglas", "*", "orden"),
    supabase.from("nomina_observaciones").select("*").is("resuelta_en", null),
    todas(supabase, "nomina_eventos", "*", "id"),
    todas(supabase, "nomina_archivos", "id, documento_id, movimiento_id, nombre_archivo", "creado_en"),
    supabase.rpc("nomina_cuentas_resumen"),
    supabase.rpc("nomina_personas"),
  ]);
  const Q: Quincena[] = quincenas.map((r) => ({ id: s(r.id), estado: s(r.estado) as EstadoQuincena }));
  const activas = Q.filter((q) => ["con_jessica", "por_autorizar", "autorizada"].includes(q.estado));
  const rotos: Record<string, string> = {};
  await Promise.all(
    activas.map(async (q) => {
      const { data } = await supabase.rpc("nomina_roto", { p_quincena: q.id });
      if (typeof data === "string" && data) rotos[q.id] = data;
    }),
  );
  return {
    quincenas: Q,
    docs: docs.map(mapDoc),
    movs: movs.map(mapMov),
    cajas: cajas.map(mapCaja),
    provs: provs.map(mapProv),
    reglas: reglas.map(mapRegla),
    obs: ((obs.data ?? []) as Fila[]).map(mapObs),
    eventos: eventos.map(mapEvento),
    archivos: archivos.map(mapArchivo),
    cuentas: ((cuentas.data ?? []) as Fila[]).map(
      (r): CuentaResumen => ({ proveedorId: s(r.proveedor_id), banco: s(r.banco), tipo: s(r.tipo), ultimos: s(r.ultimos), rut: s(r.rut), nota: s(r.nota) }),
    ),
    personas: ((personas.data ?? []) as Fila[]).map((r): Persona => ({ id: s(r.usuario_id), nombre: s(r.nombre), papel: s(r.papel) as Papel })),
    rotos,
  };
}
