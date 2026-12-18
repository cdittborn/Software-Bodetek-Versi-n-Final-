"use client";

import { useEffect, useState } from "react";
import { DetalleIntervencion } from "@/components/portico/DetalleIntervencion";
import { FichaPortico } from "@/components/portico/FichaPortico";
import {
  DialogoDatosPortico,
  DialogoDocumento,
  DialogoFrecuencias,
  DialogoIntervencion,
  intervencionVacia,
  type InicioIntervencion,
} from "@/components/portico/Formularios";
import { hoyIsoChile } from "@/lib/fachadas/ficha";
import { ejemploPortico, PORTICO_VACIO, type DatosPortico } from "@/lib/portico/ejemplo";
import { cambiarMomento, moverFoto, TIPO_PORTICO_LABEL, type DocumentoPortico } from "@/lib/portico/logica";

let contador = 0;
function nuevoId(prefijo: string): string {
  contador += 1;
  return `${prefijo}-${Date.now()}-${contador}`;
}

const PROVEEDORES_EJEMPLO = [
  "Pinturas del Sur (ejemplo)",
  "Electro Norte (ejemplo)",
  "Portones Express (ejemplo)",
  "Letreros Andes (ejemplo)",
];

const VACIO: DatosPortico = { portico: PORTICO_VACIO, intervenciones: [], documentos: [], fotos: [] };

/**
 * Demo del Pórtico de entrada: todo vive en esta pestaña y se borra al recargar.
 * No lee ni escribe la base de datos.
 */
export function DemoPortico() {
  const [hoy] = useState(() => hoyIsoChile());
  const [datos, setDatos] = useState<DatosPortico>(() => ejemploPortico(hoy));
  const [conEjemplo, setConEjemplo] = useState(true);
  const [puedeEditar, setPuedeEditar] = useState(true);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [dialogoIntervencion, setDialogoIntervencion] = useState<(InicioIntervencion & { editando: string | null }) | null>(null);
  const [dialogoDocumento, setDialogoDocumento] = useState<{ actual: DocumentoPortico | null } | null>(null);
  const [dialogoDatos, setDialogoDatos] = useState(false);
  const [dialogoFrecuencias, setDialogoFrecuencias] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [abierta]);

  const intervencion = abierta ? datos.intervenciones.find((i) => i.id === abierta) ?? null : null;

  function cargar(ejemplo: boolean) {
    setDatos(ejemplo ? ejemploPortico(hoy) : VACIO);
    setConEjemplo(ejemplo);
    setAbierta(null);
  }

  function abrirNueva() {
    setDialogoIntervencion({
      clave: nuevoId("form"),
      titulo: "Registrar trabajo",
      editando: null,
      valores: intervencionVacia(hoy, { estado: "terminada", fechaTermino: hoy }),
    });
  }

  function abrirProgramar(tipo: keyof typeof TIPO_PORTICO_LABEL | null, fecha: string) {
    setDialogoIntervencion({
      clave: nuevoId("form"),
      titulo: tipo ? `Programar: ${TIPO_PORTICO_LABEL[tipo]}` : "Programar mantención",
      editando: null,
      valores: intervencionVacia(hoy, { tipos: tipo ? [tipo] : [], fechaInicio: fecha, estado: "programada" }),
    });
  }

  return (
    <div className="min-h-dvh bg-[#f7f6f4]">
      <div className="sticky top-0 z-30 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <p>
            <strong>Demo</strong> · {conEjemplo ? "Datos de ejemplo inventados." : "Partiendo vacío."} Nada se guarda: al recargar vuelve al ejemplo.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5">
              Ver como:
              <select
                className="h-9 rounded-lg border border-amber-300 bg-white px-2"
                value={puedeEditar ? "editar" : "ver"}
                onChange={(e) => setPuedeEditar(e.target.value === "editar")}
              >
                <option value="editar">Con permiso de edición</option>
                <option value="ver">Solo ver</option>
              </select>
            </label>
            <button type="button" onClick={() => cargar(true)} className="h-9 rounded-lg border border-amber-300 bg-white px-3">
              Cargar ejemplo
            </button>
            <button type="button" onClick={() => cargar(false)} className="h-9 rounded-lg border border-amber-300 bg-white px-3">
              Empezar vacío
            </button>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl p-3 sm:p-6">
        {intervencion ? (
          <DetalleIntervencion
            intervencion={intervencion}
            documentos={datos.documentos.filter((d) => d.intervencionId === intervencion.id)}
            fotos={datos.fotos.filter((f) => f.intervencionId === intervencion.id)}
            hoy={hoy}
            puedeEditar={puedeEditar}
            onVolver={() => setAbierta(null)}
            acciones={{
              onEditar: () => {
                const { id, ...valores } = intervencion;
                setDialogoIntervencion({ clave: nuevoId("form"), titulo: "Editar trabajo", editando: id, valores });
              },
              onBorrar: () => {
                setDatos((d) => ({
                  ...d,
                  intervenciones: d.intervenciones.filter((i) => i.id !== intervencion.id),
                  documentos: d.documentos.filter((x) => x.intervencionId !== intervencion.id),
                  fotos: d.fotos.filter((x) => x.intervencionId !== intervencion.id),
                }));
                setAbierta(null);
              },
              onMarcarHecha: () =>
                setDatos((d) => ({
                  ...d,
                  intervenciones: d.intervenciones.map((i) =>
                    i.id === intervencion.id
                      ? { ...i, estado: "terminada", fechaTermino: i.fechaTermino && i.fechaTermino <= hoy ? i.fechaTermino : hoy < i.fechaInicio ? i.fechaInicio : hoy }
                      : i,
                  ),
                })),
              onAgregarDocumento: () => setDialogoDocumento({ actual: null }),
              onEditarDocumento: (doc) => setDialogoDocumento({ actual: doc }),
              onBorrarDocumento: (id) => setDatos((d) => ({ ...d, documentos: d.documentos.filter((x) => x.id !== id) })),
              onAgregarFotos: (momento, files) => {
                const nuevas = files
                  .filter((f) => f.type.startsWith("image/"))
                  .map((f) => ({
                    id: nuevoId("foto"),
                    intervencionId: intervencion.id,
                    momento,
                    src: URL.createObjectURL(f),
                    nombre: f.name || "foto",
                  }));
                if (nuevas.length < files.length) window.alert("Solo se aceptan fotos.");
                setDatos((d) => ({ ...d, fotos: [...d.fotos, ...nuevas] }));
              },
              onMoverFoto: (id, delta) => setDatos((d) => ({ ...d, fotos: moverFoto(d.fotos, id, delta) })),
              onCambiarMomento: (id) => setDatos((d) => ({ ...d, fotos: cambiarMomento(d.fotos, id) })),
              onBorrarFoto: (id) => setDatos((d) => ({ ...d, fotos: d.fotos.filter((f) => f.id !== id) })),
            }}
          />
        ) : (
          <FichaPortico
            portico={datos.portico}
            intervenciones={datos.intervenciones}
            documentos={datos.documentos}
            fotos={datos.fotos}
            hoy={hoy}
            puedeEditar={puedeEditar}
            onAbrir={setAbierta}
            onNueva={abrirNueva}
            onProgramar={abrirProgramar}
            onEditarDatos={() => setDialogoDatos(true)}
            onEditarFrecuencias={() => setDialogoFrecuencias(true)}
          />
        )}
      </main>

      <DialogoIntervencion
        inicio={dialogoIntervencion}
        proveedores={PROVEEDORES_EJEMPLO}
        onCerrar={() => setDialogoIntervencion(null)}
        onGuardar={(valores) => {
          const editando = dialogoIntervencion?.editando ?? null;
          if (editando) {
            setDatos((d) => ({ ...d, intervenciones: d.intervenciones.map((i) => (i.id === editando ? { id: editando, ...valores } : i)) }));
          } else {
            const id = nuevoId("trabajo");
            setDatos((d) => ({ ...d, intervenciones: [...d.intervenciones, { id, ...valores }] }));
            setAbierta(id);
          }
          setDialogoIntervencion(null);
        }}
      />

      <DialogoDocumento
        abierto={dialogoDocumento != null}
        hoy={hoy}
        actual={dialogoDocumento?.actual ?? null}
        onCerrar={() => setDialogoDocumento(null)}
        onGuardar={(valores, archivo) => {
          const actual = dialogoDocumento?.actual ?? null;
          if (actual) {
            setDatos((d) => ({ ...d, documentos: d.documentos.map((x) => (x.id === actual.id ? { ...actual, ...valores } : x)) }));
          } else if (abierta) {
            const nuevo: DocumentoPortico = {
              id: nuevoId("doc"),
              intervencionId: abierta,
              ...valores,
              archivoNombre: archivo?.name ?? null,
              archivoUrl: archivo ? URL.createObjectURL(archivo) : null,
            };
            setDatos((d) => ({ ...d, documentos: [...d.documentos, nuevo] }));
          }
          setDialogoDocumento(null);
        }}
      />

      <DialogoDatosPortico
        abierto={dialogoDatos}
        portico={datos.portico}
        onCerrar={() => setDialogoDatos(false)}
        onGuardar={(valores) => {
          setDatos((d) => ({ ...d, portico: { ...d.portico, ...valores } }));
          setDialogoDatos(false);
        }}
      />

      <DialogoFrecuencias
        abierto={dialogoFrecuencias}
        frecuencias={datos.portico.frecuencias}
        onCerrar={() => setDialogoFrecuencias(false)}
        onGuardar={(frecuencias) => {
          setDatos((d) => ({ ...d, portico: { ...d.portico, frecuencias } }));
          setDialogoFrecuencias(false);
        }}
      />
    </div>
  );
}
