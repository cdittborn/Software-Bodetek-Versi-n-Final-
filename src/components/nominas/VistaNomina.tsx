"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import { useAcciones } from "@/components/nominas/acciones";
import { Barra, Boton, Chip, Chips, Clave, Enlaces, SubirDoc } from "@/components/nominas/comunes";
import { Flujo } from "@/components/nominas/PaginaNominas";
import { aTsv, CATS, CC, catTxt, dmy, ES, nuevo, pagar, PM, sinCat, sum } from "@/lib/nominas/logica";
import { clp, COLS, etiqueta, norm } from "@/lib/nominas/motor";
import { filasCopiar } from "@/lib/nominas/logica";
import type { Doc, Mov } from "@/lib/nominas/tipos";
import { cn } from "@/lib/utils";

const selectChico = "min-h-9 w-auto max-w-[215px] rounded-md border border-neutral-300 bg-white px-1.5 py-1 text-sm disabled:opacity-60";

/** Comentario de Pablo y botón para escribirlo. */
export function Comentario({ id, x, p }: { id: string; x: Doc | Mov; p: string }) {
  const A = useAcciones();
  const ed = A.papel !== null && (A.papel === "gerente" || A.papel === "prepara") && A.I.etapa(p) <= 2;
  return (
    <>
      {x.com && (
        <div className="mt-1.5 rounded-md bg-[#f4f2ef] px-2.5 py-1.5">
          <b>Pablo:</b> {x.com}
        </div>
      )}
      {ed && (
        <Boton lnk chico onClick={() => A.pedirComentario(id)}>
          {x.com ? "Editar comentario" : "Agregar comentario"}
        </Boton>
      )}
    </>
  );
}

/** Observación de Cristóbal, respuesta de Pablo y sus botones. */
export function Observacion({ id, p }: { id: string; p: string }) {
  const A = useAcciones();
  const o = A.I.obsDe[id];
  const e = A.I.etapa(p);
  const r = o && o.respuesta ? o : null;
  return (
    <>
      {o && (
        <div className="mt-1.5 rounded-md bg-amber-50 px-3 py-1.5 text-sm text-amber-900">
          <b>Cristóbal:</b> {o.nota}
          {r && (
            <>
              <br />
              <b>Respuesta:</b> {r.respuesta}
            </>
          )}
        </div>
      )}
      {(A.papel === "prepara" || A.papel === "gerente") && (e === 1 || e === 2) && o && (
        <Boton lnk chico onClick={() => A.pedirRespuesta(id)}>
          {r ? "Cambiar respuesta" : "Responder"}
        </Boton>
      )}
      {A.papel === "gerente" && e === 2 && (
        <>
          {o && (
            <Boton lnk chico onClick={() => A.resolver(id)}>
              Marcar resuelta
            </Boton>
          )}
          <Boton lnk chico onClick={() => A.pedirObservacion(id)}>
            {o ? "Editar observación" : "Observar"}
          </Boton>
        </>
      )}
    </>
  );
}

/** "Subir doc" si la quincena se puede cambiar. */
export function Subir({ id, p }: { id: string; p: string }) {
  const A = useAcciones();
  if (A.I.cerrada(p)) return null;
  return <SubirDoc onArchivos={(L) => void A.adjuntar(id, L)} />;
}

const ChipRec = ({ x }: { x: Doc | Mov }) => {
  const { I } = useAcciones();
  return I.esRec(x) ? <Chip n="rc">Recurrente</Chip> : null;
};

/** Movimientos de una caja chica conectada (dentro de la fila de la nómina). */
function Movimientos({ n }: { n: number }) {
  const A = useAcciones();
  return (
    <details open className="mt-1.5">
      <summary className="cursor-pointer">
        {A.I.movs(n).length} movimientos{" "}
        <Boton
          lnk
          chico
          onClick={() => {
            A.setCajaN(n);
            A.ir("caja");
          }}
        >
          Abrir caja chica
        </Boton>
      </summary>
      {A.I.movs(n).map(([id, m]) => (
        <div key={id} className="border-t border-neutral-200 py-2">
          <div className="flex items-start gap-2">
            <div className="flex-1">
              <b>{m.empresa || "Sin empresa"}</b>{" "}
              <span className="text-sm text-neutral-600">
                {dmy(m.fecha)} {m.doc}
              </span>
              <div>{m.glosa}</div>
              {catTxt(m) && <div className="text-sm text-neutral-600">{catTxt(m)}</div>}
            </div>
            <div className="text-right">
              <b>{clp(m.monto)}</b>
              <div className="text-sm text-neutral-600">{m.cc || "Sin asignar"}</div>
            </div>
          </div>
          <ChipRec x={m} /> <Enlaces L={m.links} /> {m.p && <Subir id={id} p={m.p} />}
          {m.p && <Comentario id={id} x={m} p={m.p} />}
          <Chips L={A.I.A[id]} />
          {m.p && <Observacion id={id} p={m.p} />}
        </div>
      ))}
    </details>
  );
}

function Fila({ id, f, q, sel, setSel }: { id: string; f: Doc; q: boolean; sel: Set<string>; setSel: (s: Set<string>) => void }) {
  const A = useAcciones();
  const { I } = A;
  const dis = I.cerrada(f.p);
  const set = (k: "cc" | "pm" | "cat" | "sub", v: string) =>
    void A.cambiar(
      [id],
      (x) => ({
        [k]: v,
        ...(k === "cat" ? { sub: "" } : {}),
        ...(k === "sub" ? { ok: { ...x.ok, cat: true } } : { ok: { ...x.ok, [k]: !!v && v !== "POR DEFINIR" } }),
      }),
      "Cambio guardado.",
    );
  const nCaja = I.cajaDe(f);
  return (
    <tr className="border-b border-neutral-200 align-top max-sm:grid max-sm:grid-cols-[28px_1fr_1fr] max-sm:py-2.5">
      <td className="p-2 max-sm:row-span-4">
        <input
          type="checkbox"
          className="size-5"
          aria-label="Seleccionar"
          checked={sel.has(id)}
          onChange={(e) => {
            const s = new Set(sel);
            if (e.target.checked) s.add(id);
            else s.delete(id);
            setSel(s);
          }}
        />
      </td>
      <td className="whitespace-nowrap p-2 max-sm:col-span-2">
        <Boton
          lnk
          className="!p-0"
          onClick={() => {
            if (f.caja) {
              A.setCajaN(f.caja);
              A.ir("caja");
            } else A.abrir({ tipo: "doc", id });
          }}
        >
          {f.folio || f.tipo.toLowerCase()}
        </Boton>
        <br />
        <span className="text-sm text-neutral-600">
          {dmy(f.fecha)}
          {q ? " · " + etiqueta(f.p) : ""}
        </span>
      </td>
      <td className="p-2 max-sm:col-span-2">
        {f.glosa || <span className="text-neutral-500">Sin detalle</span>}
        <br />
        <ChipRec x={f} /> <Enlaces L={f.links} /> {!f.caja && <Subir id={id} p={f.p} />}
        <Comentario id={id} x={f} p={f.p} />
        {nCaja && I.CJ[nCaja] ? <Movimientos n={nCaja} /> : <Chips L={I.A[id]} />}
        <Observacion id={id} p={f.p} />
      </td>
      <td className="p-2">
        {f.split ? (
          <span className="text-sm">
            {(
              [
                ["GGCC", "GGCC"],
                ["BODETEK", "BODETEK"],
                ["", "Por definir"],
              ] as const
            )
              .filter(([k]) => f.split![k])
              .map(([k, t]) => (
                <span key={k} className="block">
                  {t} {clp(f.split![k])}
                </span>
              ))}
          </span>
        ) : (
          <select aria-label="GGCC o Bodetek" className={selectChico} value={f.cc} disabled={dis} onChange={(e) => set("cc", e.target.value)}>
            <option value="">Sin asignar</option>
            {CC.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        )}
      </td>
      <td className="p-2">
        {nuevo(f.p) ? (
          f.split ? (
            <span className="text-sm text-neutral-600">En cada movimiento</span>
          ) : (
            <>
              <select aria-label="Categoría" className={selectChico} value={f.cat} disabled={dis} onChange={(e) => set("cat", e.target.value)}>
                <option value="">Categoría</option>
                {Object.keys(CATS).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              {!!CATS[f.cat]?.length && (
                <select aria-label="Subcategoría" className={cn(selectChico, "mt-1.5")} value={f.sub} disabled={dis} onChange={(e) => set("sub", e.target.value)}>
                  <option value="">Subcategoría</option>
                  {CATS[f.cat]!.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              )}
            </>
          )
        ) : (
          <select aria-label="Plan de mantención" className={selectChico} value={f.pm} disabled={dis} onChange={(e) => set("pm", e.target.value)}>
            <option value="">Sin asignar</option>
            {PM.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        )}
      </td>
      <td className="whitespace-nowrap p-2 text-right max-sm:hidden">{clp(f.neto)}</td>
      <td className="whitespace-nowrap p-2 text-right">
        {clp(pagar(f))}
        {f.nc ? (
          <>
            <br />
            <span className="text-sm text-neutral-600">NC −{clp(f.nc)}</span>
          </>
        ) : null}
      </td>
    </tr>
  );
}

export function BotonesExportar() {
  const A = useAcciones();
  const { I, per } = A;
  const [generando, setGenerando] = useState(false);
  if (!I.docsDe(per).length) return null;
  return (
    <>
      <Boton
        disabled={generando}
        onClick={async () => {
          setGenerando(true);
          try {
            const { crearExcelNomina, nombreExcelNomina, TIPO_XLSX } = await import("@/lib/nominas/excel");
            const buf = await crearExcelNomina(I, per);
            const url = URL.createObjectURL(new Blob([buf], { type: TIPO_XLSX }));
            const a = document.createElement("a");
            a.href = url;
            a.download = nombreExcelNomina(per);
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
            A.aviso("Excel listo.");
          } catch {
            A.aviso("No se pudo generar el Excel. Usa “Copiar tabla”.");
          } finally {
            setGenerando(false);
          }
        }}
      >
        {generando ? "Generando…" : "Generar Excel"}
      </Boton>
      <Boton
        onClick={() =>
          A.copiar(aTsv([[...COLS, "Tipo de gasto", "Categoría", "Subcategoría"], ...filasCopiar(I, per)]), "Copiado. Pega en la celda A1 de una hoja nueva.")
        }
      >
        Copiar tabla
      </Boton>
    </>
  );
}

export function VistaNomina() {
  const A = useAcciones();
  const { I, per, papel } = A;
  const [fil, setFil] = useState({ q: "", cc: "", pm: "", es: "" });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const q = norm(fil.q);
  const T = I.docsDe(per).map((x) => x[1]);
  const L = useMemo(
    () =>
      Object.entries(I.F)
        .filter(([, f]) => (q ? true : f.p === per))
        .filter(([id, f]) => {
          const ms = f.caja ? I.movs(f.caja) : [];
          if (fil.es) {
            if (fil.es === "Con alerta" && !(I.A[id] || []).length) return false;
            if (fil.es === "Sin comentario" && !(f.caja ? ms.some((x) => !x[1].com) : !f.com)) return false;
            if (fil.es === "Con observación" && !(I.obsDe[id] || ms.some((x) => I.obsDe[x[0]]))) return false;
          }
          const cj = I.cajaDe(f);
          if (q && !norm([f.prov, f.glosa, f.folio, f.rut, f.com, f.oc, ...(cj ? I.movs(cj).flatMap((x) => [x[1].empresa, x[1].glosa, x[1].doc, x[1].com]) : [])].join(" ")).includes(q))
            return false;
          if (fil.cc && (fil.cc === "POR DEFINIR" ? !(!f.cc || f.cc === fil.cc) : f.cc !== fil.cc)) return false;
          if (fil.pm && !(f.split && nuevo(f.p) ? ms.some((x) => x[1].cat === fil.pm) : (nuevo(f.p) ? f.cat : f.pm) === fil.pm)) return false;
          return true;
        }),
    [I, per, q, fil],
  );
  const g = I.parte(T, "GGCC"),
    b = I.parte(T, "BODETEK"),
    d = I.parte(T);
  const U = I.gastos(per);
  const rec = sum(U.filter((x) => x.esr), "neto"),
    tot = sum(U, "neto");
  const c = I.cerrada(per),
    h = I.etapa(per);
  const falta = !c && h && !q ? I.faltan(per) : [];
  const R = L.filter((x) => I.esRec(x[1])),
    N = L.filter((x) => !I.esRec(x[1]));
  const enC = U.filter((x) => x.esr && x.enCaja),
    sc = sum(U.filter(sinCat), "neto");
  const filtrado = !!(q || fil.cc || fil.pm || fil.es);
  const sinCom = I.sinCom(per);

  const tabla = (X: [string, Doc][]) => {
    const G: Record<string, [string, Doc][]> = {};
    for (const x of X) (G[x[1].prov] ??= []).push(x);
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead className="max-sm:hidden">
            <tr className="border-b border-neutral-200 text-left text-[13px] font-medium text-neutral-600">
              <th className="p-2">Sel.</th>
              <th className="p-2">Documento</th>
              <th className="p-2">Detalle</th>
              <th className="p-2">GGCC o Bodetek</th>
              <th className="p-2">Categoría</th>
              <th className="p-2 text-right">Neto</th>
              <th className="p-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {Object.keys(G)
              .sort((a, b2) => a.localeCompare(b2, "es"))
              .map((n) => {
                const Y = G[n]!;
                return (
                  <Fragment key={n}>
                    <tr className="bg-[#f4f2ef] font-semibold">
                      <td className="p-2">
                        <input
                          type="checkbox"
                          className="size-5"
                          aria-label={`Seleccionar ${n}`}
                          checked={Y.every((x) => sel.has(x[0]))}
                          onChange={(e) => {
                            const s = new Set(sel);
                            for (const [i] of Y) if (e.target.checked) s.add(i);
                            else s.delete(i);
                            setSel(s);
                          }}
                        />
                      </td>
                      <td colSpan={4} className="p-2">
                        {n} <span className="text-sm font-normal text-neutral-600">{Y[0]![1].rut}</span>
                      </td>
                      <td className="p-2 text-right max-sm:hidden">{clp(sum(Y.map((x) => x[1]), "neto"))}</td>
                      <td className="p-2 text-right">{clp(sum(Y.map((x) => x[1]), pagar))}</td>
                    </tr>
                    {Y.map(([id, f]) => (
                      <Fila key={id} id={id} f={f} q={!!q} sel={sel} setSel={setSel} />
                    ))}
                  </Fragment>
                );
              })}
          </tbody>
        </table>
      </div>
    );
  };
  const zona = (t: string, X: [string, Doc][], extra: ReactNode, vacio: string) => (
    <section className="mb-7">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[17px] font-semibold">{t}</h3>
        <span className="text-neutral-600">
          {X.length} documento{X.length === 1 ? "" : "s"}
        </span>
        <span className="flex-1" />
        <b className="text-[19px]">{clp(sum(X.map((x) => x[1]), pagar))}</b>
      </div>
      {extra}
      {X.length ? tabla(X) : <p className="py-2 text-neutral-600">{vacio}</p>}
    </section>
  );
  const lin = (i: number, n: string, v: number) => (
    <div className="flex justify-between gap-2">
      <span>
        <Clave i={i} />
        {n}
      </span>
      <b>{clp(v)}</b>
    </div>
  );
  const selDocs = [...sel].map((i) => I.F[i]).filter((x): x is Doc => !!x);

  return (
    <>
      <Flujo />
      <section className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] rounded-lg bg-[#f4f2ef]">
        <div className="px-4 py-4">
          Total a pagar, con IVA<strong className="block text-[27px] font-bold">{clp(sum(T, pagar))}</strong>
          <span className="text-neutral-600">
            Neto {clp(tot)}, {T.length} documentos
          </span>
        </div>
        <div className="px-4 py-4">
          {lin(0, "Recurrente", rec)}
          {lin(1, "No recurrente", tot - rec)}
          <div className="my-2">
            <Barra v={[rec, tot - rec, 0]} />
          </div>
          <span className="text-sm text-neutral-600">{tot ? Math.round((rec / tot) * 100) : 0}% del neto es recurrente</span>
        </div>
        <div className="px-4 py-4">
          {lin(0, "GGCC", g)}
          {lin(1, "BODETEK", b)}
          {lin(2, "Por definir", d)}
          <div className="mt-2">
            <Barra v={[g, b, d]} />
          </div>
        </div>
        {nuevo(per) && (
          <div className="px-4 py-4">
            Sin categoría clara<strong className="block text-[27px] font-bold">{clp(sc)}</strong>
          </div>
        )}
      </section>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-semibold">{etiqueta(per)}</h2>
        <span className="flex-1" />
        {!c && (
          <>
            <Boton pri onClick={() => A.abrir({ tipo: "doc", id: null })}>
              Agregar documento
            </Boton>
            <Boton onClick={() => A.abrir({ tipo: "importar" })}>Importar</Boton>
          </>
        )}
        {(papel === "prepara" || papel === "gerente") && h > 0 && h <= 2 && sinCom.length > 0 && (
          <Boton onClick={() => A.abrir({ tipo: "ronda", ids: sinCom, i: 0 })}>Comentar los {sinCom.length} que faltan</Boton>
        )}
        <BotonesExportar />
      </div>
      <div className="my-4 grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr]">
        <input
          type="search"
          placeholder="Buscar en todas las quincenas"
          aria-label="Buscar"
          className="col-span-2 min-h-11 rounded-md border border-neutral-300 px-3 sm:col-span-1"
          value={fil.q}
          onChange={(e) => setFil({ ...fil, q: e.target.value })}
        />
        <select aria-label="Filtrar GGCC o Bodetek" className="min-h-11 rounded-md border border-neutral-300 px-2" value={fil.cc} onChange={(e) => setFil({ ...fil, cc: e.target.value })}>
          <option value="">GGCC y Bodetek</option>
          {CC.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select aria-label="Filtrar categoría" className="min-h-11 rounded-md border border-neutral-300 px-2" value={fil.pm} onChange={(e) => setFil({ ...fil, pm: e.target.value })}>
          <option value="">Toda categoría</option>
          {(nuevo(per) ? Object.keys(CATS) : PM).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select aria-label="Filtrar por observación o alerta" className="min-h-11 rounded-md border border-neutral-300 px-2" value={fil.es} onChange={(e) => setFil({ ...fil, es: e.target.value })}>
          <option value="">Todos</option>
          {ES.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {zona(
        "Gastos recurrentes",
        R,
        <>
          {falta.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 py-2">
              <span className="text-neutral-600">Faltan en {etiqueta(per.slice(0, 7) + "-0")}:</span>
              {falta.map((p) => {
                const u = I.ultimo(p);
                return (
                  <Boton
                    key={p.id}
                    chico
                    title={p.nota}
                    onClick={() => {
                      if (p.caja) {
                        A.setCajaN(0);
                        A.ir("caja");
                        A.aviso("Este gasto se rinde en la caja chica. Agrégalo como movimiento.");
                      } else A.abrir({ tipo: "doc", id: null, ini: { prov: p.nombre, rut: p.rut, sec: "recurrente", tipo: /CAJA CHICA/.test(p.nombre) ? "CAJA CHICA" : "FACTURA" } });
                    }}
                  >
                    {p.nombre}
                    {u && <span className="text-sm text-neutral-600"> última {clp(u.neto)}</span>}
                    {p.caja && <span className="text-sm text-neutral-600"> por caja chica</span>}
                  </Boton>
                );
              })}
            </div>
          )}
          {enC.length > 0 && !q && (
            <p className="text-sm text-neutral-600">
              Además, {clp(sum(enC, "bruto"))} recurrentes van dentro de la caja chica: {[...new Set(enC.map((x) => x.prov))].join(", ")}.
            </p>
          )}
        </>,
        filtrado ? "Nada calza con el filtro." : "Todavía no llega ninguno en esta quincena.",
      )}
      {zona(
        "Gastos no recurrentes",
        N,
        null,
        filtrado ? "Nada calza con el filtro." : "Vacío. Agrega un documento, pega filas desde tu planilla o importa los XML de tus facturas.",
      )}
      {sel.size > 0 && (
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-lg bg-neutral-900 px-3.5 py-2.5 text-white">
          <b>
            {sel.size} seleccionados, {clp(sum(selDocs, pagar))}
          </b>
          <span className="flex-1" />
          {CC.map((e) => (
            <button
              key={e}
              type="button"
              className="min-h-10 rounded-md border border-white/40 px-3"
              onClick={() => {
                const ids = selDocs.filter((f) => !f.split).map((f) => f.id);
                setSel(new Set());
                void A.cambiar(ids, (f) => ({ cc: e, ok: { ...f.ok, cc: e !== "POR DEFINIR" } }), `${ids.length} documentos: ${e}.`);
              }}
            >
              {e}
            </button>
          ))}
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              className="min-h-10 rounded-md border border-white/40 px-3"
              onClick={() => {
                const ids = selDocs.map((f) => f.id);
                setSel(new Set());
                void A.cambiar(ids, { rec: v }, `${ids.length} documentos: ${v ? "recurrentes" : "no recurrentes"}.`);
              }}
            >
              {v ? "Recurrente" : "No recurrente"}
            </button>
          ))}
          <button type="button" className="min-h-10 rounded-md border border-white/40 px-3" onClick={() => setSel(new Set())}>
            Quitar selección
          </button>
        </div>
      )}
    </>
  );
}
