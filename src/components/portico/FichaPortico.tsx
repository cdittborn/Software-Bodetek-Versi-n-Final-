"use client";

import { useState } from "react";
import { CalendarPlus, Camera, FileText, Pencil, Plus } from "lucide-react";
import { CalendarioPortico } from "@/components/portico/CalendarioPortico";
import { PildoraMantencion, PildoraSituacion } from "@/components/portico/Piezas";
import {
  costoIntervencion,
  EJECUTOR_LABEL,
  eventosPortico,
  fechaSugerida,
  formatoFecha,
  formatoPesos,
  historial,
  PARTES_PORTICO,
  PARTE_PORTICO_LABEL,
  proximasMantenciones,
  resumenCostos,
  situacionIntervencion,
  textoFechas,
  textoPartes,
  textoTipos,
  TIPO_PORTICO_LABEL,
  type DocumentoPortico,
  type FotoPortico,
  type IntervencionPortico,
  type PartePortico,
  type Portico,
  type TipoPortico,
} from "@/lib/portico/logica";

export function FichaPortico({
  portico,
  intervenciones,
  documentos,
  fotos,
  hoy,
  puedeEditar,
  onAbrir,
  onNueva,
  onProgramar,
  onEditarDatos,
  onEditarFrecuencias,
}: {
  portico: Portico;
  intervenciones: IntervencionPortico[];
  documentos: DocumentoPortico[];
  fotos: FotoPortico[];
  hoy: string;
  puedeEditar: boolean;
  onAbrir: (id: string) => void;
  onNueva: () => void;
  onProgramar: (tipo: TipoPortico | null, fecha: string) => void;
  onEditarDatos: () => void;
  onEditarFrecuencias: () => void;
}) {
  const [parte, setParte] = useState<PartePortico | null>(null);
  const mantenciones = proximasMantenciones(portico, intervenciones, hoy);
  const resumen = resumenCostos(intervenciones, documentos);
  const eventos = eventosPortico(intervenciones, hoy);
  const lista = historial(intervenciones, parte);
  const atrasadas = intervenciones.filter((i) => situacionIntervencion(i, hoy) === "atrasada").length;
  const vencidas = mantenciones.filter((m) => m.estado === "vencida").length;

  // Portada: la última foto "Después" del trabajo terminado más reciente.
  const terminadas = historial(intervenciones).filter((i) => i.estado === "terminada");
  const portada =
    terminadas.map((i) => fotos.filter((f) => f.intervencionId === i.id && f.momento === "despues").at(-1)).find(Boolean) ?? null;
  // "Subir foto" abre el trabajo donde va la foto: el último terminado (o el último registrado).
  const trabajoParaFoto = terminadas[0] ?? historial(intervenciones)[0] ?? null;
  const subirFoto = () => (trabajoParaFoto ? onAbrir(trabajoParaFoto.id) : onNueva());

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <section className="overflow-hidden rounded-xl border border-[#e6e3de] bg-white">
        <div className="grid sm:grid-cols-[220px_minmax(0,1fr)]">
          <div className="flex flex-col bg-[#eceae7]">
            {portada ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={portada.src} alt="Foto del pórtico" className="aspect-[4/3] w-full flex-1 object-cover" />
                {puedeEditar ? (
                  <button type="button" onClick={subirFoto} className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-[#a4131f] hover:underline">
                    <Camera className="size-3.5" /> Cambiar foto de portada
                  </button>
                ) : null}
              </>
            ) : (
              <div className="flex min-h-40 flex-1 flex-col items-center justify-center gap-2 p-4 text-center">
                <Camera className="size-6 text-neutral-400" aria-hidden />
                <p className="text-sm font-medium text-neutral-700">Sin foto de portada</p>
                <p className="text-xs text-neutral-600">La portada es la última foto «Después» de un trabajo terminado.</p>
                {puedeEditar ? (
                  <button
                    type="button"
                    onClick={subirFoto}
                    className="inline-flex h-10 items-center gap-1 rounded-xl bg-[#e30613] px-3 text-sm font-semibold text-white"
                  >
                    <Camera className="size-4" /> Subir foto
                  </button>
                ) : null}
              </div>
            )}
          </div>
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs text-neutral-500">Trabajos › Imagen</p>
                <h1 className="text-xl font-semibold">{portico.nombre}</h1>
                {portico.ubicacion ? <p className="text-sm text-neutral-600">{portico.ubicacion}</p> : null}
              </div>
              {puedeEditar ? (
                <button type="button" onClick={onEditarDatos} className="inline-flex h-10 items-center gap-1 rounded-xl border px-3 text-sm">
                  <Pencil className="size-4" /> Editar datos
                </button>
              ) : null}
            </div>
            <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              <Dato etiqueta="Medidas">{portico.medidas || "—"}</Dato>
              <Dato etiqueta="Instalado">{formatoFecha(portico.fechaInstalacion)}</Dato>
              <Dato etiqueta="Materiales" ancho>
                {portico.materiales || "—"}
              </Dato>
              {portico.notas ? (
                <Dato etiqueta="Notas" ancho>
                  {portico.notas}
                </Dato>
              ) : null}
            </dl>
            {puedeEditar ? (
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" onClick={onNueva} className="inline-flex h-11 items-center gap-1 rounded-xl bg-[#e30613] px-4 text-sm font-semibold text-white">
                  <Plus className="size-4" /> Registrar trabajo
                </button>
                <button
                  type="button"
                  onClick={() => onProgramar(null, hoy)}
                  className="inline-flex h-11 items-center gap-1 rounded-xl border px-4 text-sm"
                >
                  <CalendarPlus className="size-4" /> Programar mantención
                </button>
              </div>
            ) : (
              <p className="text-xs text-neutral-500">Solo usuarios con permiso de edición pueden registrar o cambiar trabajos.</p>
            )}
          </div>
        </div>
      </section>

      {atrasadas || vencidas ? (
        <p role="status" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {atrasadas ? `${atrasadas} trabajo${atrasadas === 1 ? "" : "s"} atrasado${atrasadas === 1 ? "" : "s"}` : ""}
          {atrasadas && vencidas ? " · " : ""}
          {vencidas ? `${vencidas} mantención${vencidas === 1 ? "" : "es"} vencida${vencidas === 1 ? "" : "s"} sin programar` : ""}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Próximas mantenciones */}
        <section className="rounded-xl border border-[#e6e3de] bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Próximas mantenciones</h2>
            {puedeEditar ? (
              <button type="button" onClick={onEditarFrecuencias} className="h-10 rounded-xl border px-3 text-sm">
                Editar frecuencias
              </button>
            ) : null}
          </div>
          <ul className="divide-y">
            {mantenciones.map((m) => (
              <li key={m.tipo} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{TIPO_PORTICO_LABEL[m.tipo]}</p>
                  <p className="text-xs text-neutral-500">
                    {m.frecuenciaMeses ? `Cada ${m.frecuenciaMeses} meses` : "Sin frecuencia"}
                    {" · Último: "}
                    {formatoFecha(m.ultima)}
                    {m.pendiente
                      ? ` · Programado: ${textoFechas(m.pendiente)}`
                      : m.proxima
                        ? ` · Próxima: ${formatoFecha(m.proxima)}`
                        : ""}
                  </p>
                </div>
                <PildoraMantencion estado={m.estado} />
                {m.pendiente ? (
                  <button type="button" onClick={() => onAbrir(m.pendiente!.id)} className="h-9 rounded-lg border px-3 text-xs font-medium">
                    Ver
                  </button>
                ) : puedeEditar && m.estado !== "sin_frecuencia" ? (
                  <button
                    type="button"
                    onClick={() => onProgramar(m.tipo, fechaSugerida(m, hoy))}
                    className="h-9 rounded-lg border px-3 text-xs font-medium"
                  >
                    Programar
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-neutral-500">Próxima = último trabajo terminado de ese tipo + su frecuencia.</p>
        </section>

        {/* Costos */}
        <section className="rounded-xl border border-[#e6e3de] bg-white p-4">
          <h2 className="mb-3 text-base font-semibold">Resumen de costos</h2>
          <div className="grid grid-cols-2 gap-3">
            <Indicador etiqueta="Total gastado" valor={formatoPesos(resumen.total)} detalle={`${resumen.terminados} trabajo${resumen.terminados === 1 ? "" : "s"} terminado${resumen.terminados === 1 ? "" : "s"}`} />
            <Indicador etiqueta="Estimado por hacer" valor={formatoPesos(resumen.estimadoPendiente)} detalle="Programado y en curso (no suma)" />
          </div>
          {resumen.total > 0 ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Desglose titulo="Por año" filas={resumen.porAnio.map((x) => [String(x.anio), x.monto])} />
              <Desglose titulo="Quién lo hizo" filas={resumen.porEjecutor.map((x) => [EJECUTOR_LABEL[x.ejecutor], x.monto])} />
              <Desglose titulo="Por tipo de trabajo" filas={resumen.porTipo.map((x) => [TIPO_PORTICO_LABEL[x.tipo], x.monto])} />
              <Desglose titulo="Por parte" filas={resumen.porParte.map((x) => [PARTE_PORTICO_LABEL[x.parte], x.monto])} />
            </div>
          ) : (
            <p className="mt-3 text-sm text-neutral-500">Aún no hay trabajos terminados con costo.</p>
          )}
          {resumen.terminadosSinRespaldo ? (
            <p className="mt-3 text-xs text-amber-700">
              {resumen.terminadosSinRespaldo} trabajo(s) terminado(s) sin factura, boleta ni mano de obra.
            </p>
          ) : null}
          <p className="mt-3 text-xs text-neutral-500">
            Montos netos. Solo suman los trabajos terminados (facturas + boletas + mano de obra anotada). Si un trabajo tiene varios tipos o partes, su costo se reparte en partes iguales. No se suma a los costos de Fachadas.
          </p>
        </section>
      </div>

      <CalendarioPortico eventos={eventos} hoy={hoy} onAbrir={onAbrir} />

      {/* Historial */}
      <section className="rounded-xl border border-[#e6e3de] bg-white p-4">
        <h2 className="mb-3 text-base font-semibold">Historial de intervenciones</h2>
        <p className="mb-3 flex items-start gap-2 rounded-lg border border-[#e6e3de] bg-[#faf9f7] px-3 py-2 text-sm text-neutral-700">
          <Camera className="mt-0.5 size-4 shrink-0 text-[#e30613]" aria-hidden />
          <span>
            <b>¿Dónde se suben las fotos?</b> Las fotos de <b>Antes</b> y <b>Después</b> van dentro de cada trabajo: tócalo en esta lista y, en
            «Fotos», usa «Tomar foto» o «Elegir varias fotos». La última foto «Después» de un trabajo terminado queda como portada.
          </span>
        </p>
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por parte">
          <Filtro activo={parte === null} onClick={() => setParte(null)}>
            Todas las partes
          </Filtro>
          {PARTES_PORTICO.map((p) => (
            <Filtro key={p} activo={parte === p} onClick={() => setParte(p)}>
              {PARTE_PORTICO_LABEL[p]}
            </Filtro>
          ))}
        </div>
        {lista.length === 0 ? (
          <p className="rounded-lg border border-dashed px-3 py-8 text-center text-sm text-neutral-500">
            {intervenciones.length === 0 ? "Aún no hay trabajos registrados." : "No hay trabajos en esta parte."}
          </p>
        ) : (
          <ul className="space-y-2">
            {lista.map((i) => {
              const situacion = situacionIntervencion(i, hoy);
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
                      situacion === "atrasada" ? "border-red-300 bg-red-50/40" : "border-neutral-200"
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
                        <span className="font-semibold">{textoTipos(i.tipos)}</span>
                        <PildoraSituacion situacion={situacion} />
                      </span>
                      <span className="block text-xs text-neutral-600">
                        {textoFechas(i)} · {textoPartes(i.partes)}
                      </span>
                      <span className="block text-xs text-neutral-500">
                        {EJECUTOR_LABEL[i.ejecutor]}
                        {i.proveedor ? ` · ${i.proveedor}` : ""}
                        {" · "}
                        {i.estado === "terminada"
                          ? formatoPesos(costo.real)
                          : costo.estimado
                            ? `${formatoPesos(costo.estimado)} estimado`
                            : "sin costo estimado"}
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
        )}
      </section>
    </div>
  );
}

function Dato({ etiqueta, ancho, children }: { etiqueta: string; ancho?: boolean; children: React.ReactNode }) {
  return (
    <div className={ancho ? "sm:col-span-2" : ""}>
      <dt className="text-xs text-neutral-500">{etiqueta}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Indicador({ etiqueta, valor, detalle }: { etiqueta: string; valor: string; detalle: string }) {
  return (
    <div className="rounded-lg bg-neutral-50 p-3">
      <p className="text-xs text-neutral-500">{etiqueta}</p>
      <p className="text-lg font-semibold">{valor}</p>
      <p className="text-xs text-neutral-500">{detalle}</p>
    </div>
  );
}

function Desglose({ titulo, filas }: { titulo: string; filas: [string, number][] }) {
  return (
    <div>
      <h3 className="mb-1 text-xs font-semibold uppercase text-neutral-500">{titulo}</h3>
      <ul className="space-y-0.5 text-sm">
        {filas.map(([nombre, monto]) => (
          <li key={nombre} className="flex justify-between gap-2">
            <span className="truncate">{nombre}</span>
            <span className="tabular-nums">{formatoPesos(monto)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Filtro({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={`min-h-9 rounded-full border px-3 text-xs ${activo ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white"}`}
    >
      {children}
    </button>
  );
}
