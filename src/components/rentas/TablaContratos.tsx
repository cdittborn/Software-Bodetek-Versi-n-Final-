"use client";

import { useState } from "react";
import { faltanContactos } from "@/components/rentas/Contactos";
import {
  alertasContratos,
  formatoCanon,
  formatoFecha,
  formatoNumero,
  formatoUf,
  totalSuperficie,
  ufM2Contrato,
  type AlertaContrato,
} from "@/lib/rentas/logica";
import type { Arrendatario, Contrato, RecintoRenta } from "@/lib/rentas/tipos";

const ESTILO_ALERTA: Record<AlertaContrato["nivel"], string> = {
  vencida: "bg-red-50 text-red-800 border-red-200",
  pronto: "bg-amber-50 text-amber-900 border-amber-200",
  proxima: "bg-neutral-50 text-neutral-700 border-neutral-200",
};

function textoDias(dias: number): string {
  if (dias < 0) return `hace ${-dias} días`;
  if (dias === 0) return "hoy";
  return `en ${dias} días`;
}

export function nombreRecintos(c: Contrato, recintos: RecintoRenta[]): string {
  return c.recintoIds.map((id) => recintos.find((r) => r.id === id)?.nombre ?? "?").join(" + ");
}

export function TablaContratos({
  contratos,
  arrendatarios,
  recintos,
  documentosPorContrato,
  diferenciasPorContrato,
  hoy,
  onAbrir,
  onContactos,
}: {
  contratos: Contrato[];
  arrendatarios: Arrendatario[];
  recintos: RecintoRenta[];
  documentosPorContrato: Record<string, number>;
  /** null = sin revisión con IA todavía. */
  diferenciasPorContrato: Record<string, number | null>;
  hoy: string;
  onAbrir: (contratoId: string) => void;
  onContactos: (arrendatarioId: string) => void;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [soloPorConfirmar, setSoloPorConfirmar] = useState(false);
  const [todasLasFechas, setTodasLasFechas] = useState(false);
  const arr = (id: string) => arrendatarios.find((a) => a.id === id);
  const q = busqueda.trim().toLowerCase();
  const visibles = contratos.filter((c) => {
    if (soloPorConfirmar && !c.porConfirmar) return false;
    if (!q) return true;
    const texto = [arr(c.arrendatarioId)?.nombre ?? "", nombreRecintos(c, recintos), c.direccion, String(c.numero)].join(" ").toLowerCase();
    return texto.includes(q);
  });
  const porConfirmar = contratos.filter((c) => c.porConfirmar).length;
  const alertas = alertasContratos(contratos, hoy);
  const totalCanon = visibles.reduce((t, c) => t + (c.canonUf ?? 0), 0);
  const totalM2 = visibles.reduce((t, c) => t + totalSuperficie(c.superficies), 0);
  const m2ConCanon = visibles.filter((c) => c.canonUf !== null).reduce((t, c) => t + totalSuperficie(c.superficies), 0);

  return (
    <div className="space-y-4">
      {alertas.length ? (
        <section className="rounded-2xl border border-neutral-200 bg-white p-4">
          <h2 className="mb-1 font-semibold text-neutral-900">Próximas fechas (120 días)</h2>
          <p className="mb-2 text-xs text-neutral-500">
            Según la “fecha próximo reajuste” de cada contrato: la negociación parte 4 meses antes y el aviso es 3 meses antes.
          </p>
          <ul className="flex flex-wrap gap-2">
            {(todasLasFechas ? alertas : alertas.slice(0, 6)).map((a) => {
              const c = contratos.find((x) => x.id === a.contratoId)!;
              return (
                <li key={`${a.contratoId}-${a.que}`}>
                  <button
                    type="button"
                    onClick={() => onAbrir(c.id)}
                    className={`rounded-lg border px-3 py-1.5 text-left text-sm ${ESTILO_ALERTA[a.nivel]}`}
                  >
                    <strong>{arr(c.arrendatarioId)?.nombre}</strong> · {a.que} {formatoFecha(a.fecha)} ({textoDias(a.dias)})
                  </button>
                </li>
              );
            })}
          </ul>
          {alertas.length > 6 ? (
            <button type="button" className="mt-2 text-sm text-blue-700 underline" onClick={() => setTodasLasFechas((v) => !v)}>
              {todasLasFechas ? "Ver menos" : `Ver todas (${alertas.length})`}
            </button>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-2xl border border-neutral-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-neutral-900">
            Contratos vigentes · {visibles.length}
            {visibles.length !== contratos.length ? ` de ${contratos.length}` : ""}
          </h2>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {porConfirmar ? (
              <label className="flex items-center gap-1.5 text-sm text-amber-900">
                <input type="checkbox" checked={soloPorConfirmar} onChange={(e) => setSoloPorConfirmar(e.target.checked)} />
                Solo “Por confirmar” ({porConfirmar})
              </label>
            ) : null}
            <input
              type="search"
              placeholder="Buscar arrendatario, recinto o dirección"
              className="h-10 w-full rounded-lg border border-neutral-300 px-3 text-sm sm:w-72"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-left text-xs uppercase tracking-wide text-neutral-500">
                <th className="py-2 pr-2">Nº</th>
                <th className="py-2 pr-3">Arrendatario</th>
                <th className="py-2 pr-3">Recinto</th>
                <th className="py-2 pr-3 text-right">m²</th>
                <th className="py-2 pr-3 text-right">Canon UF</th>
                <th className="py-2 pr-3 text-right">UF/m²</th>
                <th className="py-2 pr-3 text-right">Garantía UF</th>
                <th className="py-2 pr-3">Próx. reajuste</th>
                <th className="py-2 pr-3">Documentos</th>
                <th className="py-2">Contactos</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((c) => {
                const a = arr(c.arrendatarioId);
                const otros = contratos.filter((x) => x.arrendatarioId === c.arrendatarioId && x.id !== c.id).length;
                const docs = documentosPorContrato[c.id] ?? 0;
                const dif = diferenciasPorContrato[c.id];
                const faltan = a ? faltanContactos(a) : 3;
                const m2 = totalSuperficie(c.superficies);
                const ufm2 = ufM2Contrato(c);
                return (
                  <tr key={c.id} className="border-b border-neutral-100 align-top hover:bg-neutral-50">
                    <td className="py-2 pr-2 tabular-nums text-neutral-500">{c.numero}</td>
                    <td className="py-2 pr-3">
                      <button type="button" onClick={() => onAbrir(c.id)} className="text-left font-medium text-blue-700 underline-offset-2 hover:underline">
                        {a?.nombre ?? "—"}
                      </button>
                      {c.porConfirmar ? (
                        <span className="mt-0.5 block w-fit rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900" title={c.duda}>
                          ⚠ Por confirmar
                        </span>
                      ) : null}
                      {otros ? <span className="block text-xs text-neutral-500">+{otros} contrato aparte</span> : null}
                    </td>
                    <td className="py-2 pr-3">
                      {nombreRecintos(c, recintos)}
                      {c.recintoIds.length > 1 ? <span className="ml-1 rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-600">juntos</span> : null}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{m2 > 0 ? formatoNumero(m2, 1) : "—"}</td>
                    <td className="py-2 pr-3 text-right font-medium tabular-nums">{formatoCanon(c.canonUf).replace("UF ", "")}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{ufm2 === null ? "—" : formatoNumero(ufm2, 3)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatoCanon(c.garantiaUf).replace("UF ", "")}</td>
                    <td className="py-2 pr-3">
                      <span className="whitespace-nowrap">{formatoFecha(c.proximoReajusteFecha)}</span>
                      {c.proximoReajusteTexto ? <span className="block text-xs text-neutral-500">{c.proximoReajusteTexto}</span> : null}
                    </td>
                    <td className="py-2 pr-3">
                      {docs === 0 ? (
                        <span className="text-neutral-400">Sin documentos</span>
                      ) : (
                        <span>
                          {docs} {docs === 1 ? "archivo" : "archivos"}
                          {dif === null || dif === undefined ? (
                            <span className="block text-xs text-neutral-500">Sin revisar con IA</span>
                          ) : dif > 0 ? (
                            <span className="block text-xs font-medium text-amber-700">
                              ⚠ {dif} diferencia{dif === 1 ? "" : "s"}
                            </span>
                          ) : (
                            <span className="block text-xs text-emerald-700">✓ Sin diferencias pendientes</span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="py-2">
                      {a ? (
                        <button
                          type="button"
                          onClick={() => onContactos(a.id)}
                          className="h-9 rounded-lg border border-neutral-300 px-3 text-sm whitespace-nowrap"
                        >
                          Contactos
                        </button>
                      ) : null}
                      {faltan ? <span className="block text-xs text-amber-700">Falta{faltan === 1 ? "" : "n"} {faltan}</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="font-medium">
                <td colSpan={3} className="py-2 pr-3">
                  Total
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">{formatoNumero(totalM2, 1)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{formatoUf(totalCanon, 4).replace("UF ", "")}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{m2ConCanon > 0 ? formatoNumero(totalCanon / m2ConCanon, 3) : "—"}</td>
                <td colSpan={4} />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
