"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarPlus, Move, Pencil, Plus, Trash2 } from "lucide-react";
import { PlanoCentro } from "@/components/plano-centro/PlanoCentro";
import { Confirmar } from "@/components/letreros/Piezas";
import { PildoraMantencion } from "@/components/portico/Piezas";
import { CalendarioSeccion } from "@/components/secciones-imagen/Calendario";
import { DialogoElemento, DialogoIntervencion, intervencionVacia, type InicioElemento, type InicioIntervencion } from "@/components/secciones-imagen/Formularios";
import { COLOR_ESTADO, Dato, Desglose, Indicador, PildoraEstado, Tarjeta } from "@/components/secciones-imagen/Piezas";
import { claveForm, ListaTrabajos } from "@/components/secciones-imagen/VistaSeccion";
import { CONFIG_SECCION, type Seccion } from "@/lib/secciones-imagen/config";
import type { DatosSeccion } from "@/lib/secciones-imagen/cargar";
import { borrarElemento, guardarElemento, guardarIntervencion } from "@/lib/secciones-imagen/guardar";
import {
  costosDeElemento,
  estadoElemento,
  eventosSeccion,
  fechaSugerida,
  formatoFecha,
  formatoPesos,
  fotoActual,
  historial,
  mantencionesDe,
  textoFechas,
  textoTipos,
  type ValorCampo,
} from "@/lib/secciones-imagen/logica";
import { seccionElementoHref, seccionHref, seccionIntervencionHref } from "@/lib/secciones-imagen/rutas";

function mostrarValor(tipo: string, v: ValorCampo): string {
  if (v == null || v === "") return "—";
  if (tipo === "si_no") return v ? "Sí" : "No";
  if (tipo === "m2") return `${new Intl.NumberFormat("es-CL").format(v as number)} m²`;
  return String(v);
}

/** La ficha de un jardín (o bandera): datos, lugar en el plano, mantenciones, costos y sus trabajos. */
export function FichaElemento({
  seccion,
  datos,
  elementoId,
  hoy,
  puedeEditar,
  categoriaId,
  subtipoId,
}: {
  seccion: Seccion;
  datos: DatosSeccion;
  elementoId: string;
  hoy: string;
  puedeEditar: boolean;
  categoriaId: string;
  subtipoId: string;
}) {
  const config = CONFIG_SECCION[seccion];
  const router = useRouter();
  const { elementos, frecuencias, intervenciones, documentos, fotos } = datos;
  const elemento = elementos.find((e) => e.id === elementoId)!;
  const [dialogoTrabajo, setDialogoTrabajo] = useState<InicioIntervencion | null>(null);
  const [dialogoElemento, setDialogoElemento] = useState<InicioElemento | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fem = config.articulo === "la";
  const esta = fem ? "esta" : "este";
  const suyos = historial(intervenciones, elemento.id);
  const estado = estadoElemento(config, elemento, frecuencias, intervenciones, hoy);
  const mantenciones = mantencionesDe(config, elemento, frecuencias, intervenciones, hoy);
  const costos = costosDeElemento(config, elemento.id, intervenciones, documentos, hoy);
  const eventos = eventosSeccion(suyos, elementos, hoy);
  const portada = fotoActual(elemento.id, intervenciones, fotos);
  const volver = seccionHref(seccion, categoriaId, subtipoId);
  const abrirTrabajo = (id: string) => router.push(seccionIntervencionHref(seccion, categoriaId, subtipoId, id));

  function programar(tipo: string | null, fecha: string) {
    setDialogoTrabajo({
      clave: claveForm(),
      titulo: tipo ? `Programar: ${config.tipoLabel[tipo]}` : "Programar mantención",
      valores: intervencionVacia(hoy, { tipos: tipo ? [tipo] : [], fechaInicio: fecha, estado: "programada", elementoIds: [elemento.id] }),
    });
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={() => router.push(volver)} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-neutral-700">
        <ArrowLeft className="size-4" /> Volver a {config.titulo}
      </button>

      {error ? (
        <p role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" className="shrink-0 font-semibold" onClick={() => setError(null)}>
            Cerrar
          </button>
        </p>
      ) : null}

      {/* Encabezado */}
      <section className="overflow-hidden rounded-xl border border-[#e6e3de] bg-white">
        <div className="grid sm:grid-cols-[220px_minmax(0,1fr)]">
          <div className="aspect-[4/3] bg-[#eceae7] sm:aspect-auto">
            {portada ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={portada.src} alt={`Foto de ${elemento.nombre}`} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full min-h-32 items-center justify-center p-3 text-center text-sm text-neutral-500">
                Sin foto. La foto aparece al subir fotos «Después» en un trabajo terminado.
              </div>
            )}
          </div>
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs text-neutral-500">Trabajos › Imagen › {config.titulo}</p>
                <h1 className="text-xl font-semibold">
                  {elemento.codigo} · {elemento.nombre}
                </h1>
                {elemento.ubicacion ? <p className="text-sm text-neutral-600">{elemento.ubicacion}</p> : null}
              </div>
              <PildoraEstado estado={estado} femenino={fem} />
            </div>
            <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              {config.campos.map((c) => (
                <Dato key={c.columna} etiqueta={c.etiqueta}>
                  {mostrarValor(c.tipo, elemento.datos[c.columna] ?? null)}
                </Dato>
              ))}
              {elemento.notas ? (
                <Dato etiqueta="Notas" ancho>
                  <span className="whitespace-pre-line">{elemento.notas}</span>
                </Dato>
              ) : null}
            </dl>
            {puedeEditar ? (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setDialogoTrabajo({
                      clave: claveForm(),
                      titulo: "Registrar trabajo",
                      valores: intervencionVacia(hoy, { estado: "terminada", fechaTermino: hoy, elementoIds: [elemento.id] }),
                    })
                  }
                  className="inline-flex h-11 items-center gap-1 rounded-xl bg-[#e30613] px-4 text-sm font-semibold text-white"
                >
                  <Plus className="size-4" /> Registrar trabajo
                </button>
                <button type="button" onClick={() => programar(null, hoy)} className="inline-flex h-11 items-center gap-1 rounded-xl border px-4 text-sm">
                  <CalendarPlus className="size-4" /> Programar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDialogoElemento({
                      clave: claveForm(),
                      titulo: `Editar ${config.singular}`,
                      valores: { codigo: elemento.codigo, nombre: elemento.nombre, ubicacion: elemento.ubicacion, notas: elemento.notas, datos: elemento.datos },
                    })
                  }
                  className="inline-flex h-11 items-center gap-1 rounded-xl border px-4 text-sm"
                >
                  <Pencil className="size-4" /> Editar datos
                </button>
                <button
                  type="button"
                  onClick={() =>
                    suyos.length
                      ? setError(
                          `No se puede borrar: ${esta} ${config.singular} tiene ${suyos.length} trabajo${suyos.length === 1 ? "" : "s"}. Bórralos o quítal${fem ? "a" : "o"} de esos trabajos primero.`,
                        )
                      : setConfirmar(true)
                  }
                  className="inline-flex h-11 items-center gap-1 rounded-xl border px-4 text-sm text-red-700"
                >
                  <Trash2 className="size-4" /> Borrar
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Plano (Jardines) */}
      {config.conPlano ? (
        <Tarjeta
          titulo="Dónde está"
          acciones={
            puedeEditar ? (
              <button
                type="button"
                onClick={() => router.push(`${volver}?editar=${elemento.id}`)}
                className="inline-flex h-10 items-center gap-1 rounded-xl border px-3 text-sm"
              >
                <Move className="size-4" /> {elemento.forma ? "Mover o cambiar tamaño" : "Marcar en el plano"}
              </button>
            ) : null
          }
        >
          {elemento.forma ? (
            <PlanoCentro
              etiqueta={`Plano: ${elemento.codigo}`}
              franjaVictorJara
              zonas={elementos
                .filter((e) => e.forma)
                .map((e) => ({
                  id: e.id,
                  codigo: e.codigo,
                  nombre: e.nombre,
                  rect: e.forma!,
                  color:
                    e.id === elemento.id
                      ? { fondo: COLOR_ESTADO[estado].fondo, borde: "#111827" }
                      : { fondo: "#E5E7EB", borde: "#9CA3AF" },
                }))}
              seleccionada={elemento.id}
              onAbrir={(id) => (id === elemento.id ? null : router.push(seccionElementoHref(seccion, categoriaId, subtipoId, id)))}
              zoomInicial={2}
            />
          ) : (
            <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-neutral-500">
              Aún no está marcado en el plano.
            </p>
          )}
        </Tarjeta>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Próximas mantenciones">
          {!elemento.activo ? (
            <p className="mb-2 rounded-lg bg-neutral-100 px-3 py-2 text-sm text-neutral-700">
              {fem ? "Está retirada" : "Está retirado"}: no pide mantenciones.
            </p>
          ) : null}
          <ul className="divide-y">
            {mantenciones.map((m) => (
              <li key={m.tipo} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{config.tipoLabel[m.tipo]}</p>
                  <p className="text-xs text-neutral-500">
                    {m.frecuenciaMeses ? `Cada ${m.frecuenciaMeses} meses` : "Sin frecuencia"}
                    {" · Último: "}
                    {formatoFecha(m.ultima)}
                    {m.pendiente ? ` · Programado: ${textoFechas(m.pendiente)}` : m.proxima ? ` · Próxima: ${formatoFecha(m.proxima)}` : ""}
                  </p>
                </div>
                <PildoraMantencion estado={m.estado} />
                {m.pendiente ? (
                  <button type="button" onClick={() => abrirTrabajo(m.pendiente!.id)} className="h-9 rounded-lg border px-3 text-xs font-medium">
                    Ver
                  </button>
                ) : puedeEditar && elemento.activo && m.estado !== "sin_frecuencia" ? (
                  <button type="button" onClick={() => programar(m.tipo, fechaSugerida(m, hoy))} className="h-9 rounded-lg border px-3 text-xs font-medium">
                    Programar
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-neutral-500">Próxima = último trabajo terminado de ese tipo + su frecuencia. Las frecuencias se cambian en {config.titulo}.</p>
        </Tarjeta>

        <Tarjeta titulo="Costos">
          <div className="grid grid-cols-2 gap-3">
            <Indicador etiqueta="Total gastado" valor={formatoPesos(costos.total)} detalle={`En ${hoy.slice(0, 4)}: ${formatoPesos(costos.totalAnio)}`} />
            <Indicador etiqueta="Estimado por hacer" valor={formatoPesos(costos.estimadoPendiente)} detalle="Programado y en curso (no suma)" />
          </div>
          {costos.porTipo.length ? (
            <div className="mt-4">
              <Desglose titulo="Por tipo de trabajo" filas={costos.porTipo.map((x) => [config.tipoLabel[x.tipo] ?? x.tipo, x.monto])} />
            </div>
          ) : null}
          <p className="mt-3 text-xs text-neutral-500">
            Es la parte que le toca de cada trabajo: si un trabajo cubre varios {config.plural}, su costo se reparte en partes iguales.
          </p>
        </Tarjeta>
      </div>

      <CalendarioSeccion cfg={config} eventos={eventos} hoy={hoy} onAbrir={abrirTrabajo} />

      <Tarjeta titulo="Historial de trabajos">
        <ListaTrabajos
          trabajos={suyos}
          vacio="Aún no hay trabajos registrados."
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
          await guardarElemento(config, valores, elemento.id);
          setDialogoElemento(null);
          router.refresh();
        }}
      />
      {confirmar ? (
        <Confirmar
          titulo={`¿Borrar ${elemento.codigo} · ${elemento.nombre}?`}
          detalle={config.conPlano ? "También se quita del plano." : undefined}
          textoBoton="Borrar"
          ocupado={ocupado}
          onCancelar={() => setConfirmar(false)}
          onConfirmar={() => {
            setOcupado(true);
            setError(null);
            borrarElemento(config, elemento.id)
              .then(() => {
                router.push(volver);
                router.refresh();
              })
              .catch((err: unknown) => {
                setError(err instanceof Error ? err.message : "No se pudo borrar.");
                setConfirmar(false);
              })
              .finally(() => setOcupado(false));
          }}
        />
      ) : null}
    </div>
  );
}
