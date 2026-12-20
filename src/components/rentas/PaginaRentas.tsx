"use client";

import { useEffect, useMemo, useState } from "react";
import { VentanaContactos } from "@/components/rentas/Contactos";
import { diferenciasPendientes } from "@/components/rentas/DocumentosContrato";
import { FichaContrato } from "@/components/rentas/FichaContrato";
import { IndicadoresRentas } from "@/components/rentas/IndicadoresRentas";
import { TablaContratos } from "@/components/rentas/TablaContratos";
import type { DatosRentas } from "@/lib/rentas/cargar";
import {
  borrarDocumento,
  guardarContactos,
  guardarContrato,
  guardarDecision,
  guardarMetaConservadora,
  revisarConIA,
  subirDocumento,
} from "@/lib/rentas/guardar";
import { cambioPorValorDocumento } from "@/lib/rentas/logica";
import type { CampoRevisado, Contrato, DecisionDiferencia, RevisionIA } from "@/lib/rentas/tipos";

export function PaginaRentas({
  datos,
  puedeEditar,
  iaConfigurada,
  hoy,
}: {
  datos: DatosRentas;
  puedeEditar: boolean;
  iaConfigurada: boolean;
  hoy: string;
}) {
  const [vista, setVista] = useState<"contratos" | "indicadores">("contratos");
  const [contratos, setContratos] = useState(datos.contratos);
  const [arrendatarios, setArrendatarios] = useState(datos.arrendatarios);
  const [documentos, setDocumentos] = useState(datos.documentos);
  const [revisiones, setRevisiones] = useState(datos.revisiones);
  const [meta, setMeta] = useState(datos.metaConservadoraUf);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [contactosDe, setContactosDe] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [abierto, vista]);

  const documentosPorContrato = useMemo(() => {
    const m: Record<string, number> = {};
    for (const d of documentos) m[d.contratoId] = (m[d.contratoId] ?? 0) + 1;
    return m;
  }, [documentos]);

  const diferenciasPorContrato = useMemo(() => {
    const m: Record<string, number | null> = {};
    for (const c of contratos) {
      const r = revisiones.find((x) => x.contratoId === c.id);
      m[c.id] = r ? diferenciasPendientes(c, r) : null;
    }
    return m;
  }, [contratos, revisiones]);

  const contrato = abierto ? (contratos.find((c) => c.id === abierto) ?? null) : null;
  const arrContactos = contactosDe ? (arrendatarios.find((a) => a.id === contactosDe) ?? null) : null;

  function reemplazarContrato(c: Contrato) {
    setContratos((cs) => cs.map((x) => (x.id === c.id ? c : x)));
  }
  function reemplazarRevision(r: RevisionIA) {
    setRevisiones((rs) => [...rs.filter((x) => x.contratoId !== r.contratoId), r]);
  }

  async function guardar(c: Contrato) {
    await guardarContrato(c);
    reemplazarContrato(c);
  }

  async function decidir(revision: RevisionIA, campo: CampoRevisado, decision: DecisionDiferencia | null) {
    reemplazarRevision(await guardarDecision(revision, campo, decision));
  }

  async function usarValor(c: Contrato, revision: RevisionIA, campo: CampoRevisado, valor: string) {
    const cambio = cambioPorValorDocumento(campo, valor);
    if (!cambio) throw new Error("Este dato se corrige a mano en “Editar”.");
    await guardar({ ...c, ...cambio });
    await decidir(revision, campo, "usar_contrato");
  }

  return (
    <main className="mx-auto w-full max-w-6xl p-3 sm:p-6">
      {contrato ? (
        <FichaContrato
          key={contrato.id}
          contrato={contrato}
          arrendatario={arrendatarios.find((a) => a.id === contrato.arrendatarioId) ?? null}
          otrosContratos={contratos.filter((c) => c.arrendatarioId === contrato.arrendatarioId && c.id !== contrato.id)}
          recintos={datos.recintos}
          historial={datos.historial.filter((f) => f.unidad === contrato.unidadHistorial)}
          documentos={documentos.filter((d) => d.contratoId === contrato.id)}
          revision={revisiones.find((r) => r.contratoId === contrato.id) ?? null}
          iaConfigurada={iaConfigurada}
          puedeEditar={puedeEditar}
          onVolver={() => setAbierto(null)}
          onAbrirOtro={setAbierto}
          onGuardar={guardar}
          onContactos={() => setContactosDe(contrato.arrendatarioId)}
          onSubir={async (tipo, archivo) => {
            const doc = await subirDocumento(contrato.id, tipo, archivo);
            setDocumentos((ds) => [...ds, doc]);
          }}
          onBorrarDocumento={async (id) => {
            await borrarDocumento(id);
            setDocumentos((ds) => ds.filter((d) => d.id !== id));
          }}
          onRevisar={async () => reemplazarRevision(await revisarConIA(contrato.id))}
          onUsarValor={async (campo, valor) => {
            const r = revisiones.find((x) => x.contratoId === contrato.id);
            if (r) await usarValor(contrato, r, campo, valor);
          }}
          onDecidir={async (campo, decision) => {
            const r = revisiones.find((x) => x.contratoId === contrato.id);
            if (r) await decidir(r, campo, decision);
          }}
        />
      ) : (
        <>
          <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold text-neutral-900">Rentas</h1>
              <p className="text-sm text-neutral-600">
                Contratos de arriendo, indicadores, documentos y contactos.
                {puedeEditar ? "" : " Solo lectura."}
              </p>
            </div>
            <div className="flex rounded-xl border border-neutral-300 bg-white p-1 text-sm" role="tablist">
              {(
                [
                  ["contratos", "Contratos"],
                  ["indicadores", "Indicadores"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={vista === v}
                  onClick={() => setVista(v)}
                  className={`h-9 rounded-lg px-4 ${vista === v ? "bg-neutral-900 text-white" : "text-neutral-700"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </header>
          {contratos.length === 0 ? (
            <p className="rounded-2xl border border-neutral-200 bg-white p-6 text-sm text-neutral-600">
              Todavía no hay contratos cargados. Falta correr el SQL de carga de datos del Excel.
            </p>
          ) : vista === "contratos" ? (
            <TablaContratos
              contratos={contratos}
              arrendatarios={arrendatarios}
              recintos={datos.recintos}
              documentosPorContrato={documentosPorContrato}
              diferenciasPorContrato={diferenciasPorContrato}
              hoy={hoy}
              onAbrir={setAbierto}
              onContactos={setContactosDe}
            />
          ) : (
            <IndicadoresRentas
              historial={datos.historial}
              contratos={contratos}
              arrendatarios={arrendatarios}
              metaConservadora={meta}
              onMetaConservadora={async (uf) => {
                await guardarMetaConservadora(uf);
                setMeta(uf);
              }}
              puedeEditar={puedeEditar}
            />
          )}
        </>
      )}

      {arrContactos ? (
        <VentanaContactos
          key={arrContactos.id}
          arrendatario={arrContactos}
          puedeEditar={puedeEditar}
          onCerrar={() => setContactosDe(null)}
          onGuardar={async (contactos) => {
            await guardarContactos(arrContactos.id, contactos);
            setArrendatarios((as) => as.map((a) => (a.id === arrContactos.id ? { ...a, contactos } : a)));
          }}
        />
      ) : null}
    </main>
  );
}
