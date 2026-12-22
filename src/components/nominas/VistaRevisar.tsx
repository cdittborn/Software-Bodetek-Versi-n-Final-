"use client";

import { useState, type ReactNode } from "react";
import { useAcciones } from "@/components/nominas/acciones";
import { Boton, Chip, Chips } from "@/components/nominas/comunes";
import { arma, catTxt, NOSE, nuevo, sum } from "@/lib/nominas/logica";
import { clp, etiqueta, sugerir } from "@/lib/nominas/motor";
import type { Doc } from "@/lib/nominas/tipos";

export function VistaRevisar() {
  const A = useAcciones();
  const { I, per, papel } = A;
  const [alcance, setAlcance] = useState<"q" | "t">("q");
  const enAlcance = () => Object.entries(I.F).filter(([, f]) => alcance === "t" || f.p === per);
  const r = I.pendientes(enAlcance());
  const nr = Object.values(r.reunion).flat();
  const puede = arma(papel);
  const abiertas = (ids: string[]) => ids.filter((i) => !I.cerrada(I.F[i]!.p));

  const linea = (id: string, extra: ReactNode, btn: ReactNode) => {
    const f = I.F[id]!;
    return (
      <div key={id} className="grid grid-cols-1 gap-x-4 gap-y-1.5 border-b border-neutral-200 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <Boton lnk className="!p-0 text-left" onClick={() => A.abrir({ tipo: "doc", id })}>
            {f.prov} {f.folio}
          </Boton>{" "}
          <span className="text-sm text-neutral-600">{etiqueta(f.p)}</span>
          <div>{f.glosa}</div>
          {extra}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <b>{clp(f.neto || f.bruto)}</b>
          {puede && !I.cerrada(f.p) && btn}
        </div>
      </div>
    );
  };
  const sec = (t: string, p: string, L: string[], h: ReactNode, x?: ReactNode) => (
    <section className="mb-7">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-semibold">{t}</h2>
        <span className="text-neutral-600">{L.length}</span>
        <span className="flex-1" />
        {L.length > 0 && x}
      </div>
      <p className="text-neutral-600">{p}</p>
      {L.length ? h : <p className="mt-2">Nada pendiente aquí.</p>}
    </section>
  );
  const okA = (id: string) => void A.cambiar([id], (f) => ({ ok: { ...f.ok, ...Object.fromEntries((I.A[id] || []).map((a) => [a.k, true])) } }), "Alerta revisada.");
  const regla = (id: string, k: "cc" | "pm" | "cat") => void A.cambiar([id], (f) => I.pone(f, k), "Categoría actualizada.");
  const mantener = (id: string, k: string) => void A.cambiar([id], (f) => ({ ok: { ...f.ok, [k]: true } }), "Se mantiene como está.");
  const dec = (ids: string[], v: "GGCC" | "BODETEK", msg: string) => void A.cambiar(ids, (f: Doc) => ({ cc: v, ok: { ...f.ok, cc: true } }), msg);

  return (
    <>
      <div className="mb-5">
        <select aria-label="Alcance" className="min-h-11 rounded-md border border-neutral-300 px-2" value={alcance} onChange={(e) => setAlcance(e.target.value as "q" | "t")}>
          <option value="q">Sólo {etiqueta(per)}</option>
          <option value="t">Todas las quincenas</option>
        </select>
      </div>
      {sec(
        "Antes de pagar",
        "Duplicados, montos que no cuadran, RUT cruzados y notas de crédito.",
        r.plata,
        r.plata.map((id) =>
          linea(
            id,
            <Chips L={I.A[id]} />,
            <Boton chico onClick={() => okA(id)}>
              Está bien
            </Boton>,
          ),
        ),
      )}
      {sec(
        "La regla dice otra cosa",
        "Lo que está en la nómina no coincide con tus reglas de categorización.",
        r.cc,
        r.cc.map((id) => {
          const s = sugerir(I.F[id]!, I.reglas, "cc");
          return linea(
            id,
            <Chip n="w">
              Está en {I.F[id]!.cc || "nada"}; la regla “{s.nombre}” dice {s.destino} porque {s.por}
            </Chip>,
            <>
              <Boton chico onClick={() => regla(id, "cc")}>
                Usar {s.destino}
              </Boton>
              {I.F[id]!.cc && (
                <Boton chico onClick={() => mantener(id, "cc")}>
                  Mantener
                </Boton>
              )}
            </>,
          );
        }),
        puede && (
          <Boton
            onClick={() => {
              const ids = abiertas(r.cc);
              void A.cambiar(ids, (f) => I.pone(f, "cc"), `${ids.length} documentos actualizados.`);
            }}
          >
            Usar la regla en todas
          </Boton>
        ),
      )}
      {sec(
        "Para la reunión de GGCC",
        "Tus reglas dejan estos gastos sin aclarar. Decide uno a uno, por grupo, o cambia la regla después de la reunión.",
        nr,
        Object.entries(r.reunion).map(([n, L]) => (
          <div key={n} className="mt-3 rounded-lg border border-neutral-200 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[17px] font-semibold">{n}</h3>
              <span className="text-neutral-600">
                {L.length} por {clp(sum(L.map((i) => I.F[i]!), "neto"))}
              </span>
              <span className="flex-1" />
              {puede && (
                <>
                  <Boton chico onClick={() => dec(abiertas(L), "GGCC", `${abiertas(L).length} documentos a GGCC.`)}>
                    Todo a GGCC
                  </Boton>
                  <Boton chico onClick={() => dec(abiertas(L), "BODETEK", `${abiertas(L).length} documentos a BODETEK.`)}>
                    Todo a BODETEK
                  </Boton>
                </>
              )}
            </div>
            {L.map((id) =>
              linea(
                id,
                <Chip>Hoy en {I.F[id]!.cc || "sin asignar"}</Chip>,
                <>
                  <Boton chico onClick={() => dec([id], "GGCC", "Decidido: GGCC.")}>
                    GGCC
                  </Boton>
                  <Boton chico onClick={() => dec([id], "BODETEK", "Decidido: BODETEK.")}>
                    BODETEK
                  </Boton>
                </>,
              ),
            )}
          </div>
        )),
        <Boton
          onClick={() =>
            A.copiar(
              "Categorización por definir, reunión de GGCC\n" +
                Object.entries(r.reunion)
                  .map(
                    ([n, L]) =>
                      `\n${n}: ${L.length} documentos, ${clp(sum(L.map((i) => I.F[i]!), "neto"))} neto\n` +
                      L.map((i) => {
                        const f = I.F[i]!;
                        return `- ${f.prov} ${f.folio}: ${f.glosa} (${clp(f.neto)}, hoy en ${f.cc || "sin asignar"})`;
                      }).join("\n"),
                  )
                  .join("\n"),
              "Minuta copiada.",
            )
          }
        >
          Copiar minuta
        </Boton>,
      )}
      {(r.cat.length > 0 || (alcance === "q" && nuevo(per))) &&
        sec(
          "Categoría del gasto",
          "Documentos sin categoría, o con una distinta de la que sugieren las reglas.",
          r.cat,
          r.cat.map((id) => {
            const g = I.sugCat(I.F[id]!),
              no = g.destino === NOSE;
            return linea(
              id,
              <Chip n="w">
                Está en {catTxt(I.F[id]!) || "nada"}
                {no ? "; ninguna regla calza, elígela en la nómina" : `; se sugiere ${g.destino} porque ${g.por}`}
              </Chip>,
              <>
                {!no && (
                  <Boton chico onClick={() => regla(id, "cat")}>
                    Usar sugerencia
                  </Boton>
                )}
                {I.F[id]!.cat && (
                  <Boton chico onClick={() => mantener(id, "cat")}>
                    Mantener
                  </Boton>
                )}
              </>,
            );
          }),
          puede && (
            <Boton
              onClick={() => {
                const ids = abiertas(r.cat).filter((i) => I.sugCat(I.F[i]!).destino !== NOSE);
                void A.cambiar(ids, (f) => I.pone(f, "cat"), `${ids.length} documentos actualizados.`);
              }}
            >
              Usar sugerencia en todas
            </Boton>
          ),
        )}
      {(alcance === "t" || !nuevo(per)) &&
        sec(
          "Plan de mantención",
          "Clasificación PM distinta de la que se deduce de tu historial.",
          r.pm,
          r.pm.map((id) => {
            const s = sugerir(I.F[id]!, I.reglas, "pm");
            return linea(
              id,
              <Chip n="w">
                Está en {I.F[id]!.pm || "nada"}; se sugiere {s.destino} ({s.nombre})
              </Chip>,
              <>
                <Boton chico onClick={() => regla(id, "pm")}>
                  Usar {s.destino}
                </Boton>
                {I.F[id]!.pm && (
                  <Boton chico onClick={() => mantener(id, "pm")}>
                    Mantener
                  </Boton>
                )}
              </>,
            );
          }),
          puede && (
            <Boton
              onClick={() => {
                const ids = abiertas(r.pm);
                void A.cambiar(ids, (f) => I.pone(f, "pm"), `${ids.length} documentos actualizados.`);
              }}
            >
              Usar sugerencia en todas
            </Boton>
          ),
        )}
      {sec(
        "Datos por completar",
        "Folios, fechas, RUT o detalles que faltan.",
        r.faltan,
        r.faltan.map((id) =>
          linea(
            id,
            <Chips L={I.A[id]} />,
            <Boton chico onClick={() => okA(id)}>
              Está bien
            </Boton>,
          ),
        ),
      )}
    </>
  );
}
