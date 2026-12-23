/**
 * Nóminas: el "motor" del sistema de nóminas de Cristóbal, copiado casi tal cual: categorización por reglas,
 * controles (alertas), lectura de filas pegadas desde la planilla y de los XML del SII. Sin pantalla ni base,
 * para poder probarlo aparte.
 */
import type { Caja, Doc, Eje, Mov, Proveedor, Regla, TipoDoc } from "@/lib/nominas/tipos";

export const norm = (s: unknown): string =>
  String(s ?? "")
    .toUpperCase()
    .replace(/Ñ/g, "\u0001")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\u0001/g, "Ñ")
    .replace(/\s+/g, " ")
    .trim();

/** La palabra clave debe calzar al inicio de una palabra (REJA no calza dentro de "BANDEREJA"). */
export function has(txt: string, kw: string): boolean {
  const k = norm(kw);
  if (!k) return false;
  let i = -1;
  while ((i = txt.indexOf(k, i + 1)) >= 0) if (i === 0 || !/[A-Z0-9Ñ]/.test(txt[i - 1]!)) return true;
  return false;
}

type ConGlosa = { glosa?: string; prov?: string };

/** Por qué calza la regla (texto), o null si no calza. */
export function match(rule: Regla, f: ConGlosa): string | null {
  if (!rule.activa) return null;
  const g = norm(f.glosa),
    p = norm(f.prov);
  if ((rule.excepto || []).some((k) => has(g, k))) return null;
  const kw = (rule.palabras || []).find((k) => has(g, k)),
    pv = (rule.proveedores || []).find((k) => p.includes(norm(k)));
  const ok = rule.modo === "y" ? kw && pv : kw || pv;
  return ok
    ? (kw ? `la glosa dice “${kw}”` : "") +
        (kw && pv ? " y " : "") +
        (pv && (rule.modo === "y" || !kw) ? `el proveedor es ${pv}` : "")
    : null;
}

export const orden = (reglas: Regla[], eje: Eje): Regla[] =>
  reglas.filter((r) => r.eje === eje).sort((a, b) => a.orden - b.orden);

export type Sugerencia = { id: string; destino: string; nombre: string; por: string };

export function sugerir(f: ConGlosa, reglas: Regla[], eje: Eje): Sugerencia {
  for (const r of orden(reglas, eje)) {
    const m = match(r, f);
    if (m) return { id: r.id, destino: r.destino, nombre: r.nombre, por: m.replace(/ y $/, "") };
  }
  return eje === "cc"
    ? { id: "", destino: "POR DEFINIR", nombre: "Sin regla", por: "ninguna regla calza" }
    : eje === "cat"
      ? { id: "", destino: "No sé cómo categorizar", nombre: "Sin regla", por: "ninguna regla calza" }
      : { id: "", destino: "PM-OTROS", nombre: "Todo lo demás", por: "no es fachada" };
}

export function rutOk(r: string): boolean {
  const s = String(r).replace(/[^0-9kK]/g, "").toUpperCase();
  if (s.length < 7) return false;
  let m = 2,
    t = 0;
  for (let i = s.length - 2; i >= 0; i--) {
    t += +s[i]! * m;
    m = m === 7 ? 2 : m + 1;
  }
  const d = 11 - (t % 11);
  return s.at(-1) === (d === 11 ? "0" : d === 10 ? "K" : String(d));
}

export function rutFmt(r: string): string {
  const s = String(r ?? "").replace(/[^0-9kK]/g, "").toUpperCase();
  return s.length < 2 ? "" : s.slice(0, -1).replace(/\B(?=(\d{3})+$)/g, ".") + "-" + s.at(-1);
}

/** "$1.234.567" o "1.234.567,50" → 1234567. */
export function plata(v: unknown): number {
  if (typeof v === "number") return Math.round(v);
  const s = String(v || "")
    .replace(/[^\d,.\-]/g, "")
    .replace(/[.,]\d{1,2}$/, "")
    .replace(/[.,]/g, "");
  return parseInt(s, 10) || 0;
}

/** Primer y último día de una quincena ("2026-12-2" → 16 al 31 de diciembre). */
export function rango(p: string): [string, string] {
  const [y, m, q] = p.split("-");
  const u = new Date(+y!, +m!, 0).getDate();
  return [`${y}-${m}-${q === "2" ? "16" : "01"}`, `${y}-${m}-${q === "1" ? "15" : u}`];
}

export const dias = (a: string, b: string): number => (Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5;

export const clp = (n: number | null | undefined): string => {
  const v = Math.round(n || 0);
  return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("es-CL");
};

const MES = ["", "Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export const etiqueta = (p: string): string => {
  const [y, m, q] = p.split("-");
  return `${MES[+m!]} ${y}` + (q === "0" ? "" : ` · ${q}ª quincena`);
};

export function siguiente(p: string): string {
  let [y, m, q] = p.split("-").map(Number) as [number, number, number];
  if (q === 1) q = 2;
  else {
    q = 1;
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return `${y}-${String(m).padStart(2, "0")}-${q}`;
}

export function fechaIso(s0: string): string {
  const s = String(s0 || "").trim();
  const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : "";
}

export type Alerta = { k: string; n: "a" | "w"; t: string };

/** Alertas por documento. a: puede costar plata; w: dato por completar. */
export function controles(F: Record<string, Doc>, provs: Proveedor[]): Record<string, Alerta[]> {
  const out: Record<string, Alerta[]> = {};
  const add = (id: string, k: string, n: Alerta["n"], t: string) => {
    if (!(F[id]!.ok || {})[k]) (out[id] = out[id] || []).push({ k, n, t });
  };
  const L = Object.entries(F),
    fol: Record<string, string[]> = {},
    mon: Record<string, string[]> = {},
    rutDe: Record<string, string> = {};
  for (const p of provs) if (p && p.rut) rutDe[p.nombre] = p.rut;
  for (const [id, f] of L) {
    if (f.folio && f.rut) (fol[f.rut + "|" + f.folio + "|" + (f.tipo === "GUIA DESPACHO")] ??= []).push(id);
    if (f.neto && f.rut) (mon[f.rut + "|" + f.neto] ??= []).push(id);
  }
  const donde = (a: string, b: string) => (F[a]!.p === F[b]!.p ? "en esta misma quincena" : "en " + etiqueta(F[b]!.p));
  for (const v of Object.values(fol))
    if (v.length > 1)
      for (const a of v) {
        const b = v.find((x) => x !== a)!;
        add(a, "dup", "a", `Folio ${F[a]!.folio} repetido ${donde(a, b)} (${clp(F[b]!.bruto)})`);
      }
  for (const v of Object.values(mon))
    for (const a of v) {
      const b = v.find(
        (x) =>
          x !== a &&
          F[x]!.folio !== F[a]!.folio &&
          (F[x]!.tipo === "GUIA DESPACHO") !== (F[a]!.tipo === "GUIA DESPACHO") &&
          F[x]!.fecha &&
          F[a]!.fecha &&
          Math.abs(dias(F[x]!.fecha, F[a]!.fecha)) <= 45,
      );
      if (b)
        add(
          a,
          "guia",
          "a",
          `Mismo monto que ${F[b]!.tipo === "GUIA DESPACHO" ? "la guía" : "la factura"} ${F[b]!.folio} ${donde(a, b)}: posible doble cobro`,
        );
    }
  for (const [id, f] of L) {
    const c = norm(f.com);
    if (/NO PROCESAR|NO PAGAR/.test(c)) add(id, "nopagar", "a", "El comentario pide no procesar el pago");
    if (/NOTA DE CREDITO/.test(c) && !f.nc) add(id, "nc", "a", "Menciona una nota de crédito que no está descontada");
    const e = Math.round(f.neto * 0.19);
    if (f.neto && f.bruto && Math.abs(f.neto + f.iva - f.bruto) > 2)
      add(id, "suma", "a", `Neto + IVA (${clp(f.neto + f.iva)}) no da el bruto (${clp(f.bruto)})`);
    else if (f.tipo === "FACTURA" && f.neto && Math.abs(e - f.iva) > 2) add(id, "iva", "a", `IVA ${clp(f.iva)}, debería ser ${clp(e)}`);
    if (f.rut && !rutOk(f.rut)) add(id, "rutdv", "a", "RUT con dígito verificador inválido");
    if (f.rut && rutDe[f.prov] && rutDe[f.prov] !== f.rut) {
      const o = provs.find((p) => p && p.rut === f.rut && p.nombre !== f.prov);
      add(id, "rutdist", "a", `RUT ${f.rut} no es el de ${f.prov}${o ? `: es el de ${o.nombre}` : ""}`);
    }
    if (!f.rut && f.tipo !== "CAJA CHICA") add(id, "rut", "w", "Falta RUT");
    if (!f.folio && f.tipo !== "CAJA CHICA") add(id, "folio", "w", "Falta folio");
    if (!f.fecha) add(id, "fecha", "w", "Falta fecha");
    else {
      const [i, u] = rango(f.p);
      if (dias(u, f.fecha) > 0) add(id, "fechaf", "w", "Fecha posterior a la quincena");
      else if (dias(f.fecha, i) > 25)
        add(id, "fechaf", "w", `Fecha ${f.fecha.split("-").reverse().join("-")} muy anterior a la quincena`);
    }
    if (!f.glosa) add(id, "glosa", "w", "Falta detalle");
  }
  return out;
}

export const COLS = [
  "Item", "Estado", "Proveedor", "Respaldo 1", "Respaldo 2", "Rut", "Orden de Compra", "N° Factura", "Fecha Emisión",
  "Vence", "Detalle/Glosa", "Monto Neto", "IVA (19%)", "Total Bruto", "GGCC o BODETEK", "PM-PF, PM-INPF, PM-OTROS",
  "Pago", "Comentario",
];

export const tipoDe = (folio: string, prov: string): TipoDoc =>
  /CAJA CHICA/.test(norm(prov))
    ? "CAJA CHICA"
    : /BOLETA/.test(norm(folio))
      ? "BOLETA HONORARIOS"
      : /^GD|GUIA/.test(norm(folio))
        ? "GUIA DESPACHO"
        : "FACTURA";

/** Lee texto copiado de una planilla (tabs, comillas de Excel). */
export function tsv(txt: string): string[][] {
  const rows: string[][] = [[]];
  let c = "",
    q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i]!;
    if (q) {
      if (ch === '"') {
        if (txt[i + 1] === '"') {
          c += '"';
          i++;
        } else q = false;
      } else c += ch;
    } else if (ch === '"' && !c) q = true;
    else if (ch === "\t") {
      rows.at(-1)!.push(c);
      c = "";
    } else if (ch === "\n") {
      rows.at(-1)!.push(c);
      c = "";
      rows.push([]);
    } else if (ch !== "\r") c += ch;
  }
  rows.at(-1)!.push(c);
  return rows;
}

/** Fila leída para importar (pegada o de un XML). */
export type FilaImportada = {
  cod?: string;
  prov: string;
  rut: string;
  tipo: TipoDoc;
  folio: string;
  oc: string;
  fecha: string;
  vence: string;
  glosa: string;
  neto: number;
  iva: number;
  bruto: number;
  cc: string;
  pm: string;
  com: string;
  r1: string;
  r2: string;
};

/** Filas pegadas desde la planilla de nómina (con o sin encabezados, mismo orden de columnas). */
export function pegado(txt: string): FilaImportada[] {
  let H = COLS.map(norm);
  const out: FilaImportada[] = [];
  for (const r0 of tsv(txt)) {
    const r = r0.map((x) => x.trim());
    if (r.some((x) => norm(x) === "PROVEEDOR")) {
      H = r.map(norm);
      continue;
    }
    const g = (...n: string[]) => {
      for (const k of n) {
        const i = H.indexOf(norm(k));
        if (i >= 0 && r[i]) return r[i]!;
      }
      return "";
    };
    const prov = g("Proveedor"),
      neto = plata(g("Monto Neto", "Neto")),
      bruto = plata(g("Total Bruto", "Total", "Bruto"));
    if (!prov || !(neto || bruto) || /^(CUENTA BANCARIA|TOTAL|PM-)/.test(norm(prov))) continue;
    const nf = g("N° Factura", "Factura", "Folio"),
      tipo = tipoDe(nf, prov);
    const o: FilaImportada = {
      prov: prov.toUpperCase(),
      rut: rutFmt(g("Rut")),
      tipo,
      folio: nf.replace(/^(boleta( de)? honorarios( n°)?|gu[ií]a de despacho|gd)\s*/i, ""),
      oc: g("Orden de Compra"),
      fecha: fechaIso(g("Fecha Emisión", "Fecha")),
      vence: fechaIso(g("Vence")),
      glosa: g("Detalle/Glosa", "Detalle", "Glosa"),
      neto: neto || (tipo === "FACTURA" ? Math.round(bruto / 1.19) : bruto),
      iva: plata(g("IVA (19%)", "IVA")) || (tipo === "FACTURA" || tipo === "GUIA DESPACHO" ? Math.round(neto * 0.19) : 0),
      bruto,
      cc: norm(g("GGCC o BODETEK")),
      pm: norm(g("PM-PF, PM-INPF, PM-OTROS")),
      com: g("Comentario"),
      r1: g("Respaldo 1"),
      r2: g("Respaldo 2"),
    };
    if (!o.bruto) o.bruto = o.neto + o.iva;
    out.push(o);
  }
  return out;
}

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const desXml = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
      e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTIDADES[e] ?? m,
    )
    .trim();

/** Factura electrónica del SII (DTE). 61 es nota de crédito. Lee varios documentos por archivo. */
export function dte(xml: string): FilaImportada[] {
  const out: FilaImportada[] = [];
  for (const [, doc] of xml.matchAll(/<(?:[\w-]+:)?Documento(?:\s[^>]*)?>([\s\S]*?)<\/(?:[\w-]+:)?Documento>/g)) {
    const todos = (n: string) =>
      [...doc!.matchAll(new RegExp(`<(?:[\\w-]+:)?${n}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${n}>`, "g"))].map((m) => desXml(m[1]!));
    const t = (n: string) => todos(n)[0] || "";
    const cod = t("TipoDTE"),
      neto = +t("MntNeto") || 0,
      ex = +t("MntExe") || 0;
    out.push({
      cod,
      prov: norm(t("RznSoc") || t("RznSocEmisor")),
      rut: rutFmt(t("RUTEmisor")),
      tipo: cod === "52" ? "GUIA DESPACHO" : "FACTURA",
      folio: t("Folio"),
      oc: "",
      fecha: t("FchEmis"),
      vence: t("FchVenc"),
      glosa: todos("NmbItem").join(", ").toUpperCase().slice(0, 400),
      neto: neto + ex,
      iva: +t("IVA") || 0,
      bruto: +t("MntTotal") || 0,
      cc: "",
      pm: "",
      com: "",
      r1: "",
      r2: "",
    });
  }
  return out;
}

/** Alertas de los movimientos de caja chica. */
export function controlesCaja(M: Record<string, Mov>, cajas: Record<number, Caja>, F: Record<string, Doc>): Record<string, Alerta[]> {
  const out: Record<string, Alerta[]> = {};
  const add = (id: string, k: string, n: Alerta["n"], t: string) => {
    if (!(M[id]!.ok || {})[k]) (out[id] = out[id] || []).push({ k, n, t });
  };
  const fol: Record<string, Doc> = {};
  for (const f of Object.values(F)) if (f.folio && f.tipo !== "CAJA CHICA") fol[norm(f.folio) + "|" + f.bruto] = f;
  const L = Object.entries(M);
  for (const [id, m] of L) {
    const c = cajas[m.caja],
      f = m.doc ? fol[norm(m.doc) + "|" + m.monto] : undefined;
    if (f) add(id, "ennom", "a", `Ya está en la nómina como ${f.prov} ${f.folio}, ${etiqueta(f.p)}`);
    const d = m.doc
      ? L.find(([i, x]) => i !== id && x.doc === m.doc && norm(x.empresa) === norm(m.empresa) && x.fecha && m.fecha && Math.abs(dias(x.fecha, m.fecha)) <= 15)
      : undefined;
    if (d) add(id, "dup", "a", `Documento ${m.doc} repetido en la caja N°${d[1].caja}`);
    if (m.tipo === "SIN DOCUMENTO" || !m.doc) add(id, "sindoc", "w", "Sin número de documento");
    if (!(m.links || []).length) add(id, "resp", "w", "Sin respaldo adjunto");
    if (!m.fecha) add(id, "fecha", "w", "Falta una fecha válida");
    else if (c?.fecha && dias(c.fecha, m.fecha) > 0) add(id, "fechaf", "w", "Fecha posterior a la rendición");
    if (!m.cc) add(id, "cc", "w", "Falta centro de costo");
  }
  return out;
}
