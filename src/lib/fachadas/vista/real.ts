/**
 * Pasa las filas de la base (Imagen › Fachadas) a los tipos de la vista.
 * Sin acceso a la base: funciones puras, con tests.
 *
 * Estado guardado (fachada_intervenciones.estado) → cómo lo lee la vista:
 *   programada   → agendada; atrasada si pasó su fecha sin marcarse como hecha.
 *   en_ejecucion → registrada; terminada sola cuando pasa su fecha de término.
 *   terminada    → terminada.
 */

import {
  CATEGORIA_DOCUMENTO_FACHADA_LABEL,
  TIPO_DOCUMENTO_FACHADA_LABEL,
  type CategoriaDocumentoFachada,
  type TipoDocumentoFachada,
} from "@/lib/fachadas/indicadores";
import {
  TIPOS_DEMO,
  TIPO_DEMO_LABEL,
  formatoFecha,
  esOrientacion,
  type ArchivoDemo,
  type EmpresaUsuaria,
  type DocumentoDemo,
  type EjecutorDemo,
  type EvaluacionDemo,
  type FachadaVista,
  type IntervencionDemo,
  type OrigenIntervencion,
  type TipoDemo,
  type TipoFachadaPlano,
} from "@/lib/fachadas/vista/logica";

export type FilaPlanoDb = {
  codigo: string;
  unidad: string;
  numero_fachada: number;
  tipo: string;
  hacia: string;
  m2_estimado: number | string;
};

export type FilaFachadaDb = {
  id: string;
  svg_id: string | null;
  superficie_m2: number | string | null;
  evaluada_en: string | null;
  ultima_limpieza_fecha: string | null;
  ultima_reparacion_fecha: string | null;
  ultima_pintura_fecha: string | null;
  frecuencia_limpieza_meses: number | null;
  frecuencia_reparacion_meses: number | null;
  frecuencia_pintura_meses: number | null;
  /** PostgREST lo entrega como objeto (uno a uno); por si acaso, también se acepta lista. */
  fachadas_plano: FilaPlanoDb | FilaPlanoDb[] | null;
  /** Columnas de 20261207120000. Faltan (undefined) si ese SQL todavía no se aplica. */
  orientacion?: string | null;
  da_a_anden?: boolean | null;
  /** Bodegas o locales de la fachada. recintos es null si el usuario no puede ver Recintos. */
  fachada_recintos?: { recintos: FilaRecintoDb | FilaRecintoDb[] | null }[] | null;
};

export type FilaRecintoDb = {
  id: string;
  codigo: string | null;
  nombre: string | null;
  arrendatario_actual: string | null;
};

export type FilaIntervencionDb = {
  id: string;
  fachada_id: string;
  estado: string | null;
  fecha_inicio: string | null;
  fecha_termino: string | null;
  ejecutado_por: string | null;
  notas: string | null;
  costo_mano_obra: number | null;
  costo_materiales: number | null;
  created_at: string;
  fachada_intervencion_tipos: { tipo: string; dias: number | string }[] | null;
};

export type FilaArchivoDb = {
  id: string;
  fachada_id: string;
  tipo_archivo: string;
  object_key: string;
  nombre_archivo: string | null;
  momento: string | null;
};

export type FilaDocumentoDb = {
  id: string;
  intervencion_id: string;
  tipo_documento: string;
  categoria: string;
  archivo_key: string | null;
  archivo_nombre: string | null;
  fecha: string | null;
  created_at: string;
};

export type DatosFachadasVista = {
  fachadas: FachadaVista[];
  intervenciones: IntervencionDemo[];
  evaluaciones: Record<string, EvaluacionDemo>;
  archivos: ArchivoDemo[];
  documentos: DocumentoDemo[];
};

function numero(valor: number | string | null | undefined): number | null {
  if (valor == null || valor === "") return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

/** Recintos de la fachada, sin repetir, con su empresa usuaria. */
export function aEmpresas(fila: Pick<FilaFachadaDb, "fachada_recintos">): EmpresaUsuaria[] {
  const out: EmpresaUsuaria[] = [];
  for (const fr of fila.fachada_recintos ?? []) {
    const lista = Array.isArray(fr.recintos) ? fr.recintos : fr.recintos ? [fr.recintos] : [];
    for (const r of lista) {
      if (out.some((e) => e.recintoId === r.id)) continue;
      out.push({
        recintoId: r.id,
        recinto: r.nombre?.trim() || r.codigo?.trim() || "Recinto",
        empresa: r.arrendatario_actual?.trim() || null,
      });
    }
  }
  return out.sort((a, b) => a.recinto.localeCompare(b.recinto, "es"));
}

function planoDe(fila: FilaFachadaDb): FilaPlanoDb | null {
  const p = fila.fachadas_plano;
  if (Array.isArray(p)) return p[0] ?? null;
  return p ?? null;
}

/** Solo las fachadas del plano (con fila en fachadas_plano), ordenadas por código. */
export function aFachadasVista(filas: FilaFachadaDb[]): FachadaVista[] {
  const out: FachadaVista[] = [];
  for (const f of filas) {
    const p = planoDe(f);
    if (!p || !f.svg_id) continue;
    out.push({
      id: f.id,
      codigo: p.codigo,
      idPlano: f.svg_id,
      sitio: f.svg_id.startsWith("s2-") ? 2 : 1,
      unidad: p.unidad,
      numero: p.numero_fachada,
      tipo: (p.tipo === "Exterior" ? "Exterior" : "Interior") as TipoFachadaPlano,
      hacia: p.hacia,
      m2Estimado: numero(p.m2_estimado) ?? 0,
      m2Medido: numero(f.superficie_m2),
      frecuencias: {
        limpieza: f.frecuencia_limpieza_meses ?? 0,
        reparacion: f.frecuencia_reparacion_meses ?? 0,
        pintura: f.frecuencia_pintura_meses ?? 0,
      },
      orientacion: esOrientacion(f.orientacion) ? f.orientacion : null,
      daAAnden: f.da_a_anden === true,
      empresas: aEmpresas(f),
    });
  }
  return out.sort((a, b) => a.codigo.localeCompare(b.codigo));
}

/** La evaluación existe solo si la fachada se marcó como evaluada (evaluada_en). */
export function aEvaluaciones(filas: FilaFachadaDb[], codigoPorId: Map<string, string>): Record<string, EvaluacionDemo> {
  const out: Record<string, EvaluacionDemo> = {};
  for (const f of filas) {
    const codigo = codigoPorId.get(f.id);
    if (!codigo || !f.evaluada_en) continue;
    out[codigo] = {
      fecha: f.evaluada_en,
      ultimaLimpieza: f.ultima_limpieza_fecha,
      ultimaReparacion: f.ultima_reparacion_fecha,
      ultimaPintura: f.ultima_pintura_fecha,
    };
  }
  return out;
}

export function origenDesdeEstado(estado: string | null): { origen: OrigenIntervencion; hecha: boolean } {
  if (estado === "terminada") return { origen: "programada", hecha: true };
  if (estado === "en_ejecucion") return { origen: "registrada", hecha: false };
  return { origen: "programada", hecha: false };
}

function esTipo(valor: string): valor is TipoDemo {
  return (TIPOS_DEMO as readonly string[]).includes(valor);
}

export function aIntervenciones(filas: FilaIntervencionDb[], codigoPorId: Map<string, string>): IntervencionDemo[] {
  const out: IntervencionDemo[] = [];
  for (const i of filas) {
    const codigo = codigoPorId.get(i.fachada_id);
    if (!codigo) continue;
    const tipos = (i.fachada_intervencion_tipos ?? []).map((t) => t.tipo).filter(esTipo);
    out.push({
      id: i.id,
      codigo,
      ...origenDesdeEstado(i.estado),
      tipos: TIPOS_DEMO.filter((t) => tipos.includes(t)),
      fechaInicio: i.fecha_inicio ?? i.fecha_termino ?? i.created_at.slice(0, 10),
      fechaTermino: i.fecha_termino,
      ejecutor: (i.ejecutado_por === "proveedor_externo" ? "proveedor_externo" : "maestros_bodetek") as EjecutorDemo,
      costoManoObra: i.costo_mano_obra ?? 0,
      costoMateriales: i.costo_materiales ?? 0,
      nota: i.notas ?? "",
    });
  }
  return out;
}

export function aArchivos(
  filas: FilaArchivoDb[],
  codigoPorId: Map<string, string>,
  url: (key: string) => string | null,
): ArchivoDemo[] {
  const out: ArchivoDemo[] = [];
  for (const a of filas) {
    const codigo = codigoPorId.get(a.fachada_id);
    if (!codigo) continue;
    out.push({
      id: a.id,
      codigo,
      momento: a.momento === "despues" ? "despues" : "antes",
      nombre: a.nombre_archivo ?? "archivo",
      url: url(a.object_key) ?? "",
      esVideo: a.tipo_archivo === "video",
    });
  }
  return out;
}

export function aDocumentos(
  filas: FilaDocumentoDb[],
  intervenciones: IntervencionDemo[],
  url: (key: string) => string | null,
): DocumentoDemo[] {
  const porId = new Map(intervenciones.map((i) => [i.id, i]));
  const out: DocumentoDemo[] = [];
  for (const d of filas) {
    const i = porId.get(d.intervencion_id);
    if (!i) continue;
    const tipo = TIPO_DOCUMENTO_FACHADA_LABEL[d.tipo_documento as TipoDocumentoFachada] ?? d.tipo_documento;
    const categoria = CATEGORIA_DOCUMENTO_FACHADA_LABEL[d.categoria as CategoriaDocumentoFachada] ?? d.categoria;
    const trabajo = i.tipos.map((t) => TIPO_DEMO_LABEL[t]).join(" + ") || "Intervención";
    out.push({
      id: d.id,
      codigo: i.codigo,
      nombre: d.archivo_nombre ?? `${tipo} (sin archivo)`,
      url: d.archivo_key ? (url(d.archivo_key) ?? "") : "",
      fecha: d.fecha ?? d.created_at.slice(0, 10),
      detalle: `${tipo} · ${categoria} · ${trabajo} del ${formatoFecha(i.fechaInicio)}`,
    });
  }
  return out.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function aDatosVista(
  filas: {
    fachadas: FilaFachadaDb[];
    intervenciones: FilaIntervencionDb[];
    archivos: FilaArchivoDb[];
    documentos: FilaDocumentoDb[];
  },
  url: (key: string) => string | null,
): DatosFachadasVista {
  const fachadas = aFachadasVista(filas.fachadas);
  const codigoPorId = new Map(fachadas.map((f) => [f.id as string, f.codigo]));
  const intervenciones = aIntervenciones(filas.intervenciones, codigoPorId);
  return {
    fachadas,
    intervenciones,
    evaluaciones: aEvaluaciones(filas.fachadas, codigoPorId),
    archivos: aArchivos(filas.archivos, codigoPorId, url),
    documentos: aDocumentos(filas.documentos, intervenciones, url),
  };
}

/** Estado a guardar al crear: programar → programada; registrar → terminada si ya terminó, si no en_ejecucion. */
export function estadoAlGuardar(
  modo: "registrar" | "programar",
  fechaTermino: string | null,
  hoy: string,
): "programada" | "en_ejecucion" | "terminada" {
  if (modo === "programar") return "programada";
  return fechaTermino && fechaTermino <= hoy ? "terminada" : "en_ejecucion";
}

/** Días calendario (mínimo 1): la base exige días > 0 por cada tipo de trabajo. */
export function diasDeTrabajo(inicio: string, termino: string | null): number {
  if (!termino) return 1;
  const a = Date.parse(`${inicio}T00:00:00Z`);
  const b = Date.parse(`${termino}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 1;
  return Math.round((b - a) / 86_400_000) + 1;
}
