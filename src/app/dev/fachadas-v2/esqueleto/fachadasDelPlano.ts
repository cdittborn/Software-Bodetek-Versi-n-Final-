// Generado desde plano-fachadas-bodetek.json (entregado por Constanza, 2026-12-03).
// Son los únicos datos reales de la demo: las 69 fachadas del plano.
// Los m² son ESTIMADOS (largo del plano × alto supuesto), no medidos.
// La geometría (trazos) es la de src/components/fachadas/plano/geometria.ts: es idéntica.

export type TipoFachadaPlano = "Exterior" | "Interior";

export type FachadaDelPlano = {
  codigo: string;
  idPlano: string;
  sitio: number;
  unidad: string;
  numero: number;
  tipo: TipoFachadaPlano;
  hacia: string;
  m2Estimado: number;
};

export const FACHADAS_DEL_PLANO: FachadaDelPlano[] = [
  { codigo: "F-01", idPlano: "s1-bodega-1a-f1", sitio: 1, unidad: "Bodega 1A", numero: 1, tipo: "Exterior", hacia: "Calle Iquique", m2Estimado: 192 },
  { codigo: "F-02", idPlano: "s1-bodega-1a-f2", sitio: 1, unidad: "Bodega 1A", numero: 2, tipo: "Exterior", hacia: "Calle Víctor Jara", m2Estimado: 189 },
  { codigo: "F-03", idPlano: "s1-bodega-1b-f1", sitio: 1, unidad: "Bodega 1B", numero: 1, tipo: "Exterior", hacia: "Calle Iquique", m2Estimado: 145 },
  { codigo: "F-04", idPlano: "s1-bodega-1b-f2", sitio: 1, unidad: "Bodega 1B", numero: 2, tipo: "Interior", hacia: "andenes", m2Estimado: 66 },
  { codigo: "F-05", idPlano: "s1-bodega-4a-f1", sitio: 1, unidad: "Bodega 4A", numero: 1, tipo: "Exterior", hacia: "Calle Iquique", m2Estimado: 215 },
  { codigo: "F-06", idPlano: "s1-bodega-4b-f1", sitio: 1, unidad: "Bodega 4B", numero: 1, tipo: "Exterior", hacia: "Calle Iquique", m2Estimado: 185 },
  { codigo: "F-07", idPlano: "s1-bodega-4b-f2", sitio: 1, unidad: "Bodega 4B", numero: 2, tipo: "Interior", hacia: "circulación Sitio 1", m2Estimado: 189 },
  { codigo: "F-08", idPlano: "s1-bodega-4b-f3", sitio: 1, unidad: "Bodega 4B", numero: 3, tipo: "Interior", hacia: "andenes", m2Estimado: 64 },
  { codigo: "F-09", idPlano: "s1-bodega-2a-f1", sitio: 1, unidad: "Bodega 2A", numero: 1, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 120 },
  { codigo: "F-10", idPlano: "s1-bodega-2a-f2", sitio: 1, unidad: "Bodega 2A", numero: 2, tipo: "Exterior", hacia: "Calle Víctor Jara", m2Estimado: 200 },
  { codigo: "F-11", idPlano: "s1-bodega-2b-f1", sitio: 1, unidad: "Bodega 2B", numero: 1, tipo: "Interior", hacia: "andenes", m2Estimado: 200 },
  { codigo: "F-12", idPlano: "s1-bodega-2b-f2", sitio: 1, unidad: "Bodega 2B", numero: 2, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 124 },
  { codigo: "F-13", idPlano: "s1-bodega-3a-f1", sitio: 1, unidad: "Bodega 3A", numero: 1, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 120 },
  { codigo: "F-14", idPlano: "s1-bodega-3a-f2", sitio: 1, unidad: "Bodega 3A", numero: 2, tipo: "Interior", hacia: "andenes", m2Estimado: 200 },
  { codigo: "F-15", idPlano: "s1-bodega-3b2-f1", sitio: 1, unidad: "Bodega 3B2", numero: 1, tipo: "Interior", hacia: "andenes", m2Estimado: 99 },
  { codigo: "F-16", idPlano: "s1-bodega-3b1-f1", sitio: 1, unidad: "Bodega 3B1", numero: 1, tipo: "Interior", hacia: "andenes", m2Estimado: 100 },
  { codigo: "F-17", idPlano: "s1-bodega-3b1-f2", sitio: 1, unidad: "Bodega 3B1", numero: 2, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 125 },
  { codigo: "F-18", idPlano: "s1-bodega-5-f1", sitio: 1, unidad: "Bodega 5", numero: 1, tipo: "Interior", hacia: "circulación Sitio 1", m2Estimado: 200 },
  { codigo: "F-19", idPlano: "s1-bodega-5-f2", sitio: 1, unidad: "Bodega 5", numero: 2, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 118 },
  { codigo: "F-20", idPlano: "s1-bodega-5-f3", sitio: 1, unidad: "Bodega 5", numero: 3, tipo: "Interior", hacia: "andenes", m2Estimado: 200 },
  { codigo: "F-21", idPlano: "s1-local-1-f1", sitio: 1, unidad: "Local 1", numero: 1, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 88 },
  { codigo: "F-22", idPlano: "s1-local-1-f2", sitio: 1, unidad: "Local 1", numero: 2, tipo: "Interior", hacia: "corredor cubierto", m2Estimado: 88 },
  { codigo: "F-23", idPlano: "s1-local-1-f3", sitio: 1, unidad: "Local 1", numero: 3, tipo: "Exterior", hacia: "Calle Víctor Jara", m2Estimado: 105 },
  { codigo: "F-24", idPlano: "s1-local-2-3-f1", sitio: 1, unidad: "Local 2 y 3", numero: 1, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 133 },
  { codigo: "F-25", idPlano: "s1-local-2-3-f2", sitio: 1, unidad: "Local 2 y 3", numero: 2, tipo: "Interior", hacia: "corredor cubierto", m2Estimado: 133 },
  { codigo: "F-26", idPlano: "s1-local-4-f1", sitio: 1, unidad: "Local 4", numero: 1, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 91 },
  { codigo: "F-27", idPlano: "s1-local-4-f2", sitio: 1, unidad: "Local 4", numero: 2, tipo: "Interior", hacia: "corredor cubierto", m2Estimado: 91 },
  { codigo: "F-28", idPlano: "s1-local-5-f1", sitio: 1, unidad: "Local 5", numero: 1, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 44 },
  { codigo: "F-29", idPlano: "s1-local-5-f2", sitio: 1, unidad: "Local 5", numero: 2, tipo: "Interior", hacia: "corredor cubierto", m2Estimado: 44 },
  { codigo: "F-30", idPlano: "s1-local-6-f1", sitio: 1, unidad: "Local 6", numero: 1, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 36 },
  { codigo: "F-31", idPlano: "s1-locales-6-7-f1", sitio: 1, unidad: "Local 6 + Local 7", numero: 1, tipo: "Interior", hacia: "pasillo", m2Estimado: 186 },
  { codigo: "F-32", idPlano: "s1-local-6-f2", sitio: 1, unidad: "Local 6", numero: 2, tipo: "Interior", hacia: "corredor cubierto", m2Estimado: 86 },
  { codigo: "F-33", idPlano: "s1-local-7-f1", sitio: 1, unidad: "Local 7", numero: 1, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 92 },
  { codigo: "F-34", idPlano: "s1-local-7-f2", sitio: 1, unidad: "Local 7", numero: 2, tipo: "Interior", hacia: "acceso principal", m2Estimado: 105 },
  { codigo: "F-35", idPlano: "s1-local-7-f3", sitio: 1, unidad: "Local 7", numero: 3, tipo: "Interior", hacia: "corredor cubierto", m2Estimado: 92 },
  { codigo: "F-36", idPlano: "s1-acceso-f1", sitio: 1, unidad: "Acceso principal", numero: 1, tipo: "Exterior", hacia: "Calle Iquique", m2Estimado: 53 },
  { codigo: "F-37", idPlano: "s1-comedor-f1", sitio: 1, unidad: "Comedor", numero: 1, tipo: "Interior", hacia: "calle interior Sitio 1", m2Estimado: 51 },
  { codigo: "F-38", idPlano: "s1-taller-maestros-f1", sitio: 1, unidad: "Taller de maestros", numero: 1, tipo: "Interior", hacia: "acceso principal", m2Estimado: 66 },
  { codigo: "F-39", idPlano: "s1-banos-comunes-f1", sitio: 1, unidad: "Baños comunes", numero: 1, tipo: "Interior", hacia: "acceso principal", m2Estimado: 80 },
  { codigo: "F-40", idPlano: "s2-frente-iquique-f1", sitio: 2, unidad: "Bodegas S-5 a S-1", numero: 1, tipo: "Exterior", hacia: "Calle Iquique", m2Estimado: 508 },
  { codigo: "F-41", idPlano: "s2-bodega-s5-f1", sitio: 2, unidad: "Bodega S-5", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 102 },
  { codigo: "F-42", idPlano: "s2-bodega-s5-f2", sitio: 2, unidad: "Bodega S-5", numero: 2, tipo: "Interior", hacia: "acceso principal", m2Estimado: 86 },
  { codigo: "F-43", idPlano: "s2-bodega-s4-f1", sitio: 2, unidad: "Bodega S-4", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 111 },
  { codigo: "F-44", idPlano: "s2-bodega-s3-f1", sitio: 2, unidad: "Bodega S-3", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 69 },
  { codigo: "F-45", idPlano: "s2-bodega-s3-f2", sitio: 2, unidad: "Bodega S-3", numero: 2, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 51 },
  { codigo: "F-46", idPlano: "s2-bodega-s3-f3", sitio: 2, unidad: "Bodega S-3", numero: 3, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 66 },
  { codigo: "F-47", idPlano: "s2-bodega-s2-f1", sitio: 2, unidad: "Bodega S-2", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 64 },
  { codigo: "F-48", idPlano: "s2-bodega-s1-f1", sitio: 2, unidad: "Bodega S-1", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 266 },
  { codigo: "F-49", idPlano: "s2-bodega-s6-f1", sitio: 2, unidad: "Bodega S-6", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 78 },
  { codigo: "F-50", idPlano: "s2-bodega-s6-f2", sitio: 2, unidad: "Bodega S-6", numero: 2, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 76 },
  { codigo: "F-51", idPlano: "s2-recinto-4-f1", sitio: 2, unidad: "Recinto 4", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 209 },
  { codigo: "F-52", idPlano: "s2-oficina-10-f1", sitio: 2, unidad: "Of. 10", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 24 },
  { codigo: "F-53", idPlano: "s2-oficina-10-f2", sitio: 2, unidad: "Of. 10", numero: 2, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 51 },
  { codigo: "F-54", idPlano: "s2-bodega-6-f1", sitio: 2, unidad: "Bodega 6", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 33 },
  { codigo: "F-55", idPlano: "s2-bodega-6-f2", sitio: 2, unidad: "Bodega 6", numero: 2, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 167 },
  { codigo: "F-56", idPlano: "s2-local-1-2-f1", sitio: 2, unidad: "Local 1 y 2", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 21 },
  { codigo: "F-57", idPlano: "s2-locales-1-2-3-f1", sitio: 2, unidad: "Local 1 y 2 + Local 3", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 108 },
  { codigo: "F-58", idPlano: "s2-local-1-2-f2", sitio: 2, unidad: "Local 1 y 2", numero: 2, tipo: "Exterior", hacia: "Av. Edmundo Pérez Zujovic", m2Estimado: 137 },
  { codigo: "F-59", idPlano: "s2-local-1-2-f3", sitio: 2, unidad: "Local 1 y 2", numero: 3, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 116 },
  { codigo: "F-60", idPlano: "s2-local-3-f1", sitio: 2, unidad: "Local 3", numero: 1, tipo: "Exterior", hacia: "Av. Edmundo Pérez Zujovic", m2Estimado: 65 },
  { codigo: "F-61", idPlano: "s2-locales-4-5-f1", sitio: 2, unidad: "Local 4 + Local 5", numero: 1, tipo: "Exterior", hacia: "Calle Huasco", m2Estimado: 133 },
  { codigo: "F-62", idPlano: "s2-local-4-f1", sitio: 2, unidad: "Local 4", numero: 1, tipo: "Exterior", hacia: "Av. Edmundo Pérez Zujovic", m2Estimado: 63 },
  { codigo: "F-63", idPlano: "s2-local-5-f1", sitio: 2, unidad: "Local 5", numero: 1, tipo: "Exterior", hacia: "Av. Edmundo Pérez Zujovic", m2Estimado: 67 },
  { codigo: "F-64", idPlano: "s2-cierre-huasco-f1", sitio: 2, unidad: "Cierre Calle Huasco", numero: 1, tipo: "Exterior", hacia: "Calle Huasco", m2Estimado: 94 },
  { codigo: "F-65", idPlano: "s2-cierre-huasco-f2", sitio: 2, unidad: "Cierre Calle Huasco", numero: 2, tipo: "Exterior", hacia: "Calle Huasco", m2Estimado: 38 },
  { codigo: "F-66", idPlano: "s2-cierre-huasco-f3", sitio: 2, unidad: "Cierre Calle Huasco", numero: 3, tipo: "Exterior", hacia: "Calle Huasco", m2Estimado: 39 },
  { codigo: "F-67", idPlano: "s2-cierre-huasco-f4", sitio: 2, unidad: "Cierre Calle Huasco", numero: 4, tipo: "Exterior", hacia: "Calle Huasco", m2Estimado: 58 },
  { codigo: "F-68", idPlano: "s2-bodega-maestros-f1", sitio: 2, unidad: "Bodega de maestros", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 53 },
  { codigo: "F-69", idPlano: "s2-oficina-admin-f1", sitio: 2, unidad: "Oficina administración", numero: 1, tipo: "Interior", hacia: "circulación Sitio 2", m2Estimado: 67 },
];
