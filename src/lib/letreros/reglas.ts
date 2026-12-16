/**
 * Letreros de locales (Trabajos › Imagen › Letreros de locales): reglas sin DOM ni base.
 * Cada local o bodega tiene 2 letreros (marca y número) y cada letrero un bloque Antes y uno Después.
 */

/** Mínimo de fotos por bloque. Debe calzar con public.letreros_min_fotos() de la base. */
export const MIN_FOTOS_POR_BLOQUE = 5;

/** Lado largo máximo de cada foto al subirla (compresión en el navegador). */
export const LETRERO_FOTO_MAX_LADO_PX = 1600;

export const TEXTO_AYUDA_SUBIDA =
  "Suba muchas fotos: mínimo 5 por registro. Incluya una foto del frontis completo del local o bodega y una foto específica del letrero.";

export type Letrero = "marca" | "numero";
export type Etapa = "antes" | "despues";
export type TipoFotoLetrero = "frontis" | "letrero" | "detalle";
export type TipoRecintoLetrero = "local" | "bodega";
export type EstadoLetrero = "sin_registro" | "pendiente" | "reparado";

export const LETREROS: readonly Letrero[] = ["marca", "numero"];
export const ETAPAS: readonly Etapa[] = ["antes", "despues"];

export const TIPOS_FOTO: Record<TipoFotoLetrero, string> = {
  frontis: "Frontis completo",
  letrero: "Letrero (detalle)",
  detalle: "Otro detalle",
};

export const ORDEN_TIPOS_FOTO: readonly TipoFotoLetrero[] = ["frontis", "letrero", "detalle"];

export const NOMBRE_LETRERO: Record<Letrero, string> = {
  marca: "Letrero de marca",
  numero: "Letrero de número",
};

export const NOMBRE_ETAPA: Record<Etapa, string> = { antes: "Antes", despues: "Después" };

export const NOMBRE_ESTADO: Record<EstadoLetrero, string> = {
  sin_registro: "Sin registro",
  pendiente: "Pendiente reparación",
  reparado: "Reparado",
};

export const NOMBRE_TIPO_RECINTO: Record<TipoRecintoLetrero, string> = {
  local: "Local comercial",
  bodega: "Bodega",
};

export function esTipoRecintoLetrero(tipo: string | null | undefined): tipo is TipoRecintoLetrero {
  return tipo === "local" || tipo === "bodega";
}

export function esTipoFoto(valor: unknown): valor is TipoFotoLetrero {
  return valor === "frontis" || valor === "letrero" || valor === "detalle";
}

export type FotoLetrero = {
  id: string;
  objectKey: string;
  thumbnailKey: string | null;
  url: string | null;
  thumbnailUrl: string | null;
  nombreArchivo: string | null;
  tipo: TipoFotoLetrero;
  esPrincipal: boolean;
  orden: number;
  exifFecha: string | null;
};

export type RegistroLetrero = {
  id: string;
  letrero: Letrero;
  etapa: Etapa;
  /** YYYY-MM-DD */
  fechaFoto: string;
  /** ISO, la pone la base al guardar. */
  fechaRegistro: string;
  registradoPor: string | null;
  sinLetreroExistente: boolean;
  observaciones: string | null;
  fotos: FotoLetrero[];
};

export type ParLetrero = { antes: RegistroLetrero | null; despues: RegistroLetrero | null };

export type RecintoLetreros = {
  id: string;
  codigo: string;
  nombre: string;
  tipo: TipoRecintoLetrero;
  arrendatario: string | null;
  letreros: Record<Letrero, ParLetrero>;
};

// ---------- Reglas de un bloque ----------

export type RevisionBloque = {
  total: number;
  minimo: number;
  tieneFrontis: boolean;
  tieneLetrero: boolean;
  cumple: boolean;
  faltan: string[];
};

export function revisarBloque(
  fotos: ReadonlyArray<{ tipo: TipoFotoLetrero }>,
  minimo = MIN_FOTOS_POR_BLOQUE,
): RevisionBloque {
  const total = fotos.length;
  const tieneFrontis = fotos.some((f) => f.tipo === "frontis");
  const tieneLetrero = fotos.some((f) => f.tipo === "letrero");
  const faltan: string[] = [];
  if (total < minimo) {
    const n = minimo - total;
    faltan.push(`${n} foto${n === 1 ? "" : "s"} más`);
  }
  if (!tieneFrontis) faltan.push("1 foto del frontis completo");
  if (!tieneLetrero) faltan.push("1 foto específica del letrero");
  return { total, minimo, tieneFrontis, tieneLetrero, cumple: faltan.length === 0, faltan };
}

/** ¿El bloque sigue cumpliendo si se quita esta foto? (La base revisa lo mismo.) */
export function puedeQuitarFoto(
  fotos: ReadonlyArray<{ id: string; tipo: TipoFotoLetrero }>,
  fotoId: string,
  minimo = MIN_FOTOS_POR_BLOQUE,
): boolean {
  if (!fotos.some((f) => f.id === fotoId)) return false;
  return revisarBloque(
    fotos.filter((f) => f.id !== fotoId),
    minimo,
  ).cumple;
}

/** ¿El bloque sigue cumpliendo si esta foto pasa a otro tipo? */
export function puedeCambiarTipo(
  fotos: ReadonlyArray<{ id: string; tipo: TipoFotoLetrero }>,
  fotoId: string,
  nuevo: TipoFotoLetrero,
  minimo = MIN_FOTOS_POR_BLOQUE,
): boolean {
  if (!fotos.some((f) => f.id === fotoId)) return false;
  return revisarBloque(
    fotos.map((f) => (f.id === fotoId ? { ...f, tipo: nuevo } : f)),
    minimo,
  ).cumple;
}

/** Tipo que se propone para las próximas fotos: primero frontis, después letrero, después detalle. */
export function siguienteTipoSugerido(fotos: ReadonlyArray<{ tipo: TipoFotoLetrero }>): TipoFotoLetrero {
  if (!fotos.some((f) => f.tipo === "frontis")) return "frontis";
  if (!fotos.some((f) => f.tipo === "letrero")) return "letrero";
  return "detalle";
}

/** La marcada como principal; si no hay, la primera "Letrero (detalle)"; si tampoco, la primera. */
export function fotoPrincipal<T extends { tipo: TipoFotoLetrero; esPrincipal: boolean; orden: number }>(
  fotos: ReadonlyArray<T>,
): T | null {
  if (fotos.length === 0) return null;
  const ordenadas = [...fotos].sort((a, b) => a.orden - b.orden);
  return (
    ordenadas.find((f) => f.esPrincipal) ??
    ordenadas.find((f) => f.tipo === "letrero") ??
    ordenadas[0] ??
    null
  );
}

// ---------- Estados, indicadores, filtros ----------

export function estadoLetrero(par: ParLetrero): EstadoLetrero {
  if (!par.antes) return "sin_registro";
  if (!par.despues) return "pendiente";
  return "reparado";
}

/** "Después" se habilita solo con "Antes" guardado. */
export function despuesHabilitado(par: ParLetrero): boolean {
  return par.antes != null;
}

/** "Antes" no se borra mientras exista su "Después". */
export function puedeBorrarRegistro(par: ParLetrero, etapa: Etapa): boolean {
  if (etapa === "despues") return par.despues != null;
  return par.antes != null && par.despues == null;
}

export function ultimoRegistro(r: RecintoLetreros): string | null {
  let ultimo: string | null = null;
  for (const l of LETREROS) {
    for (const e of ETAPAS) {
      const f = r.letreros[l][e]?.fechaRegistro ?? null;
      if (f && (!ultimo || Date.parse(f) > Date.parse(ultimo))) ultimo = f;
    }
  }
  return ultimo;
}

export function totalFotos(r: RecintoLetreros): number {
  let n = 0;
  for (const l of LETREROS) for (const e of ETAPAS) n += r.letreros[l][e]?.fotos.length ?? 0;
  return n;
}

/** Miniatura de la fila: la foto principal del letrero de marca (Después si hay, si no Antes). */
export function fotoDeFila(r: RecintoLetreros): FotoLetrero | null {
  const par = r.letreros.marca;
  const bloque = par.despues ?? par.antes ?? r.letreros.numero.despues ?? r.letreros.numero.antes;
  return bloque ? fotoPrincipal(bloque.fotos) : null;
}

export type Indicadores = {
  recintos: number;
  locales: number;
  bodegas: number;
  /** Contados por letrero (2 por recinto), como el prototipo. */
  sinRegistro: number;
  pendientes: number;
  reparados: number;
};

export function indicadores(recintos: ReadonlyArray<RecintoLetreros>): Indicadores {
  const out: Indicadores = {
    recintos: recintos.length,
    locales: 0,
    bodegas: 0,
    sinRegistro: 0,
    pendientes: 0,
    reparados: 0,
  };
  for (const r of recintos) {
    if (r.tipo === "local") out.locales++;
    else out.bodegas++;
    for (const l of LETREROS) {
      const e = estadoLetrero(r.letreros[l]);
      if (e === "sin_registro") out.sinRegistro++;
      else if (e === "pendiente") out.pendientes++;
      else out.reparados++;
    }
  }
  return out;
}

export type FiltroLetreros = {
  q: string;
  tipo: "" | TipoRecintoLetrero;
  estado: "" | EstadoLetrero;
};

function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function filtrarRecintos(
  recintos: ReadonlyArray<RecintoLetreros>,
  filtro: FiltroLetreros,
): RecintoLetreros[] {
  const q = normalizar(filtro.q);
  return recintos.filter((r) => {
    if (filtro.tipo && r.tipo !== filtro.tipo) return false;
    if (
      filtro.estado &&
      estadoLetrero(r.letreros.marca) !== filtro.estado &&
      estadoLetrero(r.letreros.numero) !== filtro.estado
    ) {
      return false;
    }
    if (!q) return true;
    return normalizar(`${r.codigo} ${r.nombre} ${r.arrendatario ?? ""}`).includes(q);
  });
}

/** Orden natural por código: 1A, 1B, 2, 10, 19… */
export function compararCodigo(a: string, b: string): number {
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
}

// ---------- Fechas ----------

const ZONA = "America/Santiago";

/** YYYY-MM-DD → DD-MM-YYYY. */
export function formatFecha(fecha: string | null | undefined): string {
  if (!fecha) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "—";
}

/** ISO → "14-12-2026 10:22" en hora de Chile. */
export function formatFechaHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const partes = new Intl.DateTimeFormat("es-CL", {
    timeZone: ZONA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return `${p("day")}-${p("month")}-${p("year")} ${p("hour")}:${p("minute")}`;
}

/** Hoy en Chile, YYYY-MM-DD. */
export function hoyChile(ahora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ahora);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return `${p("year")}-${p("month")}-${p("day")}`;
}

/** "Antes · registrado el 14-12-2026 10:22 por Cristóbal Dittborn" */
export function textoRegistro(etapa: Etapa, fechaRegistro: string, por: string | null): string {
  return `${NOMBRE_ETAPA[etapa]} · registrado el ${formatFechaHora(fechaRegistro)}${por ? ` por ${por}` : ""}`;
}

/** Fecha de la foto del bloque: la del EXIF de la primera foto que lo tenga; si no, hoy. */
export function fechaFotoSugerida(
  fotos: ReadonlyArray<{ exifFecha: string | null }>,
  hoy: string,
): string {
  const conExif = fotos.find((f) => f.exifFecha && /^\d{4}-\d{2}-\d{2}/.test(f.exifFecha));
  return conExif?.exifFecha ? conExif.exifFecha.slice(0, 10) : hoy;
}

/** La fecha de la foto no puede ser futura ni absurda. */
export function fechaFotoValida(fecha: string, hoy: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const t = Date.parse(`${fecha}T00:00:00Z`);
  if (Number.isNaN(t)) return false;
  return fecha >= "2000-01-01" && fecha <= hoy;
}

// ---------- Rutas ----------

export function listaLetrerosHref(categoriaId: string, subtipoId: string): string {
  return `/trabajos/c/${categoriaId}/s/${subtipoId}`;
}

export function fichaLetrerosHref(categoriaId: string, subtipoId: string, recintoId: string): string {
  return `/trabajos/c/${categoriaId}/s/${subtipoId}/letreros/${recintoId}`;
}

// ---------- Carpeta en R2 ----------

export const LETRERO_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function carpetaLetreros(recintoId: string): string {
  return `letreros/${recintoId}`;
}

/** "letreros/<uuid>" → uuid; cualquier otra cosa → null. */
export function recintoDeCarpetaLetreros(carpeta: string): string | null {
  const m = /^letreros\/([^/]+)$/.exec(carpeta);
  if (!m || !LETRERO_UUID_RE.test(m[1]!)) return null;
  return m[1]!.toLowerCase();
}
