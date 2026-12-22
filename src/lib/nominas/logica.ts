/**
 * Nóminas: lógica de la nómina (sin pantalla), copiada del sistema de nóminas de Cristóbal:
 * categorías, recurrentes, cajas chicas conectadas, pendientes de revisión, etapas del flujo y exportación.
 */
import {
  controles,
  controlesCaja,
  etiqueta,
  norm,
  sugerir,
  type Alerta,
  type Sugerencia,
} from "@/lib/nominas/motor";
import type {
  Caja,
  CentroCosto,
  DatosNominas,
  Doc,
  EstadoQuincena,
  Evento,
  Mov,
  Observacion,
  Papel,
  Pm,
  Proveedor,
  Regla,
  TipoDoc,
  TipoMov,
} from "@/lib/nominas/tipos";

export const CATS: Record<string, string[]> = {
  "Equipamiento para trabajos": [],
  "Inversión en mejoras (Infraestructura y tecnología)": ["Infraestructura general", "Seguridad", "Tecnología", "Techumbres y canales"],
  "Inversión en mejoras (Imagen)": [
    "Fachadas (Limpieza, reparación y pintura) - Proveedores",
    "Fachadas (Limpieza, reparación y pintura) - Materiales",
    "Pórtico de entrada",
    "Letreros arrendatarios",
    "Jardines",
    "Otros",
  ],
  "Mantenciones periódicas": ["Techumbres y canales", "Rejas", "Sistemas de seguridad (Cámaras, barreras, etc.)", "Jardinería", "Otros"],
  "Arreglos por emergencias": ["Reparaciones lluvias"],
  "Gestiones de permisos y patentes": [],
  "Formalización de protocolos, normas, reglamentos": [],
  "No sé cómo categorizar": [],
};
export const CC: CentroCosto[] = ["GGCC", "BODETEK", "POR DEFINIR"];
export const PM: Pm[] = ["PM-PF", "PM-INPF", "PM-OTROS"];
export const PMN: Record<string, string> = { "PM-PF": "Pintura de fachadas", "PM-INPF": "Otros insumos de fachadas", "PM-OTROS": "Otros" };
export const ES = ["Con observación", "Con alerta", "Sin comentario"] as const;
export const TIPOS: TipoDoc[] = ["FACTURA", "GUIA DESPACHO", "BOLETA HONORARIOS", "BOLETA", "CAJA CHICA", "SIN DOCUMENTO"];
export const TM: TipoMov[] = ["FACTURA", "BOLETA", "SIN DOCUMENTO"];
export const CAJA_PROV = "CAJA CHICA PABLO RODRIGUEZ JARA";
/** Desde la 2ª quincena de diciembre 2026 rige la categorización nueva (categoría y subcategoría); antes, PM. */
export const CAT_DESDE = "2026-12-2";
export const NOSE = "No sé cómo categorizar";
export const SEP = " › ";
export const COMBOS = Object.entries(CATS).flatMap(([c, S]) => (S.length ? S.map((x) => c + SEP + x) : [c]));

export const nuevo = (p: string) => p >= CAT_DESDE;
export const catTxt = (x: { cat?: string; sub?: string }) => (x.cat ? x.cat + (x.sub ? SEP + x.sub : "") : "");
export const sinCat = (x: { cat?: string; sub?: string }) => !x.cat || x.cat === NOSE || (!!CATS[x.cat]?.length && !x.sub);
export const partir = (d: string) => {
  const [cat = "", sub = ""] = d.split(SEP);
  return { cat, sub };
};
export const pagar = (f: { bruto?: number; nc?: number }) => (f.bruto || 0) - (f.nc || 0);
export const sum = <T,>(L: T[], k: keyof T | ((x: T) => number)) =>
  L.reduce((a, x) => a + (typeof k === "function" ? k(x) : Number(x[k]) || 0), 0);
export const dmy = (d: string) => (d ? d.split("-").reverse().join("-") : "");
export const calzaProv = (n0: string, p: string) => {
  const n = norm(n0),
    q = norm(p);
  return !!n && (n === q || q.startsWith(n + " ") || n.startsWith(q + " "));
};

// ---- Etapas del flujo ----------------------------------------------------------------------------

export const PASOS: [string, string][] = [
  ["Pablo Rodríguez", "prepara y presenta"],
  ["Cristóbal Ditton", "aprueba la nómina"],
  ["Jessica Celedón", "prepara los pagos"],
  ["Cristóbal Ditton", "autoriza el pago"],
  ["Jessica Celedón", "paga"],
];
export const ETAPA: Record<EstadoQuincena, number> = {
  historica: 0,
  preparacion: 1,
  revision: 2,
  con_jessica: 3,
  por_autorizar: 4,
  autorizada: 5,
  pagada: 6,
};
export const ET = ["Histórica", "En preparación", "En revisión de Cristóbal", "Con Jessica", "Por autorizar", "Pago autorizado", "Pagada"];

/** Pablo y Cristóbal arman la nómina. */
export const arma = (papel: Papel | null) => papel === "gerente" || papel === "prepara";
/** Jessica y Cristóbal manejan cuentas y pagos. */
export const paga = (papel: Papel | null) => papel === "gerente" || papel === "paga";

/** Una gasto = un documento, o cada movimiento si es una caja chica conectada. */
export type Gasto = {
  id: string;
  prov: string;
  glosa: string;
  neto: number;
  bruto: number;
  cc: string;
  cat: string;
  sub: string;
  pm: string;
  fecha: string;
  rec: boolean | null;
  enCaja: boolean;
  /** Categoría estimada con las reglas (quincenas anteriores a la categorización nueva). */
  est: boolean;
  esr: boolean;
};

export type Indice = ReturnType<typeof construirIndice>;

/** Arma todo lo que la pantalla necesita a partir de los datos de la base. */
export function construirIndice(D: DatosNominas, papel: Papel | null) {
  const est: Record<string, EstadoQuincena> = Object.fromEntries(D.quincenas.map((q) => [q.id, q.estado]));
  const reglas: Regla[] = D.reglas;
  const provs: Proveedor[] = D.provs;
  const CJ: Record<number, Caja> = Object.fromEntries(D.cajas.map((c) => [c.n, c]));
  const adj: Record<string, { t: string; a: string }[]> = {};
  for (const a of D.archivos) (adj[a.objeto] ??= []).push({ t: a.nombre, a: a.id });
  const F: Record<string, Doc> = {};
  for (const d of [...D.docs].sort((a, b) => a.orden - b.orden)) F[d.id] = { ...d, links: [...d.links, ...(adj[d.id] ?? [])] };
  const M: Record<string, Mov> = {};
  for (const m of D.movs) M[m.id] = { ...m, links: [...m.links, ...(adj[m.id] ?? [])] };
  const obsDe: Record<string, Observacion> = Object.fromEntries(D.obs.map((o) => [o.objeto, o]));

  const etapa = (p: string) => ETAPA[est[p] ?? "historica"];
  /** No se puede cambiar (salvo comentarios cuando coment = true). */
  const cerrada = (p: string, coment = false) => {
    if (!arma(papel)) return true;
    const e = etapa(p);
    if (coment) return e > 2;
    return e === 2 ? papel !== "gerente" : e > 2;
  };
  const pers = () => D.quincenas.map((q) => q.id).sort().reverse();
  const docsDe = (p: string) => Object.entries(F).filter(([, f]) => f.p === p);
  const movs = (n: number) => Object.entries(M).filter(([, m]) => m.caja === n).sort((a, b) => a[1].n - b[1].n);
  const cajaDe = (f: Doc) => f.caja || (f.tipo === "CAJA CHICA" ? +(String(f.glosa).match(/N°\s*(\d+)/i) || [])[1]! || 0 : 0);
  const filaDe = (n: number) => Object.entries(F).find(([, f]) => f.caja === n);
  const obj = (id: string): Doc | Mov | undefined => F[id] || M[id];

  // Cajas conectadas: su monto y su reparto salen de los movimientos (salvo en el historial).
  for (const f of Object.values(F)) {
    const n = f.caja;
    if (!n || !CJ[n] || !etapa(f.p)) continue;
    const X = movs(n).map((x) => x[1]);
    const sp = (c: string) => sum(X.filter((m) => (c ? m.cc === c : !["GGCC", "BODETEK"].includes(m.cc))), "monto");
    f.neto = f.bruto = sum(X, "monto");
    f.iva = 0;
    f.split = { GGCC: sp("GGCC"), BODETEK: sp("BODETEK"), "": sp("") };
    const u = (Object.keys(f.split) as (keyof NonNullable<Doc["split"]>)[]).filter((k) => f.split![k]);
    f.cc = (u.length === 1 ? u[0] || "POR DEFINIR" : u.length ? "MIXTA" : "") as CentroCosto;
  }
  for (const [, f] of Object.entries(F)) {
    const n = f.caja;
    if (!n) continue;
    for (const [mid] of movs(n)) M[mid]!.p = f.p;
  }

  // Alertas: las de los documentos, más las de los movimientos de cada caja conectada.
  const A: Record<string, Alerta[]> = controles(F, provs);
  const B = controlesCaja(M, CJ, F);
  for (const [id, f] of Object.entries(F)) {
    const n = cajaDe(f);
    if (!n || !CJ[n]) continue;
    for (const [mid, m] of movs(n)) {
      if (!B[mid]) continue;
      B[mid] = B[mid]!.filter((a) => !f.ok?.[mid + a.k]);
      for (const a of B[mid]!) (A[id] ??= []).push({ k: mid + a.k, n: a.n, t: `${m.empresa || "Movimiento " + m.n}: ${a.t}` });
    }
  }
  Object.assign(A, B);

  const recs = () => provs.filter((p) => p.recurrente);
  const esRec = (x: { rec?: boolean | null; prov?: string; empresa?: string }) =>
    x.rec === true || x.rec === false ? x.rec : recs().some((p) => calzaProv(x.prov || x.empresa || "", p.nombre));
  const sugCat = (x: { glosa?: string; prov?: string; empresa?: string }): Sugerencia =>
    sugerir({ glosa: x.glosa, prov: x.prov || x.empresa }, reglas, "cat");
  const pone = (f: Doc, k: "cc" | "pm" | "cat"): Partial<Doc> =>
    k === "cat" ? partir(sugCat(f).destino) : ({ [k]: sugerir(f, reglas, k).destino } as Partial<Doc>);

  function gastos(p: string): Gasto[] {
    return docsDe(p)
      .flatMap(([id, f]): Omit<Gasto, "est" | "esr">[] =>
        f.split
          ? movs(f.caja!).map(([i, m]) => ({
              id: i,
              prov: m.empresa,
              glosa: m.glosa,
              neto: m.monto,
              bruto: m.monto,
              cc: m.cc,
              cat: m.cat,
              sub: m.sub,
              pm: "",
              fecha: m.fecha,
              rec: m.rec,
              enCaja: true,
            }))
          : [{ id, prov: f.prov, glosa: f.glosa, neto: f.neto, bruto: pagar(f), cc: f.cc, cat: f.cat, sub: f.sub, pm: f.pm, fecha: f.fecha, rec: f.rec, enCaja: false }],
      )
      .map((x) => {
        const e = !x.cat && !nuevo(p);
        const c = e ? partir(sugCat(x).destino) : { cat: x.cat || "", sub: x.sub || "" };
        return { ...x, ...c, est: e, esr: esRec(x) };
      });
  }

  const sinCom = (p: string) =>
    docsDe(p).flatMap(([id, f]) => (f.caja ? movs(f.caja).filter((x) => !x[1].com).map((x) => x[0]) : f.com ? [] : [id]));

  function pendientes(L: [string, Doc][]) {
    const r = { plata: [] as string[], faltan: [] as string[], cc: [] as string[], reunion: {} as Record<string, string[]>, pm: [] as string[], cat: [] as string[], n: 0 };
    for (const [id, f] of L) {
      const a = A[id] || [];
      if (a.some((x) => x.n === "a")) r.plata.push(id);
      else if (a.length) r.faltan.push(id);
      if (!(f.neto || f.bruto) || f.split) continue;
      const s = sugerir(f, reglas, "cc"),
        m = sugerir(f, reglas, "pm");
      if (!f.ok?.cc) {
        if (s.destino === "POR DEFINIR") (r.reunion[s.nombre] ??= []).push(id);
        else if (f.cc !== s.destino) r.cc.push(id);
      }
      if (nuevo(f.p)) {
        const k = sugCat(f).destino;
        if (!f.ok?.cat && (sinCat(f) || (k !== NOSE && catTxt(f) !== k))) r.cat.push(id);
      } else if (!f.ok?.pm && f.pm !== m.destino) r.pm.push(id);
    }
    r.n = r.plata.length + r.cc.length;
    return r;
  }

  /** Neto de una parte (GGCC, BODETEK o por definir), contando el reparto de las cajas conectadas. */
  const parte = (L: Doc[], v?: string) =>
    sum(L, (f) => (f.split ? f.split[(v || "") as keyof NonNullable<Doc["split"]>] : (v ? f.cc === v : !f.cc || f.cc === "POR DEFINIR") ? f.neto : 0));

  /** Último gasto de un proveedor recurrente (para "Faltan en el mes"). */
  function ultimo(p: Proveedor) {
    const L = [
      ...pers().flatMap((q) => gastos(q).map((x) => ({ ...x, p: q, monto: x.enCaja ? x.neto : undefined }))),
      ...Object.values(M)
        .filter((m) => !m.p)
        .map((m) => ({ prov: m.empresa, neto: m.monto, p: m.fecha.slice(0, 7), monto: m.monto as number | undefined })),
    ];
    return L.filter((x) => calzaProv(x.prov, p.nombre) && x.neto && (x.monto === undefined || p.caja)).sort((a, b) => b.p.localeCompare(a.p))[0];
  }

  /** Proveedores recurrentes que todavía no aparecen en el mes. */
  function faltan(per: string) {
    if (per.endsWith("-0")) return [];
    const mes = per.slice(0, 7);
    const deMes = pers()
      .filter((p) => p.startsWith(mes))
      .flatMap(gastos);
    return recs().filter(
      (p) =>
        !deMes.some((x) => calzaProv(x.prov, p.nombre) && (!x.enCaja || p.caja)) &&
        !Object.values(M).some((m) => p.caja && m.fecha.startsWith(mes) && calzaProv(m.empresa, p.nombre)),
    );
  }

  return {
    D,
    papel,
    est,
    F,
    M,
    CJ,
    A,
    reglas,
    provs,
    obsDe,
    etapa,
    cerrada,
    pers,
    docsDe,
    movs,
    cajaDe,
    filaDe,
    obj,
    recs,
    esRec,
    sugCat,
    pone,
    gastos,
    sinCom,
    pendientes,
    parte,
    ultimo,
    faltan,
    provDe: (n: string) => provs.find((p) => p.nombre === n),
  };
}

/** Pasos del flujo de una quincena: quién y cuándo (para la barra del flujo). */
export function pasosHechos(eventos: Evento[], p: string) {
  const E = eventos.filter((e) => e.p === p).sort((a, b) => a.id - b.id);
  const ult = (a: string) => [...E].reverse().find((e) => e.accion === a);
  return {
    presentada: ult("presentar"),
    aprobada: ult("aprobar"),
    preparada: ult("preparar"),
    autorizada: ult("autorizar"),
    pagada: ult("pagar"),
    /** Última devolución, si es lo último que pasó. */
    devuelta: (() => {
      const x = E.at(-1);
      return x && (x.accion === "devolver_pablo" || x.accion === "devolver_jessica") ? x : undefined;
    })(),
  };
}

/** Filas para "Copiar tabla" (mismo orden que la planilla de nómina). */
export function filasCopiar(I: Indice, p: string): (string | number)[][] {
  return I.docsDe(p).map(([, f], i) => [
    i + 1,
    I.etapa(p) ? ET[I.etapa(p)]! : f.estado,
    f.prov,
    f.r1,
    f.r2,
    f.rut,
    f.oc,
    f.folio,
    dmy(f.fecha),
    dmy(f.vence),
    f.glosa,
    f.neto,
    f.iva,
    f.bruto,
    f.cc,
    f.pm,
    !I.etapa(p) && f.estado === "Pagada" ? "PAGADA" : "",
    [f.com, f.nc ? "NC $" + Math.round(f.nc).toLocaleString("es-CL") : ""].filter(Boolean).join(" · "),
    I.esRec(f) ? "Recurrente" : "No recurrente",
    f.cat || "",
    f.sub || "",
  ]);
}

/** Texto con tabs para pegar en una planilla (A1). */
export function aTsv(filas: (string | number | null | undefined)[][]): string {
  return filas
    .map((r) =>
      r
        .map((x0) => {
          const x = String(x0 ?? "");
          return /[\t\n"]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x;
        })
        .join("\t"),
    )
    .join("\n");
}

export const etiquetaQuincena = etiqueta;

/** Texto del aviso para mandar por WhatsApp o correo después de un paso del flujo. */
export function textoAviso(accion: string, p: string, total: string, nota = ""): { a: string; txt: string } {
  const e = etiqueta(p);
  switch (accion) {
    case "presentar":
      return { a: "Cristóbal", txt: `Cristóbal, la nómina ${e} está lista para tu revisión: ${total}.` };
    case "aprobar":
      return { a: "Jessica", txt: `Jessica, Cristóbal aprobó la nómina ${e}: ${total}. Prepara los pagos y avísale para que los autorice. No pagues todavía.` };
    case "preparar":
      return { a: "Cristóbal", txt: `Cristóbal, los pagos de la nómina ${e} están preparados: ${total}. Falta tu autorización para pagar.` };
    case "autorizar":
      return { a: "Jessica", txt: `Jessica, Cristóbal autorizó el pago de la nómina ${e}: ${total}. Ya puedes pagar.` };
    case "devolver_pablo":
      return { a: "Pablo", txt: `Pablo, Cristóbal devolvió la nómina ${e}: ${nota}` };
    case "devolver_jessica":
      return { a: "Jessica", txt: `Jessica, no pagues la nómina ${e}. Cristóbal la devolvió: ${nota}` };
    case "pagar":
      return { a: "Cristóbal", txt: `Cristóbal, la nómina ${e} quedó pagada: ${total}.` };
    default:
      return { a: "", txt: "" };
  }
}
