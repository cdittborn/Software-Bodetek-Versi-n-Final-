"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ListaColaSubida, useColaSubida } from "@/components/fachadas/ZonaFotos";
import { DetalleTrabajo } from "@/components/secciones-imagen/DetalleTrabajo";
import { DialogoDocumento, DialogoIntervencion, type InicioIntervencion } from "@/components/secciones-imagen/Formularios";
import { claveForm } from "@/components/secciones-imagen/VistaSeccion";
import { CONFIG_SECCION, type Seccion } from "@/lib/secciones-imagen/config";
import type { DatosSeccion } from "@/lib/secciones-imagen/cargar";
import {
  borrarEnSeccion,
  cambiarMomentoFoto,
  guardarDocumento,
  guardarIntervencion,
  marcarHecho,
  moverFoto,
  subirFoto,
} from "@/lib/secciones-imagen/guardar";
import type { Documento, MomentoFoto } from "@/lib/secciones-imagen/logica";
import { seccionElementoHref, seccionHref } from "@/lib/secciones-imagen/rutas";

/** Un trabajo de Jardines o Banderas: datos, documentos y fotos Antes/Después, guardados en la base. */
export function TrabajoReal({
  seccion,
  datos,
  intervencionId,
  hoy,
  puedeEditar,
  puedeBorrar,
  categoriaId,
  subtipoId,
}: {
  seccion: Seccion;
  datos: DatosSeccion;
  intervencionId: string;
  hoy: string;
  puedeEditar: boolean;
  puedeBorrar: boolean;
  categoriaId: string;
  subtipoId: string;
}) {
  const config = CONFIG_SECCION[seccion];
  const router = useRouter();
  const [dialogoTrabajo, setDialogoTrabajo] = useState<(InicioIntervencion & { antes: string[] }) | null>(null);
  const [dialogoDocumento, setDialogoDocumento] = useState<{ actual: Documento | null } | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const momentoDe = useRef(new WeakMap<File, { momento: MomentoFoto; orden: number }>());
  const siguienteOrden = useRef(1000);

  const intervencion = datos.intervenciones.find((i) => i.id === intervencionId)!;
  const documentos = datos.documentos.filter((d) => d.intervencionId === intervencionId);
  const fotos = datos.fotos.filter((f) => f.intervencionId === intervencionId);
  const grupo = (m: MomentoFoto) => fotos.filter((f) => f.momento === m);
  const volver = seccionHref(seccion, categoriaId, subtipoId);

  const cola = useColaSubida(async (file, onProgress) => {
    const destino = momentoDe.current.get(file) ?? { momento: "antes" as const, orden: siguienteOrden.current++ };
    await subirFoto(config, { file, intervencionId, momento: destino.momento, orden: destino.orden, onProgress });
    router.refresh();
  });

  return (
    <>
      <DetalleTrabajo
        config={config}
        elementos={datos.elementos.filter((e) => intervencion.elementoIds.includes(e.id))}
        onAbrirElemento={(id) => router.push(seccionElementoHref(seccion, categoriaId, subtipoId, id))}
        intervencion={intervencion}
        documentos={documentos}
        fotos={fotos}
        hoy={hoy}
        puedeEditar={puedeEditar}
        puedeBorrar={puedeBorrar}
        onVolver={() => router.push(volver)}
        subida={
          <div className="space-y-2">
            {avisos.length ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{avisos.join(" ")}</p> : null}
            <ListaColaSubida items={cola.items} onReintentar={cola.reintentar} />
          </div>
        }
        acciones={{
          onEditar: () => {
            const { id, ...valores } = intervencion;
            void id;
            setDialogoTrabajo({ clave: claveForm(), titulo: "Editar trabajo", valores, antes: intervencion.elementoIds });
          },
          onBorrar: async () => {
            await borrarEnSeccion(config, "intervencion", intervencion.id);
            router.push(volver);
            router.refresh();
          },
          onMarcarHecha: async () => {
            await marcarHecho(config, intervencion, hoy);
            router.refresh();
          },
          onAgregarDocumento: () => setDialogoDocumento({ actual: null }),
          onEditarDocumento: (d) => setDialogoDocumento({ actual: d }),
          onBorrarDocumento: async (id) => {
            await borrarEnSeccion(config, "documento", id);
            router.refresh();
          },
          onAgregarFotos: (momento, files) => {
            const base = Math.max(grupo(momento).length, siguienteOrden.current);
            files.forEach((f, k) => momentoDe.current.set(f, { momento, orden: base + k }));
            siguienteOrden.current = base + files.length;
            setAvisos(cola.encolar(files));
          },
          onMoverFoto: async (id, delta) => {
            const foto = fotos.find((f) => f.id === id);
            if (!foto) return;
            await moverFoto(config, grupo(foto.momento), id, delta);
            router.refresh();
          },
          onCambiarMomento: async (id) => {
            const foto = fotos.find((f) => f.id === id);
            if (!foto) return;
            const otro: MomentoFoto = foto.momento === "antes" ? "despues" : "antes";
            await cambiarMomentoFoto(config, id, otro, grupo(otro).length);
            router.refresh();
          },
          onBorrarFoto: async (id) => {
            await borrarEnSeccion(config, "foto", id);
            router.refresh();
          },
        }}
      />
      <DialogoIntervencion
        config={config}
        inicio={dialogoTrabajo}
        elementos={datos.elementos}
        proveedores={datos.proveedores.map((p) => p.nombre)}
        onCerrar={() => setDialogoTrabajo(null)}
        onGuardar={async (valores) => {
          await guardarIntervencion(config, valores, datos.proveedores, intervencion.id, dialogoTrabajo?.antes ?? []);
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
          await guardarDocumento(config, {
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
