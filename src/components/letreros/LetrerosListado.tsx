"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { PildoraEstado } from "@/components/letreros/Piezas";
import {
  estadoLetrero,
  fichaLetrerosHref,
  filtrarRecintos,
  formatFechaHora,
  fotoDeFila,
  indicadores,
  NOMBRE_ESTADO,
  NOMBRE_TIPO_RECINTO,
  totalFotos,
  ultimoRegistro,
  type EstadoLetrero,
  type FiltroLetreros,
  type RecintoLetreros,
} from "@/lib/letreros/reglas";

const ESTADOS: EstadoLetrero[] = ["sin_registro", "pendiente", "reparado"];

function Miniatura({ r }: { r: RecintoLetreros }) {
  const foto = fotoDeFila(r);
  const src = foto?.thumbnailUrl ?? foto?.url ?? null;
  return (
    <span className="block size-12 shrink-0 overflow-hidden rounded-md bg-zinc-100">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" loading="lazy" />
      ) : null}
    </span>
  );
}

function nombreRecinto(r: RecintoLetreros): string {
  return r.arrendatario ?? r.nombre;
}

export function LetrerosListado({
  recintos,
  categoriaId,
  subtipoId,
  titulo,
  subtitulo,
}: {
  recintos: RecintoLetreros[];
  categoriaId: string;
  subtipoId: string;
  titulo: string;
  subtitulo: string;
}) {
  const [filtro, setFiltro] = useState<FiltroLetreros>({ q: "", tipo: "", estado: "" });
  const kpi = useMemo(() => indicadores(recintos), [recintos]);
  const filas = useMemo(() => filtrarRecintos(recintos, filtro), [recintos, filtro]);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {subtitulo} · Catastro fotográfico del estado de los letreros de locales y bodegas
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-indicadores>
        <div className="rounded-xl border bg-card p-3 shadow-sm">
          <p className="text-2xl font-semibold">{kpi.recintos}</p>
          <p className="text-xs text-muted-foreground">
            Recintos ({kpi.locales} locales · {kpi.bodegas} bodegas)
          </p>
        </div>
        <div className="rounded-xl border bg-card p-3 shadow-sm">
          <p className="text-2xl font-semibold text-zinc-500">{kpi.sinRegistro}</p>
          <p className="text-xs text-muted-foreground">Letreros sin registro</p>
        </div>
        <div className="rounded-xl border bg-card p-3 shadow-sm">
          <p className="text-2xl font-semibold text-amber-600">{kpi.pendientes}</p>
          <p className="text-xs text-muted-foreground">Pendientes de reparación</p>
        </div>
        <div className="rounded-xl border bg-card p-3 shadow-sm">
          <p className="text-2xl font-semibold text-emerald-600">{kpi.reparados}</p>
          <p className="text-xs text-muted-foreground">Reparados</p>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <label className="relative flex-1 sm:min-w-56">
          <span className="sr-only">Buscar recinto</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            placeholder="Buscar recinto o arrendatario…"
            value={filtro.q}
            onChange={(e) => setFiltro((f) => ({ ...f, q: e.target.value }))}
            className="h-10 w-full rounded-lg border bg-background pr-3 pl-9 text-sm"
          />
        </label>
        <select
          aria-label="Tipo"
          value={filtro.tipo}
          onChange={(e) => setFiltro((f) => ({ ...f, tipo: e.target.value as FiltroLetreros["tipo"] }))}
          className="h-10 rounded-lg border bg-background px-3 text-sm"
        >
          <option value="">Todos los tipos</option>
          <option value="local">Locales</option>
          <option value="bodega">Bodegas</option>
        </select>
        <select
          aria-label="Estado"
          value={filtro.estado}
          onChange={(e) => setFiltro((f) => ({ ...f, estado: e.target.value as FiltroLetreros["estado"] }))}
          className="h-10 rounded-lg border bg-background px-3 text-sm"
        >
          <option value="">Todos los estados</option>
          {ESTADOS.map((e) => (
            <option key={e} value={e}>
              {NOMBRE_ESTADO[e]}
            </option>
          ))}
        </select>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        Los recintos (locales y bodegas) se cargan automáticamente desde el módulo Recintos.
      </p>

      {recintos.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          No hay locales ni bodegas en el módulo Recintos.
        </p>
      ) : filas.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          Ningún recinto calza con la búsqueda o los filtros.
        </p>
      ) : (
        <>
          {/* Computador: tabla */}
          <div className="hidden overflow-hidden rounded-xl border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="w-16 px-3 py-2" />
                  <th className="px-3 py-2 font-medium">Recinto</th>
                  <th className="px-3 py-2 font-medium">Letrero de marca</th>
                  <th className="px-3 py-2 font-medium">Letrero de número</th>
                  <th className="px-3 py-2 text-right font-medium">Fotos</th>
                  <th className="px-3 py-2 font-medium">Último registro</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((r) => {
                  const href = fichaLetrerosHref(categoriaId, subtipoId, r.id);
                  return (
                    <tr key={r.id} data-recinto={r.codigo} className="border-t hover:bg-muted/30">
                      <td className="px-3 py-2">
                        <Link href={href} tabIndex={-1} aria-hidden>
                          <Miniatura r={r} />
                        </Link>
                      </td>
                      <td className="px-3 py-2">
                        <Link href={href} className="font-medium hover:underline">
                          {nombreRecinto(r)}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {NOMBRE_TIPO_RECINTO[r.tipo]} · {r.codigo}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <PildoraEstado estado={estadoLetrero(r.letreros.marca)} />
                      </td>
                      <td className="px-3 py-2">
                        <PildoraEstado estado={estadoLetrero(r.letreros.numero)} />
                      </td>
                      <td className="px-3 py-2 text-right text-muted-foreground tabular-nums">{totalFotos(r)}</td>
                      <td className="px-3 py-2 text-muted-foreground tabular-nums">
                        {formatFechaHora(ultimoRegistro(r))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Celular: tarjetas */}
          <ul className="flex flex-col gap-2 md:hidden">
            {filas.map((r) => (
              <li key={r.id} data-recinto={r.codigo}>
                <Link
                  href={fichaLetrerosHref(categoriaId, subtipoId, r.id)}
                  className="flex gap-3 rounded-xl border bg-card p-3 shadow-sm active:bg-muted/40"
                >
                  <Miniatura r={r} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{nombreRecinto(r)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {NOMBRE_TIPO_RECINTO[r.tipo]} · {r.codigo} · {totalFotos(r)} fotos
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                      <span className="flex items-center gap-1">
                        Marca <PildoraEstado estado={estadoLetrero(r.letreros.marca)} />
                      </span>
                      <span className="flex items-center gap-1">
                        Número <PildoraEstado estado={estadoLetrero(r.letreros.numero)} />
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
