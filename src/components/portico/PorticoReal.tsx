"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ListaColaSubida, useColaSubida } from "@/components/fachadas/ZonaFotos";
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
import type { DatosPorticoReal } from "@/lib/portico/cargar";
import {
  borrarEnPortico,
  cambiarMomentoFoto,
  guardarDatosPortico,
  guardarDocumento,
  guardarFrecuencias,
  guardarIntervencion,
  marcarHecho,
  moverFotoPortico,
  subirFotoPortico,
} from "@/lib/portico/guardar";
import { TIPO_PORTICO_LABEL, type DocumentoPortico, type MomentoFoto, type TipoPortico } from "@/lib/portico/logica";
import { porticoHref, porticoIntervencionHref } from "@/lib/portico/rutas";

let contador = 0;
const claveForm = () => `form-${Date.now()}-${(contador += 1)}`;

type DialogoTrabajo = InicioIntervencion & { editando: string | null };

/** Imagen › Pórtico de entrada: ficha principal con datos guardados en la base. */
export function FichaPorticoReal({
  datos,
  hoy,
  puedeEditar,
  categoriaId,
  subtipoId,
}: {
  datos: DatosPorticoReal;
  hoy: string;
  puedeEditar: boolean;
  categoriaId: string;
  subtipoId: string;
}) {
  const router = useRouter();
  const [dialogoTrabajo, setDialogoTrabajo] = useState<DialogoTrabajo | null>(null);
  const [dialogoDatos, setDialogoDatos] = useState(false);
  const [dialogoFrecuencias, setDialogoFrecuencias] = useState(false);

  function programar(tipo: TipoPortico | null, fecha: string) {
    setDialogoTrabajo({
      clave: claveForm(),
      titulo: tipo ? `Programar: ${TIPO_PORTICO_LABEL[tipo]}` : "Programar mantención",
      editando: null,
      valores: intervencionVacia(hoy, { tipos: tipo ? [tipo] : [], fechaInicio: fecha, estado: "programada" }),
    });
  }

  return (
    <>
      <FichaPortico
        portico={datos.portico}
        intervenciones={datos.intervenciones}
        documentos={datos.documentos}
        fotos={datos.fotos}
        hoy={hoy}
        puedeEditar={puedeEditar}
        onAbrir={(id) => router.push(porticoIntervencionHref(categoriaId, subtipoId, id))}
        onNueva={() =>
          setDialogoTrabajo({
            clave: claveForm(),
            titulo: "Registrar trabajo",
            editando: null,
            valores: intervencionVacia(hoy, { estado: "terminada", fechaTermino: hoy }),
          })
        }
        onProgramar={programar}
        onEditarDatos={() => setDialogoDatos(true)}
        onEditarFrecuencias={() => setDialogoFrecuencias(true)}
      />
      <DialogoIntervencion
        inicio={dialogoTrabajo}
        proveedores={datos.proveedores.map((p) => p.nombre)}
        onCerrar={() => setDialogoTrabajo(null)}
        onGuardar={async (valores) => {
          const id = await guardarIntervencion(valores, datos.proveedores, null);
          setDialogoTrabajo(null);
          router.push(porticoIntervencionHref(categoriaId, subtipoId, id));
        }}
      />
      <DialogoDatosPortico
        abierto={dialogoDatos}
        portico={datos.portico}
        onCerrar={() => setDialogoDatos(false)}
        onGuardar={async (valores) => {
          await guardarDatosPortico(valores);
          setDialogoDatos(false);
          router.refresh();
        }}
      />
      <DialogoFrecuencias
        abierto={dialogoFrecuencias}
        frecuencias={datos.portico.frecuencias}
        onCerrar={() => setDialogoFrecuencias(false)}
        onGuardar={async (frecuencias) => {
          await guardarFrecuencias(frecuencias);
          setDialogoFrecuencias(false);
          router.refresh();
        }}
      />
    </>
  );
}

/** Un trabajo del pórtico: datos, documentos y fotos Antes/Después, guardados en la base. */
export function DetallePorticoReal({
  datos,
  intervencionId,
  hoy,
  puedeEditar,
  puedeBorrar,
  categoriaId,
  subtipoId,
}: {
  datos: DatosPorticoReal;
  intervencionId: string;
  hoy: string;
  puedeEditar: boolean;
  puedeBorrar: boolean;
  categoriaId: string;
  subtipoId: string;
}) {
  const router = useRouter();
  const [dialogoTrabajo, setDialogoTrabajo] = useState<DialogoTrabajo | null>(null);
  const [dialogoDocumento, setDialogoDocumento] = useState<{ actual: DocumentoPortico | null } | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const momentoDe = useRef(new WeakMap<File, { momento: MomentoFoto; orden: number }>());
  const siguienteOrden = useRef(1000);

  const intervencion = datos.intervenciones.find((i) => i.id === intervencionId)!;
  const documentos = datos.documentos.filter((d) => d.intervencionId === intervencionId);
  const fotos = datos.fotos.filter((f) => f.intervencionId === intervencionId);
  const grupo = (m: MomentoFoto) => fotos.filter((f) => f.momento === m);

  const cola = useColaSubida(async (file, onProgress) => {
    const destino = momentoDe.current.get(file) ?? { momento: "antes" as const, orden: siguienteOrden.current++ };
    await subirFotoPortico({ file, intervencionId, momento: destino.momento, orden: destino.orden, onProgress });
    router.refresh();
  });

  return (
    <>
      <DetalleIntervencion
        intervencion={intervencion}
        documentos={documentos}
        fotos={fotos}
        hoy={hoy}
        puedeEditar={puedeEditar}
        puedeBorrar={puedeBorrar}
        onVolver={() => router.push(porticoHref(categoriaId, subtipoId))}
        subida={
          <div className="space-y-2">
            {avisos.length ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{avisos.join(" ")}</p>
            ) : null}
            <ListaColaSubida items={cola.items} onReintentar={cola.reintentar} />
          </div>
        }
        acciones={{
          onEditar: () => {
            const { id, ...valores } = intervencion;
            setDialogoTrabajo({ clave: claveForm(), titulo: "Editar trabajo", editando: id, valores });
          },
          onBorrar: async () => {
            await borrarEnPortico("intervencion", intervencion.id);
            router.push(porticoHref(categoriaId, subtipoId));
            router.refresh();
          },
          onMarcarHecha: async () => {
            await marcarHecho(intervencion, hoy);
            router.refresh();
          },
          onAgregarDocumento: () => setDialogoDocumento({ actual: null }),
          onEditarDocumento: (d) => setDialogoDocumento({ actual: d }),
          onBorrarDocumento: async (id) => {
            await borrarEnPortico("documento", id);
            router.refresh();
          },
          onAgregarFotos: (momento, files) => {
            // Cada foto nueva va al final de su grupo, en el orden en que se eligieron.
            const base = Math.max(grupo(momento).length, siguienteOrden.current);
            files.forEach((f, k) => momentoDe.current.set(f, { momento, orden: base + k }));
            siguienteOrden.current = base + files.length;
            setAvisos(cola.encolar(files));
          },
          onMoverFoto: async (id, delta) => {
            const foto = fotos.find((f) => f.id === id);
            if (!foto) return;
            await moverFotoPortico(grupo(foto.momento), id, delta);
            router.refresh();
          },
          onCambiarMomento: async (id) => {
            const foto = fotos.find((f) => f.id === id);
            if (!foto) return;
            const otro: MomentoFoto = foto.momento === "antes" ? "despues" : "antes";
            await cambiarMomentoFoto(id, otro, grupo(otro).length);
            router.refresh();
          },
          onBorrarFoto: async (id) => {
            await borrarEnPortico("foto", id);
            router.refresh();
          },
        }}
      />
      <DialogoIntervencion
        inicio={dialogoTrabajo}
        proveedores={datos.proveedores.map((p) => p.nombre)}
        onCerrar={() => setDialogoTrabajo(null)}
        onGuardar={async (valores) => {
          await guardarIntervencion(valores, datos.proveedores, dialogoTrabajo?.editando ?? null);
          setDialogoTrabajo(null);
          router.refresh();
        }}
      />
      <DialogoDocumento
        abierto={dialogoDocumento != null}
        hoy={hoy}
        actual={dialogoDocumento?.actual ?? null}
        onCerrar={() => setDialogoDocumento(null)}
        onGuardar={async (valores, archivo) => {
          await guardarDocumento({
            intervencionId,
            datos: valores,
            archivo,
            documentoId: dialogoDocumento?.actual?.id ?? null,
          });
          setDialogoDocumento(null);
          router.refresh();
        }}
      />
    </>
  );
}
