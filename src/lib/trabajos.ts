/**
 * Claves estables (`trabajo_subtipos.clave`, `trabajo_categorias.clave`).
 * Las secciones con pantalla propia se reconocen por clave, nunca por nombre:
 * el nombre se puede cambiar desde el editor del menú.
 */
export const CLAVE_SUBTIPO = {
  lluviasTemporales: "lluvias_temporales",
  clientesPatentes: "clientes_patentes",
  recepcionObras: "recepcion_obras",
  revisionesMantenciones: "revisiones_mantenciones",
  fachadas: "fachadas",
  letrerosLocales: "letreros_locales",
  porticoEntrada: "portico_entrada",
  jardines: "jardines",
  banderas: "banderas",
} as const;

export const CLAVE_CATEGORIA = {
  otrosTrabajosCD: "otros_trabajos_cd",
  /** Contingencias: Lluvias (antes en Techumbres y canales). Cada evento es una contingencia. */
  contingencias: "contingencias",
} as const;

/**
 * Ids fijos de la migración 20261128120000_contingencias: la categoría Contingencias
 * se crea con este id y la subcategoría Lluvias (antes "Lluvias y temporales") se
 * mueve desde Techumbres y canales con su mismo id. Sirven para redirigir los links
 * antiguos sin consultar la base.
 */
export const CATEGORIA_CONTINGENCIAS_ID = "5b2f3c1e-8d4a-4c6b-9e7f-2a1b3c4d5e6f";
export const CATEGORIA_TECHUMBRES_ID = "8fc81213-50bb-4403-ae8c-f6a2902059c4";
export const SUBTIPO_LLUVIAS_ID = "9595d715-d7eb-4c0d-85d7-cfea3168b600";

type Clave = string | null | undefined;

export function isSubtipoLluviasYTemporales(clave: Clave): boolean {
  return clave === CLAVE_SUBTIPO.lluviasTemporales;
}

export function isSubtipoClientesPatentes(clave: Clave): boolean {
  return clave === CLAVE_SUBTIPO.clientesPatentes;
}

export function isSubtipoRecepcionObras(clave: Clave): boolean {
  return clave === CLAVE_SUBTIPO.recepcionObras;
}

export function isSubtipoPatentes(clave: Clave): boolean {
  return isSubtipoClientesPatentes(clave) || isSubtipoRecepcionObras(clave);
}

export function isSubtipoRevisionesMantenciones(clave: Clave): boolean {
  return clave === CLAVE_SUBTIPO.revisionesMantenciones;
}

export function isSubtipoFachadas(clave: Clave): boolean {
  return clave === CLAVE_SUBTIPO.fachadas;
}

export function isSubtipoLetrerosLocales(clave: Clave): boolean {
  return clave === CLAVE_SUBTIPO.letrerosLocales;
}

export function isSubtipoPorticoEntrada(clave: Clave): boolean {
  return clave === CLAVE_SUBTIPO.porticoEntrada;
}

/** Jardines o Banderas (Imagen): devuelve la sección, o null si es otra subcategoría. */
export function seccionImagenDeSubtipo(clave: Clave): "jardines" | "banderas" | null {
  if (clave === CLAVE_SUBTIPO.jardines) return "jardines";
  if (clave === CLAVE_SUBTIPO.banderas) return "banderas";
  return null;
}

export function isCategoriaOtrosTrabajosCD(clave: Clave): boolean {
  return clave === CLAVE_CATEGORIA.otrosTrabajosCD;
}

export function isCategoriaContingencias(clave: Clave): boolean {
  return clave === CLAVE_CATEGORIA.contingencias;
}

/** Título corto desde la primera línea de la descripción (tareas privadas). */
export function tituloDesdeDescripcion(descripcion: string): string {
  const first =
    descripcion
      .trim()
      .split(/\r?\n/)
      .find((line) => line.trim().length > 0)
      ?.trim() ?? "Tarea";
  return first.length > 80 ? `${first.slice(0, 77)}…` : first;
}

export type TareaPrivadaListado = {
  id: string;
  titulo: string;
  descripcion: string | null;
  estado: string;
  prioridad: string | null;
  created_at: string;
  categoria_id: string;
  subtipo_id: string;
};

/** Estados de tareas en Otros trabajos CD (DB: terminado → UI "Terminada"). */
export const ESTADOS_TAREA_PRIVADA = [
  "pendiente",
  "en_proceso",
  "terminado",
] as const;

export type EstadoTareaPrivada = (typeof ESTADOS_TAREA_PRIVADA)[number];

export const ESTADO_TAREA_PRIVADA_LABEL: Record<EstadoTareaPrivada, string> = {
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  terminado: "Terminada",
};

export const ESTADO_TAREA_PRIVADA_BADGE: Record<EstadoTareaPrivada, string> = {
  pendiente: "bg-amber-100 text-amber-800",
  en_proceso: "bg-sky-100 text-sky-800",
  terminado: "bg-emerald-100 text-emerald-800",
};

export const PRIORIDADES_TAREA_PRIVADA = ["alta", "media", "baja"] as const;

export type PrioridadTareaPrivada = (typeof PRIORIDADES_TAREA_PRIVADA)[number];

export const PRIORIDAD_TAREA_PRIVADA_LABEL: Record<PrioridadTareaPrivada, string> =
  {
    alta: "Alta",
    media: "Media",
    baja: "Baja",
  };

export const PRIORIDAD_TAREA_PRIVADA_BADGE: Record<
  PrioridadTareaPrivada,
  string
> = {
  alta: "bg-red-100 text-red-800",
  media: "bg-amber-100 text-amber-800",
  baja: "bg-slate-100 text-slate-700",
};

export function isEstadoTareaPrivada(value: string): value is EstadoTareaPrivada {
  return (ESTADOS_TAREA_PRIVADA as readonly string[]).includes(value);
}

export function isPrioridadTareaPrivada(
  value: string,
): value is PrioridadTareaPrivada {
  return (PRIORIDADES_TAREA_PRIVADA as readonly string[]).includes(value);
}

export const ESTADOS_TRABAJO = [
  "planificado",
  "en_curso",
  "completado",
  "mantencion_periodica",
] as const;

/** Estados legacy (Patentes / datos viejos). */
export const ESTADOS_EMERGENCIA = [
  "pendiente",
  "en_proceso",
  "terminado",
] as const;

/**
 * Estado de un tipo de problema. Independiente de «Ejecutado por»:
 * no nombra al ejecutor. Vacío/null se representa con `""`.
 */
export const ESTADOS_LLUVIAS = [
  "sin_empezar",
  "en_proceso",
  "ejecutado_pendiente_entrega",
  "entregado",
] as const;

/**
 * Valores viejos (solapaban ejecutor + estado) y alias de filas aún no
 * re-guardadas. La lectura los remapea; no se ofrecen en el formulario.
 */
export const ESTADOS_LLUVIAS_LEGACY = [
  "sin_asignar",
  "asignado_proveedor_sin_empezar",
  "asignado_maestros_sin_empezar",
  "asignado_proveedor_en_proceso",
  "asignado_maestros_en_proceso",
  "terminado",
] as const;

export const GRAVEDADES_LLUVIAS = ["critico", "medio", "bajo"] as const;

export const EJECUTADO_POR_OPCIONES = [
  "maestros_bodetek",
  "proveedor_externo",
  "ambos",
] as const;

export const ESTADOS_TRABAJO_TODOS = [
  ...ESTADOS_TRABAJO,
  ...ESTADOS_EMERGENCIA,
  ...ESTADOS_LLUVIAS.filter((e) => e !== "en_proceso"),
] as const;

export type EstadoTrabajo = (typeof ESTADOS_TRABAJO)[number];
export type EstadoEmergencia = (typeof ESTADOS_EMERGENCIA)[number];
export type EstadoLluvias = (typeof ESTADOS_LLUVIAS)[number];
export type GravedadLluvias = (typeof GRAVEDADES_LLUVIAS)[number];
export type EjecutadoPor = (typeof EJECUTADO_POR_OPCIONES)[number];
export type EstadoTrabajoTodos = (typeof ESTADOS_TRABAJO_TODOS)[number];

export const ESTADO_TRABAJO_LABEL: Record<string, string> = {
  planificado: "Planificado",
  en_curso: "En curso",
  completado: "Completado",
  mantencion_periodica: "Mantención periódica",
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  terminado: "Terminado",
  "": "—",
  sin_empezar: "Sin empezar",
  sin_asignar: "—",
  asignado_proveedor_sin_empezar: "Sin empezar",
  asignado_maestros_sin_empezar: "Sin empezar",
  asignado_proveedor_en_proceso: "En proceso",
  asignado_maestros_en_proceso: "En proceso",
  ejecutado_pendiente_entrega: "Ejecutado - Se hizo 1era revisión y se esta terminando detalles",
  entregado: "Entregado",
};

export const GRAVEDAD_LLUVIAS_LABEL: Record<GravedadLluvias, string> = {
  critico: "Crítico",
  medio: "Medio",
  bajo: "Bajo",
};

export const EJECUTADO_POR_LABEL: Record<EjecutadoPor, string> = {
  maestros_bodetek: "Maestros Bodetek",
  proveedor_externo: "Proveedor externo",
  ambos: "Ambos",
};

export const ESTADO_LLUVIAS_BADGE: Record<string, string> = {
  "": "bg-zinc-200 text-zinc-700",
  sin_asignar: "bg-zinc-200 text-zinc-700",
  sin_empezar: "bg-sky-100 text-sky-800",
  asignado_proveedor_sin_empezar: "bg-sky-100 text-sky-800",
  asignado_maestros_sin_empezar: "bg-sky-100 text-sky-800",
  asignado_proveedor_en_proceso: "bg-amber-100 text-amber-800",
  asignado_maestros_en_proceso: "bg-orange-100 text-orange-800",
  en_proceso: "bg-amber-100 text-amber-800",
  ejecutado_pendiente_entrega: "bg-lime-100 text-lime-800",
  entregado: "bg-emerald-100 text-emerald-800",
  terminado: "bg-emerald-100 text-emerald-800",
};

export const GRAVEDAD_LLUVIAS_BADGE: Record<GravedadLluvias, string> = {
  critico: "bg-red-100 text-red-800",
  medio: "bg-amber-100 text-amber-800",
  bajo: "bg-emerald-100 text-emerald-800",
};

export function isEstadoLluvias(value: string): boolean {
  return (
    value === "" ||
    (ESTADOS_LLUVIAS as readonly string[]).includes(value) ||
    (ESTADOS_LLUVIAS_LEGACY as readonly string[]).includes(value)
  );
}

export function isGravedadLluvias(value: string): value is GravedadLluvias {
  return (GRAVEDADES_LLUVIAS as readonly string[]).includes(value);
}

export type TrabajoListado = {
  id: string;
  titulo: string;
  descripcion: string | null;
  estado: string;
  fecha_inicio: string | null;
  fecha_termino: string | null;
  periodicidad_dias: number | null;
  proxima_mantencion: string | null;
  created_at: string;
  categoria_nombre: string | null;
  categoria_id: string | null;
  subtipo_id: string | null;
  subtipo_nombre: string | null;
  recinto_id: string | null;
  recinto_codigo: string | null;
  responsable_id: string | null;
  responsable_nombre: string | null;
};

export type CategoriaOption = {
  id: string;
  nombre: string;
};

export type SubtipoOption = {
  id: string;
  nombre: string;
  categoria_id: string;
};

export type RecintoOption = {
  id: string;
  codigo: string;
  nombre: string;
  arrendatario_actual: string | null;
};

export function etiquetaRecintoSelector(r: RecintoOption): string {
  const arrendatario = r.arrendatario_actual?.trim();
  return arrendatario ? `${r.codigo} — ${arrendatario}` : r.codigo;
}

export type PerfilOption = {
  id: string;
  nombre: string | null;
};

export type CategoriaNav = {
  id: string;
  nombre: string;
  subtipos: SubtipoOption[];
};

export type EmergenciaListado = {
  id: string;
  titulo: string;
  descripcion: string | null;
  plan_accion: string | null;
  problemas?: unknown | null;
  estado: string;
  gravedad: string | null;
  ejecutado_por: string | null;
  proveedor_id: string | null;
  proveedor_nombre: string | null;
  proveedor_texto_legado: string | null;
  valor_reparacion: number | null;
  valor_total_cotizacion: number | null;
  numero_cotizacion: string | null;
  horas_maestros_bodetek: number | null;
  codigo_filtracion: string | null;
  created_by: string | null;
  created_by_nombre: string | null;
  created_at: string;
  fecha_inicio: string | null;
  fecha_entrega_estimada: string | null;
  fecha_termino: string | null;
  recinto_id: string | null;
  recinto_codigo: string | null;
  recinto_nombre: string | null;
  recinto_arrendatario: string | null;
  categoria_id: string;
  subtipo_id: string;
  evento_id?: string | null;
};

export type TrabajoMediaTipo =
  | "antes"
  | "despues"
  | "adjunto"
  | "patente_provisoria"
  | "cotizacion"
  | "plano_filtraciones"
  | "plano_agua"
  | "plano_reparacion";

export const ESTADOS_ACCION = [
  "pendiente",
  "en_proceso",
  "terminada",
] as const;

export type EstadoAccion = (typeof ESTADOS_ACCION)[number];

export const ESTADO_ACCION_LABEL: Record<EstadoAccion, string> = {
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  terminada: "Terminada",
};

export type TrabajoMediaTipoArchivo = "foto" | "video" | "documento";

export type TrabajoMediaItem = {
  id: string;
  tipo: TrabajoMediaTipo;
  tipo_archivo: TrabajoMediaTipoArchivo;
  url: string;
  publicUrl: string;
  thumbnail_key?: string | null;
  thumbnailPublicUrl?: string | null;
  nombre_archivo: string | null;
  created_at: string;
  proveedor_id?: string | null;
  proveedor_nombre?: string | null;
  problema_tipo?: string | null;
};

export type EmergenciaListadoMedia = {
  antes: TrabajoMediaItem[];
  despues: TrabajoMediaItem[];
  plano_agua: TrabajoMediaItem[];
  plano_reparacion: TrabajoMediaItem[];
  cotizacion: TrabajoMediaItem[];
};

export function emptyEmergenciaMedia(): EmergenciaListadoMedia {
  return {
    antes: [],
    despues: [],
    plano_agua: [],
    plano_reparacion: [],
    cotizacion: [],
  };
}

export type EmergenciaConMedia = EmergenciaListado & {
  media: EmergenciaListadoMedia;
};

export type ProyectoPatenteListado = {
  id: string;
  titulo: string;
  descripcion: string | null;
  estado: string;
  created_at: string;
  fecha_termino: string | null;
  recinto_id: string | null;
  recinto_codigo: string | null;
  recinto_nombre: string | null;
  categoria_id: string;
  subtipo_id: string;
};

export type TrabajoAccion = {
  id: string;
  descripcion: string;
  fecha_entrega: string | null;
  hecha: boolean;
  estado: EstadoAccion;
  created_at: string;
};

export type TechoListado = {
  id: string;
  titulo: string;
  descripcion: string | null;
  materiales: string | null;
  plan_accion: string | null;
  estado: string;
  created_at: string;
  periodicidad_dias: number | null;
  fecha_ultima_revision: string | null;
  proxima_mantencion: string | null;
  categoria_id: string;
  subtipo_id: string;
};

export function addDaysIso(baseIso: string, days: number): string {
  const date = new Date(`${baseIso}T00:00:00`);
  date.setDate(date.getDate() + days);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function proximaRevisionIso(
  fechaUltima: string | null | undefined,
  periodicidadDias: number | null | undefined,
): string | null {
  if (!fechaUltima || !periodicidadDias || periodicidadDias <= 0) return null;
  return addDaysIso(fechaUltima, periodicidadDias);
}

export type TrabajoPresupuestoItem = {
  id: string;
  concepto: string;
  monto: number;
  created_at: string;
};

export type TrabajoPago = {
  id: string;
  hito: string;
  monto: number | null;
  fecha_pago: string | null;
  created_at: string;
};

export function trabajoHref(
  categoriaId: string,
  subtipoId: string,
  trabajoId: string,
) {
  return `${subtipoHref(categoriaId, subtipoId)}/${trabajoId}`;
}

export function formatFechaCl(value: string | null | undefined): string {
  if (!value) return "—";
  const d = value.includes("T")
    ? new Date(value)
    : new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("es-CL", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function formatMontoClp(value: number): string {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(value);
}

export function kindFromFile(file: File): TrabajoMediaTipoArchivo {
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("image/")) return "foto";
  return "documento";
}

export function parseMonto(value: string | number | null | undefined): number {
  if (typeof value === "number") return value;
  if (!value) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export const ESTADO_EMERGENCIA_BADGE: Record<
  EstadoEmergencia,
  string
> = {
  pendiente: "bg-zinc-200 text-zinc-700",
  en_proceso: "bg-amber-100 text-amber-800",
  terminado: "bg-emerald-100 text-emerald-800",
};

export function isEstadoEmergencia(value: string): value is EstadoEmergencia {
  return (ESTADOS_EMERGENCIA as readonly string[]).includes(value);
}

export function subtipoHref(categoriaId: string, subtipoId: string) {
  return `/trabajos/c/${categoriaId}/s/${subtipoId}`;
}

export function eventoHref(
  categoriaId: string,
  subtipoId: string,
  eventoId: string,
) {
  return `${subtipoHref(categoriaId, subtipoId)}/e/${eventoId}`;
}

export function eventoDashboardHref(
  categoriaId: string,
  subtipoId: string,
  eventoId: string,
) {
  return `${eventoHref(categoriaId, subtipoId, eventoId)}/dashboard`;
}

export function eventoMaterialesHref(
  categoriaId: string,
  subtipoId: string,
  eventoId: string,
) {
  return `${eventoHref(categoriaId, subtipoId, eventoId)}/materiales`;
}

/** Pestaña "Gastos" del evento (Contingencias › Lluvias). */
export function eventoGastosHref(categoriaId: string, subtipoId: string, eventoId: string) {
  return `${eventoHref(categoriaId, subtipoId, eventoId)}/gastos`;
}

export type EventoListado = {
  id: string;
  nombre: string;
  fecha: string;
  created_at: string;
  proyectos_count?: number;
};

/** Orden del menú: `orden` de la base; sin orden (null) al final, por nombre. */
export function ordenarPorOrden<T extends { orden: number | null; nombre: string }>(
  filas: T[],
): T[] {
  return filas.slice().sort((a, b) => {
    if (a.orden != null && b.orden != null && a.orden !== b.orden) return a.orden - b.orden;
    if (a.orden == null && b.orden != null) return 1;
    if (a.orden != null && b.orden == null) return -1;
    return a.nombre.localeCompare(b.nombre, "es");
  });
}

