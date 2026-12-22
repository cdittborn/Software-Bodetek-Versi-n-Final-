"use client";

/**
 * Nóminas: acciones que usan varias pestañas (cambiar documentos, comentar, observar, adjuntar).
 * Cada una guarda en la base, recarga y avisa (useNominas().correr).
 */
import { useNominas } from "@/components/nominas/comunes";
import {
  borrarDoc,
  cambiarDocs,
  guardarMov,
  observar,
  resolverObs,
  responderObs,
  subirArchivo,
} from "@/lib/nominas/guardar";
import type { Doc, Mov } from "@/lib/nominas/tipos";

export function useAcciones() {
  const c = useNominas();
  const { I, correr, abrir } = c;
  /** Documento tal como está en la base (sin los montos calculados de la caja ni los archivos). */
  const docBase = (id: string) => I.D.docs.find((d) => d.id === id);
  const movBase = (id: string) => I.D.movs.find((m) => m.id === id);
  const esMov = (id: string) => !!movBase(id);

  const cambiar = (ids: string[], parche: Partial<Doc> | ((f: Doc) => Partial<Doc>), msg: string) =>
    correr(
      () =>
        cambiarDocs(
          ids
            .map(docBase)
            .filter((f): f is Doc => !!f)
            .map((f) => ({ ...f, ...(typeof parche === "function" ? parche(f) : parche) })),
        ),
      msg,
    );

  const cambiarMov = (id: string, parche: Partial<Mov>, msg: string) => {
    const m = movBase(id);
    if (!m) return Promise.resolve(false);
    return correr(() => guardarMov({ ...m, ...parche }, false), msg);
  };

  const comentar = (id: string, t: string, msg?: string) =>
    esMov(id) ? cambiarMov(id, { com: t }, msg ?? (t ? "Comentario guardado." : "Comentario quitado.")) : cambiar([id], { com: t }, msg ?? (t ? "Comentario guardado." : "Comentario quitado."));

  const pedirComentario = (id: string) => {
    const x = I.obj(id);
    if (!x) return;
    const titulo = "prov" in x ? `${x.prov} ${x.folio}: ${x.glosa}` : `${x.empresa} ${x.doc}: ${x.glosa}`;
    abrir({ tipo: "nota", titulo: "Comentario para Cristóbal", etiqueta: titulo, valor: x.com, ok: (t) => void comentar(id, t) });
  };

  const pedirObservacion = (id: string) => {
    const x = I.obj(id);
    if (!x) return;
    const o = I.obsDe[id];
    abrir({
      tipo: "nota",
      titulo: "Observar " + ("prov" in x ? x.prov : x.empresa),
      etiqueta: "Observación o pregunta para Pablo",
      valor: o?.nota,
      obligatorio: true,
      ok: (t) => void correr(() => observar(id, esMov(id), t, o?.id), "Observación guardada. Pablo la verá en el documento."),
    });
  };

  const resolver = (id: string) => {
    const o = I.obsDe[id];
    if (o) void correr(() => resolverObs(o.id), "Observación resuelta.");
  };

  const pedirRespuesta = (id: string) => {
    const o = I.obsDe[id];
    if (!o) return;
    abrir({
      tipo: "nota",
      titulo: "Responder a Cristóbal",
      etiqueta: o.nota,
      valor: o.respuesta,
      obligatorio: true,
      ok: (t) => void correr(() => responderObs(o.id, t), "Respuesta guardada."),
    });
  };

  const adjuntar = (id: string, L: File[]) =>
    correr(async () => {
      for (const f of L) await subirArchivo(id, esMov(id), f);
    }, L.length > 1 ? `${L.length} documentos adjuntados.` : "Documento adjuntado.");

  const borrar = (id: string) => correr(() => borrarDoc(id), "Documento eliminado.");

  return { ...c, docBase, movBase, esMov, cambiar, cambiarMov, comentar, pedirComentario, pedirObservacion, resolver, pedirRespuesta, adjuntar, borrar };
}
