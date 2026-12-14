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
import type { CategoriaDocumento, DocumentoCosto, PinturaUsada, TipoDocumento } from "@/lib/fachadas/vista/costos";
import type { HorasIntervencion, Maestro, RemuneracionMes, RepartoDocumento } from "@/lib/fachadas/vista/planillaCostos";
import {
  TIPOS_DEMO,
  TIPO_DEMO_LABEL,
  formatoFecha,
  formatoPesos,
  asignarTitulos,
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
  /** Columna de 20261208120000. Falta (undefined) si ese SQL todavía no se aplica. */
  frecuencia_hojalateria_meses?: number | null;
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
  /** Ya no se lee con la intervención: viene de la función fachada_mano_obra_visible (ver conManoObra). */
  costo_mano_obra?: number | null;
  costo_materiales: number | null;
  proveedor_id?: string | null;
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
  proveedor_id?: string | null;
  numero?: string | null;
  valor_neto?: number | null;
  estado?: string | null;
  /** SQL 20261210120000. Sin aplicar: no viene. */
  nota?: string | null;
  hojalateria_tipo?: string | null;
};

/** Fila de fachada_hojalateria: guarda el proveedor del bloque Hojalatería (una por intervención). */
export type FilaHojalateriaDb = {
  id: string;
  intervencion_id: string;
  proveedor_id: string | null;
};

/** Pintura usada (fachada_materiales con tipo = pintura y las columnas de 20261208120000). */
export type FilaPinturaDb = {
  id: string;
  intervencion_id: string;
  marca: string | null;
  color: string | null;
  unidad: string | null;
  cantidad: number | string | null;
  precio_unitario: number | null;
};

export type FilaProveedorDb = { id: string; nombre_empresa: string };

export type ProveedorVista = { id: string; nombre: string };

export type DatosFachadasVista = {
  fachadas: FachadaVista[];
  intervenciones: IntervencionDemo[];
  evaluaciones: Record<string, EvaluacionDemo>;
  archivos: ArchivoDemo[];
  documentos: DocumentoDemo[];
  /** Los mismos documentos, con montos y proveedor, para los bloques y los costos. */
  documentosCosto: DocumentoCosto[];
  pinturas: PinturaUsada[];
  proveedores: ProveedorVista[];
  /** true si existe fachada_documentos.nota (SQL 20261210120000 aplicado). */
  notaDocumentos?: boolean;
  /** true si existe fachada_documentos.hojalateria_tipo (SQL 20261212120000 aplicado). */
  hojalateriaTipoDisponible?: boolean;
  /** true si están las tablas de costos (SQL 20261211120000 aplicado): repartos, m² trabajados y remuneración. */
  costosDisponible?: boolean;
  /** Partes de facturas y boletas repartidas (fachada_documento_repartos). */
  repartos?: RepartoDocumento[];
  /**
   * Liquidaciones de sueldo por maestro (o, sin el SQL de liquidaciones, la remuneración mensual antigua) y sus
   * horas por intervención. Solo llegan para Gerente General y Administrador (RLS); para el resto, vacías.
   */
  remuneraciones?: RemuneracionMes[];
  horas?: HorasIntervencion[];
  /** Maestros de Bodetek (solo Gerente General y Administrador). */
  maestros?: Maestro[];
  /** true si están las tablas de liquidaciones (SQL 20261215120000 aplicado). */
  liquidacionesDisponible?: boolean;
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
        hojalateria: f.frecuencia_hojalateria_meses ?? null,
      },
      orientacion: esOrientacion(f.orientacion) ? f.orientacion : null,
      daAAnden: f.da_a_anden === true,
      empresas: aEmpresas(f),
    });
  }
  return asignarTitulos(out.sort((a, b) => a.codigo.localeCompare(b.codigo)));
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
      proveedorId: i.proveedor_id ?? null,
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

const TIPOS_DOC: TipoDocumento[] = ["cotizacion", "factura", "boleta"];
const CATEGORIAS_DOC: CategoriaDocumento[] = ["mano_de_obra", "materiales", "hojalateria"];

export function aDocumentosCosto(
  filas: FilaDocumentoDb[],
  intervenciones: IntervencionDemo[],
  url: (key: string) => string | null,
): DocumentoCosto[] {
  const ids = new Set(intervenciones.map((i) => i.id));
  const out: DocumentoCosto[] = [];
  for (const d of filas) {
    if (!ids.has(d.intervencion_id)) continue;
    const tipo = TIPOS_DOC.find((t) => t === d.tipo_documento);
    const categoria = CATEGORIAS_DOC.find((c) => c === d.categoria);
    if (!tipo || !categoria) continue;
    const etiqueta = TIPO_DOCUMENTO_FACHADA_LABEL[tipo] ?? tipo;
    out.push({
      id: d.id,
      intervencionId: d.intervencion_id,
      tipo,
      categoria,
      estado: d.estado ?? "pendiente",
      valorNeto: Number(d.valor_neto ?? 0) || 0,
      numero: d.numero?.trim() || null,
      fecha: d.fecha ?? d.created_at.slice(0, 10),
      proveedorId: d.proveedor_id ?? null,
      nombre: d.archivo_nombre ?? `${etiqueta} (sin archivo)`,
      url: d.archivo_key ? (url(d.archivo_key) ?? "") : "",
      nota: d.nota?.trim() || null,
      hojalateriaTipo:
        categoria === "hojalateria" && (d.hojalateria_tipo === "servicio" || d.hojalateria_tipo === "materiales")
          ? d.hojalateria_tipo
          : null,
    });
  }
  return out;
}

export function aPinturas(filas: FilaPinturaDb[], intervenciones: IntervencionDemo[]): PinturaUsada[] {
  const ids = new Set(intervenciones.map((i) => i.id));
  return filas
    .filter((p) => ids.has(p.intervencion_id))
    .map((p) => ({
      id: p.id,
      intervencionId: p.intervencion_id,
      marca: p.marca?.trim() ?? "",
      color: p.color?.trim() ?? "",
      unidad: p.unidad?.trim() ?? "",
      cantidad: numero(p.cantidad) ?? 0,
      precioUnitario: p.precio_unitario ?? 0,
    }));
}

export function aDocumentos(
  filas: FilaDocumentoDb[],
  intervenciones: IntervencionDemo[],
  url: (key: string) => string | null,
  nombreProveedor: (id: string | null | undefined) => string | null = () => null,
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
      detalle: [
        `${tipo}${d.numero?.trim() ? ` N° ${d.numero.trim()}` : ""} · ${categoria}`,
        d.valor_neto ? `${formatoPesos(Number(d.valor_neto))} neto` : null,
        nombreProveedor(d.proveedor_id),
        `${trabajo} del ${formatoFecha(i.fechaInicio)}`,
      ]
        .filter(Boolean)
        .join(" · "),
      nota: d.nota?.trim() || null,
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
    hojalateria?: FilaHojalateriaDb[];
    pinturas?: FilaPinturaDb[];
    proveedores?: FilaProveedorDb[];
  },
  url: (key: string) => string | null,
): DatosFachadasVista {
  const fachadas = aFachadasVista(filas.fachadas);
  const codigoPorId = new Map(fachadas.map((f) => [f.id as string, f.codigo]));
  const hojaPorIntervencion = new Map((filas.hojalateria ?? []).map((h) => [h.intervencion_id, h.proveedor_id]));
  const intervenciones = aIntervenciones(filas.intervenciones, codigoPorId).map((i) => ({
    ...i,
    proveedorHojalateriaId: hojaPorIntervencion.get(i.id) ?? null,
  }));
  const proveedores = (filas.proveedores ?? [])
    .map((p) => ({ id: p.id, nombre: p.nombre_empresa?.trim() || "(sin nombre)" }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const nombrePorId = new Map(proveedores.map((p) => [p.id, p.nombre]));
  const nombreProveedor = (id: string | null | undefined) => (id ? (nombrePorId.get(id) ?? null) : null);
  return {
    fachadas,
    intervenciones,
    evaluaciones: aEvaluaciones(filas.fachadas, codigoPorId),
    archivos: aArchivos(filas.archivos, codigoPorId, url),
    documentos: aDocumentos(filas.documentos, intervenciones, url, nombreProveedor),
    documentosCosto: aDocumentosCosto(filas.documentos, intervenciones, url),
    pinturas: aPinturas(filas.pinturas ?? [], intervenciones),
    proveedores,
  };
}

export type EstadoGuardado = "programada" | "en_ejecucion" | "terminada";

export const ESTADO_GUARDADO_LABEL: Record<EstadoGuardado, string> = {
  programada: "Programada",
  en_ejecucion: "En curso",
  terminada: "Terminada",
};

/** El estado que tiene guardado una intervención (el inverso de origenDesdeEstado). */
export function estadoGuardadoDe(i: Pick<IntervencionDemo, "origen" | "hecha" | "fechaTermino">, hoy: string): EstadoGuardado {
  if (i.hecha) return "terminada";
  if (i.origen === "registrada") return i.fechaTermino && i.fechaTermino <= hoy ? "terminada" : "en_ejecucion";
  return "programada";
}

/** Al editar: qué falta para poder guardar con ese estado (null si está bien). */
export function validarEstadoEditado(
  estado: EstadoGuardado,
  datos: { fechaInicio: string; fechaTermino: string | null },
  hoy: string,
): string | null {
  if (estado === "terminada") {
    if (!datos.fechaTermino) return "Para dejarla terminada, escribe la fecha de término.";
    if (datos.fechaTermino > hoy) return "Una intervención terminada no puede tener fecha de término futura.";
  }
  if (estado === "en_ejecucion" && datos.fechaInicio > hoy) {
    return "Si está en curso, la fecha de inicio no puede ser futura.";
  }
  return null;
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

// ---------------------------------------------------------------------------------------------
// Costos (SQL 20261211120000): repartos, m² trabajados y remuneración
// ---------------------------------------------------------------------------------------------

export type FilaRepartoDb = {
  id: string;
  documento_id: string;
  intervencion_id: string | null;
  detalle_fuera: string | null;
  monto_neto: number | string;
};

export type FilaRemuneracionDb = {
  id: string;
  mes: string;
  monto_total: number | string;
  horas_totales: number | string;
  nota: string | null;
};

export type FilaHorasDb = {
  id: string;
  remuneracion_id: string;
  intervencion_id: string;
  horas: number | string;
};

export function aRepartos(filas: FilaRepartoDb[]): RepartoDocumento[] {
  return filas.map((r) => ({
    id: r.id,
    documentoId: r.documento_id,
    intervencionId: r.intervencion_id,
    detalleFuera: r.detalle_fuera,
    montoNeto: Number(r.monto_neto) || 0,
  }));
}

export function aRemuneraciones(filas: FilaRemuneracionDb[]): RemuneracionMes[] {
  return filas.map((r) => ({
    id: r.id,
    mes: r.mes.slice(0, 7),
    montoTotal: Number(r.monto_total) || 0,
    horasTotales: Number(r.horas_totales) || 0,
    nota: r.nota,
  }));
}

export type FilaMaestroDb = { id: string; nombre: string; activo: boolean | null };

export type FilaLiquidacionDb = {
  id: string;
  maestro_id: string;
  mes: string;
  monto: number | string;
  horas_totales: number | string;
  nota: string | null;
  archivo_path: string | null;
  archivo_nombre: string | null;
};

export type FilaLiquidacionHorasDb = {
  id: string;
  liquidacion_id: string;
  intervencion_id: string;
  horas: number | string;
};

export function aMaestros(filas: FilaMaestroDb[]): Maestro[] {
  return filas
    .map((m) => ({ id: m.id, nombre: m.nombre, activo: m.activo !== false }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export function aLiquidaciones(filas: FilaLiquidacionDb[]): RemuneracionMes[] {
  return filas.map((l) => ({
    id: l.id,
    mes: l.mes.slice(0, 7),
    montoTotal: Number(l.monto) || 0,
    horasTotales: Number(l.horas_totales) || 0,
    nota: l.nota,
    maestroId: l.maestro_id,
    archivoPath: l.archivo_path,
    archivoNombre: l.archivo_nombre,
  }));
}

export function aHorasLiquidacion(filas: FilaLiquidacionHorasDb[]): HorasIntervencion[] {
  return filas.map((h) => ({
    id: h.id,
    remuneracionId: h.liquidacion_id,
    intervencionId: h.intervencion_id,
    horas: Number(h.horas) || 0,
  }));
}

/** El SQL de liquidaciones (20261215120000) todavía no está aplicado. */
export function esFaltaLiquidaciones(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false;
  const m = (error.message ?? "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    ["fachada_maestros", "fachada_liquidaciones", "fachada_liquidacion_horas"].some((t) => m.includes(t))
  );
}

/** Fila de la función fachada_mano_obra_visible: el monto solo viene si quien mira puede verlo. */
export type FilaManoObraDb = {
  intervencion_id: string;
  costo_mano_obra: number | string | null;
  oculto: boolean | null;
  tiene_monto: boolean | null;
};

/** La función fachada_mano_obra_visible todavía no existe (SQL 20261215120000 sin aplicar). */
export function esFaltaFuncionManoObra(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    (error.message ?? "").toLowerCase().includes("fachada_mano_obra_visible")
  );
}

/**
 * Pone la mano de obra escrita a mano en cada intervención. Si la base la oculta (Maestros Bodetek para quien
 * no es Gerente General ni Administrador), queda en 0 y marcada como oculta.
 */
export function conManoObra(intervenciones: IntervencionDemo[], filas: FilaManoObraDb[]): IntervencionDemo[] {
  const porId = new Map(filas.map((f) => [f.intervencion_id, f]));
  return intervenciones.map((i) => {
    const f = porId.get(i.id);
    if (!f) return { ...i, costoManoObra: 0 };
    const monto = f.costo_mano_obra == null ? 0 : Number(f.costo_mano_obra) || 0;
    const oculto = f.oculto === true;
    return {
      ...i,
      costoManoObra: oculto ? 0 : monto,
      costoManoObraOculto: oculto || undefined,
      tieneManoObraEscrita: f.tiene_monto === true || monto > 0,
    };
  });
}

export function aHoras(filas: FilaHorasDb[]): HorasIntervencion[] {
  return filas.map((h) => ({
    id: h.id,
    remuneracionId: h.remuneracion_id,
    intervencionId: h.intervencion_id,
    horas: Number(h.horas) || 0,
  }));
}

/** Pone los m² trabajados (fachada_intervenciones.m2_trabajados) en cada intervención. */
export function conM2Trabajados(
  intervenciones: IntervencionDemo[],
  filas: { id: string; m2_trabajados: number | string | null }[],
): IntervencionDemo[] {
  const porId = new Map(filas.map((f) => [f.id, f.m2_trabajados == null ? null : Number(f.m2_trabajados)]));
  return intervenciones.map((i) => {
    const m2 = porId.get(i.id);
    return { ...i, m2Trabajados: m2 != null && Number.isFinite(m2) && m2 > 0 ? m2 : null };
  });
}

/** El SQL de costos (20261211120000) todavía no está aplicado. */
export function esFaltaCostos(mensaje: string | undefined): boolean {
  const m = (mensaje ?? "").toLowerCase();
  return ["fachada_documento_repartos", "fachada_remuneraciones", "fachada_remuneracion_horas", "m2_trabajados"].some((c) =>
    m.includes(c),
  );
}
