"use client";

import { useEffect } from "react";
import { useAcciones } from "@/components/nominas/acciones";
import { Barra, Boton, Chip, Chips, Clave, Enlaces, Nota } from "@/components/nominas/comunes";
import { Comentario, Observacion, Subir } from "@/components/nominas/VistaNomina";
import { arma, CATS, CC, dmy, sum } from "@/lib/nominas/logica";
import { clp, etiqueta } from "@/lib/nominas/motor";

const selectChico = "mt-1.5 min-h-9 w-full rounded-md border border-neutral-300 bg-white px-1.5 py-1 text-sm disabled:opacity-60";

export function VistaCaja() {
  const A = useAcciones();
  const { I, papel, cajaN, setCajaN } = A;
  const N = Object.keys(I.CJ)
    .map(Number)
    .sort((a, b) => b - a);
  const n = N.includes(cajaN) ? cajaN : (N[0] ?? 0);
  useEffect(() => {
    if (n !== cajaN) setCajaN(n);
  }, [n, cajaN, setCajaN]);
  const puede = arma(papel);
  const top = (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {N.length > 0 && (
        <select aria-label="Caja chica" className="min-h-11 rounded-md border border-neutral-300 px-2" value={n} onChange={(e) => setCajaN(+e.target.value)}>
          {N.map((k) => (
            <option key={k} value={k}>
              N°{k}, {dmy(I.CJ[k]!.fecha)}
              {I.filaDe(k) ? "" : " (sin enviar)"}
            </option>
          ))}
        </select>
      )}
      <span className="flex-1" />
      {puede && <Boton onClick={() => A.abrir({ tipo: "caja", n: Math.max(0, ...N) + 1, nueva: true })}>Nueva caja chica</Boton>}
    </div>
  );
  const c = I.CJ[n];
  if (!c)
    return (
      <>
        {top}
        <div className="rounded-lg border border-neutral-200 p-4">Aún no hay cajas chicas.</div>
      </>
    );
  const X = I.movs(n),
    L = X.map((x) => x[1]),
    t = sum(L, "monto");
  const f = I.filaDe(n);
  const ce = !puede || (f ? I.cerrada(f[1].p) : false);
  const g = sum(L.filter((m) => m.cc === "GGCC"), "monto"),
    b = sum(L.filter((m) => m.cc === "BODETEK"), "monto");
  const sinCom = X.filter((x) => !x[1].com).map((x) => x[0]);
  const K: Record<string, number> = {};
  for (const m of L) K[m.cat || "Sin categoría"] = (K[m.cat || "Sin categoría"] || 0) + m.monto;
  const setm = (id: string, k: "cc" | "cat" | "sub", v: string) => void A.cambiarMov(id, { [k]: v, ...(k === "cat" ? { sub: "" } : {}) }, "Cambio guardado.");

  return (
    <>
      {top}
      <section className="mb-7">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] rounded-lg bg-[#eef2ff]">
          <div className="px-4 py-4">
            Caja chica N°{n}
            <strong className="block text-[27px] font-bold">{clp(t)}</strong>
            <span className="text-neutral-600">{L.length} movimientos</span>
          </div>
          <div className="px-4 py-4">
            Saldo de {clp(c.asignado)}
            <strong className="block text-[27px] font-bold">{clp(c.asignado - t)}</strong>
            {!ce && (
              <Boton lnk chico className="!p-0" onClick={() => A.abrir({ tipo: "caja", n, nueva: false })}>
                Editar fecha o monto asignado
              </Boton>
            )}
          </div>
          <div className="px-4 py-4">
            {(
              [
                [0, "GGCC", g],
                [1, "BODETEK", b],
                [2, "Sin asignar", t - g - b],
              ] as const
            ).map(([i, nom, v]) => (
              <div key={nom} className="flex justify-between">
                <span>
                  <Clave i={i} />
                  {nom}
                </span>
                <b>{clp(v)}</b>
              </div>
            ))}
            <div className="mt-2">
              <Barra v={[g, b, t - g - b]} />
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-neutral-200 px-4 py-3">
          <div className="flex-1">
            {f ? (
              <>
                <b>Va en la nómina {etiqueta(f[1].p)}.</b>{" "}
                {ce && puede ? "Está presentada, así que no se puede cambiar." : f[1].caja ? "Lo que cambies aquí se actualiza allá." : "Quincena histórica: allá el monto queda como estaba."}
              </>
            ) : (
              <b>Todavía no está en ninguna nómina.</b>
            )}
            {c.url && (
              <>
                {" "}
                <a className="text-sm text-[#1240e0] hover:underline" href={c.url} target="_blank" rel="noopener noreferrer">
                  Planilla de la caja
                </a>
              </>
            )}
          </div>
          {f
            ? !ce &&
              f[1].caja && (
                <Boton onClick={() => void A.borrar(f[0]).then((ok) => ok && A.aviso("Caja quitada de la nómina."))}>Quitar de la nómina</Boton>
              )
            : puede && (
                <Boton pri onClick={() => (X.length ? A.abrir({ tipo: "enviarCaja", n }) : A.aviso("Agrega al menos un movimiento."))}>
                  Enviar a la nómina
                </Boton>
              )}
        </div>
        {t > c.asignado && <Nota>Lo rendido supera el monto asignado.</Nota>}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-semibold">Movimientos</h2>
          <span className="flex-1" />
          {!ce && (
            <Boton pri onClick={() => A.abrir({ tipo: "mov", id: null })}>
              Agregar movimiento
            </Boton>
          )}
          {sinCom.length > 0 && puede && (!f || I.etapa(f[1].p) <= 2) && (
            <Boton onClick={() => A.abrir({ tipo: "ronda", ids: sinCom, i: 0 })}>Comentar los {sinCom.length} que faltan</Boton>
          )}
        </div>
        {X.length ? (
          X.map(([id, m]) => (
            <div key={id} className="grid grid-cols-1 gap-x-4 gap-y-1.5 border-b border-neutral-200 py-3 sm:grid-cols-[minmax(0,1fr)_300px]">
              <div>
                <Boton lnk className="!p-0 text-left" disabled={ce} onClick={() => A.abrir({ tipo: "mov", id })}>
                  {m.empresa || "Sin empresa"} {m.doc}
                </Boton>{" "}
                <span className="text-sm text-neutral-600">
                  {dmy(m.fecha)} · {m.tipo.toLowerCase()}
                </span>
                <div>{m.glosa}</div>
                {I.esRec(m) && <Chip n="rc">Recurrente</Chip>} <Enlaces L={m.links} /> {(!f || !ce) && <SubirMov id={id} p={f?.[1].p} />}
                <Comentario id={id} x={m} p={m.p ?? "2000-01-1"} />
                <Chips L={I.A[id]} />
                {m.p && <Observacion id={id} p={m.p} />}
              </div>
              <div>
                <div className="text-right">
                  <b>{clp(m.monto)}</b>
                </div>
                <select aria-label="Centro de costo" className={selectChico} value={m.cc} disabled={ce} onChange={(e) => setm(id, "cc", e.target.value)}>
                  <option value="">GGCC o Bodetek</option>
                  {CC.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <select aria-label="Categoría" className={selectChico} value={m.cat} disabled={ce} onChange={(e) => setm(id, "cat", e.target.value)}>
                  <option value="">Categoría</option>
                  {Object.keys(CATS).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                {!!CATS[m.cat]?.length && (
                  <select aria-label="Subcategoría" className={selectChico} value={m.sub} disabled={ce} onChange={(e) => setm(id, "sub", e.target.value)}>
                    <option value="">Subcategoría</option>
                    {CATS[m.cat]!.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="mt-3 rounded-lg border border-neutral-200 p-4">Sin movimientos todavía.</div>
        )}
      </section>
      {L.length > 0 && (
        <section>
          <h2 className="mb-2 text-2xl font-semibold">Total por categoría</h2>
          <table className="w-full">
            <tbody>
              {Object.entries(K)
                .sort((a, b2) => b2[1] - a[1])
                .map(([k, v]) => (
                  <tr key={k} className="border-b border-neutral-200">
                    <td className="p-2">{k}</td>
                    <td className="p-2 text-right">
                      <b>{clp(v)}</b>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

/** "Subir doc" de un movimiento: se puede si la caja no está en una nómina cerrada. */
function SubirMov({ id, p }: { id: string; p?: string }) {
  const A = useAcciones();
  if (p) return <Subir id={id} p={p} />;
  if (!arma(A.papel)) return null;
  return (
    <label className="relative inline-flex cursor-pointer items-center overflow-hidden px-1.5 py-1 text-sm font-medium text-[#1240e0] hover:underline">
      Subir doc
      <input
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp"
        multiple
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(e) => {
          const L = [...(e.target.files ?? [])];
          e.target.value = "";
          if (L.length) void A.adjuntar(id, L);
        }}
      />
    </label>
  );
}
