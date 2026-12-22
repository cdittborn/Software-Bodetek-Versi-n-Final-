"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Toaster, toast } from "sonner";
import { Boton, Nota, NominasCtx, useNominas, type Ctx, type Dialogo } from "@/components/nominas/comunes";
import { Dialogos } from "@/components/nominas/Dialogos";
import { VistaCaja } from "@/components/nominas/VistaCaja";
import { VistaNomina } from "@/components/nominas/VistaNomina";
import { VistaPagos } from "@/components/nominas/VistaPagos";
import { VistaProveedores, VistaReglas } from "@/components/nominas/VistaConfig";
import { VistaRevisar } from "@/components/nominas/VistaRevisar";
import { recargar } from "@/lib/nominas/guardar";
import { arma, construirIndice, ETAPA, paga, PASOS, pasosHechos, pagar, sum } from "@/lib/nominas/logica";
import { clp, etiqueta } from "@/lib/nominas/motor";
import type { AccionFlujo, DatosNominas, Evento, Papel } from "@/lib/nominas/tipos";
import { cn } from "@/lib/utils";

const VISTAS: [string, string][] = [
  ["nomina", "Nómina"],
  ["caja", "Caja chica"],
  ["revisar", "Revisar"],
  ["pagos", "Pagos"],
  ["proveedores", "Proveedores"],
  ["reglas", "Reglas"],
];

const fechaCorta = (t: string) =>
  new Date(t).toLocaleString("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Santiago" });

export function PaginaNominas({ datos: inicial, papel, yo }: { datos: DatosNominas; papel: Papel | null; yo: string }) {
  const [datos, setDatos] = useState(inicial);
  const [vista, setVista] = useState("nomina");
  const [dlg, setDlg] = useState<Dialogo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [cajaN, setCajaN] = useState(0);
  const I = useMemo(() => construirIndice(datos, papel), [datos, papel]);
  const P = I.pers();
  const [per, setPer] = useState(() => P.find((p) => ETAPA[I.est[p]!] >= 1 && ETAPA[I.est[p]!] <= 5 && I.docsDe(p).length) ?? P[0] ?? "");

  // Pestaña según el #ancla, como en el sistema anterior.
  useEffect(() => {
    const leer = () => {
      const h = location.hash.slice(1);
      setVista(VISTAS.some(([k]) => k === h) ? h : "nomina");
    };
    leer();
    addEventListener("hashchange", leer);
    return () => removeEventListener("hashchange", leer);
  }, []);
  const ir = useCallback((v: string) => {
    location.hash = v;
    scrollTo(0, 0);
  }, []);

  // Al volver a la pestaña del navegador, trae lo último (otra persona pudo avanzar el flujo).
  useEffect(() => {
    const f = () => {
      if (document.visibilityState === "visible" && !ocupado)
        recargar()
          .then(setDatos)
          .catch(() => {});
    };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [ocupado]);

  const aviso = useCallback((t: string) => toast(t), []);
  const correr = useCallback(async (fn: () => Promise<unknown>, msg?: string) => {
    setOcupado(true);
    try {
      await fn();
      if (msg) toast.success(msg);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar.", { duration: 8000 });
      return false;
    } finally {
      try {
        setDatos(await recargar());
      } catch {
        toast.error("No se pudo recargar la nómina. Recarga la página.");
      }
      setOcupado(false);
    }
  }, []);
  const copiar = useCallback((t: string, msg: string) => {
    navigator.clipboard.writeText(t).then(
      () => toast.success(msg),
      () => setDlg({ tipo: "copiar", titulo: "Copia este texto", txt: t }),
    );
  }, []);
  const nombreDe = useCallback((id: string | null) => (id ? (datos.personas.find((p) => p.id === id)?.nombre ?? "") : ""), [datos.personas]);

  const ctx: Ctx = {
    I,
    papel,
    per,
    setPer,
    ir,
    abrir: setDlg,
    cerrar: () => setDlg(null),
    aviso,
    correr,
    ocupado,
    cajaN,
    setCajaN,
    nombreDe,
    copiar,
  };

  const nRevisar = per ? I.pendientes(I.docsDe(per)).n : 0;
  const yaPer = P.includes(per) ? per : (P[0] ?? "");

  return (
    <NominasCtx.Provider value={{ ...ctx, per: yaPer }}>
      <Toaster position="bottom-center" richColors closeButton />
      <main className="w-full text-[15px] text-neutral-900 [font-variant-numeric:tabular-nums]">
        <header className="bg-[#1240e0] text-white">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-3 px-4 py-3.5 sm:px-6">
            <h1 className="flex-[1_1_220px] text-[26px] font-bold">Cierre de nómina</h1>
            <select
              aria-label="Quincena"
              value={yaPer}
              onChange={(e) => setPer(e.target.value)}
              className="min-h-11 min-w-[170px] rounded-md border border-white bg-white px-3 font-semibold text-neutral-900"
            >
              {P.map((p) => (
                <option key={p} value={p}>
                  {etiqueta(p)}
                </option>
              ))}
            </select>
            {arma(papel) && (
              <button type="button" className="min-h-11 rounded-md border border-white/60 px-3.5 font-medium" onClick={() => setDlg({ tipo: "quincena" })}>
                Nueva quincena
              </button>
            )}
          </div>
        </header>
        <nav className="border-b border-neutral-200 bg-[#eef2ff]">
          <div className="mx-auto flex max-w-[1240px] overflow-x-auto px-4 sm:px-6">
            {VISTAS.map(([k, t]) => (
              <a
                key={k}
                href={`#${k}`}
                aria-current={k === vista ? "page" : undefined}
                className={cn(
                  "flex-none border-b-[3px] px-3.5 py-3 font-medium",
                  k === vista ? "border-[#1240e0] font-semibold text-[#1240e0]" : "border-transparent text-neutral-900",
                )}
              >
                {t}
                {k === "revisar" && nRevisar > 0 && <b className="ml-1 rounded-full bg-red-50 px-2 text-[13px] text-red-800">{nRevisar}</b>}
              </a>
            ))}
          </div>
        </nav>
        <div className="mx-auto max-w-[1240px] px-4 pb-24 pt-5 sm:px-6">
          {papel === "ve" && <p className="mb-4 text-sm text-neutral-600">Puedes ver la nómina; los cambios los hacen Pablo, Cristóbal y Jessica.</p>}
          {!yaPer ? (
            <div className="rounded-lg border border-neutral-200 p-5">
              <h2 className="text-xl font-semibold">Aún no hay quincenas</h2>
              <p>Crea la primera con “Nueva quincena”.</p>
            </div>
          ) : vista === "caja" ? (
            <VistaCaja />
          ) : vista === "revisar" ? (
            <VistaRevisar />
          ) : vista === "pagos" ? (
            <VistaPagos />
          ) : vista === "proveedores" ? (
            <VistaProveedores />
          ) : vista === "reglas" ? (
            <VistaReglas />
          ) : (
            <VistaNomina />
          )}
        </div>
      </main>
      {dlg && <Dialogos dlg={dlg} yo={yo} />}
    </NominasCtx.Provider>
  );
}

/** Barra del flujo: Pablo → Cristóbal → Jessica → Cristóbal → Jessica, con los botones de cada etapa. */
export function Flujo() {
  const { I, papel, per, abrir, nombreDe, correr } = useNominas();
  const e = I.etapa(per);
  if (!e) return <p className="mb-3.5 text-neutral-600">Quincena histórica, anterior al flujo de aprobación.</p>;
  const h = pasosHechos(I.D.eventos, per);
  const marcas: (Evento | undefined)[] = [h.presentada, h.aprobada, h.preparada, h.autorizada, h.pagada];
  const roto = I.D.rotos[per];
  const obs = I.docsDe(per).flatMap(([id, f]) => [id, ...(f.caja ? I.movs(f.caja).map((x) => x[0]) : [])]).filter((id) => I.obsDe[id]).length;
  const ger = papel === "gerente";
  const B = (accion: AccionFlujo, t: string, pri = false) => (
    <Boton key={accion + t} pri={pri} onClick={() => abrir({ tipo: "paso", accion })}>
      {t}
    </Boton>
  );
  const esp = (n: string) => <span className="text-neutral-600">Esperando a {n}.</span>;
  const p = (a: AccionFlujo) => a;
  let botones: React.ReactNode = null;
  if (papel && papel !== "ve") {
    if (e === 1) botones = arma(papel) ? B(p("presentar"), h.devuelta ? "Volver a presentar a Cristóbal" : "Presentar a Cristóbal", true) : esp("Pablo");
    else if (e === 2)
      botones = (
        <>
          {ger ? [B(p("aprobar"), "Aprobar nómina", true), B(p("devolver_pablo"), "Devolver a Pablo")] : esp("Cristóbal")}
          {arma(papel) && (
            <Boton onClick={() => void correr(() => import("@/lib/nominas/guardar").then((m) => m.pasoFlujo(per, "retirar")), "Retirada. Ya se puede corregir.")}>
              Retirar para corregir
            </Boton>
          )}
        </>
      );
    else if (e === 3) botones = <>{paga(papel) ? B(p("preparar"), "Pagos preparados", true) : esp("Jessica")}{ger && B(p("devolver_pablo"), "Devolver a Pablo")}</>;
    else if (e === 4)
      botones = ger ? (
        <>
          {B(p("autorizar"), "Autorizar pago", true)}
          {B(p("devolver_jessica"), "Devolver a Jessica")}
          {B(p("devolver_pablo"), "Devolver a Pablo")}
        </>
      ) : (
        esp("Cristóbal")
      );
    else if (e === 5) botones = <>{paga(papel) && B(p("pagar"), "Ya pagué", true)}{ger && B(p("devolver_jessica"), "Revocar autorización")}</>;
  }
  return (
    <section className="mb-7">
      <ol className="grid grid-cols-1 gap-1 sm:grid-cols-5">
        {PASOS.map(([n, t], i) => {
          const hecho = i + 1 < e || (e >= 5 && i === 3) || e === 6;
          const ahora = i + 1 === e;
          return (
            <li
              key={i}
              aria-current={ahora ? "step" : undefined}
              className={cn(
                "px-3 py-2.5 text-sm leading-snug first:rounded-l-lg last:rounded-r-lg max-sm:rounded-md",
                hecho ? "bg-[#1240e0] text-white" : ahora ? "bg-amber-100 text-amber-950 ring-2 ring-amber-400 ring-inset" : "bg-[#eef2ff]",
              )}
            >
              <b className="block">{n}</b>
              <span className="block">{t}</span>
              <small className="block min-h-[1.35em] text-[13px] opacity-90">
                {hecho && marcas[i] ? `${nombreDe(marcas[i]!.por) || ""}${nombreDe(marcas[i]!.por) ? ", " : ""}${fechaCorta(marcas[i]!.en)}` : ahora ? (e === 5 ? "Puede pagar" : "Le toca ahora") : ""}
              </small>
            </li>
          );
        })}
      </ol>
      {e === 6 && <Nota>Pagada{h.pagada ? ` (${nombreDe(h.pagada.por) || "registrado"}, ${fechaCorta(h.pagada.en)})` : ""}.</Nota>}
      {h.devuelta && (e === 1 || e === 3) && (
        <Nota>
          <b>Devuelta por Cristóbal:</b> {h.devuelta.nota} <span className="text-sm opacity-80">{fechaCorta(h.devuelta.en)}</span>
        </Nota>
      )}
      {roto && (
        <Nota mal>
          <b>{roto}</b>
        </Nota>
      )}
      {obs > 0 && <Nota>{obs === 1 ? "1 documento observado" : `${obs} documentos observados`} por Cristóbal.</Nota>}
      <div className="mt-2.5 flex flex-wrap gap-2">{botones}</div>
    </section>
  );
}

/** Totales que van en los avisos ("36 documentos por $23.130.963 con IVA"). */
export function totTxt(I: ReturnType<typeof construirIndice>, per: string) {
  const L = I.docsDe(per);
  return `${L.length} documentos por ${clp(sum(L.map((x) => x[1]), pagar))} con IVA`;
}
