/**
 * Alertas automáticas sobre los gastos de una contingencia, basadas en los
 * errores encontrados en la planilla del temporal de agosto 2026.
 * Son avisos: no impiden guardar (el reparto que no cuadra se bloquea aparte,
 * en erroresGasto).
 */
import { normalizarDestino, type GastoContingencia } from "@/lib/contingencias/gastos";

export type TipoAlerta =
  | "boleta_con_iva"
  | "cotizacion_con_iva"
  | "pagos_vs_cotizacion"
  | "cuota_incompleta"
  | "bodega_no_repartida"
  | "empresa_parecida"
  | "factura_repetida";

export type Alerta = {
  /** Identificador estable (para listas de React y para no repetir). */
  clave: string;
  tipo: TipoAlerta;
  /** Gastos a los que se refiere (uno o varios: las cuotas de una cotización). */
  gastoIds: string[];
  mensaje: string;
};

export type Cuota = { numero: number; de: number };

const IVA = 0.19;

function pesos(n: number): string {
  return `$${Math.round(n).toLocaleString("es-CL")}`;
}

function sinTildes(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Para comparar nombres: mayúsculas, sin tildes ni puntuación, espacios simples. */
export function claveTexto(s: string): string {
  return sinTildes(s).toUpperCase().replace(/[^A-Z0-9Ñ]+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// Empresas
// ---------------------------------------------------------------------------

/** Nombre de empresa tal como se guarda: sin espacios sobrantes. */
export function normalizarEmpresa(nombre: string): string {
  return normalizarDestino(nombre);
}

const SUFIJOS = /\b(SPA|S P A|LTDA|LIMITADA|S A|SA|EIRL|E I R L|CIA)\b/g;

function claveEmpresa(nombre: string): string {
  return claveTexto(nombre).replace(SUFIJOS, " ").replace(/\s+/g, " ").trim();
}

function distancia(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]!;
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j]!;
      d[j] = Math.min(d[j]! + 1, d[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length]!;
}

/** "MAESTRO A" vs "MAESTRO B", "BODEGA 1" vs "BODEGA 2": difieren solo en una letra suelta o un número → son distintos. */
function difierenEnMarcador(a: string, b: string): boolean {
  const ta = a.split(" ");
  const tb = b.split(" ");
  if (ta.length !== tb.length) return false;
  const distintos = ta.map((t, i) => [t, tb[i]!] as const).filter(([x, y]) => x !== y);
  return (
    distintos.length > 0 &&
    distintos.every(([x, y]) => x.length <= 2 || y.length <= 2 || /\d/.test(x) || /\d/.test(y))
  );
}

/**
 * Si `nombre` se parece a una empresa ya registrada (pero no es igual), la devuelve.
 * "Servipro spa" ≈ "SERVIPRO"; "Ferreteria Grandon" ≈ "FERRETERIA GRANDÓN".
 */
export function empresaParecida(nombre: string, existentes: string[]): string | null {
  const limpio = normalizarEmpresa(nombre);
  const clave = claveEmpresa(limpio);
  if (clave.length < 3) return null;
  for (const e of existentes) {
    const otro = normalizarEmpresa(e);
    if (!otro || otro === limpio) continue;
    const claveOtro = claveEmpresa(otro);
    if (!claveOtro) continue;
    const tope = Math.min(clave.length, claveOtro.length) >= 8 ? 2 : 1;
    if (clave === claveOtro) return otro;
    if (difierenEnMarcador(clave, claveOtro)) continue;
    if (distancia(clave, claveOtro) <= tope) return otro;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Cuotas
// ---------------------------------------------------------------------------

/** Planilla: "50% …" = cuota 1 de 2; "100% …" = cuota 2 de 2. */
export function cuotaDesdeDetalle(detalle: string): Cuota | null {
  const m = /^\s*(50|100)\s*%/.exec(detalle);
  if (!m) return null;
  return m[1] === "50" ? { numero: 1, de: 2 } : { numero: 2, de: 2 };
}

export function textoCuota(c: Cuota): string {
  return `Cuota ${c.numero} de ${c.de}`;
}

// ---------------------------------------------------------------------------
// Bodegas mencionadas en el detalle
// ---------------------------------------------------------------------------

/** Nombre corto de un destino: "GMS · B-12" → "GMS". */
function nombreBodega(destino: string): string {
  return destino.split(" · ")[0]!.trim();
}

/** Bodegas (de la lista conocida) que el texto menciona. Prefiere el nombre más largo ("FLUITEK MARCO" antes que "FLUITEK"). */
export function bodegasMencionadas(texto: string, nombres: string[]): string[] {
  let t = ` ${claveTexto(texto)} `;
  const unicos = [...new Set(nombres.map(nombreBodega).filter((n) => claveTexto(n).length >= 2))];
  unicos.sort((a, b) => claveTexto(b).length - claveTexto(a).length);
  const out: string[] = [];
  for (const n of unicos) {
    const k = claveTexto(n);
    const re = new RegExp(`(^|[^A-Z0-9Ñ])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[^A-Z0-9Ñ]|$)`, "g");
    if (re.test(t)) {
      out.push(n);
      t = t.replace(re, (_, antes: string) => `${antes}${" ".repeat(k.length)}`);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Alertas
// ---------------------------------------------------------------------------

type Opciones = {
  /** Nombres de bodegas y espacios conocidos (para revisar el detalle). */
  nombresBodegas: string[];
};

function alertaBoleta(g: GastoContingencia): Alerta | null {
  if (g.tipoDocumento !== "boleta_honorarios" || g.valorIva === 0) return null;
  return {
    clave: `boleta-${g.id}`,
    tipo: "boleta_con_iva",
    gastoIds: [g.id],
    mensaje: `Boleta de honorarios con IVA de ${pesos(g.valorIva)}: las boletas no llevan IVA, debería ser $0.`,
  };
}

function alertaBodegas(g: GastoContingencia, nombres: string[]): Alerta[] {
  if (g.tipo === "personal" || !g.detalle.trim()) return [];
  const enReparto = new Set(g.repartos.map((r) => claveTexto(nombreBodega(r.destino))));
  return bodegasMencionadas(g.detalle, nombres)
    .filter((n) => !enReparto.has(claveTexto(n)))
    .map((n) => ({
      clave: `bodega-${g.id}-${claveTexto(n)}`,
      tipo: "bodega_no_repartida" as const,
      gastoIds: [g.id],
      mensaje: `El detalle menciona ${n} pero no está en el reparto.`,
    }));
}

/** Gastos que pagan una misma cotización: misma empresa, número y monto cotizado. */
function gruposDeCotizacion(gastos: GastoContingencia[]): GastoContingencia[][] {
  const grupos = new Map<string, GastoContingencia[]>();
  for (const g of gastos) {
    if (g.tipo !== "contratista" || g.montoCotizacion == null || g.montoCotizacion <= 0) continue;
    const k = `${claveEmpresa(g.empresa)}|${claveTexto(g.numeroCotizacion ?? "")}|${g.montoCotizacion}`;
    grupos.set(k, [...(grupos.get(k) ?? []), g]);
  }
  return [...grupos.values()];
}

function alertasCotizacion(grupo: GastoContingencia[]): Alerta[] {
  const cotizado = grupo[0]!.montoCotizacion!;
  const pagado = grupo.reduce((s, g) => s + g.valorNeto, 0);
  const ids = grupo.map((g) => g.id);
  const clave = `cot-${ids.join("-")}`;
  const nombre = grupo[0]!.numeroCotizacion ? `la cotización N° ${grupo[0]!.numeroCotizacion}` : "la cotización";

  if (pagado > 0 && Math.abs(cotizado - Math.round(pagado * (1 + IVA))) <= 2) {
    return [
      {
        clave: `${clave}-iva`,
        tipo: "cotizacion_con_iva",
        gastoIds: ids,
        mensaje: `¿El monto cotizado incluye IVA? Debe ir neto. ${pesos(cotizado)} es lo pagado (${pesos(pagado)}) más 19%.`,
      },
    ];
  }

  const diferencia = cotizado - pagado;
  if (Math.abs(diferencia) <= 1) return [];

  const conCuota = grupo.filter((g) => g.cuota);
  const final = conCuota.find((g) => g.cuota!.numero >= g.cuota!.de);
  if (conCuota.length > 0 && !final && diferencia > 0) return []; // pago en curso: faltan cuotas por registrar

  if (final && diferencia > 0) {
    return [
      {
        clave: `${clave}-cuota`,
        tipo: "cuota_incompleta",
        gastoIds: ids,
        mensaje: `Es la última cuota (${final.cuota!.numero} de ${final.cuota!.de}), pero no completa ${nombre}: pagado ${pesos(pagado)} de ${pesos(cotizado)} cotizado. Falta ${pesos(diferencia)}.`,
      },
    ];
  }
  return [
    {
      clave: `${clave}-pagos`,
      tipo: "pagos_vs_cotizacion",
      gastoIds: ids,
      mensaje:
        diferencia > 0
          ? `Pagado ${pesos(pagado)} de ${pesos(cotizado)} cotizado. Falta ${pesos(diferencia)}.`
          : `Pagado ${pesos(pagado)} de ${pesos(cotizado)} cotizado. Se pagó ${pesos(-diferencia)} de más.`,
    },
  ];
}

function alertasEmpresas(gastos: GastoContingencia[]): Alerta[] {
  const out: Alerta[] = [];
  const vistas: string[] = [];
  const yaAvisadas = new Set<string>();
  // El personal son nombres de personas, no empresas: no se compara.
  for (const g of gastos.filter((x) => x.tipo !== "personal")) {
    const nombre = normalizarEmpresa(g.empresa);
    const parecida = empresaParecida(nombre, vistas);
    if (parecida && !yaAvisadas.has(`${parecida}|${nombre}`)) {
      yaAvisadas.add(`${parecida}|${nombre}`);
      out.push({
        clave: `empresa-${g.id}`,
        tipo: "empresa_parecida",
        gastoIds: gastos.filter((x) => normalizarEmpresa(x.empresa) === nombre).map((x) => x.id),
        mensaje: `«${nombre}» se parece a «${parecida}», ya registrada. ¿Es la misma empresa?`,
      });
    }
    if (!vistas.includes(nombre)) vistas.push(nombre);
  }
  return out;
}

/**
 * La misma factura (mismo proveedor y mismo N°) registrada dos veces: se sumaría dos veces.
 * El personal no lleva factura y no se revisa.
 */
function alertasFacturaRepetida(gastos: GastoContingencia[]): Alerta[] {
  const grupos = new Map<string, GastoContingencia[]>();
  for (const g of gastos) {
    if (g.tipo === "personal") continue;
    const numero = (g.numeroDocumento ?? "").replace(/\D/g, "").replace(/^0+/, "");
    if (!numero) continue;
    const k = `${claveEmpresa(g.empresa)}|${g.tipoDocumento}|${numero}`;
    grupos.set(k, [...(grupos.get(k) ?? []), g]);
  }
  return [...grupos.values()]
    .filter((gs) => gs.length > 1)
    .map((gs) => {
      const total = gs.reduce((s, g) => s + g.valorNeto, 0);
      return {
        clave: `factura-${gs.map((g) => g.id).join("-")}`,
        tipo: "factura_repetida" as const,
        gastoIds: gs.map((g) => g.id),
        mensaje: `La factura N° ${gs[0]!.numeroDocumento} de ${normalizarEmpresa(gs[0]!.empresa)} está registrada ${gs.length} veces (${pesos(total)} neto en total). Si es la misma compra, deja una sola para no sumarla dos veces.`,
      };
    });
}

/** Todas las alertas de una contingencia, en orden de los gastos. */
export function alertasContingencia(gastos: GastoContingencia[], opciones: Opciones): Alerta[] {
  const alertas: Alerta[] = [];
  for (const g of gastos) {
    const b = alertaBoleta(g);
    if (b) alertas.push(b);
    alertas.push(...alertaBodegas(g, opciones.nombresBodegas));
  }
  for (const grupo of gruposDeCotizacion(gastos)) alertas.push(...alertasCotizacion(grupo));
  alertas.push(...alertasEmpresas(gastos));
  alertas.push(...alertasFacturaRepetida(gastos));

  const orden = new Map(gastos.map((g, i) => [g.id, i]));
  return alertas.sort(
    (a, b) => (orden.get(a.gastoIds[0]!) ?? 0) - (orden.get(b.gastoIds[0]!) ?? 0),
  );
}

/** Alertas que tocan a un gasto. */
export function alertasDeGasto(alertas: Alerta[], gastoId: string): Alerta[] {
  return alertas.filter((a) => a.gastoIds.includes(gastoId));
}
