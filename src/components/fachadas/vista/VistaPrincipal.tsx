"use client";

import { useMemo, useState, type ReactNode } from "react";
import { PlanoFachadas, type FichaPlano, type NombrePlano, type VariantePlano } from "@/components/fachadas/plano/PlanoFachadas";
import { ESTADOS_PLANO, estiloEstado, type EstadoPlano } from "@/lib/fachadas/plano";
import type { EventoCalendario } from "@/lib/fachadas/vista/calendario";
import { ProximasIntervenciones } from "@/components/fachadas/vista/ProximasIntervenciones";
import {
  filtrarFachadas,
  formatoFecha,
  formatoM2,
  formatoPesos,
  m2EsEstimado,
  m2Fachada,
  empresaCorta,
  nombreFachada,
  ORIENTACIONES,
  ORIENTACION_LABEL,
  textoEmpresas,
  textoOrientacion,
  textoProxima,
  TIPO_DEMO_LABEL,
  type FachadaVista,
  type FiltroOrientacion,
  type FiltroTipo,
  type IndicadoresDemo,
  type ProximaVista,
} from "@/lib/fachadas/vista/logica";

/** Columna "Próxima intervención": la más urgente de los cuatro tipos (en rojo si está vencida). */
function ProximaCelda({ proxima }: { proxima: ProximaVista | null | undefined }) {
  if (!proxima) return <span className="text-neutral-400">—</span>;
  const vencida = proxima.estado === "vencido";
  return (
    <span className={vencida ? "font-medium text-red-700" : proxima.estado === "vence_pronto" ? "text-amber-800" : ""}>
      {TIPO_DEMO_LABEL[proxima.tipo]}
      <span className="block text-xs">
        {proxima.proximaFecha ? formatoFecha(proxima.proximaFecha) : ""}
        {proxima.proximaFecha && vencida ? " · " : ""}
        {vencida || proxima.estado === "vence_pronto" ? textoProxima(proxima) : ""}
      </span>
    </span>
  );
}

export function ChipEstado({ estado }: { estado: EstadoPlano }) {
  const estilo = estiloEstado(estado);
  return (
    <span
      className="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium"
      style={{ background: estilo.badgeBg, color: estilo.badgeTexto }}
    >
      {estilo.etiqueta}
    </span>
  );
}

export function MarcaEstimado() {
  return (
    <span
      title="Calculado con el largo del plano y un alto supuesto. No es una medición."
      className="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800"
    >
      estimado
    </span>
  );
}

function Indicador({ titulo, valor, detalle }: { titulo: string; valor: React.ReactNode; detalle?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[#e6e3de] bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold text-neutral-900">{valor}</p>
      {detalle ? <p className="mt-1 text-xs text-neutral-500">{detalle}</p> : null}
    </div>
  );
}

/** m² de la fachada: medidos si existen; si no, estimados con su marca. */
function M2Celda({ fachada }: { fachada: FachadaVista }) {
  return (
    <>
      {formatoM2(m2Fachada(fachada))}{" "}
      {m2EsEstimado(fachada) ? <span className="text-[11px] text-amber-800">est.</span> : null}
    </>
  );
}

/** En el celular: tarjetas agrupadas por unidad, en vez de la tabla. */
function TarjetasPorUnidad({
  filas,
  estadosPorCodigo,
  onAbrirFicha,
}: {
  filas: FachadaVista[];
  estadosPorCodigo: Record<string, EstadoPlano>;
  onAbrirFicha: (codigo: string) => void;
}) {
  const grupos: { unidad: string; filas: FachadaVista[] }[] = [];
  for (const f of filas) {
    const grupo = grupos.find((g) => g.unidad === f.unidad);
    if (grupo) grupo.filas.push(f);
    else grupos.push({ unidad: f.unidad, filas: [f] });
  }
  return (
    <div data-tarjetas className="space-y-4 md:hidden">
      {grupos.map((g) => (
        <section key={g.unidad} aria-label={g.unidad}>
          <h3 className="mb-1.5 text-sm font-semibold text-neutral-700">{g.unidad}</h3>
          <ul className="space-y-2">
            {g.filas.map((f) => (
              <li key={f.codigo}>
                <button
                  type="button"
                  onClick={() => onAbrirFicha(f.codigo)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">
                      <span className="font-mono text-xs text-neutral-500">{f.codigo}</span> · {nombreFachada(f)}
                    </span>
                    {empresaCorta(f) ? <span className="block truncate text-xs text-neutral-500">{empresaCorta(f)}</span> : null}
                    <span className="block truncate text-xs text-neutral-600">
                      {f.tipo} · hacia {f.hacia} · <M2Celda fachada={f} />
                      {f.daAAnden ? " · da a un andén" : ""}
                    </span>
                  </span>
                  <ChipEstado estado={estadosPorCodigo[f.codigo] ?? "sin_evaluar"} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const FILTROS_ORIENTACION: { valor: FiltroOrientacion; etiqueta: string }[] = [
  { valor: "todas", etiqueta: "Todas las orientaciones" },
  ...ORIENTACIONES.map((o) => ({ valor: o, etiqueta: ORIENTACION_LABEL[o] })),
  { valor: "anden", etiqueta: "Dan a un andén" },
  { valor: "sin_dato", etiqueta: "Sin orientación" },
];

const FILTROS: { valor: FiltroTipo; etiqueta: string }[] = [
  { valor: "todas", etiqueta: "Todas" },
  { valor: "Exterior", etiqueta: "Exterior" },
  { valor: "Interior", etiqueta: "Interior" },
];

export function VistaPrincipal({
  fachadas,
  acciones,
  variante,
  estadosPorCodigo,
  indicadores,
  eventos,
  hoy,
  onAbrirFicha,
  proximaPorCodigo,
  costos,
}: {
  fachadas: FachadaVista[];
  /** Botones arriba (por ejemplo, Registrar y Programar intervención). */
  acciones?: ReactNode;
  variante: VariantePlano;
  estadosPorCodigo: Record<string, EstadoPlano>;
  indicadores: IndicadoresDemo;
  eventos: EventoCalendario[];
  hoy: string;
  onAbrirFicha: (codigo: string) => void;
  /** Sin esto (demo) no se muestra la columna "Próxima intervención". */
  proximaPorCodigo?: Record<string, ProximaVista | null>;
  /**
   * Fila compacta "Costos [año]" (junto a los indicadores). Sin ella (demo) se muestran los costos de siempre
   * en la fila de indicadores.
   */
  costos?: ReactNode;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<FiltroTipo>("todas");
  const [filtroOrientacion, setFiltroOrientacion] = useState<FiltroOrientacion>("todas");
  const [ampliado, setAmpliado] = useState(false);

  const nombres = useMemo(
    () => Object.fromEntries(fachadas.map((f) => [f.codigo, nombreFachada(f)])),
    [fachadas],
  );
  const nombresPlano = useMemo(
    () =>
      Object.fromEntries(
        fachadas.map((f): [string, NombrePlano] => [
          f.idPlano,
          { nombre: `${f.codigo} · ${nombreFachada(f)}`, detalle: empresaCorta(f) || undefined },
        ]),
      ),
    [fachadas],
  );

  const { estadosPorPlano, fichasPorPlano, codigoPorPlano } = useMemo(() => {
    const estados: Record<string, EstadoPlano> = {};
    const fichas: Record<string, FichaPlano> = {};
    const codigos: Record<string, string> = {};
    for (const f of fachadas) {
      estados[f.idPlano] = estadosPorCodigo[f.codigo] ?? "sin_evaluar";
      fichas[f.idPlano] = {
        superficieM2: m2Fachada(f),
        superficieEstimada: m2EsEstimado(f),
        ultimaIntervencion: null,
      };
      codigos[f.idPlano] = f.codigo;
    }
    return { estadosPorPlano: estados, fichasPorPlano: fichas, codigoPorPlano: codigos };
  }, [fachadas, estadosPorCodigo]);

  const conteo = useMemo(() => {
    const c = Object.fromEntries(ESTADOS_PLANO.map((e) => [e, 0])) as Record<EstadoPlano, number>;
    for (const f of fachadas) c[estadosPorCodigo[f.codigo] ?? "sin_evaluar"] += 1;
    return c;
  }, [fachadas, estadosPorCodigo]);

  const hayEstimados = fachadas.some((f) => m2EsEstimado(f));
  const filas = filtrarFachadas(fachadas, busqueda, filtro, filtroOrientacion);
  const abrirDesdePlano = (idPlano: string) => {
    const codigo = codigoPorPlano[idPlano];
    if (codigo) onAbrirFicha(codigo);
  };

  return (
    <div className="space-y-6">
      {acciones ? <div className="flex flex-wrap justify-end gap-2">{acciones}</div> : null}
      <section aria-label="Indicadores" className={`grid grid-cols-2 gap-3 ${costos ? "" : "lg:grid-cols-5"}`}>
        <Indicador
          titulo="Fachadas al día hoy"
          valor={`${indicadores.intervenidas} de ${indicadores.totalFachadas}`}
          detalle="Al día o en ejecución"
        />
        <Indicador
          titulo="m² al día hoy"
          valor={
            <>
              {formatoM2(indicadores.m2Intervenidos)}
              {hayEstimados ? <MarcaEstimado /> : null}
            </>
          }
          detalle={`de ${formatoM2(indicadores.m2Total)}${hayEstimados ? " (estimados)" : ""}`}
        />
        {costos ? null : (
          <>
            <Indicador titulo="Costo total" valor={formatoPesos(indicadores.costoTotal)} detalle="Solo intervenciones terminadas" />
            <Indicador titulo="Materiales" valor={formatoPesos(indicadores.costoMateriales)} detalle="Solo intervenciones terminadas" />
            <Indicador
              titulo="Costo por m²"
              valor={indicadores.costoPorM2 == null ? "$0" : formatoPesos(indicadores.costoPorM2)}
              detalle="Sobre los m² de lo terminado"
            />
          </>
        )}
      </section>
      {costos}

      <section aria-label="Plano" className="rounded-xl border border-[#e6e3de] bg-white p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Plano de fachadas</h2>
          {variante === "movil" ? (
            <button
              type="button"
              aria-pressed={ampliado}
              onClick={() => setAmpliado((a) => !a)}
              className="min-h-11 rounded-md border border-neutral-300 px-4 text-sm"
            >
              {ampliado ? "Reducir" : "Ampliar"}
            </button>
          ) : (
            <p className="text-xs text-neutral-500">Pasa el mouse sobre una fachada para ver su nombre; haz clic para abrir su ficha.</p>
          )}
        </div>
        <ul className="mb-3 flex gap-2 overflow-x-auto pb-1" aria-label="Leyenda">
          {ESTADOS_PLANO.map((estado) => {
            const estilo = estiloEstado(estado);
            return (
              <li key={estado} className="flex shrink-0 items-center gap-2 rounded-full border border-neutral-200 px-3 py-1 text-xs">
                <svg width="28" height="8" aria-hidden="true">
                  <line
                    x1="2"
                    y1="4"
                    x2="26"
                    y2="4"
                    stroke={estilo.color}
                    strokeWidth="4"
                    strokeDasharray={estilo.dashLeyenda ?? undefined}
                    strokeLinecap={estilo.linecap}
                  />
                </svg>
                {estilo.etiqueta}
                <span className="font-semibold">{conteo[estado]}</span>
              </li>
            );
          })}
        </ul>
        <PlanoFachadas
          modo="hoy"
          variante={variante}
          ampliado={ampliado}
          estados={estadosPorPlano}
          fichas={fichasPorPlano}
          nombres={nombresPlano}
          onPick={variante === "completo" ? abrirDesdePlano : undefined}
          onAbrirFicha={abrirDesdePlano}
        />
      </section>

      <ProximasIntervenciones
        eventos={eventos}
        hoy={hoy}
        variante={variante}
        nombres={nombres}
        onAbrirFicha={onAbrirFicha}
      />

      <section aria-label="Todas las fachadas" className="rounded-xl border border-[#e6e3de] bg-white p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-base font-semibold">Todas las fachadas ({filas.length})</h2>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por código, unidad, calle, orientación o empresa"
            aria-label="Buscar fachada"
            className="h-11 w-full rounded-md border border-neutral-300 px-3 text-sm sm:w-80"
          />
          <select
            value={filtroOrientacion}
            onChange={(e) => setFiltroOrientacion(e.target.value as FiltroOrientacion)}
            aria-label="Filtrar por orientación"
            className="h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm sm:w-auto"
          >
            {FILTROS_ORIENTACION.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.etiqueta}
              </option>
            ))}
          </select>
          <div role="group" aria-label="Filtrar por tipo" className="flex rounded-md border border-neutral-300 p-0.5">
            {FILTROS.map((f) => (
              <button
                key={f.valor}
                type="button"
                aria-pressed={filtro === f.valor}
                onClick={() => setFiltro(f.valor)}
                className={`min-h-10 rounded px-3 text-sm ${filtro === f.valor ? "bg-neutral-900 text-white" : ""}`}
              >
                {f.etiqueta}
              </button>
            ))}
          </div>
        </div>
        <TarjetasPorUnidad filas={filas} estadosPorCodigo={estadosPorCodigo} onAbrirFicha={onAbrirFicha} />
        {filas.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500 md:hidden">Ninguna fachada coincide con la búsqueda.</p>
        ) : null}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="border-b border-neutral-200 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Código</th>
                <th className="py-2 pr-3 font-medium">Fachada · empresa usuaria</th>
                <th className="py-2 pr-3 font-medium">Tipo</th>
                <th className="py-2 pr-3 font-medium">Hacia</th>
                <th className="py-2 pr-3 font-medium">Orientación</th>
                <th className="py-2 pr-3 text-right font-medium">m²</th>
                {proximaPorCodigo ? <th className="py-2 pr-3 font-medium">Próxima intervención</th> : null}
                <th className="py-2 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr
                  key={f.codigo}
                  onClick={() => onAbrirFicha(f.codigo)}
                  className="cursor-pointer border-b border-neutral-100 hover:bg-neutral-50"
                >
                  <td className="py-2 pr-3 font-mono text-xs">
                    <button
                      type="button"
                      className="min-h-9 underline-offset-2 hover:underline"
                      aria-label={`Abrir ficha de ${f.codigo}, ${nombreFachada(f)}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onAbrirFicha(f.codigo);
                      }}
                    >
                      {f.codigo}
                    </button>
                  </td>
                  <td className="max-w-[16rem] py-2 pr-3" title={textoEmpresas(f) || undefined}>
                    <span className="block font-medium">{nombreFachada(f)}</span>
                    <span className="block truncate text-xs text-neutral-500">{empresaCorta(f) || "Sin empresa"}</span>
                  </td>
                  <td className="py-2 pr-3">{f.tipo}</td>
                  <td className="py-2 pr-3">{f.hacia}</td>
                  <td className="py-2 pr-3">{textoOrientacion(f) || <span className="text-neutral-400">—</span>}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    <M2Celda fachada={f} />
                  </td>
                  {proximaPorCodigo ? (
                    <td className="py-2 pr-3">
                      <ProximaCelda proxima={proximaPorCodigo[f.codigo]} />
                    </td>
                  ) : null}
                  <td className="py-2">
                    <ChipEstado estado={estadosPorCodigo[f.codigo] ?? "sin_evaluar"} />
                  </td>
                </tr>
              ))}
              {filas.length === 0 ? (
                <tr>
                  <td colSpan={proximaPorCodigo ? 10 : 9} className="py-8 text-center text-neutral-500">
                    Ninguna fachada coincide con la búsqueda.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
