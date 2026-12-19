/**
 * Jardines y Banderas (Trabajos › Imagen): lo que cambia entre una sección y otra.
 * Pedido de Cristóbal (2026-12-19). Sin imports: lo usan la base de datos (SQL), las pantallas y las pruebas.
 *
 * Las dos secciones funcionan igual que el Pórtico de entrada (trabajos, documentos, fotos Antes/Después,
 * frecuencias, calendario y costos), pero con VARIOS jardines o banderas en vez de uno solo.
 * Los tipos de trabajo y las frecuencias iniciales deben calzar con el SQL 20261219120000.
 */

export const SECCIONES = ["jardines", "banderas"] as const;
export type Seccion = (typeof SECCIONES)[number];

export function esSeccion(x: string): x is Seccion {
  return (SECCIONES as readonly string[]).includes(x);
}

export type ColorTipo = { fondo: string; borde: string; texto: string };

/** Un dato propio de cada sección (columna de su tabla de jardines o banderas). */
export type CampoElemento = {
  /** Nombre de la columna en la base. */
  columna: string;
  etiqueta: string;
  tipo: "texto" | "texto_largo" | "m2" | "si_no";
  ayuda?: string;
  placeholder?: string;
  /** Sugerencias para escribir (se puede escribir otra cosa). */
  sugerencias?: readonly string[];
  max?: number;
};

export type ConfigSeccion = {
  seccion: Seccion;
  /** Nombre en el menú. */
  titulo: string;
  singular: string;
  plural: string;
  /** "el jardín" / "la bandera" */
  articulo: "el" | "la";
  /** "Nuevo jardín" / "Nueva bandera" */
  nuevo: string;
  prefijoCodigo: string;
  claveSubtipo: string;
  tipos: readonly string[];
  tipoLabel: Record<string, string>;
  frecuenciaInicial: Record<string, number | null>;
  colores: Record<string, ColorTipo>;
  /** Tipo que cuenta como "cambio" (Banderas: cambio de bandera). */
  tipoCambio: string | null;
  campos: readonly CampoElemento[];
  /** Columna booleana que dice si el elemento sigue en uso (las retiradas no piden mantención). */
  columnaActivo: string | null;
  conPlano: boolean;
  ayudaUbicacion: string;
};

const REPARACION: ColorTipo = { fondo: "#FFEDD5", borde: "#EA580C", texto: "#7C2D12" };

export const JARDINES: ConfigSeccion = {
  seccion: "jardines",
  titulo: "Jardines",
  singular: "jardín",
  plural: "jardines",
  articulo: "el",
  nuevo: "Nuevo jardín",
  prefijoCodigo: "J",
  claveSubtipo: "jardines",
  tipos: ["riego", "limpieza", "poda", "fertilizacion", "plagas", "reposicion", "reparacion"],
  tipoLabel: {
    riego: "Riego (revisión del sistema)",
    limpieza: "Limpieza",
    poda: "Poda y corte",
    fertilizacion: "Fertilización / abono",
    plagas: "Control de plagas",
    reposicion: "Reposición de plantas",
    reparacion: "Reparación",
  },
  frecuenciaInicial: {
    riego: 1,
    limpieza: 1,
    poda: 3,
    fertilizacion: 6,
    plagas: 6,
    reposicion: null,
    reparacion: null,
  },
  colores: {
    riego: { fondo: "#DBEAFE", borde: "#2563EB", texto: "#1E3A8A" },
    limpieza: { fondo: "#CCFBF1", borde: "#0D9488", texto: "#134E4A" },
    poda: { fondo: "#DCFCE7", borde: "#16A34A", texto: "#14532D" },
    fertilizacion: { fondo: "#FEF9C3", borde: "#CA8A04", texto: "#713F12" },
    plagas: { fondo: "#EDE9FE", borde: "#7C3AED", texto: "#4C1D95" },
    reposicion: { fondo: "#FCE7F3", borde: "#DB2777", texto: "#831843" },
    reparacion: REPARACION,
  },
  tipoCambio: null,
  campos: [
    { columna: "superficie_m2", etiqueta: "Superficie aproximada (m²)", tipo: "m2", ayuda: "Opcional. Sirve para el gasto por m²." },
    {
      columna: "vegetacion",
      etiqueta: "Tipo de vegetación",
      tipo: "texto",
      placeholder: "Ej: pasto, arbustos, cactus",
      sugerencias: ["Pasto", "Arbustos", "Árboles", "Cactus y suculentas", "Piedra decorativa", "Mixto"],
      max: 300,
    },
    { columna: "riego_automatico", etiqueta: "¿Tiene riego automático?", tipo: "si_no" },
  ],
  columnaActivo: null,
  conPlano: true,
  ayudaUbicacion: "Ej: frente a Pérez Zujovic, lado poniente",
};

export const BANDERAS: ConfigSeccion = {
  seccion: "banderas",
  titulo: "Banderas",
  singular: "bandera",
  plural: "banderas",
  articulo: "la",
  nuevo: "Nueva bandera",
  prefijoCodigo: "B",
  claveSubtipo: "banderas",
  tipos: ["cambio", "izado", "mastil", "reparacion"],
  tipoLabel: {
    cambio: "Cambio / reposición de bandera",
    izado: "Revisión de piola y roldana",
    mastil: "Mantención del mástil",
    reparacion: "Reparación",
  },
  frecuenciaInicial: {
    cambio: 6,
    izado: 6,
    mastil: 12,
    reparacion: null,
  },
  colores: {
    cambio: { fondo: "#FEE2E2", borde: "#DC2626", texto: "#7F1D1D" },
    izado: { fondo: "#DBEAFE", borde: "#2563EB", texto: "#1E3A8A" },
    mastil: { fondo: "#EDE9FE", borde: "#7C3AED", texto: "#4C1D95" },
    reparacion: REPARACION,
  },
  tipoCambio: "cambio",
  campos: [
    { columna: "medidas", etiqueta: "Medidas de la bandera", tipo: "texto", placeholder: "Ej: 1,5 × 2,25 m", max: 200 },
    { columna: "mastil", etiqueta: "Mástil (altura y material)", tipo: "texto", placeholder: "Ej: 10 m, acero galvanizado", max: 300 },
    { columna: "activa", etiqueta: "¿Está en uso?", tipo: "si_no", ayuda: "Las retiradas no piden mantención." },
  ],
  columnaActivo: "activa",
  conPlano: false,
  ayudaUbicacion: "Ej: frente de Pérez Zujovic, 3ª desde la entrada, lado norte",
};

export const CONFIG_SECCION: Record<Seccion, ConfigSeccion> = { jardines: JARDINES, banderas: BANDERAS };

/** Sugerencias para "¿Qué bandera es?" (el nombre de la bandera). */
export const SUGERENCIAS_BANDERA = ["Chile", "Bodetek", "Región de Antofagasta"] as const;
