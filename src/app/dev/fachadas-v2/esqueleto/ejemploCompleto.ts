/**
 * "Cargar ejemplo completo": datos INVENTADOS para ver el módulo lleno.
 * Solo viven en la pestaña del navegador (se borran al recargar). No van a la base.
 *
 * Reparto buscado (el estado igual lo calcula el sistema a partir de estos datos):
 * 20 Al día · 5 En ejecución · 4 Programadas · 38 Requiere trabajo · 2 Sin evaluar.
 * Las fechas son relativas a hoy y las pasadas no son anteriores al 1 jul 2026.
 */

import { FACHADAS_DEL_PLANO, type FachadaDelPlano } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import { sumarDias } from "@/app/dev/fachadas-v2/esqueleto/calendario";
import { TIPO_DEMO_LABEL } from "@/app/dev/fachadas-v2/esqueleto/logica";
import type {
  ArchivoDemo,
  EjecutorDemo,
  EvaluacionDemo,
  IntervencionDemo,
  OrigenIntervencion,
  TipoDemo,
} from "@/app/dev/fachadas-v2/esqueleto/logica";

export const REPARTO_EJEMPLO = {
  al_dia: 20,
  en_ejecucion: 5,
  programada: 4,
  requiere_trabajo: 38,
  sin_evaluar: 2,
} as const;

export const INICIO_EJEMPLO = "2026-07-01";

export type DocumentoEjemplo = { id: string; codigo: string; nombre: string; texto: string; fecha: string };

export type EjemploCompleto = {
  intervenciones: IntervencionDemo[];
  evaluaciones: Record<string, EvaluacionDemo>;
  archivos: ArchivoDemo[];
  documentos: DocumentoEjemplo[];
};

/** Generador pseudoaleatorio con semilla: el mismo ejemplo cada vez. */
function azar(semilla: number) {
  let s = semilla >>> 0;
  const siguiente = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const entero = (min: number, max: number) => min + Math.floor(siguiente() * (max - min + 1));
  const uno = <T,>(lista: readonly T[]): T => lista[Math.floor(siguiente() * lista.length)];
  return { siguiente, entero, uno };
}

const NOTAS: Record<TipoDemo, string[]> = {
  limpieza: [
    "Hidrolavado completo y retiro de hongos.",
    "Limpieza de manchas de óxido y polvo.",
    "Hidrolavado de muro y portón.",
  ],
  reparacion: [
    "Sellado de grietas y reparación de estuco.",
    "Cambio de planchas dañadas.",
    "Reparación de fisuras sobre el portón.",
  ],
  pintura: [
    "Dos manos de látex exterior.",
    "Pintura de muro y portón, color corporativo.",
    "Repintado completo tras la reparación.",
  ],
  hojalateria: [
    "Cambio de canaleta y forros.",
    "Reparación de bajadas de agua.",
    "Hojalatería de cumbrera y forros.",
  ],
};

/** Costo por m² aproximado [mano de obra, materiales] y topes. */
const COSTO: Record<TipoDemo, { mo: number; mat: number; min: [number, number]; max: [number, number] }> = {
  limpieza: { mo: 1_100, mat: 220, min: [90_000, 15_000], max: [450_000, 90_000] },
  reparacion: { mo: 2_600, mat: 1_300, min: [180_000, 60_000], max: [1_200_000, 600_000] },
  pintura: { mo: 5_200, mat: 2_800, min: [350_000, 180_000], max: [2_800_000, 1_500_000] },
  hojalateria: { mo: 0, mat: 0, min: [250_000, 120_000], max: [900_000, 450_000] },
};

function redondear(valor: number): number {
  return Math.round(valor / 5_000) * 5_000;
}

export function ejemploCompletoDemo(hoy: string): EjemploCompleto {
  const r = azar(20261203);
  let n = 0;
  const id = (prefijo: string) => `${prefijo}-${++n}`;

  /** Fecha pasada al azar entre `desde` y `hasta` días antes de hoy, nunca antes del 1 jul 2026. */
  const pasado = (desde: number, hasta: number) => {
    const fecha = sumarDias(hoy, -r.entero(hasta, desde));
    return fecha < INICIO_EJEMPLO && sumarDias(hoy, -hasta) >= INICIO_EJEMPLO ? INICIO_EJEMPLO : fecha;
  };

  function costos(tipos: TipoDemo[], m2: number, ejecutor: EjecutorDemo) {
    let mo = 0;
    let mat = 0;
    for (const tipo of tipos) {
      const c = COSTO[tipo];
      const factor = 0.85 + r.siguiente() * 0.3;
      const baseMo = tipo === "hojalateria" ? r.entero(c.min[0], c.max[0]) : m2 * c.mo * factor;
      const baseMat = tipo === "hojalateria" ? r.entero(c.min[1], c.max[1]) : m2 * c.mat * factor;
      mo += Math.min(c.max[0], Math.max(c.min[0], baseMo)) * (ejecutor === "proveedor_externo" ? 1.25 : 1);
      mat += Math.min(c.max[1], Math.max(c.min[1], baseMat));
    }
    return { costoManoObra: redondear(mo), costoMateriales: redondear(mat) };
  }

  const intervenciones: IntervencionDemo[] = [];
  function agregar(
    f: FachadaDelPlano,
    tipos: TipoDemo[],
    fechaInicio: string,
    fechaTermino: string | null,
    origen: OrigenIntervencion,
    hecha = false,
  ) {
    const ejecutor = r.uno(["maestros_bodetek", "proveedor_externo"] as const);
    intervenciones.push({
      id: id("ec"),
      codigo: f.codigo,
      origen,
      hecha,
      tipos,
      fechaInicio,
      fechaTermino,
      ejecutor,
      ...costos(tipos, f.m2Estimado, ejecutor),
      nota: `${r.uno(NOTAS[tipos[0]])} (ejemplo)`,
    });
  }
  /** Trabajo terminado, de 1 a 4 días. `programadaHecha`: se agendó antes y luego se marcó como hecha. */
  const terminado = (f: FachadaDelPlano, tipos: TipoDemo[], desde: number, hasta: number, programadaHecha = false) => {
    const inicio = pasado(desde, hasta);
    const termino = sumarDias(inicio, r.entero(0, 3));
    const fin = termino > sumarDias(hoy, -1) ? sumarDias(hoy, -1) : termino;
    agregar(f, tipos, inicio, fin, programadaHecha ? "programada" : "registrada", programadaHecha);
  };
  /** Trabajo agendado entre `desde` y `hasta` días desde hoy, de 1 a 5 días. */
  const futuro = (f: FachadaDelPlano, tipos: TipoDemo[], desde: number, hasta: number) => {
    const inicio = sumarDias(hoy, r.entero(desde, hasta));
    agregar(f, tipos, inicio, sumarDias(inicio, r.entero(0, 4)), "programada");
  };

  // Reparto: barajar con semilla y cortar por estado.
  const barajadas = [...FACHADAS_DEL_PLANO];
  for (let i = barajadas.length - 1; i > 0; i -= 1) {
    const j = Math.floor(r.siguiente() * (i + 1));
    [barajadas[i], barajadas[j]] = [barajadas[j], barajadas[i]];
  }
  let corte = 0;
  const tomar = (cantidad: number) => barajadas.slice(corte, (corte += cantidad));
  const grupos = {
    al_dia: tomar(REPARTO_EJEMPLO.al_dia),
    en_ejecucion: tomar(REPARTO_EJEMPLO.en_ejecucion),
    programada: tomar(REPARTO_EJEMPLO.programada),
    requiere_trabajo: tomar(REPARTO_EJEMPLO.requiere_trabajo),
    sin_evaluar: tomar(REPARTO_EJEMPLO.sin_evaluar),
  };

  const evaluaciones: Record<string, EvaluacionDemo> = {};
  const evaluar = (f: FachadaDelPlano, datos: Partial<EvaluacionDemo> = {}) => {
    evaluaciones[f.codigo] = {
      fecha: pasado(150, 20),
      ultimaLimpieza: null,
      ultimaReparacion: null,
      ultimaPintura: null,
      ...datos,
    };
  };

  // Al día: limpieza terminada en los últimos ~5 meses; reparación y pintura dentro de 24 meses.
  grupos.al_dia.forEach((f, i) => {
    const pintadaAhora = i % 5 < 2;
    evaluar(f, {
      ultimaReparacion: sumarDias(hoy, -r.entero(200, 600)),
      ultimaPintura: pintadaAhora ? null : sumarDias(hoy, -r.entero(200, 600)),
    });
    if (i < 7) terminado(f, ["limpieza"], 150, 122);
    else if (i < 9) terminado(f, ["limpieza"], 2, 2); // de hace 2 días: se ven tachadas al abrir el calendario
    else if (i < 11) terminado(f, ["limpieza"], 9, 3);
    else terminado(f, ["limpieza"], 120, 10);
    // Algunas pinturas se agendaron antes y se marcaron como hechas.
    if (pintadaAhora) terminado(f, i % 2 ? ["reparacion", "pintura"] : ["pintura"], 140, 15, i < 10);
    if (i % 6 === 5) terminado(f, ["hojalateria"], 140, 15);
    // Agendado a más de 30 días: la fachada sigue "Al día".
    if (i % 4 === 0) futuro(f, r.uno([["limpieza"], ["pintura"], ["reparacion"]] as TipoDemo[][]), 35, 58);
  });

  // En ejecución: un trabajo empezado que termina en unos días (uno sin fecha de término).
  grupos.en_ejecucion.forEach((f, i) => {
    evaluar(f);
    const tipos: TipoDemo[][] = [["pintura"], ["reparacion", "hojalateria"], ["limpieza"], ["reparacion"], ["pintura"]];
    const inicio = sumarDias(hoy, -r.entero(1, 12));
    agregar(f, tipos[i % tipos.length], inicio, i === 2 ? null : sumarDias(hoy, r.entero(2, 14)), "registrada");
    if (i < 2) terminado(f, ["limpieza"], 150, 30);
    if (i === 1 || i === 3) futuro(f, ["pintura"], 18, 45);
  });

  // Programadas: algo agendado en los próximos 30 días (y a veces algo más después).
  grupos.programada.forEach((f, i) => {
    evaluar(f);
    futuro(f, r.uno([["pintura"], ["reparacion"], ["limpieza"], ["reparacion", "hojalateria"]] as TipoDemo[][]), 4, 28);
    if (i % 2 === 0) futuro(f, ["pintura"], 32, 58);
    if (i === 3) terminado(f, ["limpieza"], 140, 20);
  });

  // Requiere trabajo: tres situaciones típicas, más algunas atrasadas o agendadas lejos.
  grupos.requiere_trabajo.forEach((f, i) => {
    if (i % 3 === 0) {
      // Evaluada, sin saber cuándo fue el último trabajo.
      evaluar(f);
    } else if (i % 3 === 1) {
      // Se reparó hace poco, pero nunca se ha pintado.
      evaluar(f, { ultimaLimpieza: sumarDias(hoy, -r.entero(200, 420)) });
      terminado(f, i % 2 ? ["reparacion"] : ["reparacion", "hojalateria"], 150, 5);
    } else {
      // Mantenciones vencidas: limpieza hace más de 6 meses y pintura hace más de 2 años.
      evaluar(f, {
        ultimaLimpieza: sumarDias(hoy, -r.entero(200, 420)),
        ultimaReparacion: sumarDias(hoy, -r.entero(100, 500)),
        ultimaPintura: sumarDias(hoy, -r.entero(760, 1300)),
      });
    }
    // Atrasadas: se agendaron, ya pasó la fecha y nadie las marcó como hechas.
    if (i === 0 || i === 7) {
      const inicioAtrasada = sumarDias(hoy, -r.entero(5, 9));
      agregar(f, i === 0 ? ["limpieza"] : ["pintura"], inicioAtrasada, sumarDias(inicioAtrasada, 2), "programada");
    }
    // Agendadas a más de 30 días: siguen en "Requiere trabajo" hasta que se acerque la fecha.
    if (i % 9 === 4) futuro(f, r.uno([["pintura"], ["reparacion", "hojalateria"]] as TipoDemo[][]), 33, 58);
  });

  // Fotos de relleno: antes y después en fachadas con trabajos terminados; antes en las en curso.
  const archivos: ArchivoDemo[] = [];
  const foto = (f: FachadaDelPlano, momento: "antes" | "despues", k: number): ArchivoDemo => ({
    id: id("foto"),
    codigo: f.codigo,
    momento,
    nombre: `${momento === "antes" ? "Antes" : "Después"} ${k} · ${f.codigo} (ejemplo).svg`,
    url: imagenRelleno(`${momento === "antes" ? "ANTES" : "DESPUÉS"} · ${f.codigo} · ${k}`, momento),
    esVideo: false,
  });
  for (const f of grupos.al_dia.filter((_, i) => i % 5 < 2)) {
    archivos.push(foto(f, "antes", 1), foto(f, "antes", 2), foto(f, "despues", 1), foto(f, "despues", 2));
  }
  for (const f of grupos.en_ejecucion.slice(0, 3)) archivos.push(foto(f, "antes", 1), foto(f, "antes", 2));

  // Documentos de ejemplo (texto simple) en fachadas con trabajos de proveedor externo.
  const documentos: DocumentoEjemplo[] = [];
  const conProveedor = intervenciones.filter((i) => i.ejecutor === "proveedor_externo" && i.fechaTermino && i.fechaTermino < hoy);
  for (const [k, i] of conProveedor.slice(0, 6).entries()) {
    const trabajo = i.tipos.map((t) => TIPO_DEMO_LABEL[t].toLowerCase()).join(" y ");
    documentos.push({
      id: id("doc"),
      codigo: i.codigo,
      nombre: `Cotización ${trabajo} · ${i.codigo} (ejemplo)`,
      texto: `DOCUMENTO DE EJEMPLO (inventado)\nCotización de ${trabajo} para ${i.codigo}.\nMano de obra: $${i.costoManoObra}\nMateriales: $${i.costoMateriales}\n`,
      fecha: sumarDias(i.fechaInicio, -7),
    });
    if (k % 2 === 0) {
      documentos.push({
        id: id("doc"),
        codigo: i.codigo,
        nombre: `Factura ${trabajo} · ${i.codigo} (ejemplo)`,
        texto: `DOCUMENTO DE EJEMPLO (inventado)\nFactura de ${trabajo} para ${i.codigo}.\nTotal: $${i.costoManoObra + i.costoMateriales}\n`,
        fecha: i.fechaTermino ?? i.fechaInicio,
      });
    }
  }

  return { intervenciones, evaluaciones, archivos, documentos };
}

/** Imagen gris de relleno (SVG en línea), sin archivos ni red. */
export function imagenRelleno(texto: string, momento: "antes" | "despues"): string {
  const fondo = momento === "antes" ? "#9CA3AF" : "#D1D5DB";
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">` +
    `<rect width="640" height="360" fill="${fondo}"/>` +
    `<text x="320" y="170" font-family="sans-serif" font-size="30" fill="#374151" text-anchor="middle">${texto}</text>` +
    `<text x="320" y="210" font-family="sans-serif" font-size="18" fill="#4B5563" text-anchor="middle">Foto de ejemplo</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
