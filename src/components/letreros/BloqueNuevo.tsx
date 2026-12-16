"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ListaColaSubida, ZonaSoltarArchivos, useColaSubida } from "@/components/fachadas/ZonaFotos";
import { BotonesFotos, VisorFotos } from "@/components/letreros/Piezas";
import { textoError } from "@/lib/fachadas/errorConexion";
import {
  fechaFotoSugerida,
  fechaFotoValida,
  NOMBRE_ETAPA,
  ORDEN_TIPOS_FOTO,
  revisarBloque,
  siguienteTipoSugerido,
  TEXTO_AYUDA_SUBIDA,
  TIPOS_FOTO,
  type Etapa,
  type Letrero,
  type TipoFotoLetrero,
} from "@/lib/letreros/reglas";
import { esFoto, guardarRegistroLetrero, subirFotoLetrero, type FotoSubida } from "@/lib/letreros/subida";

type Borrador = FotoSubida & { id: string; tipo: TipoFotoLetrero };

export function BloqueNuevo({
  recintoId,
  letrero,
  etapa,
  hoy,
}: {
  recintoId: string;
  letrero: Letrero;
  etapa: Etapa;
  hoy: string;
}) {
  const router = useRouter();
  const [fotos, setFotos] = useState<Borrador[]>([]);
  const [tipoSig, setTipoSig] = useState<TipoFotoLetrero>("frontis");
  const [fechaManual, setFechaManual] = useState<string | null>(null);
  const [sinLetrero, setSinLetrero] = useState(letrero === "numero" && etapa === "antes");
  const [observaciones, setObservaciones] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [visor, setVisor] = useState<number | null>(null);
  const tipoDeArchivo = useRef(new Map<File, TipoFotoLetrero>());

  const cola = useColaSubida(async (file, onProgress) => {
    const subida = await subirFotoLetrero({ file, recintoId, onProgress });
    const tipo = tipoDeArchivo.current.get(file) ?? "detalle";
    setFotos((lista) => [...lista, { ...subida, id: crypto.randomUUID(), tipo }]);
  });
  const subiendo = cola.items.some((i) => i.estado === "en_cola" || i.estado === "subiendo");

  // Si se sale con fotos sin guardar, el navegador pregunta.
  const pendiente = fotos.length > 0 || subiendo;
  useEffect(() => {
    if (!pendiente) return;
    const avisar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [pendiente]);

  function recibir(files: File[]) {
    const ok = files.filter(esFoto);
    const rechazadas = files.length - ok.length;
    setAviso(rechazadas ? `${rechazadas} archivo(s) no son fotos y no se subieron.` : null);
    if (!ok.length) return;
    for (const f of ok) tipoDeArchivo.current.set(f, tipoSig);
    cola.encolar(ok);
    // Como en el prototipo: después del frontis se proponen fotos del letrero, y luego otros detalles.
    const proyectadas = [...fotos.map((f) => ({ tipo: f.tipo })), ...ok.map(() => ({ tipo: tipoSig }))];
    setTipoSig(siguienteTipoSugerido(proyectadas));
  }

  const revision = revisarBloque(fotos);
  const fechaFoto = fechaManual ?? fechaFotoSugerida(fotos, hoy);
  const fechaOk = fechaFotoValida(fechaFoto, hoy);
  const puedeGuardar = revision.cumple && fechaOk && !subiendo && !guardando;

  async function guardar() {
    if (!puedeGuardar) return;
    setGuardando(true);
    setError(null);
    try {
      await guardarRegistroLetrero({
        recintoId,
        letrero,
        etapa,
        fechaFoto,
        sinLetreroExistente: sinLetrero,
        observaciones,
        fotos,
      });
      for (const f of fotos) URL.revokeObjectURL(f.previewUrl);
      setFotos([]);
      router.refresh();
    } catch (err) {
      setError(textoError(err, "No se pudo guardar el registro"));
    } finally {
      setGuardando(false);
    }
  }

  const fotosVisor = fotos.map((f) => ({ id: f.id, src: f.previewUrl, titulo: TIPOS_FOTO[f.tipo] }));

  return (
    <ZonaSoltarArchivos onFiles={recibir} zona={`${letrero}-${etapa}`} className="flex flex-col gap-3 rounded-lg">
      <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">📸 {TEXTO_AYUDA_SUBIDA}</p>

      {letrero === "numero" && etapa === "antes" ? (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4"
            checked={sinLetrero}
            onChange={(e) => setSinLetrero(e.target.checked)}
          />
          No existe letrero de número (fotografiar el lugar donde se instalará)
        </label>
      ) : null}

      <div className="flex flex-wrap gap-2 text-xs" data-requisitos>
        <span className={revision.total >= revision.minimo ? "font-semibold text-emerald-700" : "text-muted-foreground"}>
          {revision.total} / {revision.minimo} fotos
        </span>
        <span className={revision.tieneFrontis ? "font-semibold text-emerald-700" : "text-muted-foreground"}>
          {revision.tieneFrontis ? "✓" : "○"} Frontis completo
        </span>
        <span className={revision.tieneLetrero ? "font-semibold text-emerald-700" : "text-muted-foreground"}>
          {revision.tieneLetrero ? "✓" : "○"} Letrero (detalle)
        </span>
      </div>

      {fotos.length ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {fotos.map((f, i) => (
            <li key={f.id} className="flex flex-col gap-1">
              <div className="relative">
                <button type="button" className="block w-full" onClick={() => setVisor(i)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.previewUrl} alt={TIPOS_FOTO[f.tipo]} className="aspect-[4/3] w-full rounded-md object-cover" />
                </button>
                <button
                  type="button"
                  aria-label="Quitar foto"
                  className="absolute top-1 right-1 rounded-full bg-black/70 p-1 text-white"
                  onClick={() => {
                    URL.revokeObjectURL(f.previewUrl);
                    setFotos((lista) => lista.filter((x) => x.id !== f.id));
                  }}
                >
                  <X className="size-3" />
                </button>
              </div>
              <select
                aria-label="Tipo de foto"
                value={f.tipo}
                onChange={(e) => {
                  const tipo = e.target.value as TipoFotoLetrero;
                  setFotos((lista) => lista.map((x) => (x.id === f.id ? { ...x, tipo } : x)));
                }}
                className="h-8 w-full rounded-md border bg-background px-1 text-xs"
              >
                {ORDEN_TIPOS_FOTO.map((t) => (
                  <option key={t} value={t}>
                    {TIPOS_FOTO[t]}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      ) : null}

      <label className="flex flex-wrap items-center gap-2 text-sm">
        Las próximas fotos son de tipo:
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
      <BotonesFotos onFiles={recibir} disabled={guardando} />
      <p className="hidden text-xs text-muted-foreground md:block">
        En el computador también puedes arrastrar varias fotos aquí.
      </p>
      <ListaColaSubida items={cola.items} onReintentar={cola.reintentar} />
      {aviso ? <p className="text-sm text-amber-700">{aviso}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Fecha de la foto
          <input
            type="date"
            value={fechaFoto}
            max={hoy}
            onChange={(e) => setFechaManual(e.target.value || null)}
            className="h-10 rounded-md border bg-background px-2"
          />
          <span className="text-xs text-muted-foreground">
            {fechaManual ? "Corregida a mano." : "Se toma de la primera foto (si la trae) o de hoy. Se puede corregir."}
          </span>
          {!fechaOk ? <span className="text-xs text-destructive">La fecha no puede ser futura.</span> : null}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Observaciones (opcional)
          <textarea
            value={observaciones}
            maxLength={2000}
            onChange={(e) => setObservaciones(e.target.value)}
            rows={3}
            className="rounded-md border bg-background px-2 py-1.5"
          />
        </label>
      </div>

      <div className="flex flex-col gap-1">
        <Button
          type="button"
          className="h-11 rounded-xl bg-[#e30613] text-white hover:bg-[#c00510] disabled:opacity-50"
          disabled={!puedeGuardar}
          onClick={() => void guardar()}
        >
          {guardando ? "Guardando…" : `Guardar registro ${NOMBRE_ETAPA[etapa]}`}
        </Button>
        <p className="text-xs text-muted-foreground">
          {subiendo
            ? "Espera a que terminen de subir las fotos."
            : revision.cumple
              ? "Al guardar se registra automáticamente la fecha y hora, y quién registró."
              : `Falta: ${revision.faltan.join(", ")}.`}
        </p>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </div>

      {visor != null ? (
        <VisorFotos fotos={fotosVisor} indice={visor} onCambiar={setVisor} onCerrar={() => setVisor(null)} />
      ) : null}
    </ZonaSoltarArchivos>
  );
}
