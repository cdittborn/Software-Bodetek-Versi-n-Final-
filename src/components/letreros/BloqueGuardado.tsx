"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ListaColaSubida, ZonaSoltarArchivos, useColaSubida } from "@/components/fachadas/ZonaFotos";
import { BotonesFotos, Confirmar, VisorFotos } from "@/components/letreros/Piezas";
import { textoError } from "@/lib/fachadas/errorConexion";
import {
  fechaFotoValida,
  formatFecha,
  fotoPrincipal,
  NOMBRE_ETAPA,
  ORDEN_TIPOS_FOTO,
  puedeCambiarTipo,
  puedeQuitarFoto,
  textoRegistro,
  TIPOS_FOTO,
  type FotoLetrero,
  type RegistroLetrero,
  type TipoFotoLetrero,
} from "@/lib/letreros/reglas";
import {
  agregarFotoARegistro,
  borrarFotoLetrero,
  borrarRegistroLetrero,
  cambiarTipoFoto,
  editarRegistroLetrero,
  esFoto,
  marcarFotoPrincipal,
  subirFotoLetrero,
} from "@/lib/letreros/subida";

export function BloqueGuardado({
  recintoId,
  registro,
  hoy,
  puedeEditar,
  puedeBorrar,
  puedeBorrarBloque,
}: {
  recintoId: string;
  registro: RegistroLetrero;
  hoy: string;
  puedeEditar: boolean;
  puedeBorrar: boolean;
  /** "Antes" no se borra mientras exista su "Después". */
  puedeBorrarBloque: boolean;
}) {
  const router = useRouter();
  const [visor, setVisor] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmarFoto, setConfirmarFoto] = useState<FotoLetrero | null>(null);
  const [confirmarBloque, setConfirmarBloque] = useState(false);
  const [editando, setEditando] = useState(false);
  const [fecha, setFecha] = useState(registro.fechaFoto);
  const [obs, setObs] = useState(registro.observaciones ?? "");
  const [sinLetrero, setSinLetrero] = useState(registro.sinLetreroExistente);
  const [agregando, setAgregando] = useState(false);
  const [tipoSig, setTipoSig] = useState<TipoFotoLetrero>("detalle");
  const tipoDeArchivo = useRef(new Map<File, TipoFotoLetrero>());
  const proximoOrden = useRef(0);

  const fotos = registro.fotos;
  const principal = fotoPrincipal(fotos);
  const etiqueta = `${registro.letrero === "marca" ? "Marca" : "Número"} · ${NOMBRE_ETAPA[registro.etapa]}`;

  const cola = useColaSubida(async (file, onProgress) => {
    const subida = await subirFotoLetrero({ file, recintoId, onProgress });
    const orden = Math.max(proximoOrden.current, ...fotos.map((f) => f.orden + 1));
    proximoOrden.current = orden + 1;
    await agregarFotoARegistro({
      registroId: registro.id,
      foto: subida,
      tipo: tipoDeArchivo.current.get(file) ?? "detalle",
      orden,
    });
    URL.revokeObjectURL(subida.previewUrl);
    router.refresh();
  });

  function recibir(files: File[]) {
    const ok = files.filter(esFoto);
    setAviso(files.length - ok.length ? `${files.length - ok.length} archivo(s) no son fotos y no se subieron.` : null);
    if (!ok.length) return;
    for (const f of ok) tipoDeArchivo.current.set(f, tipoSig);
    cola.encolar(ok);
  }

  async function accion(fn: () => Promise<void>, porDefecto: string) {
    setOcupado(true);
    setError(null);
    try {
      await fn();
      router.refresh();
      return true;
    } catch (err) {
      setError(textoError(err, porDefecto));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const fotoAbierta = visor != null ? fotos[visor] : undefined;
  const fotosVisor = fotos.map((f) => ({
    id: f.id,
    src: f.url ?? f.thumbnailUrl,
    titulo: `${etiqueta} · ${TIPOS_FOTO[f.tipo]} · ${formatFecha(registro.fechaFoto)}`,
  }));

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg bg-muted/40 px-3 py-2 text-sm" data-meta>
        <p>
          Fecha de la foto: <b>{formatFecha(registro.fechaFoto)}</b> · {fotos.length} fotos
        </p>
        <p className="text-muted-foreground">
          {textoRegistro(registro.etapa, registro.fechaRegistro, registro.registradoPor)}
        </p>
        {registro.sinLetreroExistente ? (
          <p className="text-muted-foreground italic">No existía letrero de número (foto del lugar de instalación).</p>
        ) : null}
        {registro.observaciones ? <p className="mt-1 whitespace-pre-line">{registro.observaciones}</p> : null}
      </div>

      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {fotos.map((f, i) => (
          <li key={f.id} className="relative" data-foto={f.tipo}>
            <button type="button" className="block w-full" onClick={() => setVisor(i)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={f.thumbnailUrl ?? f.url ?? ""}
                alt={TIPOS_FOTO[f.tipo]}
                loading="lazy"
                className="aspect-[4/3] w-full rounded-md bg-zinc-100 object-cover"
              />
            </button>
            <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-[10px] text-white">
              {TIPOS_FOTO[f.tipo]}
            </span>
            {principal?.id === f.id ? (
              <span className="absolute top-1 left-1 rounded-full bg-white/90 p-0.5" title="Foto principal">
                <Star className="size-3 fill-amber-400 text-amber-500" />
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      {puedeEditar ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setAgregando((v) => !v)}>
            {agregando ? "Listo" : "Agregar fotos"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setEditando((v) => !v)}>
            {editando ? "Cancelar edición" : "Editar fecha u observaciones"}
          </Button>
          {puedeBorrar && puedeBorrarBloque ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-destructive"
              onClick={() => setConfirmarBloque(true)}
            >
              Borrar registro
            </Button>
          ) : null}
        </div>
      ) : null}

      {puedeEditar && agregando ? (
        <ZonaSoltarArchivos onFiles={recibir} zona={`${registro.letrero}-${registro.etapa}-agregar`} className="flex flex-col gap-2">
          <label className="flex flex-wrap items-center gap-2 text-sm">
            Las fotos que agregue son de tipo:
            <select
              value={tipoSig}
              onChange={(e) => setTipoSig(e.target.value as TipoFotoLetrero)}
              className="h-9 rounded-md border bg-background px-2 text-sm"
            >
              {ORDEN_TIPOS_FOTO.map((t) => (
                <option key={t} value={t}>
                  {TIPOS_FOTO[t]}
                </option>
              ))}
            </select>
          </label>
          <BotonesFotos onFiles={recibir} />
          <ListaColaSubida items={cola.items} onReintentar={cola.reintentar} />
          {aviso ? <p className="text-sm text-amber-700">{aviso}</p> : null}
        </ZonaSoltarArchivos>
      ) : null}

      {puedeEditar && editando ? (
        <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
          {registro.letrero === "numero" && registro.etapa === "antes" ? (
            <label className="flex items-start gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                className="mt-0.5 size-4"
                checked={sinLetrero}
                onChange={(e) => setSinLetrero(e.target.checked)}
              />
              No existe letrero de número
            </label>
          ) : null}
          <label className="flex flex-col gap-1 text-sm">
            Fecha de la foto
            <input
              type="date"
              value={fecha}
              max={hoy}
              onChange={(e) => setFecha(e.target.value)}
              className="h-10 rounded-md border bg-background px-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Observaciones (opcional)
            <textarea
              value={obs}
              maxLength={2000}
              rows={3}
              onChange={(e) => setObs(e.target.value)}
              className="rounded-md border bg-background px-2 py-1.5"
            />
          </label>
          <div className="sm:col-span-2">
            <Button
              type="button"
              size="sm"
              disabled={ocupado || !fechaFotoValida(fecha, hoy)}
              onClick={async () => {
                const ok = await accion(
                  () =>
                    editarRegistroLetrero(registro.id, {
                      fechaFoto: fecha,
                      observaciones: obs,
                      sinLetreroExistente:
                        registro.letrero === "numero" && registro.etapa === "antes" ? sinLetrero : undefined,
                    }),
                  "No se pudo guardar el cambio",
                );
                if (ok) setEditando(false);
              }}
            >
              Guardar cambios
            </Button>
            <p className="mt-1 text-xs text-muted-foreground">
              La fecha de registro y quién registró no se cambian.
            </p>
          </div>
        </div>
      ) : null}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {visor != null && fotoAbierta ? (
        <VisorFotos fotos={fotosVisor} indice={visor} onCambiar={setVisor} onCerrar={() => setVisor(null)}>
          {puedeEditar ? (
            <>
              <select
                aria-label="Tipo de foto"
                value={fotoAbierta.tipo}
                disabled={ocupado}
                onChange={(e) => {
                  const tipo = e.target.value as TipoFotoLetrero;
                  void accion(() => cambiarTipoFoto(fotoAbierta.id, tipo), "No se pudo cambiar el tipo");
                }}
                className="h-11 rounded-xl bg-white px-3 text-sm"
              >
                {ORDEN_TIPOS_FOTO.map((t) => (
                  <option
                    key={t}
                    value={t}
                    disabled={t !== fotoAbierta.tipo && !puedeCambiarTipo(fotos, fotoAbierta.id, t)}
                  >
                    {TIPOS_FOTO[t]}
                  </option>
                ))}
              </select>
              {principal?.id !== fotoAbierta.id ? (
                <button
                  type="button"
                  className="h-11 rounded-xl bg-white px-4 text-sm font-semibold disabled:opacity-60"
                  disabled={ocupado}
                  onClick={() => void accion(() => marcarFotoPrincipal(fotoAbierta.id), "No se pudo cambiar la foto principal")}
                >
                  ★ Usar como foto principal
                </button>
              ) : (
                <span className="rounded-xl bg-white/90 px-3 py-2 text-sm">★ Foto principal</span>
              )}
            </>
          ) : null}
          {puedeBorrar ? (
            <button
              type="button"
              className="h-11 rounded-xl bg-[#e30613] px-4 text-sm font-semibold text-white disabled:opacity-50"
              disabled={ocupado || !puedeQuitarFoto(fotos, fotoAbierta.id)}
              title={
                puedeQuitarFoto(fotos, fotoAbierta.id)
                  ? undefined
                  : "El registro debe quedar con al menos 5 fotos, una del frontis y una del letrero."
              }
              onClick={() => setConfirmarFoto(fotoAbierta)}
            >
              Eliminar
            </button>
          ) : null}
          {error ? <p className="w-full text-sm text-red-300">{error}</p> : null}
        </VisorFotos>
      ) : null}

      {confirmarFoto ? (
        <Confirmar
          titulo="¿Eliminar esta foto?"
          detalle={`${TIPOS_FOTO[confirmarFoto.tipo]} · ${confirmarFoto.nombreArchivo ?? ""}`}
          textoBoton="Eliminar"
          ocupado={ocupado}
          onCancelar={() => setConfirmarFoto(null)}
          onConfirmar={async () => {
            const ok = await accion(() => borrarFotoLetrero(confirmarFoto.id), "No se pudo borrar la foto");
            setConfirmarFoto(null);
            if (ok) setVisor(null);
          }}
        />
      ) : null}

      {confirmarBloque ? (
        <Confirmar
          titulo={`¿Borrar el registro ${etiqueta}?`}
          detalle={`Se borran sus ${fotos.length} fotos. No se puede deshacer.`}
          textoBoton="Borrar registro"
          ocupado={ocupado}
          onCancelar={() => setConfirmarBloque(false)}
          onConfirmar={async () => {
            await accion(() => borrarRegistroLetrero(registro.id), "No se pudo borrar el registro");
            setConfirmarBloque(false);
          }}
        />
      ) : null}
    </div>
  );
}
