"use client";

import { useEffect, useState } from "react";
import { TIPOS_CONTACTO, type Arrendatario, type Contacto } from "@/lib/rentas/tipos";

/** Ventana simple (sin depender del Dialog de otros módulos). Se cierra con Esc o tocando afuera. */
export function Ventana({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [onCerrar]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold text-neutral-900">{titulo}</h2>
          <button type="button" onClick={onCerrar} className="h-9 rounded-lg border border-neutral-300 px-3 text-sm">
            Cerrar
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function completo(c: Contacto): boolean {
  return Boolean(c.nombre && c.mail && c.celular);
}

export function faltanContactos(a: Arrendatario): number {
  return TIPOS_CONTACTO.filter(({ tipo }) => {
    const c = a.contactos.find((x) => x.tipo === tipo);
    return !c || !completo(c);
  }).length;
}

/** Los 3 contactos del arrendatario (Jefe de local, Pagos, Gerente o dueño), cada uno con cargo, mail y celular. */
export function VentanaContactos({
  arrendatario,
  puedeEditar,
  onGuardar,
  onCerrar,
}: {
  arrendatario: Arrendatario;
  puedeEditar: boolean;
  onGuardar: (contactos: Contacto[]) => Promise<void>;
  onCerrar: () => void;
}) {
  const inicial = TIPOS_CONTACTO.map(
    ({ tipo }) => arrendatario.contactos.find((c) => c.tipo === tipo) ?? { tipo, nombre: "", cargo: "", mail: "", celular: "" },
  );
  const [editando, setEditando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [borrador, setBorrador] = useState<Contacto[]>(inicial);

  function cambiar(i: number, campo: keyof Omit<Contacto, "tipo">, valor: string) {
    setBorrador((b) => b.map((c, j) => (j === i ? { ...c, [campo]: valor } : c)));
  }

  return (
    <Ventana titulo={`Contactos · ${arrendatario.nombre}`} onCerrar={onCerrar}>
      <p className="mb-3 text-sm text-neutral-600">Los mismos contactos sirven para todos los contratos de este arrendatario.</p>
      {error ? <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        {(editando ? borrador : inicial).map((c, i) => {
          const label = TIPOS_CONTACTO.find((t) => t.tipo === c.tipo)!.label;
          return (
            <div key={c.tipo} className="rounded-xl border border-neutral-200 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</p>
              {editando ? (
                <div className="mt-2 space-y-2">
                  {(
                    [
                      ["nombre", "Nombre"],
                      ["cargo", "Cargo"],
                      ["mail", "Mail"],
                      ["celular", "Celular"],
                    ] as const
                  ).map(([campo, txt]) => (
                    <label key={campo} className="block text-xs text-neutral-600">
                      {txt}
                      <input
                        className="mt-0.5 h-9 w-full rounded-lg border border-neutral-300 px-2 text-sm text-neutral-900"
                        type={campo === "mail" ? "email" : campo === "celular" ? "tel" : "text"}
                        value={c[campo]}
                        onChange={(e) => cambiar(i, campo, e.target.value)}
                      />
                    </label>
                  ))}
                </div>
              ) : completo(c) || c.nombre ? (
                <div className="mt-1 space-y-0.5 text-sm">
                  <p className="font-medium text-neutral-900">{c.nombre || "—"}</p>
                  <p className="text-neutral-600">{c.cargo || "Sin cargo"}</p>
                  {c.mail ? (
                    <a className="block break-all text-blue-700 underline" href={`mailto:${c.mail}`}>
                      {c.mail}
                    </a>
                  ) : (
                    <p className="text-amber-700">Falta el mail</p>
                  )}
                  {c.celular ? (
                    <a className="block text-blue-700 underline" href={`tel:${c.celular.replace(/\s/g, "")}`}>
                      {c.celular}
                    </a>
                  ) : (
                    <p className="text-amber-700">Falta el celular</p>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-sm text-amber-700">Falta completar</p>
              )}
            </div>
          );
        })}
      </div>
      {puedeEditar ? (
        <div className="mt-4 flex justify-end gap-2">
          {editando ? (
            <>
              <button
                type="button"
                className="h-10 rounded-lg border border-neutral-300 px-4 text-sm"
                disabled={guardando}
                onClick={() => {
                  setBorrador(inicial);
                  setEditando(false);
                  setError(null);
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="h-10 rounded-lg bg-neutral-900 px-4 text-sm text-white disabled:opacity-50"
                disabled={guardando}
                onClick={async () => {
                  setGuardando(true);
                  setError(null);
                  try {
                    await onGuardar(borrador.map((c) => ({ ...c, mail: c.mail.trim(), nombre: c.nombre.trim() })));
                    setEditando(false);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "No se pudieron guardar los contactos");
                  } finally {
                    setGuardando(false);
                  }
                }}
              >
                {guardando ? "Guardando…" : "Guardar contactos"}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="h-10 rounded-lg border border-neutral-300 px-4 text-sm"
              onClick={() => {
                setBorrador(inicial);
                setEditando(true);
              }}
            >
              Editar contactos
            </button>
          )}
        </div>
      ) : null}
    </Ventana>
  );
}
