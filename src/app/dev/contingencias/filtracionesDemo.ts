/**
 * Filtraciones INVENTADAS para la pestaña "Filtraciones" de la demo.
 * No vienen de la base: solo muestran cómo se ve la tabla de hoy dentro de la ficha con pestañas.
 */
import { problemasVacios, type ProblemasFiltracion } from "@/lib/filtracion/problemas";
import { emptyEmergenciaMedia, type EmergenciaConMedia, type RecintoOption, type TrabajoMediaItem } from "@/lib/trabajos";
import type { CompraMaterial } from "@/lib/filtracion/materiales";

export const CATEGORIA_DEMO = "demo-cat-contingencias";
export const SUBTIPO_DEMO = "demo-sub-lluvias";
export const EVENTO_ID_DEMO = "demo-evento";

function foto(id: string, tipo: "antes" | "despues", titulo: string, fondo: string, fecha: string): TrabajoMediaItem {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="100%" height="100%" fill="${fondo}"/><text x="32" y="250" fill="white" font-size="34" font-family="sans-serif">${titulo}</text></svg>`;
  const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  return {
    id,
    tipo,
    tipo_archivo: "foto",
    url,
    publicUrl: url,
    thumbnail_key: null,
    thumbnailPublicUrl: null,
    nombre_archivo: `${titulo}.jpg`,
    created_at: fecha,
    problema_tipo: null,
  };
}

function problemas(activos: (keyof ProblemasFiltracion)[], estado: "pendiente" | "en_proceso" | "terminado"): ProblemasFiltracion {
  const p = problemasVacios();
  for (const t of activos) {
    const estadoProblema = estado === "terminado" ? "entregado" : estado === "en_proceso" ? "en_proceso" : "sin_empezar";
    p[t] = { ...p[t], activo: true, estado: estadoProblema, ejecutadoPor: "maestros_bodetek", horasMaestros: "6" };
  }
  return p;
}

type Fila = {
  n: number;
  codigo: string;
  arrendatario: string;
  estado: "pendiente" | "en_proceso" | "terminado";
  gravedad: "critico" | "medio" | "bajo";
  activos: (keyof ProblemasFiltracion)[];
  valor: number | null;
  conFotos?: boolean;
};

const FILAS: Fila[] = [
  { n: 1, codigo: "1B", arrendatario: "Bodega Norte Ltda.", estado: "terminado", gravedad: "critico", activos: ["techumbre", "cielo"], valor: 1_850_000, conFotos: true },
  { n: 2, codigo: "4", arrendatario: "Frigorífico Sur", estado: "terminado", gravedad: "medio", activos: ["techumbre"], valor: 620_000, conFotos: true },
  { n: 3, codigo: "7", arrendatario: "Logística Andes", estado: "en_proceso", gravedad: "critico", activos: ["techumbre", "electrico"], valor: 2_300_000 },
  { n: 4, codigo: "12", arrendatario: "Ferretería Central", estado: "en_proceso", gravedad: "medio", activos: ["cielo"], valor: 410_000 },
  { n: 5, codigo: "15", arrendatario: "Textiles Maipo", estado: "pendiente", gravedad: "bajo", activos: ["suciedad_piso"], valor: null },
  { n: 6, codigo: "21", arrendatario: "Imprenta Puerto", estado: "pendiente", gravedad: "medio", activos: ["techumbre"], valor: null },
];

export const RECINTOS_DEMO: RecintoOption[] = FILAS.map((f) => ({
  id: `demo-rec-${f.n}`,
  codigo: f.codigo,
  nombre: `Local ${f.codigo}`,
  arrendatario_actual: f.arrendatario,
}));

export const FILTRACIONES_DEMO: EmergenciaConMedia[] = FILAS.map((f) => {
  const media = emptyEmergenciaMedia();
  if (f.conFotos) {
    media.antes = [foto(`demo-a-${f.n}`, "antes", `Antes · Local ${f.codigo}`, "#6b7280", "2026-08-17T12:00:00Z")];
    media.despues = [foto(`demo-d-${f.n}`, "despues", `Después · Local ${f.codigo}`, "#15803d", "2026-09-02T15:00:00Z")];
  }
  return {
    id: `demo-trabajo-${f.n}`,
    titulo: `Filtración — Local ${f.codigo}`,
    descripcion: "Datos inventados para la demo.",
    plan_accion: null,
    problemas: problemas(f.activos, f.estado),
    estado: f.estado,
    gravedad: f.gravedad,
    ejecutado_por: "maestros_bodetek",
    proveedor_id: null,
    proveedor_nombre: null,
    proveedor_texto_legado: null,
    valor_reparacion: f.valor,
    valor_total_cotizacion: f.valor,
    numero_cotizacion: null,
    horas_maestros_bodetek: 6,
    codigo_filtracion: `FLT-${String(f.n).padStart(4, "0")}`,
    created_by: null,
    created_by_nombre: "Demo",
    created_at: `2026-08-1${6 + (f.n % 3)}T10:00:00Z`,
    fecha_inicio: "2026-08-17",
    fecha_entrega_estimada: null,
    fecha_termino: f.estado === "terminado" ? "2026-09-02" : null,
    recinto_id: `demo-rec-${f.n}`,
    recinto_codigo: f.codigo,
    recinto_nombre: `Local ${f.codigo}`,
    recinto_arrendatario: f.arrendatario,
    categoria_id: CATEGORIA_DEMO,
    subtipo_id: SUBTIPO_DEMO,
    evento_id: EVENTO_ID_DEMO,
    media,
  };
});

/** Compras de materiales INVENTADAS (pantalla "Materiales comprados" de la demo). */
export const COMPRAS_DEMO: CompraMaterial[] = [
  {
    id: "demo-compra-1",
    eventoId: EVENTO_ID_DEMO,
    fechaCompra: "2026-08-17",
    proveedor: "Ferretería Demo",
    numeroFactura: "5501",
    material: "Plásticos y cinta para cubrir",
    valorNeto: 240_000,
    valorIva: 45_600,
    valorBruto: 285_600,
    facturaKey: null,
    facturaNombre: null,
    facturaUrl: null,
    trabajoIds: FILAS.map((f) => `demo-trabajo-${f.n}`),
  },
  {
    id: "demo-compra-2",
    eventoId: EVENTO_ID_DEMO,
    fechaCompra: "2026-08-19",
    proveedor: "Zinc y Techos Demo",
    numeroFactura: "88",
    material: "Planchas de zinc",
    valorNeto: 610_000,
    valorIva: 115_900,
    valorBruto: 725_900,
    facturaKey: null,
    facturaNombre: null,
    facturaUrl: null,
    trabajoIds: ["demo-trabajo-1", "demo-trabajo-2", "demo-trabajo-3", "demo-trabajo-6"],
  },
  {
    // Igual a la compra real de Suminco (no está en la planilla: se agrega a Gastos por corrección).
    id: "demo-compra-suminco",
    eventoId: EVENTO_ID_DEMO,
    fechaCompra: "2026-08-21",
    proveedor: "SUMINCO",
    numeroFactura: "4501",
    material: "Plancha PV4 Blanco",
    valorNeto: 76_000,
    valorIva: 14_440,
    valorBruto: 90_440,
    facturaKey: null,
    facturaNombre: null,
    facturaUrl: null,
    trabajoIds: ["demo-trabajo-1", "demo-trabajo-4"],
  },
  {
    id: "demo-compra-3",
    eventoId: EVENTO_ID_DEMO,
    fechaCompra: "2026-08-22",
    proveedor: "Electricidad Demo",
    numeroFactura: "",
    material: "Tablero y automáticos",
    valorNeto: 180_000,
    valorIva: 34_200,
    valorBruto: 214_200,
    facturaKey: null,
    facturaNombre: null,
    facturaUrl: null,
    trabajoIds: ["demo-trabajo-3"],
  },
];
