/**
 * Reporte gerencial de Fachadas: un resumen de todo el módulo para gerencia, con gráficos simples.
 * Usa las mismas reglas que el resto de Fachadas (no inventa cálculos nuevos):
 *   - Cuentan las intervenciones TERMINADAS dentro del período (fecha de término).
 *   - Costo de una intervención = costoPlanilla (facturas y boletas; si no tiene, lo escrito a mano = estimado).
 *     Facturas repartidas: cada intervención cuenta solo su parte.
 *   - Cuatro categorías: Proveedores - Mano de obra (sin hojalatería), Materiales (sin hojalatería),
 *     Hojalatería (servicio y materiales) y Remuneración Bodetek.
 *   - Remuneración del personal Bodetek: solo si quien mira puede verla. La mano de obra escrita a mano de
 *     Maestros Bodetek cuenta como remuneración estimada mientras no tenga horas asignadas.
 *   - Valor por m² = cotización de mano de obra ÷ m² (como la planilla de Pablo). Si no hay cotización,
 *     facturas de mano de obra ÷ m², y queda marcado.
 * Solo muestra: no guarda nada.
 */

import { ESTADOS_PLANO, estiloEstado, type EstadoPlano } from "@/lib/fachadas/plano";
import { esDeMaestrosBodetek, esFacturaOBoleta, remuneracionIntervencion } from "@/lib/fachadas/vista/costos";
import {
  estadoIntervencionDemo,
  finIntervencion,
  indicadoresDemo,
  nombreFachada,
  type IntervencionDemo,
} from "@/lib/fachadas/vista/logica";
import {
  costoPlanilla,
  cotizacionServicio,
  grupoDocumento,
  m2Intervencion,
  opcionesRemuneracion,
  todasLasPartes,
  type ParteDocumento,
} from "@/lib/fachadas/vista/planillaCostos";
import {
  fachadasTrabajadasEnPeriodo,
  nombreCombinacion,
  rangoPeriodo,
  reporteGeneral,
  SIN_PROVEEDOR,
  terminadaEnPeriodo,
  type FilaProxima,
  type PeriodoReporte,
} from "@/lib/fachadas/vista/reportes";
import type { DatosFachadasVista } from "@/lib/fachadas/vista/real";

export type DatosGerencial = Pick<
  DatosFachadasVista,
  "fachadas" | "intervenciones" | "evaluaciones" | "documentosCosto" | "repartos" | "remuneraciones" | "horas"
>;

export type OpcionesGerencial = {
  periodo: PeriodoReporte;
  hoy: string;
  verRemuneracion: boolean;
  nombreProveedor: (id: string | null) => string | null;
};

export type FilaEstado = { estado: EstadoPlano; etiqueta: string; color: string; fachadas: number };

export type BarraMonto = { nombre: string; monto: number; porcentaje: number };

export type FilaProveedorGerencial = BarraMonto & { manoObra: number; materiales: number; hojalateria: number };

export type FuenteValorM2 = "cotizacion" | "factura" | "mixto";

export type BarraValorM2 = {
  proveedor: string;
  valorM2: number;
  monto: number;
  m2: number;
  intervenciones: number;
  /** cotizacion: todo con cotización. factura/mixto: al menos una sin cotización (se usó la factura de mano de obra). */
  fuente: FuenteValorM2;
};

export type GrupoValorM2 = { trabajo: string; barras: BarraValorM2[] };

export type FilaMes = {
  mes: string;
  etiqueta: string;
  manoObra: number;
  materiales: number;
  hojalateria: number;
  remuneracion: number;
  total: number;
};

export type TrabajoSinCosto = { codigo: string; nombre: string; fecha: string; trabajo: string };

export type TrabajoAtrasado = { codigo: string; nombre: string; trabajo: string; desde: string };

export type ReporteGerencial = {
  desde: string;
  hasta: string;
  situacion: {
    estados: FilaEstado[];
    totalFachadas: number;
    /** Estado de hoy: al día o en ejecución (no depende del período). */
    alDiaHoy: { fachadas: number; m2: number };
    /** Con al menos un trabajo terminado en el período. */
    trabajadas: { fachadas: number; m2: number };
    m2Total: number;
  };
  costos: {
    total: number;
    manoObra: number;
    materiales: number;
    hojalateria: number;
    /** null si quien mira no puede verla. */
    remuneracion: number | null;
    /** Parte estimada: sin facturas, o mano de obra de Maestros Bodetek sin horas. */
    estimado: number;
    intervenciones: number;
    porFachada: BarraMonto[];
    /** Mano de obra + materiales + hojalatería por proveedor (sin remuneración), % sobre lo pagado a proveedores. */
    porProveedor: FilaProveedorGerencial[];
  };
  valorM2: GrupoValorM2[];
  porMes: FilaMes[];
  proximas: { vencidas: FilaProxima[]; porVencer: FilaProxima[]; atrasados: TrabajoAtrasado[] };
  sinCostos: TrabajoSinCosto[];
  conclusiones: string[];
};

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** "2026-03" → "Mar 2026". */
export function etiquetaMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1] ?? ""} ${a}`;
}

/** Meses del período, de "desde" a "hasta" (ambos incluidos). */
export function mesesDelPeriodo(desde: string, hasta: string): string[] {
  const out: string[] = [];
  let [a, m] = desde.slice(0, 7).split("-").map(Number);
  const fin = hasta.slice(0, 7);
  for (let guard = 0; guard < 240; guard++) {
    const mes = `${a}-${String(m).padStart(2, "0")}`;
    if (mes > fin) break;
    out.push(mes);
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return out;
}

function pct(parte: number, total: number): number {
  return total > 0 ? (parte / total) * 100 : 0;
}

/** "42%" o "4,5%" (un decimal solo bajo 10). */
export function textoPct(p: number): string {
  const r = p < 10 ? Math.round(p * 10) / 10 : Math.round(p);
  return `${r.toLocaleString("es-CL")}%`;
}

function pesos(n: number): string {
  return `$${Math.round(n).toLocaleString("es-CL")}`;
}

function proveedorDeIntervencion(
  i: IntervencionDemo,
  cotizacion: ReturnType<typeof cotizacionServicio>,
  nombreProveedor: OpcionesGerencial["nombreProveedor"],
): string {
  return (
    nombreProveedor(i.proveedorId ?? null) ??
    nombreProveedor(cotizacion.documentos[0]?.proveedorId ?? null) ??
    nombreProveedor(i.proveedorHojalateriaId ?? null) ??
    SIN_PROVEEDOR
  );
}

function sumarProveedor(
  acc: Map<string, { manoObra: number; materiales: number; hojalateria: number }>,
  nombre: string,
  manoObra: number,
  materiales: number,
  hojalateria: number,
) {
  const f = acc.get(nombre) ?? { manoObra: 0, materiales: 0, hojalateria: 0 };
  f.manoObra += manoObra;
  f.materiales += materiales;
  f.hojalateria += hojalateria;
  acc.set(nombre, f);
}

export function reporteGerencial(datos: DatosGerencial, op: OpcionesGerencial): ReporteGerencial {
  const { hoy, verRemuneracion, nombreProveedor } = op;
  const { desde, hasta } = rangoPeriodo(op.periodo);
  const repartos = datos.repartos ?? [];
  const remOp = opcionesRemuneracion(datos, verRemuneracion);
  const general = reporteGeneral(datos, op.periodo, hoy, nombreProveedor, remOp);
  const partes: ParteDocumento[] = todasLasPartes(datos.documentosCosto, repartos);
  const fachadaPorCodigo = new Map(datos.fachadas.map((f) => [f.codigo, f]));
  const nombreDe = (codigo: string) => {
    const f = fachadaPorCodigo.get(codigo);
    return f ? nombreFachada(f) : codigo;
  };

  // ---------- 1. Situación general ----------
  const conteo = new Map<EstadoPlano, number>(ESTADOS_PLANO.map((e) => [e, 0]));
  for (const f of datos.fachadas) {
    const e = general.estadosPorCodigo[f.codigo] ?? "sin_evaluar";
    conteo.set(e, (conteo.get(e) ?? 0) + 1);
  }
  // Orden para gerencia: lo bueno primero, lo pendiente al final.
  const ordenEstados: EstadoPlano[] = ["al_dia", "en_ejecucion", "programada", "requiere_trabajo", "sin_evaluar"];
  const estados: FilaEstado[] = ordenEstados.map((e) => ({
    estado: e,
    etiqueta: estiloEstado(e).etiqueta,
    color: estiloEstado(e).color,
    fachadas: conteo.get(e) ?? 0,
  }));
  const hoyInd = indicadoresDemo(datos.fachadas, datos.intervenciones, datos.evaluaciones, hoy);
  const trabajadas = fachadasTrabajadasEnPeriodo(datos.fachadas, datos.intervenciones, desde, hasta, hoy);

  // ---------- 2. Costos ----------
  const terminadas = datos.intervenciones
    .filter((i) => terminadaEnPeriodo(i, desde, hasta, hoy))
    .sort((a, b) => finIntervencion(a).localeCompare(finIntervencion(b)) || a.id.localeCompare(b.id));
  let manoObra = 0;
  let materiales = 0;
  let hojalateria = 0;
  let remuneracion = 0;
  let estimado = 0;
  const porCodigo = new Map<string, number>();
  const porProv = new Map<string, { manoObra: number; materiales: number; hojalateria: number }>();
  const porMes = new Map<string, FilaMes>();
  const sinCostos: TrabajoSinCosto[] = [];
  const meses = mesesDelPeriodo(desde, hasta);
  for (const mes of meses) {
    porMes.set(mes, { mes, etiqueta: etiquetaMes(mes), manoObra: 0, materiales: 0, hojalateria: 0, remuneracion: 0, total: 0 });
  }

  // Valor por m²: (trabajo, proveedor) → montos y m².
  const valor = new Map<string, Map<string, { monto: number; m2: number; n: number; cot: number; fac: number }>>();

  for (const i of terminadas) {
    const c = costoPlanilla(i, partes, remuneracionIntervencion(i, remOp));
    const rem = verRemuneracion ? c.remuneracion : 0;
    manoObra += c.manoObra;
    materiales += c.materiales;
    hojalateria += c.hojalateria;
    remuneracion += rem;
    if (c.fuente === "estimado") estimado += c.manoObra + c.materiales;
    if (c.remuneracionOrigen === "estimado") estimado += rem;
    const sinRem = c.manoObra + c.materiales + c.hojalateria;
    const totalInt = sinRem + rem;
    porCodigo.set(i.codigo, (porCodigo.get(i.codigo) ?? 0) + totalInt);

    const mes = finIntervencion(i).slice(0, 7);
    const fm = porMes.get(mes);
    if (fm) {
      fm.manoObra += c.manoObra;
      fm.materiales += c.materiales;
      fm.hojalateria += c.hojalateria;
      fm.remuneracion += rem;
      fm.total += totalInt;
    }

    // Maestros Bodetek con mano de obra escrita a mano sí tiene costo (en Remuneración), aunque no se vea.
    const tieneRemuneracion =
      rem > 0 || (esDeMaestrosBodetek(i) && ((i.costoManoObra || 0) > 0 || i.tieneManoObraEscrita === true));
    if (sinRem === 0 && !tieneRemuneracion) {
      sinCostos.push({ codigo: i.codigo, nombre: nombreDe(i.codigo), fecha: finIntervencion(i), trabajo: nombreCombinacion(i.tipos) });
    }

    // Por proveedor: cada factura o boleta (o su parte) a su proveedor; lo estimado, al de la intervención.
    const cot = cotizacionServicio(i.id, datos.documentosCosto);
    const provInt = proveedorDeIntervencion(i, cot, nombreProveedor);
    const mias = partes.filter((p) => p.intervencionId === i.id && esFacturaOBoleta(p.documento));
    if (mias.length) {
      for (const p of mias) {
        const delBloque =
          p.documento.categoria === "hojalateria" ? (i.proveedorHojalateriaId ?? null) : (i.proveedorId ?? null);
        const nombre = nombreProveedor(p.documento.proveedorId ?? delBloque) ?? SIN_PROVEEDOR;
        const g = grupoDocumento(p.documento);
        sumarProveedor(
          porProv,
          nombre,
          g === "mano_obra" ? p.monto : 0,
          g === "materiales" ? p.monto : 0,
          g === "hojalateria" ? p.monto : 0,
        );
      }
    } else if (sinRem > 0) {
      sumarProveedor(porProv, provInt, c.manoObra, c.materiales, c.hojalateria);
    }

    // Valor por m²
    const { m2 } = m2Intervencion(i, fachadaPorCodigo.get(i.codigo));
    if (m2 != null && m2 > 0) {
      const facturasMo = mias.filter((p) => grupoDocumento(p.documento) === "mano_obra").reduce((s, p) => s + p.monto, 0);
      const usaCot = cot.neto > 0;
      const base = usaCot ? cot.neto : facturasMo;
      if (base > 0) {
        const trabajo = nombreCombinacion(i.tipos);
        const grupo = valor.get(trabajo) ?? new Map();
        const v = grupo.get(provInt) ?? { monto: 0, m2: 0, n: 0, cot: 0, fac: 0 };
        v.monto += base;
        v.m2 += m2;
        v.n += 1;
        if (usaCot) v.cot += 1;
        else v.fac += 1;
        grupo.set(provInt, v);
        valor.set(trabajo, grupo);
      }
    }
  }

  const total = manoObra + materiales + hojalateria + remuneracion;
  const porFachada: BarraMonto[] = [...porCodigo.entries()]
    .filter(([, monto]) => monto > 0)
    .map(([codigo, monto]) => ({ nombre: `${codigo} · ${nombreDe(codigo)}`, monto, porcentaje: pct(monto, total) }))
    .sort((a, b) => b.monto - a.monto || a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
  const totalProveedores = manoObra + materiales + hojalateria;
  const porProveedor: FilaProveedorGerencial[] = [...porProv.entries()]
    .map(([nombre, f]) => ({
      nombre,
      manoObra: f.manoObra,
      materiales: f.materiales,
      hojalateria: f.hojalateria,
      monto: f.manoObra + f.materiales + f.hojalateria,
      porcentaje: pct(f.manoObra + f.materiales + f.hojalateria, totalProveedores),
    }))
    .filter((f) => f.monto > 0)
    .sort((a, b) => b.monto - a.monto || a.nombre.localeCompare(b.nombre, "es"));

  const valorM2: GrupoValorM2[] = [...valor.entries()]
    .map(([trabajo, grupo]) => ({
      trabajo,
      barras: [...grupo.entries()]
        .map(([proveedor, v]): BarraValorM2 => ({
          proveedor,
          valorM2: Math.round(v.monto / v.m2),
          monto: v.monto,
          m2: v.m2,
          intervenciones: v.n,
          fuente: v.fac === 0 ? "cotizacion" : v.cot === 0 ? "factura" : "mixto",
        }))
        .sort((a, b) => a.valorM2 - b.valorM2 || a.proveedor.localeCompare(b.proveedor, "es")),
    }))
    .sort((a, b) => b.barras.length - a.barras.length || a.trabajo.localeCompare(b.trabajo, "es"));

  // ---------- 5. Lo que viene ----------
  const vencidas = general.proximas.filter((p) => p.proxima.estado === "vencido");
  const porVencer = general.proximas.filter((p) => p.proxima.estado === "vence_pronto");
  const atrasados: TrabajoAtrasado[] = datos.intervenciones
    .filter((i) => estadoIntervencionDemo(i, hoy) === "atrasada")
    .map((i) => ({ codigo: i.codigo, nombre: nombreDe(i.codigo), trabajo: nombreCombinacion(i.tipos), desde: finIntervencion(i) }))
    .sort((a, b) => a.desde.localeCompare(b.desde) || a.codigo.localeCompare(b.codigo, "es", { numeric: true }));

  const r: ReporteGerencial = {
    desde,
    hasta,
    situacion: {
      estados,
      totalFachadas: datos.fachadas.length,
      alDiaHoy: { fachadas: hoyInd.intervenidas, m2: hoyInd.m2Intervenidos },
      trabajadas: { fachadas: trabajadas.fachadas, m2: trabajadas.m2 },
      m2Total: trabajadas.m2Total,
    },
    costos: {
      total,
      manoObra,
      materiales,
      hojalateria,
      remuneracion: verRemuneracion ? remuneracion : null,
      estimado,
      intervenciones: terminadas.length,
      porFachada,
      porProveedor,
    },
    valorM2,
    porMes: [...porMes.values()],
    proximas: { vencidas, porVencer, atrasados },
    sinCostos,
    conclusiones: [],
  };
  r.conclusiones = conclusionesGerencial(r);
  return r;
}

/** Frases cortas, calculadas, para el comienzo del reporte. Sin datos, no se dice nada. */
export function conclusionesGerencial(r: ReporteGerencial): string[] {
  const out: string[] = [];
  const s = r.situacion;
  if (s.totalFachadas > 0) {
    out.push(
      `Se trabajaron ${s.trabajadas.fachadas} de ${s.totalFachadas} fachadas en el período (${textoPct(pct(s.trabajadas.m2, s.m2Total))} de los m²). Hoy hay ${s.alDiaHoy.fachadas} al día o en ejecución.`,
    );
  }
  const c = r.costos;
  if (c.total > 0) {
    const partes = [
      `los materiales el ${textoPct(pct(c.materiales, c.total))}`,
      `la hojalatería el ${textoPct(pct(c.hojalateria, c.total))}`,
      ...(c.remuneracion ? [`la remuneración Bodetek el ${textoPct(pct(c.remuneracion, c.total))}`] : []),
    ];
    out.push(
      `Proveedores - Mano de obra es el ${textoPct(pct(c.manoObra, c.total))} del costo, ${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}.`,
    );
  }
  // Proveedor con más mano de obra.
  const conMo = c.porProveedor.filter((p) => p.manoObra > 0).sort((a, b) => b.manoObra - a.manoObra);
  if (conMo.length && c.manoObra > 0) {
    out.push(`${conMo[0].nombre} concentra el ${textoPct(pct(conMo[0].manoObra, c.manoObra))} de la mano de obra.`);
  }
  if (c.porFachada.length && c.total > 0) {
    const f = c.porFachada[0];
    out.push(`La fachada con mayor gasto es ${f.nombre}: ${pesos(f.monto)} (${textoPct(f.porcentaje)} del total).`);
  }
  // Mayor diferencia de valor por m² en un mismo trabajo.
  let brecha: { trabajo: string; barata: BarraValorM2; cara: BarraValorM2 } | null = null;
  for (const g of r.valorM2) {
    if (g.barras.length < 2) continue;
    const barata = g.barras[0];
    const cara = g.barras[g.barras.length - 1];
    if (!brecha || cara.valorM2 / barata.valorM2 > brecha.cara.valorM2 / brecha.barata.valorM2) {
      brecha = { trabajo: g.trabajo, barata, cara };
    }
  }
  if (brecha && brecha.cara.valorM2 > brecha.barata.valorM2) {
    out.push(
      `En ${brecha.trabajo}, ${brecha.barata.proveedor} sale ${pesos(brecha.barata.valorM2)}/m² y ${brecha.cara.proveedor} ${pesos(brecha.cara.valorM2)}/m².`,
    );
  }
  const mesMayor = [...r.porMes].sort((a, b) => b.total - a.total)[0];
  if (mesMayor && mesMayor.total > 0 && r.porMes.filter((m) => m.total > 0).length > 1) {
    out.push(`El mes con más gasto fue ${mesMayor.etiqueta}: ${pesos(mesMayor.total)}.`);
  }
  const p = r.proximas;
  if (p.vencidas.length || p.atrasados.length) {
    const partes = [
      p.vencidas.length ? `${p.vencidas.length} ${p.vencidas.length === 1 ? "mantención vencida" : "mantenciones vencidas"}` : "",
      p.atrasados.length ? `${p.atrasados.length} ${p.atrasados.length === 1 ? "trabajo agendado atrasado" : "trabajos agendados atrasados"}` : "",
    ].filter(Boolean);
    out.push(`Hay ${partes.join(" y ")}.`);
  }
  if (c.estimado > 0) {
    out.push(`${pesos(c.estimado)} del costo es estimado (trabajos sin facturas ni boletas, o mano de obra de Maestros Bodetek sin horas asignadas).`);
  }
  return out;
}

/** "N trabajos terminados aún no tienen costos registrados". null si no hay. */
export function textoAvisoSinCostos(n: number): string | null {
  if (n <= 0) return null;
  return n === 1
    ? "1 trabajo terminado aún no tiene costos registrados"
    : `${n} trabajos terminados aún no tienen costos registrados`;
}
