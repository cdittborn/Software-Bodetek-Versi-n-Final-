"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { COLOR_AZUL, COLOR_AZUL_CLARO, COLOR_GRIS, COLOR_NARANJO, COLOR_VIOLETA, type BarraUf } from "@/components/rentas/GraficosRentas";
import {
  MES_INICIO_GESTION,
  MES_RITMO_ANTERIOR,
  TIPO_CAMBIO_LABEL,
  aniosParaLograr,
  alzaEntre,
  cambiosDeArrendatario,
  cambiosPorAnio,
  mesDisponible,
  origenAlza,
  resumirCambios,
  serieMensual,
  tiempoAntesParaSubir,
  UNIDAD_PATIO,
  type TipoCambio,
} from "@/lib/rentas/indicadores";
import {
  etiquetaMes,
  etiquetaMesCorta,
  formatoNumero,
  formatoPct,
  formatoUf,
  meta2027,
  sumarMeses,
  totalSuperficie,
} from "@/lib/rentas/logica";
import type { Arrendatario, Contrato, FilaHistorial } from "@/lib/rentas/tipos";

function Cargando({ alto = 200 }: { alto?: number }) {
  return <div className="w-full animate-pulse rounded-lg bg-neutral-100" style={{ height: alto }} />;
}

const GraficoRentaMensual = dynamic(() => import("./GraficosRentas").then((m) => m.GraficoRentaMensual), {
  ssr: false,
  loading: () => <Cargando alto={270} />,
});
const BarrasUf = dynamic(() => import("./GraficosRentas").then((m) => m.BarrasUf), { ssr: false, loading: () => <Cargando /> });

const COLOR_ORIGEN: Record<TipoCambio, string> = {
  reajuste: COLOR_AZUL,
  renegociacion: COLOR_VIOLETA,
  nuevo_arrendatario: COLOR_NARANJO,
  vacancia: COLOR_GRIS,
};

const EXPLICA_ORIGEN: Record<TipoCambio, string> = {
  reajuste: "Renovaciones automáticas con el % que fija el contrato (hasta 7,5%).",
  renegociacion: "Mismo arrendatario con un alza mayor (sobre el 5% del contrato) o una baja.",
  nuevo_arrendatario: "Locales que cambiaron de arrendatario, comparando con la renta del anterior.",
  vacancia: "Locales que quedaron vacíos y siguen así.",
};

function Tarjeta({ titulo, valor, detalle, destacado }: { titulo: string; valor: string; detalle?: string; destacado?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${destacado ? "border-blue-200 bg-blue-50" : "border-neutral-200 bg-white"}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-900">{valor}</p>
      {detalle ? <p className="mt-0.5 text-sm text-neutral-600">{detalle}</p> : null}
    </div>
  );
}

function Seccion({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
      <h2 className="text-lg font-semibold text-neutral-900">{titulo}</h2>
      {subtitulo ? <p className="mb-3 text-sm text-neutral-600">{subtitulo}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

function signo(n: number, dec = 1): string {
  return `${n > 0 ? "+" : ""}${formatoNumero(n, dec)}`;
}

export function IndicadoresRentas({
  historial,
  contratos,
  arrendatarios,
  metaConservadora,
  onMetaConservadora,
  puedeEditar,
}: {
  historial: FilaHistorial[];
  contratos: Contrato[];
  arrendatarios: Arrendatario[];
  metaConservadora: number | null;
  onMetaConservadora: (uf: number | null) => Promise<void>;
  puedeEditar: boolean;
}) {
  const serie = useMemo(() => serieMensual(historial), [historial]);
  const cambiosTodos = useMemo(() => cambiosDeArrendatario(historial), [historial]);
  const [desdeElegido, setDesde] = useState(MES_INICIO_GESTION);
  const [metaTexto, setMetaTexto] = useState(metaConservadora === null ? "" : String(metaConservadora));
  const [guardandoMeta, setGuardandoMeta] = useState(false);
  const [errorMeta, setErrorMeta] = useState<string | null>(null);

  if (serie.length < 2) {
    return <p className="rounded-2xl border border-neutral-200 bg-white p-6 text-sm text-neutral-600">Todavía no hay historial mensual cargado.</p>;
  }

  const hoy = serie.at(-1)!;
  const desde = mesDisponible(serie, desdeElegido) ?? serie[0]!;
  const alza = alzaEntre(desde, hoy);
  const unidades = new Set(historial.filter((f) => f.mes === hoy.mes && f.unidad !== UNIDAD_PATIO).map((f) => f.unidad)).size;

  const conCanon = contratos.filter((c) => c.canonUf !== null);
  const canonTotal = conCanon.reduce((t, c) => t + c.canonUf!, 0);
  const conM2 = conCanon.filter((c) => totalSuperficie(c.superficies) > 0);
  const m2Total = conM2.reduce((t, c) => t + totalSuperficie(c.superficies), 0);
  const ufM2 = m2Total > 0 ? conM2.reduce((t, c) => t + c.canonUf!, 0) / m2Total : null;

  // Lámina 4: ritmo anterior (mar-2020 → inicio).
  const inicioRitmo = desde.mes > MES_RITMO_ANTERIOR ? mesDisponible(serie, MES_RITMO_ANTERIOR) : null;
  const ritmo = inicioRitmo && inicioRitmo.mes < desde.mes ? alzaEntre(inicioRitmo, desde) : null;
  const anios = ritmo ? aniosParaLograr(alza.pct, ritmo.pctAnual) : null;

  // Lámina 5: período anterior del mismo largo y cuánto tomó antes subir lo mismo.
  const mesAntes = sumarMeses(`${desde.mes}-01`, -alza.meses).slice(0, 7);
  const antesR = mesAntes >= serie[0]!.mes ? mesDisponible(serie, mesAntes) : null;
  const antes = antesR && antesR.mes < desde.mes ? alzaEntre(antesR, desde) : null;
  const tomoAntes = alza.pct > 0 ? tiempoAntesParaSubir(serie, desde, alza.pct) : null;

  // Láminas 6 a 8.
  const origen = origenAlza(historial, desde.mes, hoy.mes);
  const totalOrigen = origen.reduce((t, o) => t + o.uf, 0);
  const gestion = origen.filter((o) => o.tipo === "renegociacion" || o.tipo === "nuevo_arrendatario").reduce((t, o) => t + o.uf, 0);
  const cambios = cambiosTodos.filter((c) => c.mes > desde.mes && c.mes <= hoy.mes);
  const resumen = resumirCambios(cambios);
  const cambiosAntes = cambiosTodos.filter((c) => c.mes <= desde.mes);
  const resumenAntes = resumirCambios(cambiosAntes);
  const porAnio = cambiosPorAnio(cambiosAntes);

  // Láminas 9 y 10.
  const meta = meta2027(contratos, metaConservadora);
  const nombreArr = (id: string) => arrendatarios.find((a) => a.id === id)?.nombre ?? "";

  const barrasOrigen: BarraUf[] = origen.map((o) => ({
    nombre: TIPO_CAMBIO_LABEL[o.tipo],
    uf: o.uf,
    color: COLOR_ORIGEN[o.tipo],
    detalle: o.cantidad ? `${o.cantidad} ${o.cantidad === 1 ? "caso" : "casos"}` : undefined,
  }));
  const barrasMeta: BarraUf[] = meta.tramos.map((t) => ({
    nombre: `${t.label} (${t.contratos})`,
    uf: t.uf,
    color: t.asegurado ? COLOR_AZUL : COLOR_AZUL_CLARO,
    detalle: `${t.contratos} ${t.contratos === 1 ? "contrato" : "contratos"}`,
  }));

  async function guardarMeta() {
    const t = metaTexto.trim().replace(/\./g, "").replace(",", ".");
    const n = t === "" ? null : Number(t);
    if (n !== null && (!Number.isFinite(n) || n < 0)) {
      setErrorMeta("Escribe un número de UF (o déjalo vacío).");
      return;
    }
    setGuardandoMeta(true);
    setErrorMeta(null);
    try {
      await onMetaConservadora(n);
    } catch (e) {
      setErrorMeta(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setGuardandoMeta(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Tarjeta
          titulo="Renta mensual vigente"
          valor={formatoUf(hoy.rentaUf)}
          detalle={`${etiquetaMes(hoy.mes)} · ${conCanon.length} contratos activos${Math.abs(canonTotal - hoy.rentaUf) > 0.005 ? ` (suman ${formatoUf(canonTotal)})` : ""}`}
          destacado
        />
        <Tarjeta
          titulo="Ocupación"
          valor={formatoPct(unidades ? (unidades - hoy.vacantes) / unidades : 0, 0)}
          detalle={`${unidades - hoy.vacantes} de ${unidades} locales y bodegas arrendados (sin el Patio 2 de containers)`}
        />
        <Tarjeta
          titulo="Valor promedio"
          valor={ufM2 === null ? "—" : `${formatoNumero(ufM2, 2)} UF/m²`}
          detalle={`Contratos vigentes con superficie (${formatoNumero(m2Total)} m²)`}
        />
      </div>

      <Seccion titulo="Evolución de la renta" subtitulo="Renta mensual de todos los locales, mes a mes (UF), desde las hojas del Excel. Pasa el mouse para ver cada mes.">
        <label className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          Comparar desde:
          <select className="h-9 rounded-lg border border-neutral-300 bg-white px-2" value={desde.mes} onChange={(e) => setDesde(e.target.value)}>
            {serie.slice(0, -1).map((m) => (
              <option key={m.mes} value={m.mes}>
                {etiquetaMes(m.mes)}
                {m.mes === MES_INICIO_GESTION ? " (inicio gestión)" : ""}
                {m.completo ? "" : ` · ${m.vacantes} vacío${m.vacantes === 1 ? "" : "s"}`}
              </option>
            ))}
          </select>
        </label>
        <GraficoRentaMensual serie={serie} marcaMes={desde.mes} />
      </Seccion>

      <Seccion
        titulo={`La renta ${alza.pct >= 0 ? "subió" : "bajó"} ${formatoPct(Math.abs(alza.pct), 1)} en ${alza.meses} meses`}
        subtitulo={`${etiquetaMesCorta(desde.mes)} → ${etiquetaMesCorta(hoy.mes)}. Rentas en UF (alza real).`}
      >
        <div className="grid gap-3 sm:grid-cols-4">
          <Tarjeta
            titulo={`Inicio · ${etiquetaMes(desde.mes)}`}
            valor={formatoUf(desde.rentaUf, 0)}
            detalle={desde.completo ? "Todo arrendado" : `${desde.vacantes} vacíos`}
          />
          <Tarjeta titulo={`Hoy · ${etiquetaMes(hoy.mes)}`} valor={formatoUf(hoy.rentaUf, 0)} detalle={hoy.completo ? "Todo arrendado" : `${hoy.vacantes} vacíos`} />
          <Tarjeta titulo="Más renta cada mes" valor={`${signo(alza.difUf, 0)} UF`} detalle={`${formatoPct(alza.pct, 1, true)} en ${alza.meses} meses`} destacado />
          <Tarjeta titulo="Más ingreso al año" valor={`${signo(alza.difAnualUf, 0)} UF`} detalle="Con la misma ocupación" />
        </div>
        {ritmo ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Tarjeta
              titulo={`Ritmo anterior (${etiquetaMesCorta(ritmo.desde.mes)} → ${etiquetaMesCorta(desde.mes)})`}
              valor={`${formatoPct(ritmo.pctAnual, 1)} al año`}
              detalle={anios === null ? "No subía" : `≈ ${formatoNumero(anios, 1)} años para lograr lo mismo`}
            />
            <Tarjeta titulo="Desde el inicio elegido" valor={`${formatoPct(alza.pctAnual, 1)} al año`} detalle={`En ${alza.meses} meses`} />
            <Tarjeta
              titulo="Velocidad"
              valor={ritmo.pctAnual > 0 ? `${formatoNumero(alza.pctAnual / ritmo.pctAnual, 1)}×` : "—"}
              detalle="más rápido"
            />
          </div>
        ) : null}
      </Seccion>

      <Seccion
        titulo="Antes vs. ahora"
        subtitulo="Mismo largo de tiempo antes y después del inicio elegido. Para comparar bien, conviene que ambos meses tengan todo arrendado."
      >
        {antes ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Tarjeta
              titulo={`Antes · ${etiquetaMesCorta(antes.desde.mes)} → ${etiquetaMesCorta(desde.mes)}`}
              valor={formatoPct(antes.pct, 1, true)}
              detalle={`${antes.meses} meses${antes.desde.completo ? "" : ` · ${antes.desde.vacantes} vacíos al inicio`}`}
            />
            <Tarjeta
              titulo={`Ahora · ${etiquetaMesCorta(desde.mes)} → ${etiquetaMesCorta(hoy.mes)}`}
              valor={formatoPct(alza.pct, 1, true)}
              detalle={`${alza.meses} meses`}
              destacado
            />
          </div>
        ) : (
          <p className="text-sm text-neutral-500">No hay historial suficiente para comparar con un período anterior del mismo largo.</p>
        )}
        <p className="mt-3 rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
          {tomoAntes ? (
            <>
              Antes, subir {formatoPct(tomoAntes.pct, 0)} tomó <strong>{tomoAntes.meses} meses</strong> ({etiquetaMesCorta(tomoAntes.desde.mes)} →{" "}
              {etiquetaMesCorta(desde.mes)}, último mes con todo arrendado y renta al menos {formatoPct(alza.pct, 1)} menor). Ahora:{" "}
              {formatoPct(alza.pct, 1, true)} en {alza.meses} meses.
            </>
          ) : (
            "En el historial no hay un mes con todo arrendado y una renta tanto más baja: antes nunca se subió lo mismo."
          )}
        </p>
      </Seccion>

      <Seccion
        titulo={`De dónde viene el alza de ${signo(alza.difUf, 0)} UF al mes`}
        subtitulo="Local por local, cada cambio de renta del período según su tipo. La suma calza con el alza total."
      >
        {origen.length ? (
          <>
            {alza.difUf > 0 ? (
              <p className="mb-2 text-sm text-neutral-700">
                <strong>{formatoPct(gestion / alza.difUf, 0)}</strong> del alza viene de gestión (renegociaciones y nuevos arrendatarios):{" "}
                {signo(gestion, 0)} UF al mes.
              </p>
            ) : null}
            <BarrasUf filas={barrasOrigen} />
            <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              {origen.map((o) => (
                <li key={o.tipo} className="flex gap-2">
                  <span className="mt-1 inline-block h-3 w-3 shrink-0 rounded-sm" style={{ background: COLOR_ORIGEN[o.tipo] }} aria-hidden />
                  <span>
                    <strong>{TIPO_CAMBIO_LABEL[o.tipo]}</strong>: {signo(o.uf, 1)} UF
                    {alza.difUf > 0 ? ` (${formatoPct(o.uf / alza.difUf, 0)} del alza)` : ""}
                    {o.cantidad ? ` · ${o.cantidad} ${o.cantidad === 1 ? "caso" : "casos"}` : ""}.{" "}
                    <span className="text-neutral-500">{EXPLICA_ORIGEN[o.tipo]}</span>
                  </span>
                </li>
              ))}
            </ul>
            {Math.abs(totalOrigen - alza.difUf) > 0.01 ? (
              <p className="mt-2 text-xs text-amber-700">La suma ({signo(totalOrigen, 2)} UF) no calza con el alza: revisar el historial.</p>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-neutral-500">Sin cambios de renta en el período.</p>
        )}
      </Seccion>

      <Seccion
        titulo={`Cambios de arrendatario · ${etiquetaMesCorta(desde.mes)} → ${etiquetaMesCorta(hoy.mes)} · ${cambios.length}`}
        subtitulo="Rentas en UF al mes. Vacío = meses sin arrendatario antes de que entrara el nuevo. * = renta anterior estimada."
      >
        {cambios.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-left text-xs uppercase tracking-wide text-neutral-500">
                  <th className="py-2 pr-3">Mes</th>
                  <th className="py-2 pr-3">Local</th>
                  <th className="py-2 pr-3">Anterior → nuevo</th>
                  <th className="py-2 pr-3 text-right">Anterior</th>
                  <th className="py-2 pr-3 text-right">Nueva</th>
                  <th className="py-2 pr-3 text-right">Alza UF</th>
                  <th className="py-2 pr-3 text-right">Alza %</th>
                  <th className="py-2 text-right">Vacío</th>
                </tr>
              </thead>
              <tbody>
                {cambios.map((c) => (
                  <tr key={`${c.mes}-${c.unidad}`} className="border-b border-neutral-100">
                    <td className="py-2 pr-3 whitespace-nowrap">{etiquetaMes(c.mes)}</td>
                    <td className="py-2 pr-3">{c.unidad}</td>
                    <td className="py-2 pr-3">
                      {c.anterior} → <strong>{c.nuevo}</strong>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatoNumero(c.rentaAnterior, 2)}
                      {c.anteriorEstimada ? "*" : ""}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatoNumero(c.rentaNueva, 2)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{signo(c.alzaUf, 2)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatoPct(c.alzaPct, 1, true)}</td>
                    <td className="py-2 text-right tabular-nums">{c.mesesVacio}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-medium">
                  <td className="py-2 pr-3" colSpan={5}>
                    Total {resumen.cantidad} cambios · mediana del alza {formatoPct(resumen.medianaPct, 0, true)} · subieron {resumen.subieron} de{" "}
                    {resumen.cantidad}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{signo(resumen.totalUf, 2)}</td>
                  <td />
                  <td className="py-2 text-right tabular-nums">{formatoNumero(resumen.vacioPromedio, 1)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <p className="text-sm text-neutral-500">Sin cambios de arrendatario en el período.</p>
        )}
      </Seccion>

      <Seccion
        titulo={`Cambios de arrendatario hacia atrás · hasta ${etiquetaMesCorta(desde.mes)}`}
        subtitulo="Año por año, comparando la última renta del anterior con la primera del nuevo (UF al mes)."
      >
        {porAnio.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-left text-xs uppercase tracking-wide text-neutral-500">
                    <th className="py-2 pr-3">Año</th>
                    <th className="py-2 pr-3 text-right">Cambios</th>
                    <th className="py-2 pr-3 text-right">Mediana alza</th>
                    <th className="py-2 pr-3 text-right">Alza UF/mes</th>
                    <th className="py-2 pr-3 text-right">Subieron</th>
                    <th className="py-2 text-right">Vacío promedio</th>
                  </tr>
                </thead>
                <tbody>
                  {porAnio.map((a) => (
                    <tr key={a.anio} className="border-b border-neutral-100">
                      <td className="py-2 pr-3">{a.anio}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{a.cantidad}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatoPct(a.medianaPct, 1, true)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{signo(a.totalUf, 1)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {a.subieron} de {a.cantidad}
                      </td>
                      <td className="py-2 text-right tabular-nums">{formatoNumero(a.vacioPromedio, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Tarjeta
                titulo={`Antes · ${resumenAntes.cantidad} cambios`}
                valor={formatoPct(resumenAntes.medianaPct, 1, true)}
                detalle={`Mediana del alza. Subieron ${resumenAntes.subieron} de ${resumenAntes.cantidad}; en total ${signo(resumenAntes.totalUf, 1)} UF al mes. Vacío promedio: ${formatoNumero(resumenAntes.vacioPromedio, 1)} meses.`}
              />
              <Tarjeta
                titulo={`Desde ${etiquetaMesCorta(desde.mes)} · ${resumen.cantidad} cambios`}
                valor={formatoPct(resumen.medianaPct, 0, true)}
                detalle={`Mediana del alza. Subieron ${resumen.subieron} de ${resumen.cantidad}; en total ${signo(resumen.totalUf, 1)} UF al mes. Vacío promedio: ${formatoNumero(resumen.vacioPromedio, 1)} meses.`}
                destacado
              />
            </div>
          </>
        ) : (
          <p className="text-sm text-neutral-500">Sin cambios de arrendatario antes de esa fecha.</p>
        )}
      </Seccion>

      <Seccion
        titulo="Meta 2027"
        subtitulo="Cada contrato aporta la diferencia entre su renta objetivo 2027 y su canon de hoy. El estado 2027 y la renta objetivo se anotan en la ficha de cada contrato."
      >
        <div className="grid gap-3 sm:grid-cols-4">
          <Tarjeta titulo={`Hoy · ${etiquetaMes(hoy.mes)}`} valor={formatoUf(hoy.rentaUf, 0)} />
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Meta conservadora</p>
            {puedeEditar ? (
              <div className="mt-1 flex flex-wrap items-center gap-1 text-sm">
                +
                <input
                  inputMode="decimal"
                  aria-label="Meta conservadora en UF al mes"
                  className="h-9 w-24 rounded-lg border border-neutral-300 px-2 text-lg font-semibold tabular-nums"
                  value={metaTexto}
                  placeholder="—"
                  onChange={(e) => setMetaTexto(e.target.value)}
                />
                UF
                <button
                  type="button"
                  disabled={guardandoMeta}
                  onClick={guardarMeta}
                  className="ml-1 h-9 rounded-lg border border-neutral-300 px-2 text-xs disabled:opacity-50"
                >
                  {guardandoMeta ? "Guardando…" : "Guardar"}
                </button>
              </div>
            ) : (
              <p className="mt-1 text-2xl font-semibold tabular-nums">{metaConservadora === null ? "—" : `+${formatoNumero(metaConservadora, 0)} UF`}</p>
            )}
            {errorMeta ? <p className="mt-1 text-xs text-red-700">{errorMeta}</p> : null}
            {metaConservadora !== null ? (
              <p className="mt-0.5 text-sm text-neutral-600">{formatoUf(hoy.rentaUf + metaConservadora, 0)} al mes</p>
            ) : null}
          </div>
          <Tarjeta
            titulo="Meta optimista"
            valor={meta.conDatos ? `${signo(meta.optimistaUf, 1)} UF` : "—"}
            detalle={meta.conDatos ? `${formatoUf(hoy.rentaUf + meta.optimistaUf, 0)} al mes (suma de los objetivos)` : undefined}
          />
          <Tarjeta
            titulo="Ya asegurado"
            valor={meta.conDatos ? `${signo(meta.aseguradoUf, 1)} UF` : "—"}
            detalle={meta.avanceConservadora !== null && meta.conDatos ? `${formatoPct(meta.avanceConservadora, 0)} de la meta conservadora` : undefined}
            destacado
          />
        </div>
        {meta.conDatos === 0 ? (
          <p className="mt-3 rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-600">
            Todavía ningún contrato tiene estado 2027 y renta objetivo. Se anotan en la ficha de cada contrato (botón “Editar”).
          </p>
        ) : (
          <>
            <p className="mt-3 text-sm text-neutral-600">
              {meta.conDatos} de {contratos.length} contratos con estado y renta objetivo anotados.
            </p>
            {metaConservadora !== null && meta.optimistaUf < metaConservadora ? (
              <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                ⚠ La meta conservadora es mayor que la suma de los objetivos de los contratos anotados.
              </p>
            ) : null}
            <div className="mt-4">
              <BarrasUf filas={barrasMeta} />
              <p className="mt-2 flex flex-wrap gap-4 text-xs text-neutral-600">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: COLOR_AZUL }} aria-hidden /> Asegurado (acordado o de contrato)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: COLOR_AZUL_CLARO }} aria-hidden /> Por conseguir
                </span>
              </p>
            </div>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-neutral-700">Ver detalle por contrato</summary>
              <ul className="mt-2 space-y-1">
                {meta.tramos.map((t) => (
                  <li key={t.estado}>
                    <strong>{t.label}</strong>:{" "}
                    {contratos
                      .filter((c) => c.estado2027 === t.estado && c.rentaObjetivo2027 !== null && c.canonUf !== null)
                      .map((c) => `Nº ${c.numero} ${nombreArr(c.arrendatarioId)} ${signo(c.rentaObjetivo2027! - c.canonUf!, 1)} UF`)
                      .join(" · ")}
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
      </Seccion>
    </div>
  );
}
