"use client";

import { useState } from "react";
import { useAcciones } from "@/components/nominas/acciones";
import { Boton, Chip } from "@/components/nominas/comunes";
import { textoCuenta, useCuentasCompletas } from "@/components/nominas/VistaPagos";
import { ordenarReglas } from "@/lib/nominas/guardar";
import { arma, calzaProv, catTxt, nuevo, paga, sum } from "@/lib/nominas/logica";
import { clp, orden, sugerir } from "@/lib/nominas/motor";
import type { Eje } from "@/lib/nominas/tipos";

export function VistaProveedores() {
  const A = useAcciones();
  const { I, papel } = A;
  const completas = useCuentasCompletas();
  const L = [...I.provs].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return (
    <section>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-semibold">Proveedores</h2>
        <span className="flex-1" />
        {arma(papel) && (
          <Boton pri onClick={() => A.abrir({ tipo: "prov", id: null })}>
            Agregar proveedor
          </Boton>
        )}
      </div>
      <p className="text-sm text-neutral-600">Proveedores de la nómina. Los editan Pablo y Cristóbal; las cuentas bancarias, Cristóbal y Jessica.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-neutral-200 text-left text-[13px] font-medium text-neutral-600">
              <th className="p-2">Proveedor</th>
              <th className="p-2">RUT</th>
              <th className="p-2 text-right">Documentos</th>
              <th className="p-2 text-right">Neto</th>
              <th className="p-2">Cuenta</th>
            </tr>
          </thead>
          <tbody>
            {L.map((p) => {
              const X = [
                ...Object.values(I.F).filter((f) => f.prov === p.nombre),
                ...Object.values(I.M)
                  .filter((m) => p.caja && calzaProv(m.empresa, p.nombre))
                  .map((m) => ({ neto: m.monto })),
              ];
              const c = completas.cuentas?.find((x) => x.proveedorId === p.id) ?? I.D.cuentas.find((x) => x.proveedorId === p.id);
              const tiene = c && ("numero" in c ? c.numero : c.ultimos);
              return (
                <tr key={p.id} className="border-b border-neutral-200 align-top">
                  <td className="p-2">
                    {arma(papel) ? (
                      <Boton lnk className="!p-0 text-left" onClick={() => A.abrir({ tipo: "prov", id: p.id })}>
                        {p.nombre}
                      </Boton>
                    ) : (
                      <b>{p.nombre}</b>
                    )}
                    {p.recurrente && <Chip n="rc">Recurrente</Chip>}
                    {p.caja && <Chip>Caja chica</Chip>}
                    {p.nota && <div className="text-sm text-neutral-600">{p.nota}</div>}
                  </td>
                  <td className="whitespace-nowrap p-2">{p.rut}</td>
                  <td className="p-2 text-right">{X.length}</td>
                  <td className="p-2 text-right">{clp(sum(X, "neto"))}</td>
                  <td className="p-2">
                    {paga(papel) ? (
                      <Boton lnk className="!p-0" onClick={() => A.abrir({ tipo: "cuenta", nombre: p.nombre })}>
                        {tiene ? c!.banco || "Ver" : "Completar"}
                      </Boton>
                    ) : (
                      <span className="text-sm text-neutral-600">{tiene ? textoCuenta(c) : "Sin cuenta"}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function VistaReglas() {
  const A = useAcciones();
  const { I, papel } = A;
  const [prueba, setPrueba] = useState("");
  const ger = papel === "gerente";
  const a = prueba ? sugerir({ glosa: prueba, prov: prueba }, I.reglas, "cc") : null,
    b = prueba ? sugerir({ glosa: prueba, prov: prueba }, I.reglas, "cat") : null;

  const eje = (e: Eje, t: string, d: string) => {
    const L = orden(I.reglas, e);
    const mover = (i: number, v: number) => {
      const ids = L.map((r) => r.id);
      const j = i + v;
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
      void A.correr(() => ordenarReglas(ids.map((id, n) => ({ id, orden: (n + 1) * 10 }))));
    };
    return (
      <section className="mb-7">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-semibold">{t}</h2>
          <span className="flex-1" />
          {ger && <Boton onClick={() => A.abrir({ tipo: "regla", id: null, eje: e })}>Agregar regla</Boton>}
        </div>
        <p className="text-neutral-600">{d}</p>
        {L.map((r, i) => {
          const U = Object.values(I.F).filter((f) => f.neto && sugerir(f, I.reglas, e).id === r.id);
          const dif = e === "cat" ? U.filter((f) => nuevo(f.p) && f.cat && catTxt(f) !== r.destino).length : U.filter((f) => f[e] && f[e] !== r.destino).length;
          return (
            <div key={r.id} className="mt-3 rounded-lg border border-neutral-200 px-4 py-3" style={r.activa ? undefined : { opacity: 0.6 }}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px] font-semibold">{r.nombre}</h3>
                <Chip n={r.destino === "POR DEFINIR" ? "w" : undefined}>
                  <b>{r.destino}</b>
                </Chip>
                {!r.activa && <Chip>Pausada</Chip>}
                <span className="flex-1" />
                {ger && i > 0 && (
                  <Boton chico onClick={() => mover(i, -1)}>
                    Subir
                  </Boton>
                )}
                {ger && i < L.length - 1 && (
                  <Boton chico onClick={() => mover(i, 1)}>
                    Bajar
                  </Boton>
                )}
                {ger && (
                  <Boton chico onClick={() => A.abrir({ tipo: "regla", id: r.id, eje: e })}>
                    Editar
                  </Boton>
                )}
              </div>
              {r.texto && (
                <div className="text-neutral-600">
                  {r.origen === "hoja" ? "Tu hoja: " : "Deducida de tu historial: "}
                  {r.texto}
                </div>
              )}
              <div>
                {r.palabras.map((k) => (
                  <Chip key={"p" + k}>{k}</Chip>
                ))}
                {r.proveedores.map((k) => (
                  <Chip key={"v" + k}>Proveedor: {k}</Chip>
                ))}
                {r.excepto.map((k) => (
                  <Chip key={"x" + k} n="w">
                    Excepto: {k}
                  </Chip>
                ))}
              </div>
              <div className="mt-1.5 text-sm text-neutral-600">
                Calza con {U.length} documentos por {clp(sum(U, "neto"))}
                {dif ? `; en ${dif} la nómina dice otra cosa` : ""}
              </div>
            </div>
          );
        })}
      </section>
    );
  };

  return (
    <>
      {!ger && <p className="mb-4 text-sm text-neutral-600">Las reglas las cambia Cristóbal.</p>}
      <section className="mb-7">
        <h2 className="text-2xl font-semibold">Prueba una glosa</h2>
        <input
          className="mt-2.5 min-h-11 w-full rounded-md border border-neutral-300 px-3"
          placeholder="Ej.: reparación techumbre bodega MK"
          aria-label="Glosa de prueba"
          value={prueba}
          onChange={(e) => setPrueba(e.target.value)}
        />
        {a && b && (
          <p className="mt-2.5">
            <b>{a.destino}</b> por “{a.nombre}” ({a.por}) &nbsp; <b>{b.destino}</b> por “{b.nombre}”
          </p>
        )}
      </section>
      {eje(
        "cc",
        "GGCC o BODETEK",
        "Se leen de arriba hacia abajo y gana la primera que calza. Las palabras salieron de tus glosas; el destino, de tu hoja REGLAS CATEGORIZACION. Lo que no calza queda por definir.",
      )}
      {eje(
        "cat",
        "Categoría del gasto, desde Dic 2026 · 2ª quincena",
        "Las categorías son las de tu tabla. Las palabras que llevan a cada una las deduje de tu historial: revísalas. Lo que no calza queda en “No sé cómo categorizar”.",
      )}
      {eje("pm", "Plan de mantención, hasta Dic 2026 · 1ª quincena", "Tu hoja no define estas reglas: las deduje de cómo has clasificado hasta ahora. Lo que no calza va a PM-OTROS.")}
    </>
  );
}
