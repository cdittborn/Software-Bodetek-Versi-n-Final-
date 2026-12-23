"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Camera, FileText, MapPin, Move, Plus } from "lucide-react";
import { PlanoCentro, type ZonaPlano } from "@/components/plano-centro/PlanoCentro";
import { PildoraMantencion, PildoraSituacion } from "@/components/portico/Piezas";
import { CalendarioSeccion } from "@/components/secciones-imagen/Calendario";
import {
  DialogoElemento,
  DialogoFrecuencias,
  DialogoIntervencion,
  elementoVacio,
  intervencionVacia,
  type InicioElemento,
  type InicioIntervencion,
} from "@/components/secciones-imagen/Formularios";
import { COLOR_ESTADO, Desglose, Filtro, Indicador, PildoraEstado, Tarjeta } from "@/components/secciones-imagen/Piezas";
import { CONFIG_SECCION, type Seccion } from "@/lib/secciones-imagen/config";
import type { DatosSeccion } from "@/lib/secciones-imagen/cargar";
import { guardarElemento, guardarForma, guardarFrecuencias, guardarIntervencion } from "@/lib/secciones-imagen/guardar";
import {
  costoIntervencion,
  EJECUTOR_LABEL,
  ESTADO_ELEMENTO_LABEL,
  estadoElemento,
  eventosSeccion,
  fechaSugerida,
  formatoFecha,
  formatoPesos,
  fotoActual,
  historial,
  indicadores,
  mantencionesSeccion,
  resumenCostos,
  siguienteCodigo,
  situacion,
  textoCodigos,
  textoFechas,
  textoTipos,
  type Elemento,
  type Rect,
} from "@/lib/secciones-imagen/logica";
import { seccionElementoHref, seccionIntervencionHref } from "@/lib/secciones-imagen/rutas";

let contador = 0;
export const claveForm = () => `form-${Date.now()}-${(contador += 1)}`;

type Edicion = { tipo: "dibujar" } | { tipo: "mover"; id: string; rect: Rect };

/** Trabajos › Imagen › Jardines (o Banderas): la sección completa, con los datos guardados en la base. */
export function VistaSeccion({
  seccion,
  datos,
  hoy,
  puedeEditar,
  categoriaId,
  subtipoId,
  editarInicial = null,
}: {
  seccion: Seccion;
  datos: DatosSeccion;
  hoy: string;
  puedeEditar: boolean;
  categoriaId: string;
  subtipoId: string;
  /** Jardín que se abre directo en "mover en el plano" (desde su ficha). */
  editarInicial?: string | null;
}) {
  const config = CONFIG_SECCION[seccion];
  const router = useRouter();
  const { elementos, frecuencias, intervenciones, documentos, fotos } = datos;
  const [dialogoTrabajo, setDialogoTrabajo] = useState<InicioIntervencion | null>(null);
  const [dialogoElemento, setDialogoElemento] = useState<(InicioElemento & { forma: Rect | null }) | null>(null);
  const [dialogoFrecuencias, setDialogoFrecuencias] = useState(false);
  const [edicion, setEdicion] = useState<Edicion | null>(() => {
    const e = puedeEditar && editarInicial ? elementos.find((x) => x.id === editarInicial) : null;
    return e ? { tipo: "mover", id: e.id, rect: e.forma ?? { x: 700, y: 400, ancho: 120, alto: 40 } } : null;
  });
  const [errorPlano, setErrorPlano] = useState<string | null>(null);
  const [guardandoPlano, setGuardandoPlano] = useState(false);
  const [filtro, setFiltro] = useState<string | null>(null);

  const ind = indicadores(config, elementos, frecuencias, intervenciones, documentos, hoy);
  const resumen = resumenCostos(config, intervenciones, documentos, hoy);
  const mantenciones = mantencionesSeccion(config, elementos, frecuencias, intervenciones, hoy);
  const urgentes = mantenciones
    .filter((m) => m.estado === "vencida" || m.estado === "pronto")
    .sort((a, b) => (a.proxima ?? "").localeCompare(b.proxima ?? ""));
  const sinRegistro = mantenciones.filter((m) => m.estado === "sin_registro").length;
  const eventos = eventosSeccion(intervenciones, elementos, hoy);
  const lista = historial(intervenciones, filtro);
  const estados = useMemo(
    () => new Map(elementos.map((e) => [e.id, estadoElemento(config, e, frecuencias, intervenciones, hoy)])),
    [config, elementos, frecuencias, intervenciones, hoy],
  );
  const porId = new Map(elementos.map((e) => [e.id, e]));
  const fem = config.articulo === "la";

  const abrirElemento = (id: string) => router.push(seccionElementoHref(seccion, categoriaId, subtipoId, id));
  const abrirTrabajo = (id: string) => router.push(seccionIntervencionHref(seccion, categoriaId, subtipoId, id));

  function programar(tipo: string | null, fecha: string, elementoIds: string[] = []) {
    setDialogoTrabajo({
      clave: claveForm(),
      titulo: tipo ? `Programar: ${config.tipoLabel[tipo]}` : "Programar mantención",
      valores: intervencionVacia(hoy, { tipos: tipo ? [tipo] : [], fechaInicio: fecha, estado: "programada", elementoIds }),
    });
  }

  function nuevoElemento(forma: Rect | null) {
    setDialogoElemento({
      clave: claveForm(),
      titulo: config.nuevo,
      nota: forma ? `Quedó marcado en el plano. Después puedes moverl${fem ? "a" : "o"} o cambiar su tamaño.` : undefined,
      valores: elementoVacio(config, siguienteCodigo(config.prefijoCodigo, elementos.map((e) => e.codigo))),
      forma,
    });
  }

  async function guardarPosicion() {
    if (edicion?.tipo !== "mover") return;
    setGuardandoPlano(true);
    setErrorPlano(null);
    try {
      await guardarForma(config, edicion.id, edicion.rect);
      setEdicion(null);
      router.refresh();
    } catch (err) {
      setErrorPlano(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setGuardandoPlano(false);
    }
  }

  const zonas: ZonaPlano[] = elementos
    .filter((e) => e.forma)
    .map((e) => {
      const est = estados.get(e.id) ?? "sin_registro";
      return {
        id: e.id,
        codigo: e.codigo,
        nombre: e.nombre,
        rect: e.forma!,
        color: { fondo: COLOR_ESTADO[est].fondo, borde: COLOR_ESTADO[est].borde },
        detalle: ESTADO_ELEMENTO_LABEL[est],
      };
    });
  const editandoId = edicion?.tipo === "mover" ? edicion.id : null;
  const editado = editandoId ? porId.get(editandoId) : null;

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <section className="rounded-xl border border-[#e6e3de] bg-white p-4">
        <p className="text-xs text-neutral-500">Trabajos › Imagen</p>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{config.titulo}</h1>
            <p className="text-sm text-neutral-600">
              {ind.elementos === 0
                ? `Aún no hay ${config.plural} anotad${fem ? "as" : "os"}.`
                : `${ind.elementos} ${ind.elementos === 1 ? config.singular : config.plural}${config.columnaActivo && ind.enUso !== ind.elementos ? ` (${ind.enUso} en uso)` : ""}`}
              {config.seccion === "banderas" ? " · Todas en el frente de Av. Pérez Zujovic." : ""}
            </p>
          </div>
          {puedeEditar ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={elementos.length === 0}
                onClick={() =>
                  setDialogoTrabajo({
                    clave: claveForm(),
                    titulo: "Registrar trabajo",
                    valores: intervencionVacia(hoy, { estado: "terminada", fechaTermino: hoy }),
                  })
                }
                className="inline-flex h-11 items-center gap-1 rounded-xl bg-[#e30613] px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Plus className="size-4" /> Registrar trabajo
              </button>
              <button
                type="button"
                disabled={elementos.length === 0}
                onClick={() => programar(null, hoy)}
                className="inline-flex h-11 items-center gap-1 rounded-xl border px-4 text-sm disabled:opacity-50"
              >
                <CalendarPlus className="size-4" /> Programar mantención
              </button>
              <button
                type="button"
                onClick={() => (config.conPlano ? setEdicion({ tipo: "dibujar" }) : nuevoElemento(null))}
                className="inline-flex h-11 items-center gap-1 rounded-xl border px-4 text-sm"
              >
                <Plus className="size-4" /> Agregar {config.singular}
              </button>
              <button type="button" onClick={() => setDialogoFrecuencias(true)} className="h-11 rounded-xl border px-4 text-sm">
                Editar frecuencias
              </button>
            </div>
          ) : (
            <p className="text-xs text-neutral-500">Solo usuarios con permiso de edición pueden registrar o cambiar trabajos.</p>
          )}
        </div>
      </section>

      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Indicador etiqueta="Total gastado" valor={formatoPesos(ind.totalGastado)} detalle="Trabajos terminados (neto)" />
        <Indicador etiqueta={`Gastado en ${hoy.slice(0, 4)}`} valor={formatoPesos(ind.gastadoAnio)} detalle="Según fecha de término" />
        <Indicador
          etiqueta="Atrasadas"
          valor={String(ind.trabajosAtrasados + ind.mantencionesVencidas)}
          detalle={`${ind.trabajosAtrasados} trabajo${ind.trabajosAtrasados === 1 ? "" : "s"} atrasado${ind.trabajosAtrasados === 1 ? "" : "s"} · ${ind.mantencionesVencidas} ${ind.mantencionesVencidas === 1 ? "mantención" : "mantenciones"} vencida${ind.mantencionesVencidas === 1 ? "" : "s"}`}
          alerta={ind.trabajosAtrasados + ind.mantencionesVencidas > 0}
        />
        <Indicador etiqueta="Próximas (30 días)" valor={String(ind.proximas30)} detalle="Programadas o por vencer" />
        <Indicador etiqueta="Estimado por hacer" valor={formatoPesos(ind.estimadoPendiente)} detalle="Programado y en curso (no suma)" />
        {config.seccion === "banderas" ? (
          <Indicador
            etiqueta={`Cambios de bandera en ${hoy.slice(0, 4)}`}
            valor={String(ind.cambiosAnio ?? 0)}
            detalle={
              ind.cambioMasAntiguo
                ? `Más antigua: ${porId.get(ind.cambioMasAntiguo.elementoId)?.codigo ?? ""} · ${
                    ind.cambioMasAntiguo.dias == null ? "sin cambio registrado" : `hace ${ind.cambioMasAntiguo.dias} días`
                  }`
                : "Sin banderas en uso"
            }
          />
        ) : (
          <Indicador
            etiqueta="Gasto por m²"
            valor={ind.gastoPorM2 == null ? "—" : formatoPesos(ind.gastoPorM2)}
            detalle={ind.gastoPorM2 == null ? "Anota los m² de cada jardín" : "Histórico, jardines con m²"}
          />
        )}
      </div>

      {/* Plano (Jardines) */}
      {config.conPlano ? (
        <Tarjeta
          titulo="Plano de jardines"
          acciones={
            puedeEditar && !edicion && elementos.length > 0 ? (
              <span className="text-xs text-neutral-500">Toca un jardín para abrir su ficha.</span>
            ) : null
          }
        >
          {edicion ? (
            <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">
              <span>
                {edicion.tipo === "dibujar"
                  ? "Arrastra sobre el plano para marcar el jardín nuevo (acerca con la lupa +)."
                  : `Moviendo ${editado?.codigo ?? ""}: arrástralo; la esquina negra cambia su tamaño.`}
              </span>
              <span className="flex gap-2">
                {edicion.tipo === "mover" ? (
                  <button
                    type="button"
                    disabled={guardandoPlano}
                    onClick={() => void guardarPosicion()}
                    className="h-10 rounded-xl bg-[#e30613] px-4 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {guardandoPlano ? "Guardando…" : "Guardar lugar"}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setEdicion(null);
                    setErrorPlano(null);
                  }}
                  className="h-10 rounded-xl border bg-white px-4 text-sm"
                >
                  Cancelar
                </button>
              </span>
            </div>
          ) : null}
          {errorPlano ? (
            <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {errorPlano}
            </p>
          ) : null}
          <PlanoCentro
            etiqueta="Plano de jardines"
            franjaVictorJara
            zonas={
              editandoId && !zonas.some((z) => z.id === editandoId) && editado
                ? [
                    ...zonas,
                    {
                      id: editado.id,
                      codigo: editado.codigo,
                      nombre: editado.nombre,
                      rect: (edicion as { rect: Rect }).rect,
                      color: { fondo: COLOR_ESTADO.sin_registro.fondo, borde: COLOR_ESTADO.sin_registro.borde },
                    },
                  ]
                : zonas
            }
            onAbrir={abrirElemento}
            dibujando={edicion?.tipo === "dibujar"}
            onDibujado={(rect) => {
              setEdicion(null);
              nuevoElemento(rect);
            }}
            editando={edicion?.tipo === "mover" ? { id: edicion.id, rect: edicion.rect } : null}
            onCambiarEdicion={(rect) => setEdicion((e) => (e?.tipo === "mover" ? { ...e, rect } : e))}
          />
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-neutral-600">
            {(["al_dia", "pronto", "vencida", "sin_registro"] as const).map((e) => (
              <span key={e} className="inline-flex items-center gap-1">
                <span className="size-3 rounded-sm border" style={{ background: COLOR_ESTADO[e].fondo, borderColor: COLOR_ESTADO[e].borde }} />
                {e === "al_dia" ? "Al día" : e === "pronto" ? "Mantención pronto" : e === "vencida" ? "Vencida o atrasada" : "Sin registros"}
              </span>
            ))}
          </div>
        </Tarjeta>
      ) : null}

      {/* Lista de jardines o banderas */}
      <Tarjeta titulo={config.titulo}>
        {elementos.length === 0 ? (
          <p className="rounded-lg border border-dashed px-3 py-8 text-center text-sm text-neutral-500">
            Aún no hay {config.plural}.{puedeEditar ? ` Usa «Agregar ${config.singular}».` : ""}
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {elementos.map((e) => (
              <TarjetaElemento
                key={e.id}
                elemento={e}
                estado={estados.get(e.id) ?? "sin_registro"}
                femenino={fem}
                foto={fotoActual(e.id, intervenciones, fotos)?.src ?? null}
                ultimo={historial(intervenciones, e.id).find((i) => i.estado === "terminada") ?? null}
                gasto={resumen.porElemento.get(e.id) ?? 0}
                tipoLabel={(t) => textoTipos(config, t)}
                sinPlano={config.conPlano && !e.forma}
                onAbrir={() => abrirElemento(e.id)}
                onMarcar={
                  puedeEditar && config.conPlano && !e.forma
                    ? () => setEdicion({ tipo: "mover", id: e.id, rect: { x: 700, y: 400, ancho: 120, alto: 40 } })
                    : null
                }
              />
            ))}
          </ul>
        )}
      </Tarjeta>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Mantenciones */}
        <Tarjeta titulo="Mantenciones por vencer">
          {urgentes.length === 0 ? (
            <p className="text-sm text-neutral-500">Nada vencido ni por vencer en los próximos 30 días.</p>
          ) : (
            <ul className="divide-y">
              {urgentes.map((m) => {
                const e = porId.get(m.elementoId);
                return (
                  <li key={`${m.elementoId}-${m.tipo}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {e?.codigo} · {config.tipoLabel[m.tipo]}
                      </p>
                      <p className="text-xs text-neutral-500">
                        Cada {m.frecuenciaMeses} meses · Último: {formatoFecha(m.ultima)} · Próxima: {formatoFecha(m.proxima)}
                      </p>
                    </div>
                    <PildoraMantencion estado={m.estado} />
                    {puedeEditar ? (
                      <button
                        type="button"
                        onClick={() => programar(m.tipo, fechaSugerida(m, hoy), [m.elementoId])}
                        className="h-9 rounded-lg border px-3 text-xs font-medium"
                      >
                        Programar
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {sinRegistro ? (
            <p className="mt-2 text-xs text-neutral-500">
              {sinRegistro} {sinRegistro === 1 ? "mantención" : "mantenciones"} sin ningún trabajo registrado todavía: se calculan desde el primer trabajo
              terminado de cada tipo. Ver la ficha de cada {config.singular}.
            </p>
          ) : null}
          <p className="mt-2 text-xs text-neutral-500">Próxima = último trabajo terminado de ese tipo + su frecuencia (una sola para toda la sección).</p>
        </Tarjeta>

        {/* Costos */}
        <Tarjeta titulo="Resumen de costos">
          {resumen.total > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Desglose titulo="Por año" filas={resumen.porAnio.map((x) => [String(x.anio), x.monto])} />
              <Desglose titulo="Quién lo hizo" filas={resumen.porEjecutor.map((x) => [EJECUTOR_LABEL[x.ejecutor], x.monto])} />
              <Desglose titulo="Por tipo de trabajo" filas={resumen.porTipo.map((x) => [config.tipoLabel[x.tipo] ?? x.tipo, x.monto])} />
              <Desglose
                titulo={`Por ${config.singular}`}
                filas={elementos.filter((e) => resumen.porElemento.has(e.id)).map((e) => [`${e.codigo} · ${e.nombre}`, resumen.porElemento.get(e.id) ?? 0])}
              />
            </div>
          ) : (
            <p className="text-sm text-neutral-500">Aún no hay trabajos terminados con costo.</p>
          )}
          {resumen.terminadosSinRespaldo ? (
            <p className="mt-3 text-xs text-amber-700">{resumen.terminadosSinRespaldo} trabajo(s) terminado(s) sin factura, boleta ni mano de obra.</p>
          ) : null}
          <p className="mt-3 text-xs text-neutral-500">
            Montos netos. Solo suman los trabajos terminados (facturas + boletas + mano de obra anotada). Si un trabajo cubre varios {config.plural} o
            tiene varios tipos, su costo se reparte en partes iguales. No se suma a los costos de Fachadas ni del Pórtico.
          </p>
        </Tarjeta>
      </div>

      <CalendarioSeccion cfg={config} eventos={eventos} hoy={hoy} onAbrir={abrirTrabajo} />

      {/* Historial */}
      <Tarjeta titulo="Historial de trabajos">
        {elementos.length > 1 ? (
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={`Filtrar por ${config.singular}`}>
            <Filtro activo={filtro === null} onClick={() => setFiltro(null)}>
              Tod{fem ? "as" : "os"}
            </Filtro>
            {elementos.map((e) => (
              <Filtro key={e.id} activo={filtro === e.id} onClick={() => setFiltro(e.id)}>
                {e.codigo}
              </Filtro>
            ))}
          </div>
        ) : null}
        <ListaTrabajos
          trabajos={lista}
          vacio={intervenciones.length === 0 ? "Aún no hay trabajos registrados." : `No hay trabajos en ${fem ? "esta" : "este"} ${config.singular}.`}
          hoy={hoy}
          elementos={elementos}
          documentos={documentos}
          fotos={fotos}
          tipoLabel={(t) => textoTipos(config, t)}
          onAbrir={abrirTrabajo}
        />
      </Tarjeta>

      <DialogoIntervencion
        config={config}
        inicio={dialogoTrabajo}
        elementos={elementos}
        proveedores={datos.proveedores.map((p) => p.nombre)}
        onCerrar={() => setDialogoTrabajo(null)}
        onGuardar={async (valores) => {
          const id = await guardarIntervencion(config, valores, datos.proveedores, null);
          setDialogoTrabajo(null);
          abrirTrabajo(id);
        }}
      />
      <DialogoElemento
        config={config}
        inicio={dialogoElemento}
        onCerrar={() => setDialogoElemento(null)}
        onGuardar={async (valores) => {
          const orden = elementos.reduce((m, e) => Math.max(m, e.orden), 0) + 1;
          const id = await guardarElemento(config, valores, null, { forma: dialogoElemento?.forma ?? null, orden });
          setDialogoElemento(null);
          abrirElemento(id);
        }}
      />
      <DialogoFrecuencias
        config={config}
        abierto={dialogoFrecuencias}
        frecuencias={frecuencias}
        onCerrar={() => setDialogoFrecuencias(false)}
        onGuardar={async (f) => {
          await guardarFrecuencias(config, f);
          setDialogoFrecuencias(false);
          router.refresh();
        }}
      />
    </div>
  );
}

function TarjetaElemento({
  elemento,
  estado,
  femenino,
  foto,
  ultimo,
  gasto,
  tipoLabel,
  sinPlano,
  onAbrir,
  onMarcar,
}: {
  elemento: Elemento;
  estado: ReturnType<typeof estadoElemento>;
  femenino: boolean;
  foto: string | null;
  ultimo: { tipos: string[]; fechaInicio: string; fechaTermino: string | null } | null;
  gasto: number;
  tipoLabel: (tipos: string[]) => string;
  sinPlano: boolean;
  onAbrir: () => void;
  onMarcar: (() => void) | null;
}) {
  return (
    <li className="flex flex-col overflow-hidden rounded-lg border border-neutral-200">
      <button type="button" onClick={onAbrir} className="flex flex-1 gap-3 p-2.5 text-left hover:bg-neutral-50">
        <span className="size-16 shrink-0 overflow-hidden rounded-md bg-[#eceae7]">
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt="" className="h-full w-full object-cover" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1 text-sm">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{elemento.codigo}</span>
            <PildoraEstado estado={estado} femenino={femenino} />
          </span>
          <span className="block truncate">{elemento.nombre}</span>
          {elemento.ubicacion ? <span className="block truncate text-xs text-neutral-500">{elemento.ubicacion}</span> : null}
          <span className="block text-xs text-neutral-500">
            {ultimo ? `Último: ${tipoLabel(ultimo.tipos)} · ${textoFechas(ultimo)}` : "Sin trabajos terminados"}
            {gasto ? ` · ${formatoPesos(gasto)}` : ""}
          </span>
        </span>
      </button>
      {sinPlano ? (
        <div className="flex items-center justify-between gap-2 border-t bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5" /> Sin marcar en el plano
          </span>
          {onMarcar ? (
            <button type="button" onClick={onMarcar} className="inline-flex min-h-8 items-center gap-1 font-semibold underline">
              <Move className="size-3.5" /> Marcar
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function ListaTrabajos({
  trabajos,
  vacio,
  hoy,
  elementos,
  documentos,
  fotos,
  tipoLabel,
  onAbrir,
}: {
  trabajos: DatosSeccion["intervenciones"];
  vacio: string;
  hoy: string;
  elementos: Elemento[];
  documentos: DatosSeccion["documentos"];
  fotos: DatosSeccion["fotos"];
  tipoLabel: (tipos: string[]) => string;
  onAbrir: (id: string) => void;
}) {
  if (trabajos.length === 0) {
    return <p className="rounded-lg border border-dashed px-3 py-8 text-center text-sm text-neutral-500">{vacio}</p>;
  }
  return (
    <ul className="space-y-2">
      {trabajos.map((i) => {
        const s = situacion(i, hoy);
        const costo = costoIntervencion(i, documentos);
        const nFotos = fotos.filter((f) => f.intervencionId === i.id).length;
        const nDocs = documentos.filter((d) => d.intervencionId === i.id).length;
        const miniatura = fotos.find((f) => f.intervencionId === i.id && f.momento === "despues") ?? fotos.find((f) => f.intervencionId === i.id);
        return (
          <li key={i.id}>
            <button
              type="button"
              onClick={() => onAbrir(i.id)}
              className={`flex w-full items-center gap-3 rounded-lg border p-2.5 text-left hover:bg-neutral-50 ${
                s === "atrasada" ? "border-red-300 bg-red-50/40" : "border-neutral-200"
              }`}
            >
              <span className="size-14 shrink-0 overflow-hidden rounded-md bg-[#eceae7]">
                {miniatura ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={miniatura.src} alt="" className="h-full w-full object-cover" />
                ) : null}
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{tipoLabel(i.tipos)}</span>
                  <PildoraSituacion situacion={s} />
                </span>
                <span className="block text-xs text-neutral-600">
                  {textoFechas(i)} · {textoCodigos(elementos, i.elementoIds)}
                </span>
                <span className="block text-xs text-neutral-500">
                  {EJECUTOR_LABEL[i.ejecutor]}
                  {i.proveedor ? ` · ${i.proveedor}` : ""}
                  {" · "}
                  {i.estado === "terminada" ? formatoPesos(costo.real) : costo.estimado ? `${formatoPesos(costo.estimado)} estimado` : "sin costo estimado"}
                </span>
              </span>
              <span className="hidden shrink-0 flex-col items-end gap-1 text-xs text-neutral-500 sm:flex">
                <span className="inline-flex items-center gap-1">
                  <Camera className="size-3.5" /> {nFotos}
                </span>
                <span className="inline-flex items-center gap-1">
                  <FileText className="size-3.5" /> {nDocs}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
