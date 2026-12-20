"use client";

import Link from "next/link";
import { useState } from "react";
import { faltanContactos } from "@/components/rentas/Contactos";
import { DocumentosContrato } from "@/components/rentas/DocumentosContrato";
import { nombreRecintos } from "@/components/rentas/TablaContratos";
import {
  etiquetaMes,
  fechasClave,
  formatoCanon,
  formatoFecha,
  formatoNumero,
  leerNumero,
  totalSuperficie,
  ufM2Contrato,
} from "@/lib/rentas/logica";
import {
  ESTADO_2027,
  SUPERFICIES_LABEL,
  type Arrendatario,
  type CampoRevisado,
  type Contrato,
  type DecisionDiferencia,
  type Documento,
  type Estado2027,
  type FilaHistorial,
  type RecintoRenta,
  type RevisionIA,
  type Superficies,
  type TipoDocumento,
} from "@/lib/rentas/tipos";

function Dato({ label, valor, detalle }: { label: string; valor: React.ReactNode; detalle?: string }) {
  return (
    <div>
      <dt className="text-xs text-neutral-500">{label}</dt>
      <dd className="font-medium whitespace-pre-line text-neutral-900">{valor || "—"}</dd>
      {detalle ? <dd className="text-xs text-neutral-500">{detalle}</dd> : null}
    </div>
  );
}

function Bloque({ titulo, children, accion }: { titulo: string; children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-neutral-900">{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

const inputClase = "mt-0.5 h-9 w-full rounded-lg border border-neutral-300 px-2 text-sm text-neutral-900";

function numTexto(n: number | null): string {
  return n === null ? "" : String(n).replace(".", ",");
}

type Borrador = {
  canon: string;
  garantia: string;
  sup: Record<keyof Superficies, string>;
  descripcion: string;
  direccion: string;
  historialAlzas: string;
  proximoReajusteTexto: string;
  proximoReajusteFecha: string;
  inicioPlazo: string;
  vencimiento: string;
  prorroga: string;
  avisoTermino: string;
  notas: string;
  porConfirmar: boolean;
  duda: string;
  estado2027: Estado2027 | "";
  rentaObjetivo: string;
};

function aBorrador(c: Contrato): Borrador {
  return {
    canon: numTexto(c.canonUf),
    garantia: numTexto(c.garantiaUf),
    sup: Object.fromEntries(SUPERFICIES_LABEL.map(({ clave }) => [clave, c.superficies[clave] ? numTexto(c.superficies[clave]) : ""])) as Record<
      keyof Superficies,
      string
    >,
    descripcion: c.descripcion,
    direccion: c.direccion,
    historialAlzas: c.historialAlzas,
    proximoReajusteTexto: c.proximoReajusteTexto,
    proximoReajusteFecha: c.proximoReajusteFecha ?? "",
    inicioPlazo: c.inicioPlazo,
    vencimiento: c.vencimiento,
    prorroga: c.prorroga,
    avisoTermino: c.avisoTermino,
    notas: c.notas,
    porConfirmar: c.porConfirmar,
    duda: c.duda,
    estado2027: c.estado2027 ?? "",
    rentaObjetivo: numTexto(c.rentaObjetivo2027),
  };
}

/** Número opcional: vacío = null; con texto que no es número = error. */
function numeroOpcional(t: string, nombre: string): number | null {
  if (!t.trim()) return null;
  const n = leerNumero(t);
  if (n === null || n < 0) throw new Error(`${nombre}: escribe un número (o déjalo vacío).`);
  return n;
}

function desdeBorrador(c: Contrato, b: Borrador): Contrato {
  const superficies = { ...c.superficies };
  for (const { clave, label } of SUPERFICIES_LABEL) superficies[clave] = numeroOpcional(b.sup[clave], label) ?? 0;
  return {
    ...c,
    canonUf: numeroOpcional(b.canon, "Canon"),
    garantiaUf: numeroOpcional(b.garantia, "Garantía"),
    superficies,
    descripcion: b.descripcion.trim(),
    direccion: b.direccion.trim(),
    historialAlzas: b.historialAlzas.trim(),
    proximoReajusteTexto: b.proximoReajusteTexto.trim(),
    proximoReajusteFecha: b.proximoReajusteFecha || null,
    inicioPlazo: b.inicioPlazo.trim(),
    vencimiento: b.vencimiento.trim(),
    prorroga: b.prorroga.trim(),
    avisoTermino: b.avisoTermino.trim(),
    notas: b.notas.trim(),
    porConfirmar: b.porConfirmar,
    duda: b.duda.trim(),
    estado2027: b.estado2027 || null,
    rentaObjetivo2027: numeroOpcional(b.rentaObjetivo, "Renta objetivo 2027"),
  };
}

function FormularioContrato({
  contrato,
  onGuardar,
  onCancelar,
}: {
  contrato: Contrato;
  onGuardar: (c: Contrato) => Promise<void>;
  onCancelar: () => void;
}) {
  const [b, setB] = useState<Borrador>(() => aBorrador(contrato));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const txt = (k: Exclude<keyof Borrador, "sup" | "porConfirmar" | "estado2027">) => ({
    value: b[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setB({ ...b, [k]: e.target.value }),
  });

  async function guardar() {
    setError(null);
    let nuevo: Contrato;
    try {
      nuevo = desdeBorrador(contrato, b);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Revisa los datos");
      return;
    }
    setGuardando(true);
    try {
      await onGuardar(nuevo);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar");
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-neutral-600">
          Canon mensual (UF)
          <input inputMode="decimal" className={inputClase} {...txt("canon")} />
        </label>
        <label className="text-xs text-neutral-600">
          Garantía (UF)
          <input inputMode="decimal" className={inputClase} {...txt("garantia")} />
        </label>
        <label className="text-xs text-neutral-600">
          Fecha próximo reajuste
          <input type="date" className={inputClase} {...txt("proximoReajusteFecha")} />
        </label>
        <label className="text-xs text-neutral-600 sm:col-span-3">
          Próximo reajuste (como en el Excel)
          <input className={inputClase} {...txt("proximoReajusteTexto")} />
        </label>
        <label className="text-xs text-neutral-600">
          Inicio / plazo
          <input className={inputClase} {...txt("inicioPlazo")} />
        </label>
        <label className="text-xs text-neutral-600">
          Vencimiento
          <input className={inputClase} {...txt("vencimiento")} />
        </label>
        <label className="text-xs text-neutral-600">
          Prórroga
          <input className={inputClase} {...txt("prorroga")} />
        </label>
        <label className="text-xs text-neutral-600 sm:col-span-3">
          Aviso de término
          <input className={inputClase} {...txt("avisoTermino")} />
        </label>
        <label className="text-xs text-neutral-600 sm:col-span-3">
          Historial de alzas
          <input className={inputClase} {...txt("historialAlzas")} />
        </label>
        <label className="text-xs text-neutral-600 sm:col-span-2">
          Dirección
          <input className={inputClase} {...txt("direccion")} />
        </label>
        <label className="text-xs text-neutral-600">
          M² edificados (texto del Excel)
          <input className={inputClase} {...txt("descripcion")} />
        </label>
      </div>
      <div>
        <p className="mb-1 text-sm font-medium">Superficies (m²)</p>
        <div className="grid gap-2 sm:grid-cols-5">
          {SUPERFICIES_LABEL.map(({ clave, label }) => (
            <label key={clave} className="text-xs text-neutral-600">
              {label}
              <input
                inputMode="decimal"
                className={inputClase}
                value={b.sup[clave]}
                onChange={(e) => setB({ ...b, sup: { ...b.sup, [clave]: e.target.value } })}
              />
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-3 rounded-xl bg-blue-50/50 p-3 sm:grid-cols-2">
        <label className="text-xs text-neutral-600">
          Estado 2027
          <select
            className={`${inputClase} bg-white`}
            value={b.estado2027}
            onChange={(e) => setB({ ...b, estado2027: e.target.value as Estado2027 | "" })}
          >
            <option value="">— Sin anotar —</option>
            {ESTADO_2027.map((e) => (
              <option key={e.estado} value={e.estado}>
                {e.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-600">
          Renta objetivo 2027 (UF al mes)
          <input inputMode="decimal" className={inputClase} {...txt("rentaObjetivo")} />
        </label>
      </div>
      <div className="rounded-xl bg-amber-50/60 p-3">
        <label className="flex items-center gap-2 text-sm text-amber-900">
          <input type="checkbox" checked={b.porConfirmar} onChange={(e) => setB({ ...b, porConfirmar: e.target.checked })} />
          ⚠ Por confirmar
        </label>
        <label className="mt-2 block text-xs text-neutral-600">
          Duda
          <textarea className="mt-0.5 min-h-16 w-full rounded-lg border border-neutral-300 p-2 text-sm" {...txt("duda")} />
        </label>
      </div>
      <label className="block text-xs text-neutral-600">
        Notas
        <textarea className="mt-0.5 min-h-20 w-full rounded-lg border border-neutral-300 p-2 text-sm" {...txt("notas")} />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" disabled={guardando} className="h-10 rounded-lg border border-neutral-300 px-4 text-sm" onClick={onCancelar}>
          Cancelar
        </button>
        <button type="button" disabled={guardando} className="h-10 rounded-lg bg-neutral-900 px-4 text-sm text-white disabled:opacity-50" onClick={guardar}>
          {guardando ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </div>
  );
}

function HistorialLocal({ filas }: { filas: FilaHistorial[] }) {
  const [todo, setTodo] = useState(false);
  const orden = [...filas].sort((a, b) => b.mes.localeCompare(a.mes));
  // Solo los meses en que algo cambió (arrendatario o renta), más el último.
  const cambios = orden.filter((f, i) => {
    const anterior = orden[i + 1];
    return !anterior || anterior.clave !== f.clave || anterior.vacante !== f.vacante || Math.abs(anterior.rentaUf - f.rentaUf) > 0.0001 || f.nota;
  });
  const visibles = todo ? orden : cambios;
  if (!filas.length) return <p className="text-sm text-neutral-500">Este local no tiene historial cargado.</p>;
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-600">
        <span>
          {todo ? `Todos los meses (${orden.length})` : `Solo los meses con cambios (${cambios.length} de ${orden.length})`}, del más reciente al más antiguo.
        </span>
        <button type="button" className="text-blue-700 underline" onClick={() => setTodo((v) => !v)}>
          {todo ? "Ver solo cambios" : "Ver todos los meses"}
        </button>
      </div>
      <div className="max-h-96 overflow-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="sticky top-0 bg-white">
            <tr className="border-b border-neutral-200 text-left text-xs uppercase tracking-wide text-neutral-500">
              <th className="py-2 pr-3">Mes</th>
              <th className="py-2 pr-3">Arrendatario</th>
              <th className="py-2 pr-3 text-right">Renta UF</th>
              <th className="py-2">Nota</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => (
              <tr key={f.mes} className="border-b border-neutral-100 align-top">
                <td className="py-1.5 pr-3 whitespace-nowrap">{etiquetaMes(f.mes)}</td>
                <td className={`py-1.5 pr-3 ${f.vacante ? "text-neutral-400" : ""}`}>{f.vacante ? `Vacío${f.arrendatario ? ` (${f.arrendatario})` : ""}` : f.arrendatario}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {f.vacante ? "—" : formatoNumero(f.rentaUf, 2)}
                  {f.estimado ? "*" : ""}
                </td>
                <td className="py-1.5 text-xs text-neutral-600">{f.nota}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filas.some((f) => f.estimado) ? <p className="mt-1 text-xs text-neutral-500">* Renta estimada (ver nota).</p> : null}
    </>
  );
}

export function FichaContrato({
  contrato,
  arrendatario,
  otrosContratos,
  recintos,
  historial,
  documentos,
  revision,
  iaConfigurada,
  puedeEditar,
  onVolver,
  onAbrirOtro,
  onGuardar,
  onContactos,
  onSubir,
  onBorrarDocumento,
  onRevisar,
  onUsarValor,
  onDecidir,
}: {
  contrato: Contrato;
  arrendatario: Arrendatario | null;
  otrosContratos: Contrato[];
  recintos: RecintoRenta[];
  historial: FilaHistorial[];
  documentos: Documento[];
  revision: RevisionIA | null;
  iaConfigurada: boolean;
  puedeEditar: boolean;
  onVolver: () => void;
  onAbrirOtro: (id: string) => void;
  onGuardar: (c: Contrato) => Promise<void>;
  onContactos: () => void;
  onSubir: (tipo: TipoDocumento, archivo: File) => Promise<void>;
  onBorrarDocumento: (id: string) => Promise<void>;
  onRevisar: () => Promise<void>;
  onUsarValor: (campo: CampoRevisado, valor: string) => Promise<void>;
  onDecidir: (campo: CampoRevisado, decision: DecisionDiferencia | null) => Promise<void>;
}) {
  const [editando, setEditando] = useState(false);
  const c = contrato;
  const fechas = fechasClave(c);
  const m2 = totalSuperficie(c.superficies);
  const ufm2 = ufM2Contrato(c);
  const misRecintos = c.recintoIds.map((id) => recintos.find((r) => r.id === id)).filter((r): r is RecintoRenta => Boolean(r));
  const estado = ESTADO_2027.find((e) => e.estado === c.estado2027);
  const faltan = arrendatario ? faltanContactos(arrendatario) : 3;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onVolver} className="h-10 rounded-lg border border-neutral-300 bg-white px-4 text-sm">
          ← Volver a contratos
        </button>
      </div>

      <header>
        <p className="text-sm text-neutral-500">Contrato Nº {c.numero}</p>
        <h1 className="text-2xl font-semibold text-neutral-900">{arrendatario?.nombre ?? "—"}</h1>
        <p className="text-neutral-700">
          {nombreRecintos(c, recintos)}
          {c.direccion ? <span className="text-neutral-500"> · {c.direccion}</span> : null}
        </p>
      </header>

      {c.porConfirmar ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <p className="font-semibold">⚠ Por confirmar</p>
          <p className="mt-1 text-sm whitespace-pre-line">{c.duda || "Sin detalle de la duda."}</p>
          {puedeEditar ? (
            <p className="mt-2 text-xs text-amber-900">Cuando esté confirmado, entra a “Editar” y desmarca “Por confirmar”.</p>
          ) : null}
        </div>
      ) : null}

      <Bloque
        titulo="Datos del contrato"
        accion={
          puedeEditar && !editando ? (
            <button type="button" className="h-9 rounded-lg border border-neutral-300 px-3 text-sm" onClick={() => setEditando(true)}>
              Editar
            </button>
          ) : null
        }
      >
        {editando ? (
          <FormularioContrato
            contrato={c}
            onCancelar={() => setEditando(false)}
            onGuardar={async (nuevo) => {
              await onGuardar(nuevo);
              setEditando(false);
            }}
          />
        ) : (
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
            <Dato label="Canon mensual" valor={formatoCanon(c.canonUf)} detalle={ufm2 === null ? undefined : `${formatoNumero(ufm2, 3)} UF/m²`} />
            <Dato label="Garantía" valor={formatoCanon(c.garantiaUf)} />
            <Dato label="Superficie total" valor={m2 > 0 ? `${formatoNumero(m2, 2)} m²` : "—"} detalle={c.descripcion ? `Excel: ${c.descripcion}` : undefined} />
            <Dato label="Próximo reajuste" valor={formatoFecha(c.proximoReajusteFecha)} detalle={c.proximoReajusteTexto || undefined} />
            <Dato
              label="Inicio de negociación"
              valor={fechas ? formatoFecha(fechas.inicioNegociacion) : "—"}
              detalle={fechas ? `Aviso de renegociación: ${formatoFecha(fechas.avisoRenegociacion)}` : undefined}
            />
            <Dato label="Historial de alzas" valor={c.historialAlzas} />
            <Dato label="Inicio / plazo" valor={c.inicioPlazo} />
            <Dato label="Vencimiento" valor={c.vencimiento} />
            <Dato label="Prórroga" valor={c.prorroga} />
            <div className="sm:col-span-3">
              <Dato label="Aviso de término" valor={c.avisoTermino} />
            </div>
            <div className="sm:col-span-3">
              <dt className="mb-1 text-xs text-neutral-500">Superficies por piso</dt>
              <dd className="flex flex-wrap gap-2 text-sm">
                {SUPERFICIES_LABEL.filter(({ clave }) => c.superficies[clave] > 0).map(({ clave, label }) => (
                  <span key={clave} className="rounded-lg bg-neutral-100 px-2 py-1">
                    {label}: <strong className="tabular-nums">{formatoNumero(c.superficies[clave], 2)} m²</strong>
                  </span>
                ))}
                {m2 === 0 ? <span className="text-neutral-500">Sin superficies anotadas</span> : null}
              </dd>
            </div>
            {c.notas ? (
              <div className="sm:col-span-3">
                <Dato label="Notas" valor={c.notas} />
              </div>
            ) : null}
          </dl>
        )}
      </Bloque>

      <Bloque titulo="Meta 2027">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
          <Dato label="Estado 2027" valor={estado?.label ?? "Sin anotar"} />
          <Dato
            label="Renta objetivo 2027"
            valor={c.rentaObjetivo2027 === null ? "Sin anotar" : formatoCanon(c.rentaObjetivo2027)}
            detalle={
              c.rentaObjetivo2027 !== null && c.canonUf !== null
                ? `${c.rentaObjetivo2027 - c.canonUf >= 0 ? "+" : ""}${formatoNumero(c.rentaObjetivo2027 - c.canonUf, 2)} UF sobre el canon de hoy`
                : undefined
            }
          />
        </dl>
        {puedeEditar && !editando ? <p className="mt-2 text-xs text-neutral-500">Se anotan en “Editar”, arriba.</p> : null}
      </Bloque>

      <Bloque
        titulo="Recintos"
        accion={
          arrendatario ? (
            <button type="button" className="h-9 rounded-lg border border-neutral-300 px-3 text-sm" onClick={onContactos}>
              Contactos{faltan ? ` · falta${faltan === 1 ? "" : "n"} ${faltan}` : ""}
            </button>
          ) : null
        }
      >
        <ul className="space-y-1 text-sm">
          {misRecintos.map((r) => (
            <li key={r.id}>
              <strong>{r.nombre}</strong>
              <span className="text-neutral-500">
                {" "}
                · {r.sitio}
                {r.grupo ? ` · ${r.grupo}` : ""}
                {r.calle ? ` · ${r.calle}` : ""}
              </span>
              {r.recintoId ? (
                <Link href={`/recintos/${r.recintoId}`} className="ml-2 text-blue-700 underline">
                  Ver ficha en Recintos
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
        {otrosContratos.length ? (
          <p className="mt-3 text-sm">
            Otros contratos de este arrendatario:{" "}
            {otrosContratos.map((o, i) => (
              <span key={o.id}>
                {i ? " · " : ""}
                <button type="button" className="text-blue-700 underline" onClick={() => onAbrirOtro(o.id)}>
                  Nº {o.numero} ({nombreRecintos(o, recintos)})
                </button>
              </span>
            ))}
          </p>
        ) : null}
      </Bloque>

      <Bloque titulo="Documentos">
        <DocumentosContrato
          contrato={c}
          documentos={documentos}
          revision={revision}
          iaConfigurada={iaConfigurada}
          puedeEditar={puedeEditar}
          onSubir={onSubir}
          onBorrar={onBorrarDocumento}
          onRevisar={onRevisar}
          onUsarValor={onUsarValor}
          onDecidir={onDecidir}
        />
      </Bloque>

      <Bloque titulo={`Historial del local${c.unidadHistorial ? ` · ${c.unidadHistorial}` : ""}`}>
        <HistorialLocal filas={historial} />
      </Bloque>
    </div>
  );
}
