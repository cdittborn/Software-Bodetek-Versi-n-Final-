import type { SupabaseClient } from "@supabase/supabase-js";
import { urlPublicaONull } from "@/lib/fachadas/url";
import {
  aDatosVista,
  aHoras,
  aRemuneraciones,
  aRepartos,
  conM2Trabajados,
  esFaltaCostos,
  type FilaHorasDb,
  type FilaRemuneracionDb,
  type FilaRepartoDb,
  type DatosFachadasVista,
  type FilaArchivoDb,
  type FilaDocumentoDb,
  type FilaFachadaDb,
  type FilaHojalateriaDb,
  type FilaIntervencionDb,
  type FilaPinturaDb,
  type FilaProveedorDb,
} from "@/lib/fachadas/vista/real";

export type CargaFachadasVista =
  | { ok: true; datos: DatosFachadasVista; orientacionDisponible: boolean; fase2Disponible: boolean }
  | { ok: false; faltaPaso1: boolean; error: string };

const COLUMNAS_FACHADA_BASE =
  "id, svg_id, superficie_m2, evaluada_en, ultima_limpieza_fecha, ultima_reparacion_fecha, ultima_pintura_fecha, " +
  "frecuencia_limpieza_meses, frecuencia_reparacion_meses, frecuencia_pintura_meses, " +
  "fachadas_plano (codigo, unidad, numero_fachada, tipo, hacia, m2_estimado), " +
  "fachada_recintos (recintos (id, codigo, nombre, arrendatario_actual))";

/** Columnas del SQL 20261207120000 (orientación y andén). */
const COLUMNAS_ORIENTACION = "orientacion, da_a_anden";

/** El SQL de orientación (20261207120000) todavía no está aplicado. */
export function esFaltaOrientacion(mensaje: string | undefined): boolean {
  const m = (mensaje ?? "").toLowerCase();
  return m.includes("orientacion") || m.includes("da_a_anden");
}

const COLUMNAS_INTERVENCION =
  "id, fachada_id, estado, fecha_inicio, fecha_termino, ejecutado_por, notas, costo_mano_obra, costo_materiales, " +
  "proveedor_id, created_at, fachada_intervencion_tipos (tipo, dias)";

/** El SQL de la fase 2 (20261208120000) todavía no está aplicado. */
export function esFaltaFase2(mensaje: string | undefined): boolean {
  const m = (mensaje ?? "").toLowerCase();
  return ["frecuencia_hojalateria_meses", "marca", "color", "unidad", "cantidad", "precio_unitario"].some((c) =>
    m.includes(c),
  );
}

/** El paso 1 del SQL (fachadas_plano y columnas de costos) todavía no está aplicado. */
export function esFaltaPaso1(mensaje: string | undefined): boolean {
  const m = (mensaje ?? "").toLowerCase();
  return m.includes("fachadas_plano") || m.includes("costo_mano_obra") || m.includes("costo_materiales");
}

/** El SQL de hojalatería servicio/materiales (20261212120000) todavía no está aplicado. */
export function esFaltaHojalateriaTipo(mensaje: string | undefined): boolean {
  return (mensaje ?? "").toLowerCase().includes("hojalateria_tipo");
}

/** El SQL de la nota de documentos (20261210120000) todavía no está aplicado. */
export function esFaltaNotaDocumentos(mensaje: string | undefined): boolean {
  return (mensaje ?? "").toLowerCase().includes("nota");
}

/** Todo lo que muestra Imagen › Fachadas, en una sola carga. */
export async function cargarFachadasVista(supabase: SupabaseClient): Promise<CargaFachadasVista> {
  const leerFachadas = (columnas: string) => supabase.from("fachadas").select(columnas).not("svg_id", "is", null);
  const [
    conOrientacion,
    intervenciones,
    archivos,
    documentos,
    proveedores,
    hojalateria,
    frecuenciasHoja,
    pinturas,
    notas,
    m2Trabajados,
    repartos,
    remuneraciones,
    horas,
    hojaTipos,
  ] = await Promise.all([
    leerFachadas(`${COLUMNAS_FACHADA_BASE}, ${COLUMNAS_ORIENTACION}`),
    supabase.from("fachada_intervenciones").select(COLUMNAS_INTERVENCION).order("fecha_inicio", { ascending: false }),
    supabase
      .from("fachada_archivos")
      .select("id, fachada_id, tipo_archivo, object_key, nombre_archivo, momento")
      .order("orden", { ascending: true }),
    supabase
      .from("fachada_documentos")
      .select(
        "id, intervencion_id, tipo_documento, categoria, archivo_key, archivo_nombre, fecha, created_at, " +
          "proveedor_id, numero, valor_neto, estado",
      ),
    supabase.from("proveedores").select("id, nombre_empresa"),
    supabase.from("fachada_hojalateria").select("id, intervencion_id, proveedor_id"),
    // Columnas de la fase 2 (20261208120000): si faltan, la pantalla sigue sin esas partes.
    supabase.from("fachadas").select("id, frecuencia_hojalateria_meses").not("svg_id", "is", null),
    supabase
      .from("fachada_materiales")
      .select("id, intervencion_id, marca, color, unidad, cantidad, precio_unitario")
      .eq("tipo", "pintura")
      .order("created_at", { ascending: true }),
    // Nota de documentos (20261210120000): aparte, para que sin el SQL todo lo demás siga igual.
    supabase.from("fachada_documentos").select("id, nota"),
    // Costos (20261211120000): m² trabajados, repartos y remuneración. Aparte, por lo mismo.
    // Remuneración y horas: la base solo se las entrega al Gerente General y al Administrador.
    supabase.from("fachada_intervenciones").select("id, m2_trabajados"),
    supabase.from("fachada_documento_repartos").select("id, documento_id, intervencion_id, detalle_fuera, monto_neto"),
    supabase.from("fachada_remuneraciones").select("id, mes, monto_total, horas_totales, nota").order("mes"),
    supabase.from("fachada_remuneracion_horas").select("id, remuneracion_id, intervencion_id, horas"),
    // Hojalatería servicio/materiales (20261212120000): aparte, por lo mismo.
    supabase.from("fachada_documentos").select("id, hojalateria_tipo").eq("categoria", "hojalateria"),
  ]);

  // Si el SQL de orientación todavía no está aplicado, la pantalla sigue funcionando sin esos campos.
  const orientacionDisponible = !(conOrientacion.error && esFaltaOrientacion(conOrientacion.error.message));
  const fachadas = orientacionDisponible ? conOrientacion : await leerFachadas(COLUMNAS_FACHADA_BASE);

  const error =
    fachadas.error ?? intervenciones.error ?? archivos.error ?? documentos.error ?? proveedores.error ?? hojalateria.error;
  if (error) {
    return { ok: false, faltaPaso1: esFaltaPaso1(error.message), error: error.message };
  }

  const errorFase2 = frecuenciasHoja.error ?? pinturas.error;
  if (errorFase2 && !esFaltaFase2(errorFase2.message)) {
    return { ok: false, faltaPaso1: false, error: errorFase2.message };
  }
  const fase2Disponible = !errorFase2;
  const frecuenciaPorId = new Map(
    ((frecuenciasHoja.data ?? []) as { id: string; frecuencia_hojalateria_meses: number | null }[]).map((f) => [
      f.id,
      f.frecuencia_hojalateria_meses,
    ]),
  );
  if (notas.error && !esFaltaNotaDocumentos(notas.error.message)) {
    return { ok: false, faltaPaso1: false, error: notas.error.message };
  }
  const notaDocumentos = !notas.error;
  const notaPorId = new Map(
    ((notas.data ?? []) as { id: string; nota: string | null }[]).map((n) => [n.id, n.nota]),
  );
  if (hojaTipos.error && !esFaltaHojalateriaTipo(hojaTipos.error.message)) {
    return { ok: false, faltaPaso1: false, error: hojaTipos.error.message };
  }
  const hojalateriaTipoDisponible = !hojaTipos.error;
  const hojaTipoPorId = new Map(
    ((hojaTipos.data ?? []) as { id: string; hojalateria_tipo: string | null }[]).map((h) => [h.id, h.hojalateria_tipo]),
  );
  const filasDocumentos = ((documentos.data ?? []) as unknown as FilaDocumentoDb[]).map((d) => ({
    ...d,
    nota: notaPorId.get(d.id) ?? null,
    hojalateria_tipo: hojaTipoPorId.get(d.id) ?? null,
  }));
  const filasFachadas = ((fachadas.data ?? []) as unknown as FilaFachadaDb[]).map((f) => ({
    ...f,
    frecuencia_hojalateria_meses: fase2Disponible ? (frecuenciaPorId.get(f.id) ?? null) : undefined,
  }));

  const errorCostos = m2Trabajados.error ?? repartos.error ?? remuneraciones.error ?? horas.error;
  if (errorCostos && !esFaltaCostos(errorCostos.message)) {
    return { ok: false, faltaPaso1: false, error: errorCostos.message };
  }
  const costosDisponible = !errorCostos;

  const base = aDatosVista(
        {
          fachadas: filasFachadas,
          intervenciones: (intervenciones.data ?? []) as unknown as FilaIntervencionDb[],
          archivos: (archivos.data ?? []) as unknown as FilaArchivoDb[],
          documentos: filasDocumentos,
          proveedores: (proveedores.data ?? []) as unknown as FilaProveedorDb[],
          hojalateria: (hojalateria.data ?? []) as unknown as FilaHojalateriaDb[],
          pinturas: fase2Disponible ? ((pinturas.data ?? []) as unknown as FilaPinturaDb[]) : [],
        },
        urlPublicaONull,
      );

  return {
    ok: true,
    orientacionDisponible,
    fase2Disponible,
    datos: {
      ...base,
      intervenciones: costosDisponible
        ? conM2Trabajados(base.intervenciones, (m2Trabajados.data ?? []) as { id: string; m2_trabajados: number | string | null }[])
        : base.intervenciones,
      notaDocumentos,
      hojalateriaTipoDisponible,
      costosDisponible,
      repartos: costosDisponible ? aRepartos((repartos.data ?? []) as unknown as FilaRepartoDb[]) : [],
      remuneraciones: costosDisponible ? aRemuneraciones((remuneraciones.data ?? []) as unknown as FilaRemuneracionDb[]) : [],
      horas: costosDisponible ? aHoras((horas.data ?? []) as unknown as FilaHorasDb[]) : [],
    },
  };
}
