/**
 * Datos INVENTADOS para la demo de Contingencias (/dev/contingencias).
 * No vienen de la base ni de ninguna planilla real.
 */
import type {
  Contingencia,
  EventoEnlazado,
  GastoContingencia,
  OpcionDestino,
  RepartoGasto,
} from "@/lib/contingencias/gastos";

/** Subcategorías del menú Contingencias en la demo. "Robos" es solo un ejemplo de una que agregue el Gerente General. */
export const SUB_LLUVIAS = { id: "demo-lluvias", nombre: "Lluvias" };
export const SUB_ROBOS = { id: "demo-robos", nombre: "Robos" };
export const SUBCATEGORIAS_DEMO = [SUB_LLUVIAS, SUB_ROBOS];

/** Evento de Lluvias y temporales de la demo (la página del evento es una maqueta). */
export const EVENTO_DEMO: EventoEnlazado = {
  id: "demo-evento",
  nombre: "Temporal 16 ago 2026",
  fecha: "2026-08-16",
  href: "/dev/contingencias/evento",
};

/** Otros eventos que aparecen en el formulario "Nueva contingencia" de la demo. */
export const OTROS_EVENTOS_DEMO = [{ id: "demo-evento-2", nombre: "Temporal de prueba 2 jun 2025", fecha: "2025-06-02" }];

const NORTE = { recintoId: "demo-r1", destino: "Bodega Norte Ltda." };
const FRIO = { recintoId: "demo-r2", destino: "Frigorífico Sur" };
const ANDES = { recintoId: "demo-r3", destino: "Logística Andes" };
const CENTRAL = { recintoId: "demo-r4", destino: "Ferretería Central" };
const MAIPO = { recintoId: "demo-r5", destino: "Textiles Maipo" };
const PUERTO = { recintoId: "demo-r6", destino: "Imprenta Puerto" };
const LAGO = { recintoId: "demo-r7", destino: "Distribuidora Lago" };
const COMUN = { recintoId: null, destino: "Espacio común" };
const ADMIN = { recintoId: null, destino: "Administración" };
const GARITA = { recintoId: null, destino: "Garita acceso 1" };

export const DESTINOS_DEMO: OpcionDestino[] = [
  NORTE,
  FRIO,
  ANDES,
  CENTRAL,
  MAIPO,
  PUERTO,
  LAGO,
  COMUN,
  ADMIN,
  GARITA,
];

function r(d: OpcionDestino, montoNeto: number): RepartoGasto {
  return { ...d, montoNeto };
}

type Base = Omit<GastoContingencia, "valorIva" | "valorTotal"> & { valorIva?: number };

function g(base: Base): GastoContingencia {
  const iva =
    base.valorIva ??
    (base.tipoDocumento === "boleta_honorarios" || base.tipo === "personal"
      ? 0
      : Math.round(base.valorNeto * 0.19));
  return { ...base, valorIva: iva, valorTotal: base.valorNeto + iva };
}

const GASTOS_TEMPORAL: GastoContingencia[] = [
  // Contratistas
  g({
    id: "c1",
    tipo: "contratista",
    empresa: "Techos Ríos SpA",
    fecha: "2026-08-22",
    detalle: "Reparación techumbre y cielos Bodega Norte y Frigorífico Sur",
    cuota: { numero: 1, de: 2 },
    tipoDocumento: "factura",
    numeroDocumento: "1201",
    numeroCotizacion: "COT-88",
    montoCotizacion: 3_600_000,
    valorNeto: 1_800_000,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: true,
    repartos: [r(NORTE, 1_080_000), r(FRIO, 720_000)],
  }),
  g({
    id: "c2",
    tipo: "contratista",
    empresa: "Techos Ríos SpA",
    fecha: "2026-09-12",
    detalle: "Reparación techumbre y cielos Bodega Norte y Frigorífico Sur",
    cuota: { numero: 2, de: 2 },
    tipoDocumento: "factura",
    numeroDocumento: "1236",
    numeroCotizacion: "COT-88",
    montoCotizacion: 3_600_000,
    valorNeto: 1_800_000,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: true,
    repartos: [r(NORTE, 1_080_000), r(FRIO, 720_000)],
  }),
  g({
    id: "c3",
    tipo: "contratista",
    empresa: "Hojalatería Pérez",
    fecha: "2026-08-19",
    detalle: "Urgencia: canaleta Logística Andes",
    tipoDocumento: "boleta_honorarios",
    numeroDocumento: "BH 14",
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 1_450_000,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: false,
    repartos: [r(ANDES, 1_450_000)],
  }),
  g({
    id: "c4",
    tipo: "contratista",
    empresa: "Montajes Cordillera",
    fecha: "2026-09-03",
    detalle: "Reparación techumbre Ferretería Central, Textiles Maipo e Imprenta Puerto",
    tipoDocumento: "factura",
    numeroDocumento: "577",
    numeroCotizacion: "41",
    montoCotizacion: 2_250_000,
    valorNeto: 2_250_000,
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: true,
    repartos: [r(CENTRAL, 750_000), r(MAIPO, 750_000), r(PUERTO, 750_000)],
  }),
  g({
    id: "c5",
    tipo: "contratista",
    empresa: "Montajes Cordillera",
    fecha: "2026-10-02",
    detalle: "Techumbre Distribuidora Lago",
    tipoDocumento: "factura",
    numeroDocumento: "590",
    numeroCotizacion: "47",
    montoCotizacion: 680_000,
    valorNeto: 680_000,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: true,
    repartos: [r(LAGO, 680_000)],
  }),
  // Insumos
  g({
    id: "i1",
    tipo: "insumo",
    empresa: "Ferretería El Clavo",
    fecha: "2026-08-21",
    detalle: "Planchas de zinc y fijaciones",
    tipoDocumento: "factura",
    numeroDocumento: "92011",
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 612_000,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: false,
    repartos: [r(NORTE, 306_000), r(FRIO, 204_000), r(ANDES, 102_000)],
  }),
  g({
    id: "i2",
    tipo: "insumo",
    empresa: "Pinturas Austral",
    fecha: "2026-09-16",
    detalle: "Pintura epóxica para canaletas",
    tipoDocumento: "factura",
    numeroDocumento: "5521",
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 248_400,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: false,
    repartos: [r(CENTRAL, 124_200), r(MAIPO, 124_200)],
  }),
  g({
    id: "i3",
    tipo: "insumo",
    empresa: "Ferretería El Clavo",
    fecha: null,
    detalle: "Arena, plásticos y alargadores por la emergencia",
    tipoDocumento: "factura",
    numeroDocumento: null,
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 89_900,
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: false,
    repartos: [r(COMUN, 89_900)],
  }),
  g({
    id: "i4",
    tipo: "insumo",
    empresa: "Planchas del Sur",
    fecha: "2026-11-04",
    detalle: "Planchas para techumbre Distribuidora Lago",
    tipoDocumento: "factura",
    numeroDocumento: "2140",
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 310_000,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: false,
    repartos: [r(LAGO, 310_000)],
  }),
  // Servicios adicionales
  g({
    id: "s1",
    tipo: "servicio",
    empresa: "Limpiafosas Express",
    fecha: "2026-08-26",
    detalle: "Extracción de lodo y agua con camión",
    tipoDocumento: "factura",
    numeroDocumento: "318",
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 420_000,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: false,
    repartos: [r(COMUN, 420_000)],
  }),
  g({
    id: "s2",
    tipo: "servicio",
    empresa: "Electricidad Volta",
    fecha: "2026-08-25",
    detalle: "Revisión de cortes eléctricos en bodegas, garita y oficina",
    tipoDocumento: "factura",
    numeroDocumento: "133",
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 640_000,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: false,
    repartos: [
      r(FRIO, 160_000),
      r(PUERTO, 160_000),
      r(GARITA, 160_000),
      r(ADMIN, 160_000),
    ],
  }),
  g({
    id: "s3",
    tipo: "servicio",
    empresa: "Aseo Industrial Ñuble",
    fecha: "2026-09-10",
    detalle: "Limpieza de calles internas (lodo seco)",
    tipoDocumento: "factura",
    numeroDocumento: "47",
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 690_000,
    tieneDocumentoAdjunto: true,
    tieneCotizacionAdjunta: false,
    repartos: [r(COMUN, 690_000)],
  }),
  // Personal Bodetek (no se reparte por bodega)
  g({
    id: "p1",
    tipo: "personal",
    empresa: "Maestro A (nombre de prueba)",
    fecha: "2026-09-30",
    detalle: "Costo empresa septiembre y octubre",
    tipoDocumento: "otro",
    numeroDocumento: null,
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 2_050_000,
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: false,
    repartos: [],
  }),
  g({
    id: "p2",
    tipo: "personal",
    empresa: "Maestro B (nombre de prueba)",
    fecha: "2026-09-30",
    detalle: "Costo empresa septiembre y octubre",
    tipoDocumento: "otro",
    numeroDocumento: null,
    numeroCotizacion: null,
    montoCotizacion: null,
    valorNeto: 1_790_000,
    tieneDocumentoAdjunto: false,
    tieneCotizacionAdjunta: false,
    repartos: [],
  }),
];

export const CONTINGENCIAS_DEMO: Contingencia[] = [
  {
    id: "demo-temporal",
    // El nombre lo pone la demo con la regla automática (nombre.ts).
    nombre: "",
    subtipoId: SUB_LLUVIAS.id,
    subcategoria: SUB_LLUVIAS.nombre,
    evento: null,
    fechaInicio: "2026-08-16",
    fechaFin: "2026-08-18",
    descripcion:
      "Datos inventados. Lluvia intensa durante tres días: filtraciones en techumbres, canaletas colapsadas y cortes eléctricos.",
    aprendizajes:
      "Lo primero fue cortar la luz en las bodegas con agua y sacar el lodo de las calles.\n" +
      "Los maestros no alcanzaron para todo: conviene tener dos contratistas de techumbre acordados antes del invierno.\n" +
      "Faltó tener planchas de zinc y plásticos en bodega para la primera noche.",
    gastos: GASTOS_TEMPORAL,
  },
  {
    id: "demo-robo",
    nombre: "",
    subtipoId: SUB_ROBOS.id,
    subcategoria: SUB_ROBOS.nombre,
    evento: null,
    fechaInicio: "2025-06-03",
    fechaFin: "2025-06-03",
    descripcion: "Datos inventados. Ejemplo de una subcategoría nueva: funciona igual que Lluvias.",
    aprendizajes: "Revisar los candados de las cortinas cada tres meses.",
    gastos: [
      g({
        id: "x1",
        tipo: "servicio",
        empresa: "Cerrajería Llave Segura",
        fecha: "2025-06-03",
        detalle: "Reposición de candados y reparación de cortina",
        tipoDocumento: "factura",
        numeroDocumento: "88",
        numeroCotizacion: null,
        montoCotizacion: null,
        valorNeto: 520_000,
        tieneDocumentoAdjunto: true,
        tieneCotizacionAdjunta: false,
        repartos: [r(COMUN, 520_000)],
      }),
    ],
  },
];
