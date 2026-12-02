/**
 * Marcas "No incluido en su inspección": lo que Bodetek levantó y el liquidador no anotó
 * en su anexo de inspección.
 *
 * - Marca de RECINTO (zona null): por qué no está el recinto en su inspección
 *   ("no levantado" o "solo fotos"). Va en el encabezado del recinto.
 * - Marca de ZONA (techumbre, cielo, eléctrico, suciedad en piso): esa zona no aparece en su
 *   inspección. Cada zona marcada es un "punto" del aviso.
 * - `porRevisar`: marca propuesta que Cristóbal todavía no confirmó (ej. las 12 de techumbre).
 *   Se ve solo en la edición; el liquidador ve solo las confirmadas.
 *
 * Sin dependencias de pantalla ni de servidor: se prueba con node:test.
 */
import { TIPO_PROBLEMA_LABEL, type TipoProblema } from "@/lib/filtracion/problemas";
import type { FuenteProyecto } from "@/lib/informe-seguro/fuente";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";
import { textoEnInforme } from "@/lib/informe-seguro/vista";

export type MotivoRecinto = "no_levantado" | "solo_fotos";
export type MotivoMarca = MotivoRecinto | "zona_no_anotada";

export type MarcaLiquidador = {
  trabajoId: string;
  /** null = marca del recinto completo. */
  zona: TipoProblema | null;
  motivo: MotivoMarca;
  porRevisar: boolean;
};

export const ETIQUETA_MARCA = "No incluido en su inspección";

export const MOTIVO_RECINTO_LABEL: Record<MotivoRecinto, string> = {
  no_levantado: "Recinto no levantado",
  solo_fotos: "Inspeccionado solo con fotos",
};

/** Colores ámbar de las marcas (pantalla y PDF). */
export const AMBAR = { fondo: "#FDF1D8", borde: "#E8B04B", texto: "#7A4300" } as const;

export function claveMarca(trabajoId: string, zona: TipoProblema | null): string {
  return `${trabajoId}:${zona ?? ""}`;
}

export function marcaDeZona(marcas: MarcaLiquidador[], trabajoId: string, zona: TipoProblema): MarcaLiquidador | null {
  return marcas.find((m) => m.trabajoId === trabajoId && m.zona === zona) ?? null;
}

export function marcaDeRecinto(marcas: MarcaLiquidador[], trabajoId: string): MarcaLiquidador | null {
  return marcas.find((m) => m.trabajoId === trabajoId && m.zona === null) ?? null;
}

/** Lo que el liquidador ve: solo marcas confirmadas. */
export function marcasConfirmadas(marcas: MarcaLiquidador[]): MarcaLiquidador[] {
  return marcas.filter((m) => !m.porRevisar);
}

export type PuntoFaltante = {
  trabajoId: string;
  zona: TipoProblema;
  porRevisar: boolean;
  /** El liquidador la ve: recinto validado, zona con texto en el informe y marca confirmada. */
  visible: boolean;
  /** Si no es visible, por qué (para la edición). */
  motivoOculta: "por_revisar" | "sin_validar" | "sin_texto" | null;
};

/** Zonas marcadas de un conjunto de recintos, con si el liquidador las ve o no. */
export function puntosFaltantes(
  fuente: FuenteProyecto[],
  borrador: BorradorInforme,
  marcas: MarcaLiquidador[],
): PuntoFaltante[] {
  const validados = new Set(borrador.recintos.filter((r) => r.descripcionValidada).map((r) => r.trabajoId));
  const conTexto = new Set(
    borrador.subproyectos.filter((s) => textoEnInforme(s.descripcionSeguro)).map((s) => `${s.trabajoId}:${s.tipo}`),
  );
  const puntos: PuntoFaltante[] = [];
  for (const p of fuente) {
    for (const sub of p.subproyectos) {
      const m = marcaDeZona(marcas, p.trabajoId, sub.tipo);
      if (!m) continue;
      const motivoOculta = m.porRevisar
        ? "por_revisar"
        : !validados.has(p.trabajoId)
          ? "sin_validar"
          : !conTexto.has(`${p.trabajoId}:${sub.tipo}`)
            ? "sin_texto"
            : null;
      puntos.push({ trabajoId: p.trabajoId, zona: sub.tipo, porRevisar: m.porRevisar, visible: motivoOculta === null, motivoOculta });
    }
  }
  return puntos;
}

export const TEXTO_OCULTA: Record<NonNullable<PuntoFaltante["motivoOculta"]>, string> = {
  por_revisar: "Por revisar: el liquidador no la ve hasta que la confirmes.",
  sin_validar: "El liquidador no la ve: el recinto no está validado.",
  sin_texto: "El liquidador no la ve: esta zona no está pasada al informe.",
};

/** Puntos que el liquidador ve, por recinto (para el indicador de la lista). */
export function puntosPorRecinto(puntos: PuntoFaltante[], soloVisibles: boolean): Map<string, number> {
  const n = new Map<string, number>();
  for (const p of puntos) {
    if (soloVisibles && !p.visible) continue;
    n.set(p.trabajoId, (n.get(p.trabajoId) ?? 0) + 1);
  }
  return n;
}

/** ¿El recinto tiene algo que mostrar como "no incluido"? (para "Ver solo lo que falta"). */
export function recintoConFaltante(
  trabajoId: string,
  puntos: PuntoFaltante[],
  marcas: MarcaLiquidador[],
  soloVisibles: boolean,
): boolean {
  const recinto = marcaDeRecinto(marcas, trabajoId);
  if (recinto && (!soloVisibles || !recinto.porRevisar)) return true;
  return puntos.some((p) => p.trabajoId === trabajoId && (!soloVisibles || p.visible));
}

/** Texto del aviso de arriba. */
export function textoAviso(n: number): string {
  return n === 1
    ? "1 punto levantado por Bodetek no aparece en su inspección."
    : `${n} puntos levantados por Bodetek no aparecen en su inspección.`;
}

/** Etiqueta del recinto: motivo si hay marca de recinto; si no, cuántas zonas. */
export function etiquetaRecinto(marcas: MarcaLiquidador[], trabajoId: string, zonasMarcadas: number): string | null {
  const r = marcaDeRecinto(marcas, trabajoId);
  if (r && r.motivo !== "zona_no_anotada") return `${ETIQUETA_MARCA} · ${MOTIVO_RECINTO_LABEL[r.motivo]}`;
  if (zonasMarcadas > 0) return `${ETIQUETA_MARCA} · ${zonasMarcadas === 1 ? "1 zona" : `${zonasMarcadas} zonas`}`;
  return null;
}

/** "Techumbre no incluida en su inspección", "Cielo no incluido en su inspección"… */
const NO_INCLUIDA: Record<TipoProblema, string> = {
  techumbre: "Techumbre no incluida",
  cielo: "Cielo no incluido",
  electrico: "Eléctrico no incluido",
  suciedad_piso: "Suciedad en piso no incluida",
};

export function etiquetaZona(zona: TipoProblema): string {
  return `${NO_INCLUIDA[zona] ?? `${TIPO_PROBLEMA_LABEL[zona]} no incluido`} en su inspección`;
}

// ---------------------------------------------------------------------------
// Cambios desde la edición (se aplican en pantalla y, si hay base, se guardan)
// ---------------------------------------------------------------------------

export type CambioMarca =
  | { tipo: "zona"; trabajoId: string; zona: TipoProblema; marcada: boolean }
  | { tipo: "recinto"; trabajoId: string; motivo: MotivoRecinto | null }
  | { tipo: "confirmar"; trabajoId: string; zona: TipoProblema | null };

export function aplicarCambioMarca(marcas: MarcaLiquidador[], c: CambioMarca): MarcaLiquidador[] {
  if (c.tipo === "zona") {
    const sin = marcas.filter((m) => !(m.trabajoId === c.trabajoId && m.zona === c.zona));
    return c.marcada
      ? [...sin, { trabajoId: c.trabajoId, zona: c.zona, motivo: "zona_no_anotada", porRevisar: false }]
      : sin;
  }
  if (c.tipo === "recinto") {
    const sin = marcas.filter((m) => !(m.trabajoId === c.trabajoId && m.zona === null));
    return c.motivo ? [...sin, { trabajoId: c.trabajoId, zona: null, motivo: c.motivo, porRevisar: false }] : sin;
  }
  return marcas.map((m) => (m.trabajoId === c.trabajoId && m.zona === c.zona ? { ...m, porRevisar: false } : m));
}

// ---------------------------------------------------------------------------
// Marcas iniciales (lista del cruce con el anexo), por código y arrendatario
// ---------------------------------------------------------------------------

export type MarcaInicial = {
  codigo: string;
  /** Arrendatario tal como está en el recinto; null si el recinto no tiene. */
  arrendatario: string | null;
  zona: TipoProblema | null;
  motivo: MotivoMarca;
  porRevisar?: boolean;
  /** Por qué (solo para quien revisa la lista). */
  nota?: string;
};

const norm = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

/**
 * Pasa la lista inicial a marcas, buscando cada recinto por código (y arrendatario cuando
 * el código se repite, como Local 4 y Local 5). Devuelve también las que no calzaron.
 */
export function resolverMarcasIniciales(
  fuente: FuenteProyecto[],
  iniciales: MarcaInicial[],
): { marcas: MarcaLiquidador[]; sinRecinto: MarcaInicial[] } {
  const marcas: MarcaLiquidador[] = [];
  const sinRecinto: MarcaInicial[] = [];
  for (const i of iniciales) {
    const mismoCodigo = fuente.filter((p) => norm(p.recintoCodigo) === norm(i.codigo));
    const p =
      mismoCodigo.length === 1
        ? mismoCodigo[0]
        : mismoCodigo.find((x) => norm(x.arrendatario) === norm(i.arrendatario));
    if (!p) {
      sinRecinto.push(i);
      continue;
    }
    marcas.push({ trabajoId: p.trabajoId, zona: i.zona, motivo: i.motivo, porRevisar: i.porRevisar === true });
  }
  return { marcas, sinRecinto };
}
