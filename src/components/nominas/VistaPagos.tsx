"use client";

import { useEffect, useState } from "react";
import { useAcciones } from "@/components/nominas/acciones";
import { Boton, Chip, Nota } from "@/components/nominas/comunes";
import { Flujo } from "@/components/nominas/PaginaNominas";
import { leerCuentas } from "@/lib/nominas/guardar";
import { paga, pagar, sum } from "@/lib/nominas/logica";
import { clp } from "@/lib/nominas/motor";
import type { Cuenta, CuentaResumen, Doc } from "@/lib/nominas/tipos";

type CuentaCompleta = Cuenta & { ilegible: boolean };

/** Cuentas completas (solo Cristóbal y Jessica; las trae el servidor, que descifra el número). */
export function useCuentasCompletas() {
  const { papel, I } = useAcciones();
  const [cuentas, setCuentas] = useState<CuentaCompleta[] | null>(null);
  const [clave, setClave] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!paga(papel)) return;
    let vivo = true;
    leerCuentas()
      .then((r) => {
        if (!vivo) return;
        setCuentas(r.cuentas);
        setClave(r.claveConfigurada);
      })
      .catch((e) => vivo && setError(e instanceof Error ? e.message : "No se pudieron leer las cuentas"));
    return () => {
      vivo = false;
    };
  }, [papel, I.D.cuentas]);
  return { cuentas, clave, error };
}

export const textoCuenta = (c: CuentaResumen | Cuenta | undefined) =>
  !c
    ? ""
    : "numero" in c
      ? [c.titular, c.rut, c.banco, c.tipo, c.numero].filter(Boolean).join(" · ")
      : [c.banco, c.tipo, c.ultimos ? "terminada en " + c.ultimos : ""].filter(Boolean).join(" · ");

export function VistaPagos() {
  const A = useAcciones();
  const { I, per, papel } = A;
  const completas = useCuentasCompletas();
  const L = I.docsDe(per).filter(([, f]) => pagar(f));
  const G: Record<string, [string, Doc][]> = {};
  for (const x of L) (G[x[1].prov] ??= []).push(x);
  const K = Object.keys(G).sort((a, b) => sum(G[b]!.map((x) => x[1]), pagar) - sum(G[a]!.map((x) => x[1]), pagar));
  const et = I.etapa(per);
  const roto = I.D.rotos[per];
  const provId = (n: string) => I.provDe(n)?.id;
  const cuentaDe = (n: string): CuentaResumen | Cuenta | undefined => {
    const id = provId(n);
    if (!id) return undefined;
    return completas.cuentas?.find((c) => c.proveedorId === id) ?? I.D.cuentas.find((c) => c.proveedorId === id);
  };
  const ctaTxt = (n: string, m: number) => {
    const c = cuentaDe(n);
    if (!c || !("numero" in c)) return "";
    return [c.titular || n, c.rut, c.banco, c.tipo, c.numero, c.mail, m ? clp(m) : ""].filter(Boolean).join("\n");
  };

  return (
    <>
      <Flujo />
      <section>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-semibold">
            {clp(sum(L.map((x) => x[1]), pagar))} a {K.length} proveedores
          </h2>
          <span className="flex-1" />
          {paga(papel) && (
            <Boton
              onClick={() =>
                A.copiar(
                  [
                    "Proveedor\tTitular\tRUT\tBanco\tTipo\tCuenta\tCorreo\tMonto",
                    ...K.map((n) => {
                      const c = cuentaDe(n);
                      const m = sum(G[n]!.map((x) => x[1]), pagar);
                      return c && "numero" in c ? [n, c.titular, c.rut, c.banco, c.tipo, c.numero, c.mail, m].join("\t") : [n, "", "", "", "", "", "", m].join("\t");
                    }),
                  ].join("\n"),
                  "Lista de pagos copiada.",
                )
              }
            >
              Copiar lista de pagos
            </Boton>
          )}
        </div>
        <p className="text-neutral-600">
          {!et ? "" : (et === 5 && !roto) ? <b className="text-neutral-900">Autorizado: Jessica puede pagar. </b> : et === 6 ? <b className="text-neutral-900">Pagada. </b> : <b className="text-neutral-900">Todavía no se puede pagar. </b>}
          Montos con IVA, menos notas de crédito.
        </p>
        {completas.error && <Nota mal>{completas.error}</Nota>}
        {paga(papel) && !completas.clave && (
          <Nota>Falta configurar en Vercel la clave para cifrar las cuentas (NOMINAS_CLAVE_CUENTAS). Mientras tanto no se pueden guardar números de cuenta.</Nota>
        )}
        {K.map((n) => {
          const X = G[n]!;
          const c = cuentaDe(n);
          const completa = c && "numero" in c ? (c as CuentaCompleta) : null;
          const al = X.flatMap(([id]) => (I.A[id] || []).filter((a) => a.n === "a"));
          const rp = X[0]![1].rut;
          const otro = c?.rut && rp && c.rut !== rp;
          const m = sum(X.map((x) => x[1]), pagar);
          return (
            <div key={n} className="mt-3 rounded-lg border border-neutral-200 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px] font-semibold">{n}</h3>
                <span className="flex-1" />
                <strong className="text-xl">{clp(m)}</strong>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div>{c && (completa ? completa.numero : c.ultimos) ? textoCuenta(c) : <span className="text-neutral-600">Sin cuenta bancaria registrada</span>}</div>
                {completa?.ilegible && <Chip n="a">El número guardado no se puede leer: escríbelo de nuevo</Chip>}
                <span className="flex-1" />
                {completa?.numero && (
                  <Boton chico onClick={() => A.copiar(ctaTxt(n, m), "Datos copiados.")}>
                    Copiar datos
                  </Boton>
                )}
                {paga(papel) && provId(n) && (
                  <Boton chico onClick={() => A.abrir({ tipo: "cuenta", nombre: n })}>
                    Editar cuenta
                  </Boton>
                )}
                {paga(papel) && !provId(n) && <span className="text-sm text-neutral-600">Agrega {n} en Proveedores para registrar su cuenta.</span>}
              </div>
              {otro && (
                <Chip n="a">
                  La cuenta es de otro RUT ({c!.rut}), no de {rp}
                </Chip>
              )}
              {c?.nota && <Chip n="w">{c.nota}</Chip>}
              {al.map((a) => (
                <Chip key={a.k} n="a">
                  {a.t}
                </Chip>
              ))}
              <div className="mt-1.5 text-sm text-neutral-600">{X.map(([, f]) => `${f.folio || f.tipo.toLowerCase()}: ${clp(pagar(f))}`).join(" · ")}</div>
            </div>
          );
        })}
        {!K.length && <div className="mt-3 rounded-lg border border-neutral-200 p-4">Esta quincena no tiene documentos.</div>}
      </section>
    </>
  );
}
