/**
 * Cálculos de la sección Rentas que no dependen del historial: formato, fechas clave de cada contrato,
 * meta 2027 y la comparación "Anotado vs. Contrato" de la revisión con IA.
 * Los indicadores del historial mensual están en indicadores.ts.
 */

import {
  ESTADO_2027,
  type CampoRevisado,
  type Contrato,
  type Estado2027,
  type EstadoLectura,
  type LecturaCampo,
  type Superficies,
} from "@/lib/rentas/tipos";

// ---------- formato ----------

export function redondear(n: number, dec = 2): number {
  const f = 10 ** dec;
  return Math.round(n * f) / f;
}

export function formatoUf(n: number, dec = 2): string {
  return `UF ${n.toLocaleString("es-CL", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}

/** Canon o garantía: los decimales que tenga, hasta 4 (UF 109,914 · UF 38,606 · UF 120). */
export function formatoCanon(n: number | null): string {
  if (n === null) return "—";
  return `UF ${n.toLocaleString("es-CL", { minimumFractionDigits: 0, maximumFractionDigits: 4 })}`;
}

export function formatoNumero(n: number, dec = 0): string {
  return n.toLocaleString("es-CL", { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

export function formatoPct(fraccion: number, dec = 1, conSigno = false): string {
  const txt = `${(fraccion * 100).toLocaleString("es-CL", { minimumFractionDigits: dec, maximumFractionDigits: dec })}%`;
  return conSigno && fraccion > 0 ? `+${txt}` : txt;
}

export function formatoFecha(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [a, m, d] = iso.split("-");
  return d ? `${d}-${m}-${a}` : `${m}-${a}`;
}

const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** "2024-09" → "Sep 2024" */
export function etiquetaMes(mes: string): string {
  const [a, m] = mes.split("-");
  return `${MESES_CORTOS[Number(m) - 1]} ${a}`;
}

/** "2024-09" → "sep-2024" (dentro de una frase). */
export function etiquetaMesCorta(mes: string): string {
  const [a, m] = mes.split("-");
  return `${MESES_CORTOS[Number(m) - 1]!.toLowerCase()}-${a}`;
}

/**
 * Número escrito a la chilena o como sale de un documento: "UF 109,914", "1.184,55", "38.606", "120".
 * Un solo punto con 3 decimales se toma como decimal si no hay coma ("38.606" → 38,606), porque así
 * escribe los cánones el Excel. Devuelve null si no hay número.
 */
export function leerNumero(texto: string | number | null | undefined): number | null {
  if (texto === null || texto === undefined) return null;
  if (typeof texto === "number") return Number.isFinite(texto) ? texto : null;
  const m = /-?\d[\d.,]*/.exec(texto.replace(/\s+/g, ""));
  if (!m) return null;
  let s = m[0].replace(/[.,]$/, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if ((s.match(/\./g) ?? []).length > 1) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// ---------- fechas ----------

/** Suma meses a una fecha ISO (YYYY-MM-DD), ajustando al último día del mes si hace falta. */
export function sumarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  const total = a! * 12 + (m! - 1) + meses;
  const anio = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${anio}-${String(mes).padStart(2, "0")}-${String(Math.min(d ?? 1, ultimo)).padStart(2, "0")}`;
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000);
}

export function mesesEntre(desdeMes: string, hastaMes: string): number {
  const [a1, m1] = desdeMes.split("-").map(Number);
  const [a2, m2] = hastaMes.split("-").map(Number);
  return (a2! - a1!) * 12 + (m2! - m1!);
}

/** Hoy en Chile (YYYY-MM-DD), no en la hora del servidor. */
export function hoyChile(fecha = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(fecha);
}

// ---------- contratos ----------

export const SUPERFICIES_VACIAS: Superficies = { bodegaP1: 0, bodegaP2: 0, localP1: 0, oficinaP1: 0, oficinaP2: 0 };

export function totalSuperficie(s: Superficies): number {
  return redondear(s.bodegaP1 + s.bodegaP2 + s.localP1 + s.oficinaP1 + s.oficinaP2);
}

export function ufM2Contrato(c: Contrato): number | null {
  const m2 = totalSuperficie(c.superficies);
  return m2 > 0 && c.canonUf !== null ? c.canonUf / m2 : null;
}

/**
 * Fechas clave, como las columnas del Excel: la negociación parte 4 meses antes del próximo reajuste
 * por renovación automática y el aviso de renegociación es 3 meses antes.
 */
export function fechasClave(c: Pick<Contrato, "proximoReajusteFecha">) {
  if (!c.proximoReajusteFecha) return null;
  return {
    proximaRenovacion: c.proximoReajusteFecha,
    inicioNegociacion: sumarMeses(c.proximoReajusteFecha, -4),
    avisoRenegociacion: sumarMeses(c.proximoReajusteFecha, -3),
  };
}

export type NivelAlerta = "vencida" | "pronto" | "proxima";

export type AlertaContrato = {
  contratoId: string;
  que: string;
  fecha: string;
  dias: number;
  nivel: NivelAlerta;
};

/**
 * Lo que viene en los próximos `horizonteDias` (por defecto 120): inicio de negociación, aviso y renovación.
 * Un aviso ya pasado con la renovación todavía por delante queda como "vencida".
 */
export function alertasContratos(contratos: Contrato[], hoy: string, horizonteDias = 120): AlertaContrato[] {
  const salida: AlertaContrato[] = [];
  for (const c of contratos) {
    const f = fechasClave(c);
    if (!f || diasEntre(hoy, f.proximaRenovacion) < 0) continue;
    const hitos: [string, string][] = [
      ["Inicio de negociación", f.inicioNegociacion],
      ["Aviso de renegociación", f.avisoRenegociacion],
      ["Próximo reajuste", f.proximaRenovacion],
    ];
    for (const [que, fecha] of hitos) {
      const dias = diasEntre(hoy, fecha);
      if (dias > horizonteDias) continue;
      if (dias < 0 && que !== "Aviso de renegociación") continue;
      salida.push({ contratoId: c.id, que, fecha, dias, nivel: dias < 0 ? "vencida" : dias <= 30 ? "pronto" : "proxima" });
    }
  }
  return salida.sort((a, b) => a.dias - b.dias);
}

// ---------- meta 2027 ----------

export type TramoMeta = {
  estado: Estado2027;
  label: string;
  asegurado: boolean;
  uf: number;
  contratos: number;
};

export type Meta2027 = {
  tramos: TramoMeta[];
  /** Contratos con estado 2027 y renta objetivo anotados. */
  conDatos: number;
  aseguradoUf: number;
  optimistaUf: number;
  conservadoraUf: number | null;
  /** Qué parte de la meta conservadora ya está asegurada. */
  avanceConservadora: number | null;
};

/** Cada contrato con estado y renta objetivo aporta (renta objetivo 2027 − canon actual). */
export function meta2027(contratos: Contrato[], conservadoraUf: number | null): Meta2027 {
  const conDatos = contratos.filter(
    (c) => c.estado2027 !== null && c.rentaObjetivo2027 !== null && c.canonUf !== null,
  );
  const tramos = ESTADO_2027.map(({ estado, label, asegurado }) => {
    const de = conDatos.filter((c) => c.estado2027 === estado);
    const uf = redondear(de.reduce((t, c) => t + (c.rentaObjetivo2027! - c.canonUf!), 0), 2);
    return { estado, label, asegurado, uf, contratos: de.length };
  }).filter((t) => t.contratos > 0);
  const aseguradoUf = redondear(tramos.filter((t) => t.asegurado).reduce((t, x) => t + x.uf, 0), 2);
  const optimistaUf = redondear(tramos.reduce((t, x) => t + x.uf, 0), 2);
  return {
    tramos,
    conDatos: conDatos.length,
    aseguradoUf,
    optimistaUf,
    conservadoraUf,
    avanceConservadora: conservadoraUf && conservadoraUf > 0 ? aseguradoUf / conservadoraUf : null,
  };
}

// ---------- Anotado vs. Contrato ----------

export const CAMPO_LABEL: Record<CampoRevisado, string> = {
  canonUf: "Canon mensual (UF)",
  garantiaUf: "Garantía (UF)",
  superficieTotal: "Superficie total (m²)",
  inicioPlazo: "Inicio del contrato / plazo",
  vencimiento: "Vencimiento o prórrogas",
  proximoReajuste: "Reajuste (% y fecha)",
  prorroga: "Prórroga",
  avisoTermino: "Aviso de término",
};

const CAMPOS_NUMERICOS: CampoRevisado[] = ["canonUf", "garantiaUf", "superficieTotal"];

/** Lo anotado en Rentas para cada dato, como texto (así se le muestra a la persona y a la IA). */
export function valorAnotado(c: Contrato, campo: CampoRevisado): string {
  switch (campo) {
    case "canonUf":
      return c.canonUf === null ? "" : String(c.canonUf);
    case "garantiaUf":
      return c.garantiaUf === null ? "" : String(c.garantiaUf);
    case "superficieTotal":
      return String(totalSuperficie(c.superficies));
    case "inicioPlazo":
      return c.inicioPlazo;
    case "vencimiento":
      return c.vencimiento;
    case "proximoReajuste":
      return [c.proximoReajusteTexto, c.proximoReajusteFecha ? `(fecha: ${formatoFecha(c.proximoReajusteFecha)})` : ""]
        .filter(Boolean)
        .join(" ");
    case "prorroga":
      return c.prorroga;
    case "avisoTermino":
      return c.avisoTermino;
  }
}

export type FilaComparacion = {
  campo: CampoRevisado;
  label: string;
  anotado: string;
  documento: string;
  estado: EstadoLectura;
  archivo: string;
  pagina: number | null;
  cita: string;
  comentario: string;
  /** Si "Usar valor del contrato" puede corregir el dato solo (la superficie se corrige a mano, por piso). */
  aplicable: boolean;
};

/**
 * Arma la tabla "Anotado vs. Contrato". En los datos con número (canon, garantía, superficie) se revisa
 * la cuenta aquí también: si los números son iguales es "coincide" aunque estén escritos distinto, y al revés.
 */
export function compararRevision(c: Contrato, lecturas: LecturaCampo[]): FilaComparacion[] {
  return lecturas.map((l) => {
    const anotado = valorAnotado(c, l.campo);
    let estado = l.estado;
    if (CAMPOS_NUMERICOS.includes(l.campo) && (estado === "coincide" || estado === "diferente")) {
      const a = leerNumero(anotado);
      const d = l.valorNumero ?? leerNumero(l.valorDocumento);
      if (a !== null && d !== null) estado = Math.abs(a - d) < 0.005 ? "coincide" : "diferente";
    }
    return {
      campo: l.campo,
      label: CAMPO_LABEL[l.campo],
      anotado,
      documento: l.valorDocumento,
      estado,
      archivo: l.documento,
      pagina: l.pagina,
      cita: l.cita,
      comentario: l.comentario,
      aplicable: l.campo !== "superficieTotal" && l.valorDocumento.trim() !== "",
    };
  });
}

export function contarDiferencias(filas: FilaComparacion[]): number {
  return filas.filter((f) => f.estado === "diferente").length;
}

/** "Usar valor del contrato": devuelve los cambios a guardar (no aplica a la superficie). */
export function cambioPorValorDocumento(campo: CampoRevisado, valor: string): Partial<Contrato> | null {
  switch (campo) {
    case "canonUf": {
      const n = leerNumero(valor);
      return n === null ? null : { canonUf: n };
    }
    case "garantiaUf": {
      const n = leerNumero(valor);
      return n === null ? null : { garantiaUf: n };
    }
    case "inicioPlazo":
      return { inicioPlazo: valor.trim() };
    case "vencimiento":
      return { vencimiento: valor.trim() };
    case "proximoReajuste":
      return { proximoReajusteTexto: valor.trim() };
    case "prorroga":
      return { prorroga: valor.trim() };
    case "avisoTermino":
      return { avisoTermino: valor.trim() };
    case "superficieTotal":
      return null;
  }
}

export function mostrarValor(campo: CampoRevisado, v: string): string {
  if (!v.trim()) return "—";
  if (campo === "canonUf" || campo === "garantiaUf") {
    const n = leerNumero(v);
    return n === null ? v : formatoCanon(n);
  }
  if (campo === "superficieTotal") {
    const n = leerNumero(v);
    return n === null ? v : `${formatoNumero(n, 2)} m²`;
  }
  return v;
}
