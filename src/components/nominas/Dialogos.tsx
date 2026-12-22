"use client";

/**
 * Nóminas: ventanas (agregar documento, importar, movimiento de caja, proveedor, cuenta, regla, pasos del flujo…).
 * Mismo contenido que las del sistema anterior; al guardar, la base revisa permisos y bloqueos.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useAcciones } from "@/components/nominas/acciones";
import { Boton, Campo, Chips, claseInput, Enlaces, Modal, Nota, Pie, SubirDoc, type Dialogo } from "@/components/nominas/comunes";
import { totTxt } from "@/components/nominas/PaginaNominas";
import { useCuentasCompletas } from "@/components/nominas/VistaPagos";
import * as G from "@/lib/nominas/guardar";
import {
  CAJA_PROV,
  CATS,
  CC,
  catTxt,
  COMBOS,
  dmy,
  nuevo,
  pagar,
  partir,
  PM,
  sinCat,
  sum,
  textoAviso,
  TIPOS,
  TM,
} from "@/lib/nominas/logica";
import { clp, controles, dte, etiqueta, orden, pegado, plata, rutFmt, rutOk, siguiente, sugerir, type FilaImportada } from "@/lib/nominas/motor";
import type { AccionFlujo, CentroCosto, Doc, Mov, Pm, Regla, TipoDoc, TipoMov } from "@/lib/nominas/tipos";

const hoy = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });
const Err = ({ t }: { t: string }) => (t ? <p className="mt-2 text-red-700">{t}</p> : null);
const Sel = ({ v, set, L, vacio, label }: { v: string; set: (v: string) => void; L: readonly string[]; vacio?: string; label?: string }) => (
  <select className={claseInput} value={v} aria-label={label} onChange={(e) => set(e.target.value)}>
    {vacio !== undefined && <option value="">{vacio}</option>}
    {L.map((x) => (
      <option key={x}>{x}</option>
    ))}
  </select>
);

export function Dialogos({ dlg, yo }: { dlg: Dialogo; yo: string }) {
  const { cerrar } = useAcciones();
  switch (dlg.tipo) {
    case "doc":
      return <DDoc key={dlg.id ?? "nuevo"} id={dlg.id} ini={dlg.ini} />;
    case "importar":
      return <DImportar />;
    case "mov":
      return <DMov id={dlg.id} />;
    case "prov":
      return <DProv id={dlg.id} />;
    case "cuenta":
      return <DCuenta nombre={dlg.nombre} />;
    case "regla":
      return <DRegla id={dlg.id} eje={dlg.eje} />;
    case "nota":
      return <DNota {...dlg} />;
    case "aviso":
      return <DAviso a={dlg.a} txt={dlg.txt} />;
    case "paso":
      return <DPaso accion={dlg.accion} yo={yo} />;
    case "quincena":
      return <DQuincena />;
    case "caja":
      return <DCaja n={dlg.n} nueva={dlg.nueva} />;
    case "enviarCaja":
      return <DEnviarCaja n={dlg.n} />;
    case "ronda":
      return <DRonda key={dlg.i} ids={dlg.ids} i={dlg.i} />;
    case "copiar":
      return (
        <Modal titulo={dlg.titulo} onClose={cerrar}>
          <textarea className={claseInput} rows={12} readOnly value={dlg.txt} onFocus={(e) => e.target.select()} />
          <div className="mt-4 flex justify-end">
            <Boton onClick={cerrar}>Listo</Boton>
          </div>
        </Modal>
      );
  }
}

// ---- Adjuntos dentro de una ventana -------------------------------------------------------------

function Adjuntos({ id, etiqueta: et, pendientes, setPendientes }: { id: string | null; etiqueta: string; pendientes: File[]; setPendientes: (L: File[]) => void }) {
  const A = useAcciones();
  const x = id ? A.I.obj(id) : undefined;
  const subidos = (x?.links ?? []).filter((l) => l.a);
  const drive = (x?.links ?? []).filter((l) => !l.a);
  return (
    <div className="col-span-6 text-sm text-neutral-600">
      {et} (PDF o foto)
      <div className="mt-1 flex flex-wrap items-center gap-2 text-neutral-900">
        <Enlaces L={drive} />
        {subidos.map((l) => (
          <span key={l.a} className="rounded bg-neutral-100 px-2 py-1">
            <a className="text-[#1240e0] hover:underline" href={`/api/nominas/archivo/${l.a}`} target="_blank" rel="noopener noreferrer">
              {l.t}
            </a>{" "}
            <button type="button" className="text-red-700 hover:underline" onClick={() => void A.correr(() => G.quitarArchivo(l.a!), "Archivo quitado.")}>
              Quitar
            </button>
          </span>
        ))}
        {pendientes.map((f, i) => (
          <span key={i} className="rounded bg-amber-50 px-2 py-1">
            {f.name}{" "}
            <button type="button" className="text-red-700 hover:underline" onClick={() => setPendientes(pendientes.filter((_, j) => j !== i))}>
              Quitar
            </button>
          </span>
        ))}
        <SubirDoc
          lnk={false}
          texto="Elegir archivo"
          onArchivos={(L) => {
            const malos = L.map(G.revisarArchivo).filter(Boolean);
            if (malos.length) A.aviso(malos.join(" "));
            const buenos = L.filter((f) => !G.revisarArchivo(f));
            if (!buenos.length) return;
            if (id) void A.adjuntar(id, buenos);
            else setPendientes([...pendientes, ...buenos]);
          }}
        />
      </div>
      {!id && pendientes.length > 0 && <p className="mt-1">Se suben al guardar.</p>}
    </div>
  );
}

// ---- Documento ------------------------------------------------------------------------------------

type FormDoc = {
  p: string;
  prov: string;
  rut: string;
  tipo: TipoDoc;
  folio: string;
  fecha: string;
  vence: string;
  oc: string;
  glosa: string;
  neto: string;
  iva: string;
  nc: string;
  cc: string;
  rec: string;
  pm: string;
  cat: string;
  sub: string;
  com: string;
};

function DDoc({ id, ini }: { id: string | null; ini?: Partial<Doc> }) {
  const A = useAcciones();
  const { I, per, cerrar } = A;
  const base: Doc | undefined = id ? A.docBase(id) : undefined;
  const f0: Partial<Doc> = base ?? { p: per, tipo: "FACTURA", fecha: hoy(), sec: "spot", ...ini };
  const [v, setV] = useState<FormDoc>({
    p: f0.p ?? per,
    prov: f0.prov ?? "",
    rut: f0.rut ?? "",
    tipo: f0.tipo ?? "FACTURA",
    folio: f0.folio ?? "",
    fecha: f0.fecha ?? "",
    vence: f0.vence ?? "",
    oc: f0.oc ?? "",
    glosa: f0.glosa ?? "",
    neto: f0.neto ? String(f0.neto) : "",
    iva: f0.iva ? String(f0.iva) : "",
    nc: f0.nc ? String(f0.nc) : "",
    cc: f0.cc ?? "",
    rec: f0.rec === true ? "1" : f0.rec === false ? "0" : "",
    pm: f0.pm ?? "",
    cat: f0.cat ?? "",
    sub: f0.sub ?? "",
    com: f0.com ?? "",
  });
  // "m" = lo eligió la persona (no se pisa con la sugerencia).
  const [man, setMan] = useState({ cc: !!id && !!f0.cc, pm: !!id && !!f0.pm, cat: !!id && !!f0.cat });
  const [pend, setPend] = useState<File[]>([]);
  const [err, setErr] = useState("");
  const set = <K extends keyof FormDoc>(k: K, x: FormDoc[K]) => setV((o) => ({ ...o, [k]: x }));
  const nv = nuevo(v.p);
  const neto = plata(v.neto),
    iva = plata(v.iva);
  const leer = (x: FormDoc): Doc => ({
    ...(base ?? {
      id: "_n",
      orden: 1e9,
      estado: "Pendiente",
      sec: (ini?.sec ?? "spot") as Doc["sec"],
      r1: "",
      r2: "",
      ok: {},
      links: [],
      caja: null,
    }),
    p: x.p,
    prov: x.prov.trim().toUpperCase(),
    rut: rutFmt(x.rut),
    tipo: x.tipo,
    folio: x.folio.trim(),
    fecha: x.fecha,
    vence: x.vence,
    oc: x.oc.trim(),
    glosa: x.glosa.trim(),
    neto,
    iva,
    bruto: !neto && !iva && base ? base.bruto : neto + iva,
    nc: plata(x.nc),
    cc: x.cc as CentroCosto,
    pm: (nv ? (base?.pm ?? "") : x.pm) as Pm,
    cat: nv ? x.cat : (base?.cat ?? ""),
    sub: nv ? x.sub : (base?.sub ?? ""),
    rec: x.rec === "" ? null : x.rec === "1",
    com: x.com.trim(),
  });
  const f1 = leer(v);
  const hay = !!(f1.prov || f1.glosa);
  const a = sugerir(f1, I.reglas, "cc"),
    b = nv ? I.sugCat(f1) : sugerir(f1, I.reglas, "pm");
  // Mientras no lo elija la persona, se usa lo que sugieren las reglas (como en el sistema anterior).
  const sc = partir(b.destino);
  const ef: FormDoc = {
    ...v,
    cc: hay && !man.cc ? a.destino : v.cc,
    cat: hay && nv && !man.cat ? sc.cat : v.cat,
    sub: hay && nv && !man.cat ? sc.sub : v.sub,
    pm: hay && !nv && !man.pm ? b.destino : v.pm,
  };
  const f = leer(ef);
  const al = hay && f.neto ? (controles({ ...I.F, [id ?? "_n"]: f }, I.provs)[id ?? "_n"] ?? []) : [];

  const ok = async () => {
    if (!f.prov || !(f.neto || f.bruto || id)) return setErr("Falta el proveedor o el monto neto.");
    if (I.cerrada(f.p) || (base && I.cerrada(base.p))) return setErr("Esta quincena ya fue presentada. Para cambiarla, retírala o pide a Cristóbal que la devuelva.");
    if (f.rut && !rutOk(f.rut)) return setErr("El dígito verificador del RUT no calza.");
    const fin = { ...f, ok: { ...f.ok } };
    if (base) {
      if (fin.cc !== base.cc) fin.ok.cc = true;
      if (fin.pm !== base.pm) fin.ok.pm = true;
      if (catTxt(fin) !== catTxt(base)) fin.ok.cat = true;
    } else {
      if (man.cc) fin.ok.cc = fin.cc !== "POR DEFINIR";
      if (man.pm) fin.ok.pm = true;
      if (man.cat) fin.ok.cat = true;
    }
    const listo = await A.correr(async () => {
      if (!I.provDe(fin.prov)) await G.asegurarProvs([{ nombre: fin.prov, rut: fin.rut }]);
      if (base) await G.cambiarDocs([fin]);
      else {
        const [nuevoId] = await G.agregarDocs([fin]);
        for (const x of pend) await G.subirArchivo(nuevoId!, false, x);
      }
    }, "Guardado.");
    if (listo) cerrar();
  };

  return (
    <Modal titulo={id ? "Editar documento" : "Agregar documento"} onClose={cerrar} ancho="max-w-3xl">
      <div className="grid grid-cols-6 gap-3">
        <Campo etiqueta="Proveedor" ancho="sm:col-span-4">
          <input className={claseInput} list="nom-provs" autoComplete="off" value={v.prov} onChange={(e) => set("prov", e.target.value)} />
          <datalist id="nom-provs">
            {I.provs.map((p) => (
              <option key={p.id} value={p.nombre} />
            ))}
          </datalist>
        </Campo>
        <Campo etiqueta="RUT">
          <input className={claseInput} value={v.rut} onChange={(e) => set("rut", e.target.value)} />
        </Campo>
        <Campo etiqueta="Tipo">
          <Sel v={v.tipo} set={(x) => set("tipo", x as TipoDoc)} L={TIPOS} />
        </Campo>
        <Campo etiqueta="Folio">
          <input className={claseInput} value={v.folio} onChange={(e) => set("folio", e.target.value)} />
        </Campo>
        <Campo etiqueta="Quincena">
          <select className={claseInput} value={v.p} onChange={(e) => set("p", e.target.value)}>
            {I.pers().map((p) => (
              <option key={p} value={p} disabled={I.cerrada(p)}>
                {etiqueta(p)}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Fecha de emisión">
          <input type="date" className={claseInput} value={v.fecha} onChange={(e) => set("fecha", e.target.value)} />
        </Campo>
        <Campo etiqueta="Vence">
          <input type="date" className={claseInput} value={v.vence} onChange={(e) => set("vence", e.target.value)} />
        </Campo>
        <Campo etiqueta="Orden de compra">
          <input className={claseInput} value={v.oc} onChange={(e) => set("oc", e.target.value)} />
        </Campo>
        <Campo etiqueta="Detalle" ancho="sm:col-span-6">
          <textarea className={claseInput} rows={2} value={v.glosa} onChange={(e) => set("glosa", e.target.value)} />
        </Campo>
        <Campo etiqueta="Monto neto">
          <input inputMode="numeric" className={claseInput} value={v.neto} onChange={(e) => set("neto", e.target.value)} />
        </Campo>
        <Campo etiqueta="IVA">
          <input inputMode="numeric" className={claseInput} value={v.iva} onChange={(e) => set("iva", e.target.value)} />
        </Campo>
        <Campo etiqueta="Nota de crédito">
          <input inputMode="numeric" className={claseInput} value={v.nc} onChange={(e) => set("nc", e.target.value)} />
        </Campo>
        <div className="col-span-6 rounded-md bg-[#eef2ff] px-3 py-2">
          <b>Total {clp(f.bruto - f.nc)}</b>
          {hay ? (
            <>
              {" "}
              &nbsp; {a.destino} por “{a.nombre}”: {a.por}. {b.destino}: {b.nombre}. {I.esRec(f) ? "Gasto recurrente." : ""}
            </>
          ) : (
            <> &nbsp; La categoría se sugiere al escribir proveedor y detalle.</>
          )}
          <br />
          <Chips L={al} />
        </div>
        <Campo etiqueta="GGCC o Bodetek" ancho="sm:col-span-3">
          <Sel
            v={ef.cc}
            set={(x) => {
              set("cc", x);
              setMan((m) => ({ ...m, cc: true }));
            }}
            L={CC}
            vacio="Sin asignar"
          />
        </Campo>
        <Campo etiqueta="Tipo de gasto" ancho="sm:col-span-3">
          <select className={claseInput} value={v.rec} onChange={(e) => set("rec", e.target.value)}>
            <option value="">Según el proveedor</option>
            <option value="1">Recurrente</option>
            <option value="0">No recurrente</option>
          </select>
        </Campo>
        {nv ? (
          <>
            <Campo etiqueta="Categoría" ancho="sm:col-span-3">
              <Sel
                v={ef.cat}
                set={(x) => {
                  setV((o) => ({ ...o, cat: x, sub: "" }));
                  setMan((m) => ({ ...m, cat: true }));
                }}
                L={Object.keys(CATS)}
                vacio="Sin asignar"
              />
            </Campo>
            <Campo etiqueta="Subcategoría" ancho="sm:col-span-3">
              <Sel
                v={ef.sub}
                set={(x) => {
                  setV((o) => ({ ...o, cat: ef.cat, sub: x }));
                  setMan((m) => ({ ...m, cat: true }));
                }}
                L={CATS[ef.cat] ?? []}
                vacio="No aplica"
              />
            </Campo>
          </>
        ) : (
          <Campo etiqueta="Plan de mantención" ancho="sm:col-span-6">
            <Sel
              v={ef.pm}
              set={(x) => {
                set("pm", x);
                setMan((m) => ({ ...m, pm: true }));
              }}
              L={PM}
              vacio="Sin asignar"
            />
          </Campo>
        )}
        <Adjuntos id={id} etiqueta="Documento" pendientes={pend} setPendientes={setPend} />
        <Campo etiqueta="Comentario para Cristóbal" ancho="sm:col-span-6">
          <textarea className={claseInput} rows={3} placeholder="Para qué fue, quién lo pidió, dónde se usó" value={v.com} onChange={(e) => set("com", e.target.value)} />
        </Campo>
      </div>
      <Err t={err} />
      <Pie
        onCancel={cerrar}
        onOk={() => void ok()}
        ocupado={A.ocupado}
        extra={
          id && !I.cerrada(f0.p ?? per) ? (
            <Boton
              onClick={() => {
                if (confirm("¿Eliminar este documento?")) void A.borrar(id).then((x) => x && cerrar());
              }}
            >
              Eliminar
            </Boton>
          ) : undefined
        }
      />
    </Modal>
  );
}

// ---- Importar -------------------------------------------------------------------------------------

function DImportar() {
  const A = useAcciones();
  const { I, per, cerrar } = A;
  const [txt, setTxt] = useState("");
  const [filas, setFilas] = useState<FilaImportada[]>([]);
  const [nota, setNota] = useState("");
  const ya = (r: FilaImportada) => Object.values(I.F).some((f) => r.folio && f.rut === r.rut && f.folio === r.folio);
  const leerXml = async (L: File[]) => {
    const R: FilaImportada[] = [];
    let malos = 0;
    for (const x of L) {
      const r = dte(await x.text());
      if (r.length) R.push(...r);
      else malos++;
    }
    const nc = R.filter((r) => r.cod === "61").length;
    setFilas(R.filter((r) => r.cod !== "61"));
    setNota([malos ? `${malos} archivo${malos > 1 ? "s" : ""} sin facturas que leer.` : "", nc ? `${nc} nota${nc > 1 ? "s" : ""} de crédito: regístralas en el documento que corrigen.` : ""].filter(Boolean).join(" "));
  };
  const ok = async () => {
    const L: Doc[] = filas.map((r) => {
      const pr = I.provs.find((p) => p.rut && p.rut === r.rut);
      const f: Doc = {
        id: "_n",
        orden: 0,
        p: per,
        estado: "Pendiente",
        sec: "spot",
        prov: pr?.nombre ?? r.prov,
        rut: r.rut,
        tipo: r.tipo,
        folio: r.folio,
        oc: r.oc,
        fecha: r.fecha,
        vence: r.vence,
        glosa: r.glosa,
        neto: r.neto,
        iva: r.iva,
        bruto: r.bruto,
        nc: 0,
        cc: (CC as string[]).includes(r.cc) ? (r.cc as CentroCosto) : "",
        pm: (PM as string[]).includes(r.pm) ? (r.pm as Pm) : "",
        cat: "",
        sub: "",
        rec: null,
        r1: r.r1,
        r2: r.r2,
        com: r.com,
        ok: {},
        links: [],
        caja: null,
      };
      if (!f.cc) f.cc = sugerir(f, I.reglas, "cc").destino as CentroCosto;
      if (nuevo(per)) Object.assign(f, { pm: "" }, I.pone(f, "cat"));
      else if (!f.pm) f.pm = sugerir(f, I.reglas, "pm").destino as Pm;
      return f;
    });
    const n = L.length;
    const listo = await A.correr(async () => {
      await G.asegurarProvs(L.filter((f) => !I.provDe(f.prov)).map((f) => ({ nombre: f.prov, rut: f.rut })));
      await G.agregarDocs(L);
    }, `${n} documentos importados.`);
    if (listo) cerrar();
  };
  return (
    <Modal titulo={`Importar a ${etiqueta(per)}`} onClose={cerrar}>
      <p className="my-2.5">Pega filas copiadas de tu planilla (con o sin encabezados, mismo orden de columnas), o elige los XML de las facturas electrónicas del SII.</p>
      <textarea
        className={claseInput}
        rows={7}
        placeholder="Pega aquí"
        aria-label="Filas pegadas"
        value={txt}
        onChange={(e) => {
          setTxt(e.target.value);
          setFilas(pegado(e.target.value));
          setNota("");
        }}
      />
      <p className="mb-1 mt-3">Archivos XML</p>
      <input type="file" accept=".xml,text/xml" multiple onChange={(e) => void leerXml([...(e.target.files ?? [])])} />
      {(filas.length > 0 || nota) && (
        <div className="my-3.5">
          <b>
            {filas.length} documentos, neto {clp(sum(filas, "neto"))}
          </b>
          {nota && <Nota>{nota}</Nota>}
          <div className="mt-2 max-h-[220px] overflow-auto">
            <table className="w-full">
              <tbody>
                {filas.map((r, i) => (
                  <tr key={i} className="border-b border-neutral-200">
                    <td className="p-1.5">
                      {r.prov} {r.folio}
                      {ya(r) && <span className="ml-1 rounded bg-red-50 px-1.5 text-[13px] text-red-800">Ya registrado</span>}
                      <div className="text-sm text-neutral-600">{r.glosa}</div>
                    </td>
                    <td className="p-1.5">{r.cc || sugerir(r, I.reglas, "cc").destino}</td>
                    <td className="p-1.5 text-right">{clp(r.neto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <Pie onCancel={cerrar} onOk={() => void ok()} okTxt="Importar" ocupado={A.ocupado || !filas.length} />
    </Modal>
  );
}

// ---- Movimiento de caja chica ---------------------------------------------------------------------

function DMov({ id }: { id: string | null }) {
  const A = useAcciones();
  const { I, cajaN, cerrar } = A;
  const m0: Mov = (id ? A.movBase(id) : undefined) ?? {
    id: "",
    caja: cajaN,
    n: 0,
    fecha: hoy(),
    doc: "",
    tipo: "BOLETA",
    empresa: "",
    glosa: "",
    monto: 0,
    cc: "",
    cat: "",
    sub: "",
    rec: null,
    com: "",
    ok: {},
    links: [],
  };
  const [v, setV] = useState({ ...m0, monto: m0.monto ? String(m0.monto) : "" });
  const [pend, setPend] = useState<File[]>([]);
  const [err, setErr] = useState("");
  const set = (k: string, x: string) => setV((o) => ({ ...o, [k]: x }));
  const ok = async () => {
    const n: Mov = { ...m0, ...v, empresa: v.empresa.trim().toUpperCase(), glosa: v.glosa.trim(), com: v.com.trim(), monto: plata(v.monto) };
    if (!n.monto || !n.glosa) return setErr("Falta el detalle o el monto.");
    if (!id) n.n = Math.max(0, ...I.movs(cajaN).map((x) => x[1].n)) + 1;
    const listo = await A.correr(async () => {
      const nid = await G.guardarMov(n, !id);
      for (const x of pend) await G.subirArchivo(nid, true, x);
    }, "Movimiento guardado.");
    if (listo) cerrar();
  };
  const empresas = [...new Set(Object.values(I.M).map((x) => x.empresa).filter(Boolean))].sort();
  return (
    <Modal titulo={`${id ? "Editar movimiento" : "Agregar movimiento"} de la caja N°${m0.caja}`} onClose={cerrar} ancho="max-w-3xl">
      <div className="grid grid-cols-6 gap-3">
        <Campo etiqueta="Empresa" ancho="sm:col-span-4">
          <input className={claseInput} list="nom-emp" autoComplete="off" value={v.empresa} onChange={(e) => set("empresa", e.target.value)} />
          <datalist id="nom-emp">
            {empresas.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </Campo>
        <Campo etiqueta="Monto total">
          <input inputMode="numeric" className={claseInput} value={v.monto} onChange={(e) => set("monto", e.target.value)} />
        </Campo>
        <Campo etiqueta="Tipo">
          <Sel v={v.tipo} set={(x) => set("tipo", x as TipoMov)} L={TM} />
        </Campo>
        <Campo etiqueta="Número de documento">
          <input className={claseInput} value={v.doc} onChange={(e) => set("doc", e.target.value)} />
        </Campo>
        <Campo etiqueta="Fecha">
          <input type="date" className={claseInput} value={v.fecha} onChange={(e) => set("fecha", e.target.value)} />
        </Campo>
        <Campo etiqueta="Detalle" ancho="sm:col-span-6">
          <textarea className={claseInput} rows={2} value={v.glosa} onChange={(e) => set("glosa", e.target.value)} />
        </Campo>
        <Campo etiqueta="Comentario para Cristóbal" ancho="sm:col-span-6">
          <textarea className={claseInput} rows={3} placeholder="Para qué fue, quién lo pidió, dónde se usó" value={v.com} onChange={(e) => set("com", e.target.value)} />
        </Campo>
        <Campo etiqueta="GGCC o Bodetek">
          <Sel v={v.cc} set={(x) => set("cc", x)} L={CC} vacio="Sin asignar" />
        </Campo>
        <Campo etiqueta="Categoría">
          <Sel v={v.cat} set={(x) => setV((o) => ({ ...o, cat: x, sub: "" }))} L={Object.keys(CATS)} vacio="Sin asignar" />
        </Campo>
        <Campo etiqueta="Subcategoría">
          <Sel v={v.sub} set={(x) => set("sub", x)} L={CATS[v.cat] ?? []} vacio="No aplica" />
        </Campo>
        <Adjuntos id={id} etiqueta="Respaldo" pendientes={pend} setPendientes={setPend} />
      </div>
      <Err t={err} />
      <Pie
        onCancel={cerrar}
        onOk={() => void ok()}
        ocupado={A.ocupado}
        extra={
          id ? (
            <Boton
              onClick={() => {
                if (confirm("¿Eliminar este movimiento?")) void A.correr(() => G.borrarMov(id), "Movimiento eliminado.").then((x) => x && cerrar());
              }}
            >
              Eliminar
            </Boton>
          ) : undefined
        }
      />
    </Modal>
  );
}

// ---- Proveedor, cuenta y regla -------------------------------------------------------------------

function DProv({ id }: { id: string | null }) {
  const A = useAcciones();
  const { I, cerrar } = A;
  const p0 = (id && I.provs.find((p) => p.id === id)) || { id: "", nombre: "", rut: "", recurrente: false, caja: false, nota: "" };
  const [v, setV] = useState(p0);
  const [err, setErr] = useState("");
  const ok = async () => {
    const nombre = v.nombre.trim().toUpperCase(),
      rut = rutFmt(v.rut);
    if (!nombre) return setErr("Falta el nombre.");
    if (rut && !rutOk(rut)) return setErr("El dígito verificador del RUT no calza.");
    if (!id && I.provDe(nombre)) return setErr("Ese proveedor ya existe.");
    if (await A.correr(() => G.guardarProv({ ...v, nombre, rut, nota: v.nota.trim() }, !id), "Proveedor guardado.")) cerrar();
  };
  return (
    <Modal titulo={id ? p0.nombre : "Agregar proveedor"} onClose={cerrar}>
      <div className="grid grid-cols-6 gap-3">
        <Campo etiqueta="Nombre" ancho="sm:col-span-4">
          <input className={claseInput} readOnly={!!id} value={v.nombre} onChange={(e) => setV({ ...v, nombre: e.target.value })} />
        </Campo>
        <Campo etiqueta="RUT">
          <input className={claseInput} value={v.rut} onChange={(e) => setV({ ...v, rut: e.target.value })} />
        </Campo>
        <Campo etiqueta="Frecuencia" ancho="sm:col-span-6">
          <select className={claseInput} value={v.recurrente ? "1" : ""} onChange={(e) => setV({ ...v, recurrente: !!e.target.value })}>
            <option value="">Ocasional</option>
            <option value="1">Recurrente, va en zona aparte y avisa si falta</option>
          </select>
        </Campo>
        <Campo etiqueta="Cómo se paga" ancho="sm:col-span-6">
          <select className={claseInput} value={v.caja ? "1" : ""} onChange={(e) => setV({ ...v, caja: !!e.target.value })}>
            <option value="">Con factura en la nómina</option>
            <option value="1">Se rinde en la caja chica</option>
          </select>
        </Campo>
        <Campo etiqueta="Nota" ancho="sm:col-span-6">
          <input className={claseInput} value={v.nota} onChange={(e) => setV({ ...v, nota: e.target.value })} />
        </Campo>
      </div>
      <Err t={err} />
      <Pie onCancel={cerrar} onOk={() => void ok()} ocupado={A.ocupado} />
    </Modal>
  );
}

function DCuenta({ nombre }: { nombre: string }) {
  const A = useAcciones();
  const { I, cerrar } = A;
  const prov = I.provDe(nombre);
  const { cuentas, clave, error } = useCuentasCompletas();
  const c = cuentas?.find((x) => x.proveedorId === prov?.id);
  const [editado, setV] = useState<Record<string, string> | null>(null);
  const v =
    editado ??
    (cuentas ? { titular: c?.titular ?? "", rut: c?.rut ?? "", banco: c?.banco ?? "", tipo: c?.tipo ?? "", numero: c?.numero ?? "", mail: c?.mail ?? "", nota: c?.nota ?? "" } : null);
  const [err, setErr] = useState("");
  const ok = async () => {
    if (!prov || !v) return;
    const rut = rutFmt(v.rut ?? "");
    if (rut && !rutOk(rut)) return setErr("El dígito verificador del RUT no calza.");
    if (await A.correr(() => G.guardarCuenta({ proveedorId: prov.id, titular: v.titular!, rut, banco: v.banco!, tipo: v.tipo!, numero: v.numero!.trim(), mail: v.mail!.trim(), nota: v.nota! }), "Cuenta guardada."))
      cerrar();
  };
  const campo = (k: string, t: string, ancho = "sm:col-span-2") => (
    <Campo key={k} etiqueta={t} ancho={ancho}>
      <input className={claseInput} autoComplete="off" value={v?.[k] ?? ""} onChange={(e) => setV({ ...v!, [k]: e.target.value })} />
    </Campo>
  );
  return (
    <Modal titulo={`Cuenta de ${nombre}`} onClose={cerrar}>
      {error ? (
        <Nota mal>{error}</Nota>
      ) : !v ? (
        <p>Cargando…</p>
      ) : (
        <>
          {!clave && <Nota mal>Falta configurar la clave para cifrar las cuentas (NOMINAS_CLAVE_CUENTAS). No se puede guardar el número todavía.</Nota>}
          {c?.ilegible && <Nota mal>El número guardado no se puede leer. Escríbelo de nuevo.</Nota>}
          <div className="grid grid-cols-6 gap-3">
            {campo("titular", "Titular", "sm:col-span-4")}
            {campo("rut", "RUT del titular")}
            {campo("banco", "Banco")}
            {campo("tipo", "Tipo de cuenta")}
            {campo("numero", "Número")}
            {campo("mail", "Correo", "sm:col-span-6")}
            {campo("nota", "Nota", "sm:col-span-6")}
          </div>
          <p className="mt-2 text-sm text-neutral-600">El número se guarda cifrado. Pablo y Constanza solo ven el banco y los últimos dígitos.</p>
        </>
      )}
      <Err t={err} />
      <Pie onCancel={cerrar} onOk={() => void ok()} ocupado={A.ocupado || !v || !clave} />
    </Modal>
  );
}

function DRegla({ id, eje }: { id: string | null; eje: "cc" | "cat" | "pm" }) {
  const A = useAcciones();
  const { I, cerrar } = A;
  const r0: Regla = (id && I.reglas.find((r) => r.id === id)) || {
    id: "",
    eje,
    nombre: "",
    destino: eje === "cc" ? "GGCC" : eje === "cat" ? COMBOS[0]! : "PM-OTROS",
    palabras: [],
    proveedores: [],
    excepto: [],
    modo: "o",
    activa: true,
    orden: 0,
    texto: "",
    origen: "propia",
  };
  const [v, setV] = useState({ ...r0, palabras: r0.palabras.join(", "), proveedores: r0.proveedores.join(", "), excepto: r0.excepto.join(", ") });
  const [err, setErr] = useState("");
  const lista = (s: string) => s.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean);
  const ok = async () => {
    const n: Regla = { ...r0, ...v, nombre: v.nombre.trim(), palabras: lista(v.palabras), proveedores: lista(v.proveedores), excepto: lista(v.excepto) };
    if (!n.nombre || !(n.palabras.length || n.proveedores.length)) return setErr("Falta el nombre, o al menos una palabra o proveedor.");
    if (!id) {
      n.id = "r" + Date.now().toString(36);
      n.orden = Math.max(0, ...orden(I.reglas, r0.eje).map((x) => x.orden)) + 10;
    }
    if (await A.correr(() => G.guardarRegla(n), "Regla guardada. Revisar ya usa el cambio.")) cerrar();
  };
  const destinos = r0.eje === "cc" ? CC : r0.eje === "cat" ? COMBOS : PM;
  const t = (k: "nombre" | "palabras" | "proveedores" | "excepto", et: string, ancho = "sm:col-span-6") => (
    <Campo etiqueta={et} ancho={ancho}>
      <input className={claseInput} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    </Campo>
  );
  return (
    <Modal titulo={id ? "Editar regla" : "Agregar regla"} onClose={cerrar}>
      <div className="grid grid-cols-6 gap-3">
        {t("nombre", "Nombre", "sm:col-span-4")}
        <Campo etiqueta="Destino">
          <Sel v={v.destino} set={(x) => setV({ ...v, destino: x })} L={destinos} />
        </Campo>
        {t("palabras", "Palabras en el detalle, separadas por coma")}
        {t("proveedores", "Proveedores, separados por coma")}
        {t("excepto", "Excepto si el detalle dice")}
        <Campo etiqueta="Se cumple cuando" ancho="sm:col-span-3">
          <select className={claseInput} value={v.modo} onChange={(e) => setV({ ...v, modo: e.target.value as "o" | "y" })}>
            <option value="o">Calza una palabra o un proveedor</option>
            <option value="y">Calzan palabra y proveedor</option>
          </select>
        </Campo>
        <Campo etiqueta="Uso" ancho="sm:col-span-3">
          <select className={claseInput} value={v.activa ? "1" : ""} onChange={(e) => setV({ ...v, activa: !!e.target.value })}>
            <option value="1">Activa</option>
            <option value="">Pausada</option>
          </select>
        </Campo>
      </div>
      <Err t={err} />
      <Pie
        onCancel={cerrar}
        onOk={() => void ok()}
        ocupado={A.ocupado}
        extra={
          id ? (
            <Boton
              onClick={() => {
                if (confirm("¿Eliminar esta regla?")) void A.correr(() => G.borrarRegla(id), "Regla eliminada.").then((x) => x && cerrar());
              }}
            >
              Eliminar
            </Boton>
          ) : undefined
        }
      />
    </Modal>
  );
}

// ---- Notas, avisos y pasos del flujo ---------------------------------------------------------------

function DNota({ titulo, etiqueta: et, valor, ok, obligatorio }: { titulo: string; etiqueta: string; valor?: string; ok: (t: string) => Promise<void> | void; obligatorio?: boolean }) {
  const { cerrar, ocupado } = useAcciones();
  const [t, setT] = useState(valor ?? "");
  const [err, setErr] = useState("");
  return (
    <Modal titulo={titulo} onClose={cerrar}>
      <label className="my-3.5 block text-sm text-neutral-600">
        {et}
        <textarea className={claseInput} rows={3} value={t} onChange={(e) => setT(e.target.value)} />
      </label>
      <Err t={err} />
      <Pie
        onCancel={cerrar}
        ocupado={ocupado}
        onOk={() => {
          if (obligatorio && !t.trim()) return setErr("Escribe el texto.");
          cerrar();
          void ok(t.trim());
        }}
      />
    </Modal>
  );
}

function DAviso({ a, txt }: { a: string; txt: string }) {
  const { cerrar, copiar } = useAcciones();
  const t = `${txt}\n${typeof location !== "undefined" ? location.origin + "/nominas" : ""}`;
  return (
    <Modal titulo={`Avísale a ${a}`} onClose={cerrar}>
      <p className="my-2.5">El cambio ya quedó en el sistema. Copia este mensaje y mándaselo por WhatsApp o correo:</p>
      <textarea className={claseInput} rows={5} readOnly value={t} />
      <div className="mt-4 flex justify-end gap-2">
        <Boton onClick={cerrar}>Listo</Boton>
        <Boton
          pri
          onClick={() => {
            copiar(t, "Mensaje copiado.");
            cerrar();
          }}
        >
          Copiar mensaje
        </Boton>
      </div>
    </Modal>
  );
}

function Resumen() {
  const { I, per } = useAcciones();
  const L = I.docsDe(per),
    X = L.map((x) => x[1]),
    q = I.pendientes(L);
  const d: [number, string][] = (
    [
      [X.filter((f) => (f.split ? f.split[""] : f.neto && (!f.cc || f.cc === "POR DEFINIR"))).length, "con GGCC o Bodetek por definir"],
      ...(nuevo(per) ? ([[I.gastos(per).filter(sinCat).length, "gastos sin categoría clara"]] as [number, string][]) : []),
      [q.plata.length, "con alertas de pago"],
      [q.cc.length, "que contradicen una regla"],
      [q.faltan.length, "con datos incompletos"],
      [I.sinCom(per).length, "gastos sin comentario de Pablo"],
    ] as [number, string][]
  ).filter((x) => x[0]);
  return (
    <>
      <p className="mt-2.5">
        {etiqueta(per)}: <b>{totTxt(I, per)}</b>
      </p>
      <p>
        GGCC {clp(I.parte(X, "GGCC"))} · BODETEK {clp(I.parte(X, "BODETEK"))} · Por definir {clp(I.parte(X))} (neto)
      </p>
      <p>
        Recurrente {clp(sum(I.gastos(per).filter((x) => x.esr), "neto"))} · No recurrente {clp(sum(I.gastos(per).filter((x) => !x.esr), "neto"))} (neto)
      </p>
      {d.length > 0 && (
        <ul className="my-2 list-disc pl-5">
          {d.map(([n, t]) => (
            <li key={t}>
              <b>{n}</b> {t}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const TITULOS: Record<AccionFlujo, string> = {
  presentar: "Presentar a Cristóbal",
  retirar: "Retirar para corregir",
  aprobar: "Aprobar nómina",
  devolver_pablo: "Devolver a Pablo",
  preparar: "Pagos preparados",
  autorizar: "Autorizar pago",
  devolver_jessica: "Devolver a Jessica",
  pagar: "Marcar como pagada",
};

function DPaso({ accion, yo }: { accion: AccionFlujo; yo: string }) {
  const A = useAcciones();
  const { I, per, cerrar, nombreDe, abrir } = A;
  const [nota, setNota] = useState("");
  const [err, setErr] = useState("");
  const conNota = accion === "devolver_pablo" || accion === "devolver_jessica";
  const total = totTxt(I, per);
  const yoNombre = nombreDe(yo);
  const obs = I.docsDe(per)
    .flatMap(([id, f]) => [id, ...(f.caja ? I.movs(f.caja).map((x) => x[0]) : [])])
    .filter((id) => I.obsDe[id]).length;
  const roto = I.D.rotos[per];
  const sinCuenta = [...new Set(I.docsDe(per).filter(([, f]) => pagar(f)).map((x) => x[1].prov))].filter((n) => {
    const p = I.provDe(n);
    return !p || !I.D.cuentas.find((c) => c.proveedorId === p.id && c.ultimos);
  });
  let cuerpo: ReactNode = null;
  let bloqueo = "";
  let okTxt = TITULOS[accion];
  if (accion === "presentar") {
    if (!I.docsDe(per).length) bloqueo = "Agrega al menos un documento antes de presentar.";
    cuerpo = <p className="mb-4 mt-3">Mientras Cristóbal revisa, la nómina queda bloqueada, salvo los comentarios. Puedes retirarla si necesitas corregir.</p>;
    okTxt = "Presentar";
  } else if (accion === "aprobar") {
    if (obs) bloqueo = `Observaciones abiertas: ${obs}. Márcalas resueltas o devuelve la nómina a Pablo.`;
    else cuerpo = <p className="mb-4 mt-3">Esta aprobación corresponde a Cristóbal Ditton y queda registrada con tu cuenta{yoNombre ? `, ${yoNombre}` : ""}. Después pasa a Jessica.</p>;
    okTxt = "Aprobar y enviar a Jessica";
  } else if (accion === "preparar") {
    cuerpo = (
      <>
        {sinCuenta.length > 0 && <Nota>Sin cuenta bancaria registrada: {sinCuenta.join(", ")}.</Nota>}
        <p className="mb-4 mt-3">Cristóbal recibe la autorización final. No pagues hasta que la dé.</p>
      </>
    );
    okTxt = "Pedir autorización";
  } else if (accion === "autorizar") {
    if (roto) bloqueo = roto;
    else cuerpo = <p className="mb-4 mt-3">Esta autorización corresponde a Cristóbal Ditton y queda registrada con tu cuenta{yoNombre ? `, ${yoNombre}` : ""}. Jessica podrá pagar.</p>;
  } else if (accion === "pagar") {
    if (roto) bloqueo = roto;
    else cuerpo = <p className="mb-4 mt-3">Confirma que hiciste todas las transferencias de esta nómina. Los documentos quedan como pagados.</p>;
    okTxt = "Ya pagué";
  }
  const ok = async () => {
    if (conNota && !nota.trim()) return setErr("Escribe el motivo.");
    const listo = await A.correr(() => G.pasoFlujo(per, accion, nota.trim()));
    if (!listo) return;
    const av = textoAviso(accion, per, total, nota.trim());
    if (av.a) abrir({ tipo: "aviso", a: av.a, txt: av.txt });
    else cerrar();
  };
  return (
    <Modal titulo={TITULOS[accion]} onClose={cerrar}>
      {!conNota && <Resumen />}
      {conNota ? (
        <label className="my-3.5 block text-sm text-neutral-600">
          {accion === "devolver_pablo" ? "Qué debe corregir" : "Qué debe revisar"}
          <textarea className={claseInput} rows={3} value={nota} onChange={(e) => setNota(e.target.value)} />
        </label>
      ) : bloqueo ? (
        <Nota mal>{bloqueo}</Nota>
      ) : (
        cuerpo
      )}
      <Err t={err} />
      {bloqueo ? (
        <div className="mt-4 flex justify-end">
          <Boton onClick={cerrar}>Volver</Boton>
        </div>
      ) : (
        <Pie onCancel={cerrar} onOk={() => void ok()} okTxt={conNota ? "Guardar" : okTxt} ocupado={A.ocupado} />
      )}
    </Modal>
  );
}

// ---- Quincena y caja chica -----------------------------------------------------------------------

function DQuincena() {
  const A = useAcciones();
  const { I, cerrar, setPer } = A;
  const n = siguiente(I.pers()[0] || hoy().slice(0, 7) + "-0");
  return (
    <Modal titulo={`Abrir ${etiqueta(n)}`} onClose={cerrar}>
      <p className="mb-4 mt-3">Parte vacía, sin copiar filas en $0. Los proveedores recurrentes aparecen arriba hasta que registres su documento del mes.</p>
      <Pie
        onCancel={cerrar}
        okTxt="Abrir quincena"
        ocupado={A.ocupado}
        onOk={() =>
          void A.correr(() => G.abrirQuincena(n), "Quincena abierta.").then((x) => {
            if (!x) return;
            setPer(n);
            A.ir("nomina");
            cerrar();
          })
        }
      />
    </Modal>
  );
}

function DCaja({ n, nueva }: { n: number; nueva: boolean }) {
  const A = useAcciones();
  const { I, cerrar, setCajaN } = A;
  const c = I.CJ[n];
  const [v, setV] = useState({ fecha: c?.fecha ?? hoy(), asignado: String(c?.asignado ?? 500000) });
  return (
    <Modal titulo={nueva ? `Nueva caja chica N°${n}` : `Caja chica N°${n}`} onClose={cerrar}>
      <div className="grid grid-cols-6 gap-3">
        <Campo etiqueta="Fecha de rendición" ancho="sm:col-span-3">
          <input type="date" className={claseInput} value={v.fecha} onChange={(e) => setV({ ...v, fecha: e.target.value })} />
        </Campo>
        <Campo etiqueta="Monto asignado" ancho="sm:col-span-3">
          <input inputMode="numeric" className={claseInput} value={v.asignado} onChange={(e) => setV({ ...v, asignado: e.target.value })} />
        </Campo>
      </div>
      <Pie
        onCancel={cerrar}
        okTxt={nueva ? "Crear" : "Guardar"}
        ocupado={A.ocupado}
        onOk={() =>
          void A.correr(
            () => G.guardarCaja({ n, fecha: v.fecha, asignado: plata(v.asignado), nombre: c?.nombre ?? "PABLO RODRIGUEZ JARA", url: c?.url ?? "" }, nueva),
            "Caja chica guardada.",
          ).then((x) => {
            if (!x) return;
            setCajaN(n);
            cerrar();
          })
        }
      />
    </Modal>
  );
}

function DEnviarCaja({ n }: { n: number }) {
  const A = useAcciones();
  const { I, per, cerrar } = A;
  const P = I.pers().filter((p) => I.etapa(p) === 1);
  const [p, setP] = useState(P.includes(per) ? per : (P[0] ?? ""));
  const c = I.CJ[n]!;
  if (!P.length)
    return (
      <Modal titulo={`Enviar la caja N°${n} a la nómina`} onClose={cerrar}>
        <Nota>No hay una nómina en preparación. Abre una nueva quincena primero.</Nota>
        <div className="mt-4 flex justify-end">
          <Boton onClick={cerrar}>Volver</Boton>
        </div>
      </Modal>
    );
  const ok = () => {
    const f: Doc = {
      id: "_n",
      orden: 0,
      p,
      estado: "Pendiente",
      sec: "spot",
      prov: CAJA_PROV,
      rut: I.provDe(CAJA_PROV)?.rut ?? "",
      tipo: "CAJA CHICA",
      caja: n,
      folio: "",
      oc: "",
      fecha: c.fecha,
      vence: "",
      glosa: "CAJA CHICA N°" + n,
      neto: 0,
      iva: 0,
      bruto: 0,
      nc: 0,
      cc: "",
      pm: nuevo(p) ? "" : "PM-OTROS",
      cat: "",
      sub: "",
      rec: null,
      r1: "",
      r2: "",
      com: "",
      ok: {},
      links: c.url ? [{ t: "Planilla de la caja", u: c.url }] : [],
    };
    void A.correr(() => G.agregarDocs([f]), `Caja N°${n} agregada a ${etiqueta(p)}.`).then((x) => x && cerrar());
  };
  return (
    <Modal titulo={`Enviar la caja N°${n} a la nómina`} onClose={cerrar}>
      <label className="my-3.5 block text-sm text-neutral-600">
        Quincena
        <select className={claseInput} value={p} onChange={(e) => setP(e.target.value)}>
          {P.map((x) => (
            <option key={x} value={x}>
              {etiqueta(x)}
            </option>
          ))}
        </select>
      </label>
      <Pie onCancel={cerrar} okTxt="Enviar" onOk={ok} ocupado={A.ocupado} />
    </Modal>
  );
}

/** "Comentar los que faltan": uno por uno, guardar y seguir. */
function DRonda({ ids, i }: { ids: string[]; i: number }) {
  const A = useAcciones();
  const { I, cerrar, abrir } = A;
  const id = ids[i];
  const x = id ? I.obj(id) : undefined;
  const [t, setT] = useState(x?.com ?? "");
  useEffect(() => {
    if (!x) {
      cerrar();
      A.aviso("Comentarios al día.");
    }
  }, [x, cerrar, A]);
  if (!x || !id) return null;
  const seguir = () => abrir({ tipo: "ronda", ids, i: i + 1 });
  const esDoc = "prov" in x;
  return (
    <Modal titulo={`${esDoc ? x.prov : x.empresa || "Movimiento"} ${esDoc ? x.folio : x.doc}`} onClose={cerrar}>
      <p className="text-neutral-600">
        {i + 1} de {ids.length}
      </p>
      <p className="my-2.5">
        <b>{clp(esDoc ? pagar(x) : x.monto)}</b>, {dmy(x.fecha)}. {x.glosa}
      </p>
      <Enlaces L={x.links} />
      <label className="my-3.5 block text-sm text-neutral-600">
        Comentario para Cristóbal
        <textarea className={claseInput} rows={4} placeholder="Para qué fue, quién lo pidió, dónde se usó" value={t} onChange={(e) => setT(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Boton onClick={cerrar}>Terminar</Boton>
        <span className="flex-1" />
        <Boton onClick={seguir}>Saltar</Boton>
        <Boton
          pri
          disabled={A.ocupado}
          onClick={() => {
            if (!t.trim()) return seguir();
            void A.comentar(id, t.trim()).then((ok) => ok && seguir());
          }}
        >
          {i + 1 < ids.length ? "Guardar y seguir" : "Guardar"}
        </Boton>
      </div>
    </Modal>
  );
}
