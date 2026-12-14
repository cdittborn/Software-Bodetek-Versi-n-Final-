"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { VariantePlano } from "@/components/fachadas/plano/PlanoFachadas";
import type { EstadoPlano } from "@/lib/fachadas/plano";
import { eventosCalendario } from "@/lib/fachadas/vista/calendario";
import {
  DialogoDatosFachada,
  DialogoElegirFachada,
  DialogoEmpresas,
  DialogoEvaluar,
  DialogoHecha,
  DialogoIntervencion,
  type ModoIntervencion,
} from "@/components/fachadas/vista/Formularios";
import { FichaFachada } from "@/components/fachadas/vista/FichaFachada";
import {
  DialogoDocumentoCosto,
  DialogoFrecuencias,
  DialogoPintura,
  DialogoProveedorBloque,
  type ContextoDocumento,
  type ContextoProveedor,
} from "@/components/fachadas/vista/FormulariosCostos";
import { CATEGORIAS_BLOQUE } from "@/lib/fachadas/vista/costos";
import { VistaPrincipal } from "@/components/fachadas/vista/VistaPrincipal";
import { FilaCostosPrincipal } from "@/components/fachadas/vista/costos/FilaCostosPrincipal";
import {
  avisoBorrarIntervencion,
  documentosEfectivos,
  opcionesRemuneracion,
  partesRecibidas,
  textoRepartoDocumento,
} from "@/lib/fachadas/vista/planillaCostos";
import {
  estadoFachadaDemo,
  indicadoresDemo,
  nombreFachada,
  proximaMasCercana,
  proximasFachada,
  type IntervencionDemo,
  type ProximaVista,
} from "@/lib/fachadas/vista/logica";
import type { DatosFachadasVista } from "@/lib/fachadas/vista/real";
import {
  agregarPintura,
  borrarArchivo,
  borrarDocumentoCosto,
  borrarIntervencion,
  borrarPintura,
  editarDocumentoCosto,
  editarIntervencion,
  guardarDatosFachada,
  guardarFrecuencias,
  guardarProveedorBloque,
  guardarEmpresasUsuarias,
  guardarEvaluacion,
  moverArchivo,
  marcarIntervencionHecha,
  registrarIntervencion,
  subirDocumentoCosto,
  subirFotosYVideos,
} from "@/lib/fachadas/vista/guardarReal";

const TITULO_MODO: Record<ModoIntervencion, string> = {
  registrar: "Registrar intervención",
  programar: "Programar intervención",
};

/**
 * Imagen › Fachadas conectada a la base.
 * La ficha abierta va en el #código de la dirección (F-01…F-69): así funciona el botón "Atrás".
 * Después de cada guardado se vuelven a leer los datos del servidor.
 */
export function FachadasVistaReal({
  datos,
  hoy,
  titulo,
  subtitulo,
  puedeEditar,
  puedeBorrar,
  puedeEditarEmpresas,
  orientacionDisponible,
  fase2Disponible,
  hrefReporte,
  hrefCostos,
  verRemuneracion = false,
}: {
  datos: DatosFachadasVista;
  hoy: string;
  titulo: string;
  subtitulo: string;
  puedeEditar: boolean;
  /** Borrar intervenciones, fotos y videos: Gerente General y Administrador. */
  puedeBorrar: boolean;
  /** Empresa usuaria (se guarda en Recintos): Gerente General y Administrador, como en Recintos. */
  puedeEditarEmpresas: boolean;
  /** false si el SQL de orientación (20261207120000) todavía no está aplicado. */
  orientacionDisponible: boolean;
  /** false si el SQL de la fase 2 (20261208120000) todavía no está aplicado: sin pintura ni frecuencia de hojalatería. */
  fase2Disponible: boolean;
  /** Base de los reportes (…/reporte). Sin esto no se muestran los botones de reporte. */
  hrefReporte?: string;
  /** Página "Costos de Fachadas". */
  hrefCostos?: string;
  /** Remuneración Bodetek en la fila de Costos: Gerente General y Administrador. */
  verRemuneracion?: boolean;
}) {
  const router = useRouter();
  const [actualizando, startTransition] = useTransition();
  const [variante, setVariante] = useState<VariantePlano>("completo");
  const [abierta, setAbierta] = useState<string | null>(null);
  const [elegir, setElegir] = useState<ModoIntervencion | null>(null);
  const [intervencion, setIntervencion] = useState<{ codigo: string; modo: ModoIntervencion } | null>(null);
  const [editarIntervencionDe, setEditarIntervencionDe] = useState<IntervencionDemo | null>(null);
  const [evaluar, setEvaluar] = useState<string | null>(null);
  const [porMarcarHecha, setPorMarcarHecha] = useState<IntervencionDemo | null>(null);
  /** Documento por subir o corregir: fachada (código) + intervención, bloque o documento. */
  const [documento, setDocumento] = useState<({ codigo: string } & ContextoDocumento) | null>(null);
  const [proveedorBloque, setProveedorBloque] = useState<ContextoProveedor | null>(null);
  const [pinturaDe, setPinturaDe] = useState<IntervencionDemo | null>(null);
  const [editarFrecuencias, setEditarFrecuencias] = useState<string | null>(null);
  const [editarDatos, setEditarDatos] = useState<string | null>(null);
  const [editarEmpresas, setEditarEmpresas] = useState<string | null>(null);

  const { fachadas, intervenciones, evaluaciones, archivos, documentos, documentosCosto, pinturas, proveedores } = datos;
  const repartos = useMemo(() => datos.repartos ?? [], [datos.repartos]);
  const remuneraciones = useMemo(() => datos.remuneraciones ?? [], [datos.remuneraciones]);
  const horas = useMemo(() => datos.horas ?? [], [datos.horas]);
  const maestros = useMemo(() => datos.maestros ?? [], [datos.maestros]);
  /** Lo que usa la fila de Costos (mismos datos y reglas que la página Costos). */
  const datosCostos = useMemo(
    () => ({ fachadas, intervenciones, documentosCosto, repartos, remuneraciones, horas, maestros }),
    [fachadas, intervenciones, documentosCosto, repartos, remuneraciones, horas, maestros],
  );
  const nombreProveedorCostos = useMemo(() => {
    const porId = new Map(proveedores.map((p) => [p.id, p.nombre]));
    return (id: string | null) => (id ? (porId.get(id) ?? null) : null);
  }, [proveedores]);
  /** Documentos con los repartos aplicados: cada factura repartida cuenta en cada intervención según su parte. */
  const efectivos = useMemo(() => documentosEfectivos(documentosCosto, repartos), [documentosCosto, repartos]);
  // Remuneración Bodetek (Maestros Bodetek): real por horas o estimada; solo Gerente General y Administrador.
  const rem = useMemo(
    () => opcionesRemuneracion({ remuneraciones, horas, intervenciones, maestros }, verRemuneracion),
    [remuneraciones, horas, intervenciones, maestros, verRemuneracion],
  );
  const codigoDe = useCallback(
    (id: string) => intervenciones.find((i) => i.id === id)?.codigo ?? "otra fachada",
    [intervenciones],
  );
  const avisoBorrar = (i: IntervencionDemo) =>
    avisoBorrarIntervencion(i.id, documentosCosto, repartos, horas, remuneraciones, codigoDe);
  const nombreProveedor = useMemo(() => {
    const porId = new Map(proveedores.map((p) => [p.id, p.nombre]));
    return (id: string | null) => (id ? (porId.get(id) ?? null) : null);
  }, [proveedores]);
  const porCodigo = useMemo(() => new Map(fachadas.map((f) => [f.codigo, f])), [fachadas]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const aplicar = () => setVariante(media.matches ? "completo" : "movil");
    aplicar();
    media.addEventListener("change", aplicar);
    return () => media.removeEventListener("change", aplicar);
  }, []);

  useEffect(() => {
    const sincronizar = () => {
      const codigo = decodeURIComponent(window.location.hash.replace(/^#/, ""));
      setAbierta(porCodigo.has(codigo) ? codigo : null);
    };
    sincronizar();
    window.addEventListener("hashchange", sincronizar);
    return () => window.removeEventListener("hashchange", sincronizar);
  }, [porCodigo]);

  const abrirFicha = useCallback((codigo: string) => {
    window.location.hash = codigo;
    window.scrollTo({ top: 0 });
  }, []);

  const volver = useCallback(() => {
    if (window.location.hash) window.history.back();
    else setAbierta(null);
  }, []);

  const estadosPorCodigo = useMemo(() => {
    const estados: Record<string, EstadoPlano> = {};
    for (const f of fachadas) {
      estados[f.codigo] = estadoFachadaDemo(f, intervenciones, evaluaciones[f.codigo] ?? null, hoy);
    }
    return estados;
  }, [fachadas, intervenciones, evaluaciones, hoy]);

  const indicadores = useMemo(
    () => indicadoresDemo(fachadas, intervenciones, evaluaciones, hoy, efectivos, rem),
    [fachadas, intervenciones, evaluaciones, hoy, efectivos, rem],
  );
  const proximaPorCodigo = useMemo(() => {
    const out: Record<string, ProximaVista | null> = {};
    for (const f of fachadas) {
      const propias = intervenciones.filter((i) => i.codigo === f.codigo);
      out[f.codigo] = proximaMasCercana(proximasFachada(f, propias, evaluaciones[f.codigo] ?? null, hoy));
    }
    return out;
  }, [fachadas, intervenciones, evaluaciones, hoy]);
  const eventos = useMemo(() => eventosCalendario(intervenciones, hoy), [intervenciones, hoy]);

  /** Guarda, vuelve a leer la base y avisa. Si falla, el error sube al formulario. */
  async function guardarYRefrescar(accion: () => Promise<void>, aviso: string) {
    await accion();
    startTransition(() => router.refresh());
    toast.success(aviso);
  }

  const fachada = abierta ? (porCodigo.get(abierta) ?? null) : null;
  const fachadaDialogo = intervencion ? porCodigo.get(intervencion.codigo) : null;
  const fachadaEvaluar = evaluar ? porCodigo.get(evaluar) : null;
  const fachadaDocumento = documento ? porCodigo.get(documento.codigo) : null;
  const fachadaFrecuencias = editarFrecuencias ? (porCodigo.get(editarFrecuencias) ?? null) : null;
  const tiposDe = (intervencionId: string) => intervenciones.find((i) => i.id === intervencionId)?.tipos ?? [];
  const fachadaDatos = editarDatos ? (porCodigo.get(editarDatos) ?? null) : null;
  const fachadaEmpresas = editarEmpresas ? (porCodigo.get(editarEmpresas) ?? null) : null;
  const nombreCompleto = (codigo: string) => {
    const f = porCodigo.get(codigo);
    return f ? `${f.codigo} · ${nombreFachada(f)}` : codigo;
  };

  const botonReporte =
    hrefReporte || hrefCostos ? (
      <>
        {hrefReporte ? (
          <Link
            href={hrefReporte}
            className="inline-flex min-h-11 items-center rounded-md border border-neutral-300 bg-white px-4 text-sm"
          >
            Reporte general
          </Link>
        ) : null}
        {hrefCostos ? (
          <Link
            href={hrefCostos}
            className="inline-flex min-h-11 items-center rounded-md border border-neutral-300 bg-white px-4 text-sm"
          >
            Costos
          </Link>
        ) : null}
      </>
    ) : null;

  const acciones = puedeEditar ? (
    <>
      {botonReporte}
      <button
        type="button"
        onClick={() => setElegir("registrar")}
        className="min-h-11 rounded-md bg-[#e30613] px-4 text-sm font-medium text-white"
      >
        Registrar intervención
      </button>
      <button
        type="button"
        onClick={() => setElegir("programar")}
        className="min-h-11 rounded-md border border-neutral-300 bg-white px-4 text-sm"
      >
        Programar intervención
      </button>
    </>
  ) : (
    botonReporte
  );

  return (
    <main className="fachadas-scope min-h-dvh w-full min-w-0 bg-[#f6f7f8] text-neutral-900">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-neutral-500">
              {subtitulo} › {titulo}
            </p>
            {fachada ? null : <h1 className="text-2xl font-semibold">{titulo}</h1>}
          </div>
          {actualizando ? (
            <p role="status" className="text-xs text-neutral-500">
              Actualizando…
            </p>
          ) : null}
        </div>

        {fachada ? (
          <FichaFachada
            key={fachada.codigo}
            fachada={fachada}
            hrefReporte={hrefReporte ? `${hrefReporte}/${encodeURIComponent(fachada.codigo)}` : undefined}
            estado={estadosPorCodigo[fachada.codigo] ?? "sin_evaluar"}
            hoy={hoy}
            puedeEditar={puedeEditar}
            intervenciones={intervenciones.filter((i) => i.codigo === fachada.codigo)}
            evaluacion={evaluaciones[fachada.codigo] ?? null}
            archivos={archivos.filter((a) => a.codigo === fachada.codigo)}
            documentos={documentos.filter((d) => d.codigo === fachada.codigo)}
            onVolver={volver}
            onRegistrar={() => setIntervencion({ codigo: fachada.codigo, modo: "registrar" })}
            onProgramar={() => setIntervencion({ codigo: fachada.codigo, modo: "programar" })}
            onEvaluar={() => setEvaluar(fachada.codigo)}
            onMarcarHecha={setPorMarcarHecha}
            onSubirArchivos={(momento, files) =>
              guardarYRefrescar(
                () => subirFotosYVideos(fachada.id as string, momento, files),
                files.length === 1 ? "Archivo subido" : `${files.length} archivos subidos`,
              )
            }
            onSubirDocumento={() => setDocumento({ codigo: fachada.codigo })}
            onBorrarIntervencion={
              puedeBorrar
                ? (i) =>
                    guardarYRefrescar(
                      () => borrarIntervencion(i.id, avisoBorrar(i).documentosConReparto),
                      "Intervención borrada",
                    )
                : undefined
            }
            onEditarIntervencion={puedeEditar ? setEditarIntervencionDe : undefined}
            onBorrarDocumento={
              puedeBorrar ? (id) => guardarYRefrescar(() => borrarDocumentoCosto(id), "Documento borrado") : undefined
            }
            onEditarDatos={puedeEditar ? () => setEditarDatos(fachada.codigo) : undefined}
            onEditarEmpresas={puedeEditarEmpresas ? () => setEditarEmpresas(fachada.codigo) : undefined}
            onMoverArchivo={
              puedeEditar
                ? (a, momento) =>
                    guardarYRefrescar(
                      () => moverArchivo(a.id, momento),
                      momento === "despues" ? "Movido a «Después»" : "Movido a «Antes»",
                    )
                : undefined
            }
            onBorrarArchivo={
              puedeBorrar ? (a) => guardarYRefrescar(() => borrarArchivo(a.id), "Archivo borrado") : undefined
            }
            costos={{
              documentos: documentosCosto.filter((d) =>
                intervenciones.some((i) => i.id === d.intervencionId && i.codigo === fachada.codigo),
              ),
              pinturas,
              pinturaDisponible: fase2Disponible,
              nombreProveedor,
              onSubirDocumento: puedeEditar
                ? (i, bloque) =>
                    setDocumento({ codigo: fachada.codigo, intervencionId: i.id, categoria: CATEGORIAS_BLOQUE[bloque][0] })
                : undefined,
              onEditarDocumento: puedeEditar ? (d) => setDocumento({ codigo: fachada.codigo, documento: d }) : undefined,
              onBorrarDocumento: puedeBorrar
                ? (d) => guardarYRefrescar(() => borrarDocumentoCosto(d.id), "Documento borrado")
                : undefined,
              onCambiarProveedor: puedeEditar
                ? (i, bloque, proveedorId) => setProveedorBloque({ intervencion: i, bloque, proveedorId })
                : undefined,
              onAgregarPintura: puedeEditar && fase2Disponible ? setPinturaDe : undefined,
              onBorrarPintura: puedeBorrar
                ? (p) => guardarYRefrescar(() => borrarPintura(p.id), "Pintura borrada")
                : undefined,
              onEditarFrecuencias: puedeEditar ? () => setEditarFrecuencias(fachada.codigo) : undefined,
              documentosEfectivos: efectivos,
              rem,
              textoReparto: (d) => textoRepartoDocumento(d, repartos, codigoDe),
              recibidas: (id) => partesRecibidas(id, documentosCosto, repartos),
              codigoDe,
              avisoBorrar,
            }}
          />
        ) : (
          <VistaPrincipal
            fachadas={fachadas}
            acciones={acciones}
            variante={variante}
            estadosPorCodigo={estadosPorCodigo}
            indicadores={indicadores}
            eventos={eventos}
            hoy={hoy}
            onAbrirFicha={abrirFicha}
            proximaPorCodigo={proximaPorCodigo}
            costos={
              <FilaCostosPrincipal
                datos={datosCostos}
                hoy={hoy}
                verRemuneracion={verRemuneracion}
                nombreProveedor={nombreProveedorCostos}
                hrefCostos={hrefCostos}
              />
            }
          />
        )}
      </div>

      {puedeEditar ? (
        <>
          <DialogoElegirFachada
            abierto={elegir != null}
            titulo={elegir ? TITULO_MODO[elegir] : ""}
            fachadas={fachadas}
            onCerrar={() => setElegir(null)}
            onElegir={(codigo) => {
              const modo = elegir ?? "registrar";
              setElegir(null);
              setIntervencion({ codigo, modo });
            }}
          />
          <DialogoIntervencion
            abierto={editarIntervencionDe != null}
            modo="registrar"
            nombreFachada={editarIntervencionDe ? nombreCompleto(editarIntervencionDe.codigo) : ""}
            hoy={hoy}
            edicion={editarIntervencionDe ? { intervencion: editarIntervencionDe, puedeQuitarTipos: puedeBorrar } : null}
            onCerrar={() => setEditarIntervencionDe(null)}
            onGuardar={async (datosForm, estado) => {
              if (!editarIntervencionDe || !estado) return;
              const actual = editarIntervencionDe;
              await guardarYRefrescar(
                () => editarIntervencion({ id: actual.id, datos: datosForm, estado, tiposAntes: actual.tipos }),
                "Intervención actualizada",
              );
              setEditarIntervencionDe(null);
            }}
          />
          <DialogoIntervencion
            abierto={intervencion != null}
            modo={intervencion?.modo ?? "registrar"}
            nombreFachada={intervencion ? nombreCompleto(intervencion.codigo) : ""}
            hoy={hoy}
            onCerrar={() => setIntervencion(null)}
            onGuardar={async (datosForm) => {
              if (!intervencion || !fachadaDialogo?.id) return;
              const modo = intervencion.modo;
              await guardarYRefrescar(
                () => registrarIntervencion({ fachadaId: fachadaDialogo.id as string, modo, datos: datosForm, hoy }),
                modo === "programar" ? "Intervención programada" : "Intervención registrada",
              );
              setIntervencion(null);
            }}
          />
          <DialogoEvaluar
            abierto={evaluar != null}
            nombreFachada={evaluar ? nombreCompleto(evaluar) : ""}
            hoy={hoy}
            actual={evaluar ? (evaluaciones[evaluar] ?? null) : null}
            onCerrar={() => setEvaluar(null)}
            onGuardar={async (datosForm) => {
              if (!fachadaEvaluar?.id) return;
              await guardarYRefrescar(
                () => guardarEvaluacion(fachadaEvaluar.id as string, datosForm),
                "Evaluación guardada",
              );
              setEvaluar(null);
            }}
          />
          <DialogoHecha
            intervencion={porMarcarHecha}
            nombreFachada={porMarcarHecha ? nombreCompleto(porMarcarHecha.codigo) : ""}
            hoy={hoy}
            onCerrar={() => setPorMarcarHecha(null)}
            onGuardar={async (datosForm) => {
              const actual = porMarcarHecha;
              if (!actual) return;
              await guardarYRefrescar(
                () => marcarIntervencionHecha({ id: actual.id, fechaInicio: actual.fechaInicio, ...datosForm }),
                "Intervención marcada como hecha",
              );
              setPorMarcarHecha(null);
            }}
          />
          <DialogoDatosFachada
            fachada={fachadaDatos}
            orientacionDisponible={orientacionDisponible}
            onCerrar={() => setEditarDatos(null)}
            onGuardar={async (datosForm) => {
              if (!fachadaDatos?.id) return;
              await guardarYRefrescar(
                () =>
                  guardarDatosFachada({
                    fachadaId: fachadaDatos.id as string,
                    ...datosForm,
                    orientacionDisponible,
                  }),
                "Datos guardados",
              );
              setEditarDatos(null);
            }}
          />
          <DialogoDocumentoCosto
            contexto={documento}
            nombreFachada={documento ? nombreCompleto(documento.codigo) : ""}
            intervenciones={documento ? intervenciones.filter((i) => i.codigo === documento.codigo) : []}
            proveedores={proveedores}
            hoy={hoy}
            conNota={datos.notaDocumentos === true}
            conHojalateriaTipo={datos.hojalateriaTipoDisponible === true}
            onCerrar={() => setDocumento(null)}
            onGuardar={async (datosForm) => {
              if (!fachadaDocumento?.id || !documento) return;
              const fachadaId = fachadaDocumento.id as string;
              const tipos = tiposDe(datosForm.intervencionId);
              const existente = documento.documento;
              await guardarYRefrescar(
                () =>
                  existente
                    ? editarDocumentoCosto({ id: existente.id, fachadaId, tipos, datos: datosForm })
                    : subirDocumentoCosto({ fachadaId, tipos, datos: datosForm }),
                existente ? "Documento guardado" : "Documento subido",
              );
              setDocumento(null);
            }}
          />
          <DialogoProveedorBloque
            contexto={proveedorBloque}
            proveedores={proveedores}
            onCerrar={() => setProveedorBloque(null)}
            onGuardar={async (eleccion) => {
              const actual = proveedorBloque;
              if (!actual) return;
              await guardarYRefrescar(
                () =>
                  guardarProveedorBloque({
                    intervencionId: actual.intervencion.id,
                    bloque: actual.bloque,
                    tipos: actual.intervencion.tipos,
                    eleccion,
                  }),
                "Proveedor guardado",
              );
              setProveedorBloque(null);
            }}
          />
          <DialogoPintura
            intervencion={pinturaDe}
            onCerrar={() => setPinturaDe(null)}
            onGuardar={async (datosForm) => {
              const actual = pinturaDe;
              if (!actual) return;
              await guardarYRefrescar(() => agregarPintura(actual.id, datosForm), "Pintura agregada");
              setPinturaDe(null);
            }}
          />
          <DialogoFrecuencias
            fachada={fachadaFrecuencias}
            nombreFachada={editarFrecuencias ? nombreCompleto(editarFrecuencias) : ""}
            fase2Disponible={fase2Disponible}
            onCerrar={() => setEditarFrecuencias(null)}
            onGuardar={async (datosForm) => {
              if (!fachadaFrecuencias?.id) return;
              await guardarYRefrescar(
                () => guardarFrecuencias({ fachadaId: fachadaFrecuencias.id as string, ...datosForm, fase2Disponible }),
                "Frecuencias guardadas",
              );
              setEditarFrecuencias(null);
            }}
          />
        </>
      ) : null}
      {puedeEditarEmpresas ? (
        <DialogoEmpresas
          fachada={fachadaEmpresas}
          onCerrar={() => setEditarEmpresas(null)}
          onGuardar={async (cambios) => {
            await guardarYRefrescar(() => guardarEmpresasUsuarias(cambios), "Empresa usuaria guardada");
            setEditarEmpresas(null);
          }}
        />
      ) : null}
    </main>
  );
}
