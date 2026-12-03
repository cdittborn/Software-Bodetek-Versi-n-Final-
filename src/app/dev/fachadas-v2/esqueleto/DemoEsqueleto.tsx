"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { VariantePlano } from "@/components/fachadas/plano/PlanoFachadas";
import { hoyIsoChile } from "@/lib/fachadas/ficha";
import type { EstadoPlano } from "@/lib/fachadas/plano";
import { FACHADAS_DEL_PLANO } from "@/app/dev/fachadas-v2/esqueleto/fachadasDelPlano";
import { ejemploDemo, eventosCalendario } from "@/lib/fachadas/vista/calendario";
import { ejemploCompletoDemo } from "@/app/dev/fachadas-v2/esqueleto/ejemploCompleto";
import {
  DialogoDocumento,
  DialogoEvaluar,
  DialogoHecha,
  DialogoIntervencion,
  textoIntervencion,
  type DatosDocumento,
  type ModoIntervencion,
} from "@/components/fachadas/vista/Formularios";
import { CATEGORIA_DOCUMENTO_FACHADA_LABEL, TIPO_DOCUMENTO_FACHADA_LABEL } from "@/lib/fachadas/indicadores";
import { FichaFachada } from "@/components/fachadas/vista/FichaFachada";
import { VistaPrincipal } from "@/components/fachadas/vista/VistaPrincipal";
import {
  estadoFachadaDemo,
  indicadoresDemo,
  nombreFachada,
  type ArchivoDemo,
  type DocumentoDemo,
  type EvaluacionDemo,
  type IntervencionDemo,
  type MomentoArchivo,
} from "@/lib/fachadas/vista/logica";

type Rol = "gerencia" | "otro";
type Ejemplo = "simple" | "completo";

let contador = 0;
function nuevoId(prefijo: string): string {
  contador += 1;
  return `${prefijo}-${Date.now()}-${contador}`;
}

function codigoDesdeHash(): string | null {
  const codigo = decodeURIComponent(window.location.hash.replace(/^#/, ""));
  return FACHADAS_DEL_PLANO.some((f) => f.codigo === codigo) ? codigo : null;
}

/**
 * Esqueleto de Fachadas: parte vacío (69 fachadas "Sin evaluar") y se llena a mano.
 * Nada se guarda en la base: todo vive en esta pestaña y se borra al recargar.
 */
export function DemoEsqueleto() {
  const [hoy] = useState(() => hoyIsoChile());
  const [rol, setRol] = useState<Rol>("gerencia");
  const [variante, setVariante] = useState<VariantePlano>("completo");
  const [abierta, setAbierta] = useState<string | null>(null);
  const [intervenciones, setIntervenciones] = useState<IntervencionDemo[]>([]);
  const [evaluaciones, setEvaluaciones] = useState<Record<string, EvaluacionDemo>>({});
  const [archivos, setArchivos] = useState<ArchivoDemo[]>([]);
  const [documentos, setDocumentos] = useState<DocumentoDemo[]>([]);
  const [dialogoIntervencion, setDialogoIntervencion] = useState<ModoIntervencion | null>(null);
  const [dialogoEvaluar, setDialogoEvaluar] = useState(false);
  const [porMarcarHecha, setPorMarcarHecha] = useState<IntervencionDemo | null>(null);
  const [dialogoDocumento, setDialogoDocumento] = useState(false);
  const [ejemplo, setEjemplo] = useState<Ejemplo | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const aplicar = () => setVariante(media.matches ? "completo" : "movil");
    aplicar();
    media.addEventListener("change", aplicar);
    return () => media.removeEventListener("change", aplicar);
  }, []);

  // La ficha abierta va en el #código de la dirección: así funciona el botón "Atrás".
  useEffect(() => {
    const sincronizar = () => setAbierta(codigoDesdeHash());
    sincronizar();
    window.addEventListener("hashchange", sincronizar);
    return () => window.removeEventListener("hashchange", sincronizar);
  }, []);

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
    for (const f of FACHADAS_DEL_PLANO) {
      estados[f.codigo] = estadoFachadaDemo(f, intervenciones, evaluaciones[f.codigo] ?? null, hoy);
    }
    return estados;
  }, [intervenciones, evaluaciones, hoy]);

  const indicadores = useMemo(
    () => indicadoresDemo(FACHADAS_DEL_PLANO, intervenciones, evaluaciones, hoy),
    [intervenciones, evaluaciones, hoy],
  );

  const eventos = useMemo(
    () => eventosCalendario(intervenciones, hoy),
    [intervenciones, hoy],
  );

  /** Cada ejemplo reemplaza todo lo que había en la pestaña. */
  function cargarEjemplo() {
    const datos = ejemploDemo(hoy);
    setIntervenciones(datos.intervenciones.map((i) => ({ ...i, id: nuevoId("ej") })));
    setEvaluaciones(datos.evaluaciones);
    setArchivos([]);
    setDocumentos([]);
    setEjemplo("simple");
  }

  function cargarEjemploCompleto() {
    const datos = ejemploCompletoDemo(hoy);
    setIntervenciones(datos.intervenciones);
    setEvaluaciones(datos.evaluaciones);
    setArchivos(datos.archivos);
    // Documentos de texto simple, creados en el navegador (no son archivos reales).
    setDocumentos(
      datos.documentos.map((d) => ({
        id: d.id,
        codigo: d.codigo,
        nombre: d.nombre,
        fecha: d.fecha,
        url: URL.createObjectURL(new Blob([d.texto], { type: "text/plain;charset=utf-8" })),
      })),
    );
    setEjemplo("completo");
  }

  const fachada = abierta ? FACHADAS_DEL_PLANO.find((f) => f.codigo === abierta) ?? null : null;
  const puedeEditar = rol === "gerencia";

  function subirArchivos(codigo: string, momento: MomentoArchivo, files: File[]) {
    const nuevos = files
      .filter((file) => file.type.startsWith("image/") || file.type.startsWith("video/"))
      .map((file) => ({
        id: nuevoId("archivo"),
        codigo,
        momento,
        nombre: file.name,
        url: URL.createObjectURL(file),
        esVideo: file.type.startsWith("video/"),
      }));
    setArchivos((actual) => [...actual, ...nuevos]);
  }

  function subirDocumento(codigo: string, datos: DatosDocumento) {
    const intervencion = intervenciones.find((i) => i.id === datos.intervencionId);
    setDocumentos((actual) => [
      ...actual,
      {
        id: nuevoId("doc"),
        codigo,
        nombre: datos.archivo.name,
        url: URL.createObjectURL(datos.archivo),
        fecha: hoy,
        detalle: `${TIPO_DOCUMENTO_FACHADA_LABEL[datos.tipoDocumento]} · ${CATEGORIA_DOCUMENTO_FACHADA_LABEL[datos.categoria]}${
          intervencion ? ` · ${textoIntervencion(intervencion)}` : ""
        }`,
      },
    ]);
  }

  return (
    <main className="fachadas-scope min-h-dvh w-full min-w-0 bg-[#f6f7f8] text-neutral-900">
      {ejemplo ? (
        <div role="status" className="border-b border-amber-300 bg-amber-100 px-4 py-2 text-sm text-amber-950">
          <strong>Datos de ejemplo inventados.</strong> No son reales ni se guardan en la base: se borran al recargar la
          página. Los m² son estimados.
        </div>
      ) : (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          <strong>Demo de prueba.</strong> Nada se guarda en la base: lo que llenes se borra al recargar la página. Los m²
          son estimados.
        </div>
      )}
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-neutral-500">Imagen › Fachadas</p>
            {fachada ? null : <h1 className="text-2xl font-semibold">Fachadas</h1>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={cargarEjemplo}
              aria-pressed={ejemplo === "simple"}
              title="Reemplaza todo por 4 intervenciones y 1 vencimiento de prueba. Se borran al recargar."
              className="min-h-11 rounded-md border border-dashed border-amber-400 bg-amber-50 px-4 text-sm font-medium text-amber-900 aria-pressed:bg-amber-200"
            >
              Cargar ejemplo
            </button>
            <button
              type="button"
              onClick={cargarEjemploCompleto}
              aria-pressed={ejemplo === "completo"}
              title="Reemplaza todo por datos inventados para las 69 fachadas. Se borran al recargar."
              className="min-h-11 rounded-md border border-dashed border-amber-400 bg-amber-50 px-4 text-sm font-medium text-amber-900 aria-pressed:bg-amber-200"
            >
              Cargar ejemplo completo
            </button>
            <label className="flex items-center gap-2 text-sm">
              Ver como
              <select
                value={rol}
                onChange={(e) => setRol(e.target.value as Rol)}
                className="h-11 rounded-md border border-neutral-300 bg-white px-3"
              >
                <option value="gerencia">Gerencia (puede editar)</option>
                <option value="otro">Otro usuario (solo mirar)</option>
              </select>
            </label>
          </div>
        </div>

        {fachada ? (
          <FichaFachada
            key={fachada.codigo}
            fachada={fachada}
            estado={estadosPorCodigo[fachada.codigo] ?? "sin_evaluar"}
            hoy={hoy}
            puedeEditar={puedeEditar}
            intervenciones={intervenciones.filter((i) => i.codigo === fachada.codigo)}
            evaluacion={evaluaciones[fachada.codigo] ?? null}
            archivos={archivos.filter((a) => a.codigo === fachada.codigo)}
            documentos={documentos.filter((d) => d.codigo === fachada.codigo)}
            onVolver={volver}
            onRegistrar={() => setDialogoIntervencion("registrar")}
            onProgramar={() => setDialogoIntervencion("programar")}
            onEvaluar={() => setDialogoEvaluar(true)}
            onMarcarHecha={setPorMarcarHecha}
            onSubirArchivos={(momento, files) => subirArchivos(fachada.codigo, momento, files)}
            onSubirDocumento={() => setDialogoDocumento(true)}
          />
        ) : (
          <VistaPrincipal
            fachadas={FACHADAS_DEL_PLANO}
            variante={variante}
            estadosPorCodigo={estadosPorCodigo}
            indicadores={indicadores}
            eventos={eventos}
            hoy={hoy}
            onAbrirFicha={abrirFicha}
          />
        )}
      </div>

      {fachada && puedeEditar ? (
        <>
          <DialogoIntervencion
            abierto={dialogoIntervencion != null}
            modo={dialogoIntervencion ?? "registrar"}
            nombreFachada={`${fachada.codigo} · ${nombreFachada(fachada)}`}
            hoy={hoy}
            onCerrar={() => setDialogoIntervencion(null)}
            onGuardar={(datos) => {
              const origen = dialogoIntervencion === "programar" ? "programada" : "registrada";
              setIntervenciones((actual) => [
                ...actual,
                { ...datos, id: nuevoId("int"), codigo: fachada.codigo, origen, hecha: false },
              ]);
              setDialogoIntervencion(null);
            }}
          />
          <DialogoDocumento
            abierto={dialogoDocumento}
            nombreFachada={`${fachada.codigo} · ${nombreFachada(fachada)}`}
            intervenciones={intervenciones.filter((i) => i.codigo === fachada.codigo)}
            onCerrar={() => setDialogoDocumento(false)}
            onGuardar={(datos) => {
              subirDocumento(fachada.codigo, datos);
              setDialogoDocumento(false);
            }}
          />
          <DialogoHecha
            intervencion={porMarcarHecha}
            nombreFachada={`${fachada.codigo} · ${nombreFachada(fachada)}`}
            hoy={hoy}
            onCerrar={() => setPorMarcarHecha(null)}
            onGuardar={(datos) => {
              const id = porMarcarHecha?.id;
              setIntervenciones((actual) =>
                actual.map((i) =>
                  i.id === id
                    ? {
                        ...i,
                        ...datos,
                        hecha: true,
                        fechaInicio: i.fechaInicio > datos.fechaTermino ? datos.fechaTermino : i.fechaInicio,
                      }
                    : i,
                ),
              );
              setPorMarcarHecha(null);
            }}
          />
          <DialogoEvaluar
            abierto={dialogoEvaluar}
            nombreFachada={`${fachada.codigo} · ${nombreFachada(fachada)}`}
            hoy={hoy}
            actual={evaluaciones[fachada.codigo] ?? null}
            onCerrar={() => setDialogoEvaluar(false)}
            onGuardar={(datos) => {
              setEvaluaciones((actual) => ({ ...actual, [fachada.codigo]: datos }));
              setDialogoEvaluar(false);
            }}
          />
        </>
      ) : null}
    </main>
  );
}
