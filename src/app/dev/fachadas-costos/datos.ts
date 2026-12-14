/**
 * Datos INVENTADOS para la demo de costos de Fachadas (/dev/fachadas-costos).
 * Imitan la forma de la planilla de Pablo (FACHADAS.xlsx), sin sus datos reales:
 *   - dos facturas de 50% de un mismo servicio (F-01, F-03);
 *   - una factura de materiales repartida en 3 partes iguales (F-12, F-14, F-18);
 *   - una factura con la mitad "Fuera de Fachadas" (garita y muro perimetral, F-01);
 *   - m² trabajados distintos de la fachada (F-10, andén: 361,5 m²);
 *   - un trabajo sin cotización (F-18) y uno en proceso sin factura (F-22);
 *   - hojalatería como "Proveedores" (F-05);
 *   - un trabajo de maestros Bodetek con remuneración por horas (F-20);
 *   - una factura subida en dos intervenciones con el monto completo (aviso de posible repetida).
 * Solo las 69 fachadas del plano son reales (códigos y m² estimados).
 */

import { FACHADAS_DEL_PLANO } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import type { DocumentoCosto } from "@/lib/fachadas/vista/costos";
import { asignarTitulos, type FachadaVista, type IntervencionDemo, type Orientacion } from "@/lib/fachadas/vista/logica";
import {
  MAESTRO_REMUNERACION_ANTIGUA,
  type DatosCostos,
  type HorasIntervencion,
  type Maestro,
  type RemuneracionMes,
  type RepartoDocumento,
} from "@/lib/fachadas/vista/planillaCostos";

export const HOY_DEMO = "2026-12-10";

export const PROVEEDORES_DEMO: { id: string; nombre: string }[] = [
  { id: "p-serv1", nombre: "Servicios Fachada Uno (demo)" },
  { id: "p-serv2", nombre: "Industrial Norte (demo)" },
  { id: "p-serv3", nombre: "Mantenciones RyS (demo)" },
  { id: "p-pint", nombre: "Pinturas Arcoíris (demo)" },
  { id: "p-ferr", nombre: "Ferretería El Perno (demo)" },
  { id: "p-met", nombre: "Metales del Sur (demo)" },
  { id: "p-hoja", nombre: "Hojalatería Andina (demo)" },
];

const EXTRA: Record<string, { empresa: string; orientacion: Orientacion; anden?: boolean }> = {
  "F-01": { empresa: "Logística Andes", orientacion: "oriente" },
  "F-03": { empresa: "Frigorífico Pacífico", orientacion: "oriente" },
  "F-05": { empresa: "Químicos del Norte", orientacion: "sur" },
  "F-10": { empresa: "Frigorífico Pacífico / Logística Andes", orientacion: "oriente", anden: true },
  "F-12": { empresa: "Laboratorio Vértice", orientacion: "norte" },
  "F-14": { empresa: "Válvulas Centro", orientacion: "norte" },
  "F-18": { empresa: "Explosivos Delta", orientacion: "norte" },
  "F-20": { empresa: "Arquitectura Molde", orientacion: "sur" },
  "F-22": { empresa: "Fluidos Sur", orientacion: "sur" },
  "F-25": { empresa: "Condominio Baños", orientacion: "poniente" },
  "F-30": { empresa: "Transportes Faro", orientacion: "poniente" },
  "F-33": { empresa: "Distribuidora Polar", orientacion: "poniente" },
};

export const FACHADAS_DEMO: FachadaVista[] = asignarTitulos(
  FACHADAS_DEL_PLANO.map((f) => {
    const e = EXTRA[f.codigo];
    if (!e) return { ...f };
    return {
      ...f,
      orientacion: e.orientacion,
      daAAnden: e.anden ?? false,
      empresas: [{ recintoId: `r-${f.codigo}`, recinto: f.unidad, empresa: e.empresa }],
    };
  }),
);

function int(p: Partial<IntervencionDemo> & Pick<IntervencionDemo, "id" | "codigo" | "fechaInicio">): IntervencionDemo {
  return {
    origen: "registrada",
    hecha: false,
    tipos: ["limpieza", "pintura"],
    fechaTermino: null,
    ejecutor: "proveedor_externo",
    costoManoObra: 0,
    costoMateriales: 0,
    nota: "",
    proveedorId: null,
    m2Trabajados: null,
    ...p,
  };
}

export const INTERVENCIONES_DEMO: IntervencionDemo[] = [
  int({ id: "i1", codigo: "F-01", fechaInicio: "2026-09-21", fechaTermino: "2026-09-30", proveedorId: "p-serv1" }),
  int({ id: "i2", codigo: "F-03", fechaInicio: "2026-10-09", fechaTermino: "2026-10-23", proveedorId: "p-serv1" }),
  int({
    id: "i3",
    codigo: "F-05",
    tipos: ["reparacion", "pintura", "hojalateria"],
    fechaInicio: "2026-10-26",
    fechaTermino: "2026-11-12",
    proveedorId: "p-serv1",
    proveedorHojalateriaId: "p-hoja",
  }),
  int({
    id: "i4",
    codigo: "F-10",
    tipos: ["reparacion", "pintura"],
    fechaInicio: "2026-11-13",
    fechaTermino: "2026-11-18",
    proveedorId: "p-serv1",
    m2Trabajados: 361.5,
    nota: "Andén completo: 112 + 112 + 100 + 15 + 15 + 7,5 m².",
  }),
  int({
    id: "i5",
    codigo: "F-12",
    fechaInicio: "2026-11-16",
    fechaTermino: "2026-11-27",
    proveedorId: "p-serv2",
    nota: "La empresa que cotizó no pudo facturar; facturó desde otra empresa.",
  }),
  int({ id: "i6", codigo: "F-14", fechaInicio: "2026-11-24", fechaTermino: "2026-11-27", proveedorId: "p-serv2" }),
  int({ id: "i7", codigo: "F-18", fechaInicio: "2026-11-27", fechaTermino: "2026-11-28", proveedorId: "p-serv3" }),
  int({
    id: "i8",
    codigo: "F-20",
    tipos: ["limpieza"],
    fechaInicio: "2026-11-18",
    fechaTermino: "2026-11-26",
    ejecutor: "maestros_bodetek",
    nota: "Hecho por maestros Bodetek.",
  }),
  int({ id: "i9", codigo: "F-22", fechaInicio: "2026-11-27", fechaTermino: null, proveedorId: "p-serv1" }),
  int({
    id: "i10",
    codigo: "F-25",
    origen: "programada",
    fechaInicio: "2026-12-14",
    fechaTermino: "2026-12-18",
    proveedorId: "p-serv3",
    costoManoObra: 900_000,
    costoMateriales: 200_000,
  }),
  int({
    id: "i11",
    codigo: "F-30",
    tipos: ["limpieza"],
    fechaInicio: "2026-08-10",
    fechaTermino: "2026-08-12",
    ejecutor: "maestros_bodetek",
    costoMateriales: 45_000,
    nota: "Sin facturas: costo escrito a mano (estimado).",
  }),
  int({ id: "i12", codigo: "F-33", tipos: ["reparacion"], fechaInicio: "2026-10-28", fechaTermino: "2026-10-30", proveedorId: "p-serv3" }),
];

let n = 0;
function doc(
  p: Partial<DocumentoCosto> & Pick<DocumentoCosto, "intervencionId" | "tipo" | "categoria" | "valorNeto" | "numero" | "proveedorId">,
): DocumentoCosto {
  n += 1;
  return {
    id: `d${n}`,
    estado: p.tipo === "cotizacion" ? "aprobada" : "pagada",
    fecha: null,
    nombre: `${p.tipo === "cotizacion" ? "Cotización" : "Factura"} ${p.numero ?? ""}.pdf`,
    url: "#",
    nota: null,
    ...p,
  };
}

const mo = "mano_de_obra" as const;
const mat = "materiales" as const;

export const DOCUMENTOS_DEMO: DocumentoCosto[] = [
  // F-01: cotización y dos facturas de 50%.
  doc({ intervencionId: "i1", tipo: "cotizacion", categoria: mo, numero: "31", valorNeto: 1_720_000, proveedorId: "p-serv1", fecha: "2026-09-15" }),
  doc({ intervencionId: "i1", tipo: "factura", categoria: mo, numero: "11", valorNeto: 860_000, proveedorId: "p-serv1", fecha: "2026-09-22", nota: "50% al inicio" }),
  doc({ intervencionId: "i1", tipo: "factura", categoria: mo, numero: "14", valorNeto: 860_000, proveedorId: "p-serv1", fecha: "2026-09-30", nota: "50% al término" }),
  // F-01: materiales; la 817894 se comparte con garita y muro (mitad fuera de Fachadas, ver repartos).
  doc({ intervencionId: "i1", tipo: "factura", categoria: mat, numero: "817894", valorNeto: 715_475, proveedorId: "p-pint", fecha: "2026-09-20", nota: "Pintura e insumos" }),
  doc({ intervencionId: "i1", tipo: "factura", categoria: mat, numero: "2083", valorNeto: 228_000, proveedorId: "p-met", fecha: "2026-09-24", nota: "3 planchas PV4 para portón" }),
  // F-03
  doc({ intervencionId: "i2", tipo: "cotizacion", categoria: mo, numero: "41", valorNeto: 2_100_000, proveedorId: "p-serv1", fecha: "2026-10-01" }),
  doc({ intervencionId: "i2", tipo: "factura", categoria: mo, numero: "17", valorNeto: 1_050_000, proveedorId: "p-serv1", fecha: "2026-10-10", nota: "50% al inicio" }),
  doc({ intervencionId: "i2", tipo: "factura", categoria: mo, numero: "23", valorNeto: 1_050_000, proveedorId: "p-serv1", fecha: "2026-10-23", nota: "50% al término" }),
  doc({ intervencionId: "i2", tipo: "factura", categoria: mat, numero: "820459", valorNeto: 379_386, proveedorId: "p-pint", fecha: "2026-10-08", nota: "Pintura e insumos" }),
  // F-05: servicio, hojalatería (cuenta como Proveedores) y cuatro facturas de materiales.
  doc({ intervencionId: "i3", tipo: "cotizacion", categoria: mo, numero: "53", valorNeto: 2_385_600, proveedorId: "p-serv1", fecha: "2026-10-20" }),
  doc({ intervencionId: "i3", tipo: "factura", categoria: mo, numero: "30", valorNeto: 2_385_000, proveedorId: "p-serv1", fecha: "2026-11-12" }),
  doc({ intervencionId: "i3", tipo: "factura", categoria: "hojalateria", numero: "501", valorNeto: 320_000, proveedorId: "p-hoja", fecha: "2026-11-05", nota: "Cambio de bajadas de agua" }),
  doc({ intervencionId: "i3", tipo: "factura", categoria: mat, numero: "93742", valorNeto: 143_550, proveedorId: "p-ferr", fecha: "2026-10-27", nota: "Planchas de zinc para superficie metálica" }),
  doc({ intervencionId: "i3", tipo: "factura", categoria: mat, numero: "93860", valorNeto: 18_800, proveedorId: "p-ferr", fecha: "2026-10-28", nota: "Tornillos" }),
  doc({ intervencionId: "i3", tipo: "factura", categoria: mat, numero: "823144", valorNeto: 132_201, proveedorId: "p-pint", fecha: "2026-10-29", nota: "Pinturas e insumos" }),
  doc({ intervencionId: "i3", tipo: "factura", categoria: mat, numero: "2112", valorNeto: 560_000, proveedorId: "p-met", fecha: "2026-10-30", nota: "Plancha especial zincalum 3 m (10 unidades)" }),
  // F-10 andén: m² trabajados 361,5.
  doc({ intervencionId: "i4", tipo: "cotizacion", categoria: mo, numero: "36", valorNeto: 3_079_980, proveedorId: "p-serv1", fecha: "2026-11-10" }),
  doc({ intervencionId: "i4", tipo: "factura", categoria: mo, numero: "33", valorNeto: 3_079_980, proveedorId: "p-serv1", fecha: "2026-11-18" }),
  doc({ intervencionId: "i4", tipo: "factura", categoria: mat, numero: "92537", valorNeto: 45_220, proveedorId: "p-ferr", fecha: "2026-11-13", nota: "Terciado estructural para tabique" }),
  doc({ intervencionId: "i4", tipo: "factura", categoria: mat, numero: "825722", valorNeto: 376_398, proveedorId: "p-pint", fecha: "2026-11-14", nota: "Pinturas e insumos" }),
  // F-12, F-14, F-18: la 825723 se reparte en 3 partes iguales (está subida en F-12).
  doc({ intervencionId: "i5", tipo: "cotizacion", categoria: mo, numero: "WIS-034", valorNeto: 1_476_000, proveedorId: "p-serv2", fecha: "2026-11-10" }),
  doc({ intervencionId: "i5", tipo: "factura", categoria: mo, numero: "40", valorNeto: 1_476_000, proveedorId: "p-serv2", fecha: "2026-11-27" }),
  doc({ intervencionId: "i5", tipo: "factura", categoria: mat, numero: "94352", valorNeto: 50_645, proveedorId: "p-ferr", fecha: "2026-11-16", nota: "Insumos de limpieza y preparación de superficie" }),
  doc({ intervencionId: "i5", tipo: "factura", categoria: mat, numero: "94503", valorNeto: 30_535, proveedorId: "p-ferr", fecha: "2026-11-17", nota: "Brochas, guantes, trapos" }),
  doc({ intervencionId: "i5", tipo: "factura", categoria: mat, numero: "825723", valorNeto: 448_984, proveedorId: "p-pint", fecha: "2026-11-16", nota: "Pinturas e insumos para F-12, F-14 y F-18" }),
  doc({ intervencionId: "i6", tipo: "cotizacion", categoria: mo, numero: "WIS-033", valorNeto: 901_800, proveedorId: "p-serv2", fecha: "2026-11-10" }),
  doc({ intervencionId: "i6", tipo: "factura", categoria: mo, numero: "38", valorNeto: 901_800, proveedorId: "p-serv2", fecha: "2026-11-27" }),
  // F-18: sin cotización (pendiente), con factura.
  doc({ intervencionId: "i7", tipo: "factura", categoria: mo, numero: "715", valorNeto: 1_143_000, proveedorId: "p-serv3", fecha: "2026-11-28" }),
  // F-20: maestros Bodetek, solo materiales.
  doc({ intervencionId: "i8", tipo: "factura", categoria: mat, numero: "825720", valorNeto: 81_891, proveedorId: "p-pint", fecha: "2026-11-18", nota: "Pintura e insumos" }),
  // F-22: en proceso, cotización sin factura.
  doc({ intervencionId: "i9", tipo: "cotizacion", categoria: mo, numero: "58", valorNeto: 2_556_000, proveedorId: "p-serv1", fecha: "2026-11-20" }),
  // F-33: la 93742 subida otra vez con el monto completo (aviso de posible repetida).
  doc({ intervencionId: "i12", tipo: "factura", categoria: mat, numero: "93742", valorNeto: 143_550, proveedorId: "p-ferr", fecha: "2026-10-27", nota: "Planchas de zinc" }),
  doc({ intervencionId: "i12", tipo: "factura", categoria: mo, numero: "702", valorNeto: 380_000, proveedorId: "p-serv3", fecha: "2026-10-30" }),
];

function idDoc(numero: string): string {
  const d = DOCUMENTOS_DEMO.find((x) => x.numero === numero);
  if (!d) throw new Error(`Documento demo ${numero} no existe`);
  return d.id;
}

export const REPARTOS_DEMO: RepartoDocumento[] = [
  { id: "r1", documentoId: idDoc("817894"), intervencionId: "i1", detalleFuera: null, montoNeto: 357_738 },
  { id: "r2", documentoId: idDoc("817894"), intervencionId: null, detalleFuera: "Garita principal y muro perimetral", montoNeto: 357_737 },
  { id: "r3", documentoId: idDoc("825723"), intervencionId: "i5", detalleFuera: null, montoNeto: 149_662 },
  { id: "r4", documentoId: idDoc("825723"), intervencionId: "i6", detalleFuera: null, montoNeto: 149_661 },
  { id: "r5", documentoId: idDoc("825723"), intervencionId: "i7", detalleFuera: null, montoNeto: 149_661 },
];

/** Maestros inventados. Las remuneraciones de abajo son mensuales (antiguas), copiadas como su "maestro". */
export const MAESTROS_DEMO: Maestro[] = [
  { id: "ma-antigua", nombre: MAESTRO_REMUNERACION_ANTIGUA, activo: true },
  { id: "ma-1", nombre: "Juan Soto (demo)", activo: true },
];

export const REMUNERACIONES_DEMO: RemuneracionMes[] = [
  { id: "rm-10", mes: "2026-10", montoTotal: 3_900_000, horasTotales: 704, nota: "2 maestros", maestroId: "ma-antigua" },
  { id: "rm-11", mes: "2026-11", montoTotal: 4_000_000, horasTotales: 720, nota: "2 maestros", maestroId: "ma-antigua" },
  { id: "rm-12", mes: "2026-12", montoTotal: 4_100_000, horasTotales: 704, nota: null, maestroId: "ma-antigua" },
];

export const HORAS_DEMO: HorasIntervencion[] = [
  { id: "h1", remuneracionId: "rm-10", intervencionId: "i3", horas: 24 },
  { id: "h2", remuneracionId: "rm-11", intervencionId: "i8", horas: 60 },
  { id: "h3", remuneracionId: "rm-11", intervencionId: "i5", horas: 16 },
  { id: "h4", remuneracionId: "rm-11", intervencionId: "i6", horas: 8 },
  { id: "h5", remuneracionId: "rm-12", intervencionId: "i9", horas: 24 },
];

export function datosDemoCostos(): DatosCostos {
  return {
    fachadas: FACHADAS_DEMO,
    intervenciones: INTERVENCIONES_DEMO,
    documentosCosto: DOCUMENTOS_DEMO,
    repartos: REPARTOS_DEMO,
    remuneraciones: REMUNERACIONES_DEMO,
    horas: HORAS_DEMO,
    maestros: MAESTROS_DEMO,
  };
}
