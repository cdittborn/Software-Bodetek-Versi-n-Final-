"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CATEGORIA_DOCUMENTO_FACHADA_LABEL,
  CATEGORIAS_DOCUMENTO_FACHADA,
  TIPO_DOCUMENTO_FACHADA_LABEL,
  type CategoriaDocumentoFachada,
  type TipoDocumentoFachada,
} from "@/lib/fachadas/indicadores";
import {
  EJECUTORES_DEMO,
  EJECUTOR_DEMO_LABEL,
  filtrarFachadas,
  formatoFecha,
  formatoM2,
  leerM2,
  nombreFachada,
  ORIENTACIONES,
  ORIENTACION_LABEL,
  TIPOS_DEMO,
  TIPO_DEMO_LABEL,
  validarIntervencion,
  type EjecutorDemo,
  type EmpresaUsuaria,
  type EvaluacionDemo,
  type FachadaVista,
  type IntervencionDemo,
  type Orientacion,
  type TipoDemo,
} from "@/lib/fachadas/vista/logica";

export const CAMPO = "w-full rounded-md border border-neutral-300 bg-white px-3 text-sm";
export const ETIQUETA = "mb-1 block text-sm font-medium text-neutral-800";

export function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className={ETIQUETA}>{etiqueta}</span>
      {children}
      {ayuda ? <span className="mt-1 block text-xs text-neutral-500">{ayuda}</span> : null}
    </label>
  );
}

/** Espera el guardado; si falla, deja el mensaje en el formulario. */
export function useGuardado() {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function guardar(accion: () => void | Promise<void>) {
    setError(null);
    setGuardando(true);
    try {
      await accion();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar. Intenta de nuevo.");
    } finally {
      setGuardando(false);
    }
  }
  return { guardando, error, setError, guardar };
}

export function BotonGuardar({ guardando }: { guardando: boolean }) {
  return (
    <button
      type="submit"
      disabled={guardando}
      className="min-h-11 rounded-md bg-[#e30613] px-4 text-sm font-medium text-white disabled:opacity-60"
    >
      {guardando ? "Guardando…" : "Guardar"}
    </button>
  );
}

function aNumero(texto: string): number {
  const limpio = texto.replace(/\./g, "").replace(/\s/g, "").replace(",", ".");
  if (!limpio) return 0;
  return Number(limpio);
}

export type ModoIntervencion = "registrar" | "programar";

/** Lo que llena el formulario; el origen (registrada/programada) lo pone quien guarda. */
export type DatosIntervencion = Omit<IntervencionDemo, "id" | "codigo" | "origen" | "hecha">;

/** Registrar (trabajo hecho o en curso) o Programar (trabajo futuro). Mismo formulario. */
export function DialogoIntervencion({
  abierto,
  modo,
  nombreFachada,
  hoy,
  onCerrar,
  onGuardar,
}: {
  abierto: boolean;
  modo: ModoIntervencion;
  nombreFachada: string;
  hoy: string;
  onCerrar: () => void;
  onGuardar: (datos: DatosIntervencion) => void | Promise<void>;
}) {
  return (
    <Dialog open={abierto} onOpenChange={(abierta) => (abierta ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {abierto ? (
          <FormIntervencion
            key={modo}
            modo={modo}
            nombreFachada={nombreFachada}
            hoy={hoy}
            onCerrar={onCerrar}
            onGuardar={onGuardar}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormIntervencion({
  modo,
  nombreFachada,
  hoy,
  onCerrar,
  onGuardar,
}: {
  modo: ModoIntervencion;
  nombreFachada: string;
  hoy: string;
  onCerrar: () => void;
  onGuardar: (datos: DatosIntervencion) => void | Promise<void>;
}) {
  const [tipos, setTipos] = useState<TipoDemo[]>([]);
  const [fechaInicio, setFechaInicio] = useState(modo === "registrar" ? hoy : "");
  const [fechaTermino, setFechaTermino] = useState("");
  const [ejecutor, setEjecutor] = useState<EjecutorDemo>("maestros_bodetek");
  const [manoObra, setManoObra] = useState("");
  const [materiales, setMateriales] = useState("");
  const [nota, setNota] = useState("");
  const { guardando, error, setError, guardar } = useGuardado();

  function alternarTipo(tipo: TipoDemo) {
    setTipos((actual) => (actual.includes(tipo) ? actual.filter((t) => t !== tipo) : [...actual, tipo]));
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const datos = {
      tipos: TIPOS_DEMO.filter((t) => tipos.includes(t)),
      fechaInicio,
      fechaTermino: fechaTermino || null,
      ejecutor,
      costoManoObra: aNumero(manoObra),
      costoMateriales: aNumero(materiales),
      nota: nota.trim(),
    };
    const problema =
      validarIntervencion(datos) ??
      (modo === "programar" && fechaInicio <= hoy ? "Para programar, la fecha de inicio debe ser futura." : null) ??
      (modo === "registrar" && fechaInicio > hoy
        ? "Registrar es para trabajos ya empezados o hechos. Para una fecha futura usa «Programar intervención»."
        : null);
    if (problema) {
      setError(problema);
      return;
    }
    void guardar(() => onGuardar(datos));
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{modo === "registrar" ? "Registrar intervención" : "Programar intervención"}</DialogTitle>
        <DialogDescription>{nombreFachada}</DialogDescription>
      </DialogHeader>

      <fieldset>
        <legend className={ETIQUETA}>Tipo de trabajo (uno o más)</legend>
        <div className="flex flex-wrap gap-2">
          {TIPOS_DEMO.map((tipo) => {
            const activo = tipos.includes(tipo);
            return (
              <button
                key={tipo}
                type="button"
                aria-pressed={activo}
                onClick={() => alternarTipo(tipo)}
                className={`min-h-11 rounded-full border px-4 text-sm ${
                  activo ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white"
                }`}
              >
                {TIPO_DEMO_LABEL[tipo]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Fecha de inicio">
          <input type="date" className={`${CAMPO} h-11`} value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} />
        </Campo>
        <Campo etiqueta="Fecha de término" ayuda="Déjala vacía si aún no termina.">
          <input type="date" className={`${CAMPO} h-11`} value={fechaTermino} onChange={(e) => setFechaTermino(e.target.value)} />
        </Campo>
      </div>

      <fieldset>
        <legend className={ETIQUETA}>Ejecutor</legend>
        <div className="flex flex-wrap gap-4">
          {EJECUTORES_DEMO.map((valor) => (
            <label key={valor} className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="radio"
                name="ejecutor"
                className="size-4"
                checked={ejecutor === valor}
                onChange={() => setEjecutor(valor)}
              />
              {EJECUTOR_DEMO_LABEL[valor]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          etiqueta={modo === "programar" ? "Costo estimado mano de obra ($)" : "Costo mano de obra ($)"}
          ayuda={modo === "programar" ? "No suma a los indicadores hasta que la intervención termine." : undefined}
        >
          <input inputMode="numeric" placeholder="0" className={`${CAMPO} h-11`} value={manoObra} onChange={(e) => setManoObra(e.target.value)} />
        </Campo>
        <Campo etiqueta={modo === "programar" ? "Costo estimado materiales ($)" : "Costo materiales ($)"}>
          <input inputMode="numeric" placeholder="0" className={`${CAMPO} h-11`} value={materiales} onChange={(e) => setMateriales(e.target.value)} />
        </Campo>
      </div>

      <Campo etiqueta="Nota">
        <textarea rows={3} className={`${CAMPO} py-2`} value={nota} onChange={(e) => setNota(e.target.value)} />
      </Campo>

      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <DialogFooter>
        <button type="button" onClick={onCerrar} className="min-h-11 rounded-md border border-neutral-300 px-4 text-sm">
          Cancelar
        </button>
        <BotonGuardar guardando={guardando} />
      </DialogFooter>
    </form>
  );
}

/** "Marcar como evaluada": fecha de revisión y, si se saben, los últimos trabajos previos. */
export function DialogoEvaluar({
  abierto,
  nombreFachada,
  hoy,
  actual,
  onCerrar,
  onGuardar,
}: {
  abierto: boolean;
  nombreFachada: string;
  hoy: string;
  actual: EvaluacionDemo | null;
  onCerrar: () => void;
  onGuardar: (datos: EvaluacionDemo) => void | Promise<void>;
}) {
  return (
    <Dialog open={abierto} onOpenChange={(abierta) => (abierta ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {abierto ? (
          <FormEvaluar nombreFachada={nombreFachada} hoy={hoy} actual={actual} onCerrar={onCerrar} onGuardar={onGuardar} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormEvaluar({
  nombreFachada,
  hoy,
  actual,
  onCerrar,
  onGuardar,
}: {
  nombreFachada: string;
  hoy: string;
  actual: EvaluacionDemo | null;
  onCerrar: () => void;
  onGuardar: (datos: EvaluacionDemo) => void | Promise<void>;
}) {
  const [fecha, setFecha] = useState(actual?.fecha ?? hoy);
  const [limpieza, setLimpieza] = useState(actual?.ultimaLimpieza ?? "");
  const [reparacion, setReparacion] = useState(actual?.ultimaReparacion ?? "");
  const [pintura, setPintura] = useState(actual?.ultimaPintura ?? "");
  const { guardando, error, setError, guardar } = useGuardado();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!fecha) return setError("Falta la fecha de evaluación.");
    if (fecha > hoy) return setError("La fecha de evaluación no puede ser futura.");
    if ([limpieza, reparacion, pintura].some((f) => f && f > hoy)) {
      return setError("Las fechas de trabajos anteriores no pueden ser futuras.");
    }
    void guardar(() =>
      onGuardar({
        fecha,
        ultimaLimpieza: limpieza || null,
        ultimaReparacion: reparacion || null,
        ultimaPintura: pintura || null,
      }),
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Marcar como evaluada</DialogTitle>
        <DialogDescription>{nombreFachada}</DialogDescription>
      </DialogHeader>
      <Campo etiqueta="Fecha de evaluación">
        <input type="date" className={`${CAMPO} h-11`} value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} />
      </Campo>
      <div className="rounded-md bg-neutral-50 p-3">
        <p className="text-sm font-medium text-neutral-800">¿Cuándo fue el último trabajo? (si se sabe)</p>
        <p className="mb-3 text-xs text-neutral-500">
          Con estas fechas se calculan los vencimientos. Si quedan vacías, la fachada queda en «Requiere trabajo».
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo etiqueta="Limpieza">
            <input type="date" className={`${CAMPO} h-11`} value={limpieza} max={hoy} onChange={(e) => setLimpieza(e.target.value)} />
          </Campo>
          <Campo etiqueta="Reparación">
            <input type="date" className={`${CAMPO} h-11`} value={reparacion} max={hoy} onChange={(e) => setReparacion(e.target.value)} />
          </Campo>
          <Campo etiqueta="Pintura">
            <input type="date" className={`${CAMPO} h-11`} value={pintura} max={hoy} onChange={(e) => setPintura(e.target.value)} />
          </Campo>
        </div>
      </div>
      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <button type="button" onClick={onCerrar} className="min-h-11 rounded-md border border-neutral-300 px-4 text-sm">
          Cancelar
        </button>
        <BotonGuardar guardando={guardando} />
      </DialogFooter>
    </form>
  );
}

/** Confirma que un trabajo programado se hizo: fecha real de término y costos reales. */
export function DialogoHecha({
  intervencion,
  nombreFachada,
  hoy,
  onCerrar,
  onGuardar,
}: {
  intervencion: IntervencionDemo | null;
  nombreFachada: string;
  hoy: string;
  onCerrar: () => void;
  onGuardar: (datos: { fechaTermino: string; costoManoObra: number; costoMateriales: number }) => void | Promise<void>;
}) {
  return (
    <Dialog open={intervencion != null} onOpenChange={(abierta) => (abierta ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {intervencion ? (
          <FormHecha
            key={intervencion.id}
            intervencion={intervencion}
            nombreFachada={nombreFachada}
            hoy={hoy}
            onCerrar={onCerrar}
            onGuardar={onGuardar}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormHecha({
  intervencion,
  nombreFachada,
  hoy,
  onCerrar,
  onGuardar,
}: {
  intervencion: IntervencionDemo;
  nombreFachada: string;
  hoy: string;
  onCerrar: () => void;
  onGuardar: (datos: { fechaTermino: string; costoManoObra: number; costoMateriales: number }) => void | Promise<void>;
}) {
  const planificada = intervencion.fechaTermino ?? intervencion.fechaInicio;
  const [fechaTermino, setFechaTermino] = useState(planificada <= hoy ? planificada : hoy);
  const [manoObra, setManoObra] = useState(String(intervencion.costoManoObra || ""));
  const [materiales, setMateriales] = useState(String(intervencion.costoMateriales || ""));
  const { guardando, error, setError, guardar } = useGuardado();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const costoManoObra = aNumero(manoObra);
    const costoMateriales = aNumero(materiales);
    if (!fechaTermino) return setError("Falta la fecha de término.");
    if (fechaTermino > hoy) return setError("La fecha de término no puede ser futura.");
    if (![costoManoObra, costoMateriales].every((n) => Number.isFinite(n) && n >= 0)) {
      return setError("Revisa los costos.");
    }
    void guardar(() => onGuardar({ fechaTermino, costoManoObra, costoMateriales }));
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Marcar como hecha</DialogTitle>
        <DialogDescription>
          {nombreFachada} · {intervencion.tipos.map((t) => TIPO_DEMO_LABEL[t]).join(" + ")}
        </DialogDescription>
      </DialogHeader>
      <Campo etiqueta="Fecha de término real">
        <input type="date" className={`${CAMPO} h-11`} value={fechaTermino} max={hoy} onChange={(e) => setFechaTermino(e.target.value)} />
      </Campo>
      <p className="text-xs text-neutral-500">Ajusta los costos a lo que realmente se pagó. Desde ahora suman a los indicadores.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Costo mano de obra ($)">
          <input inputMode="numeric" className={`${CAMPO} h-11`} value={manoObra} onChange={(e) => setManoObra(e.target.value)} />
        </Campo>
        <Campo etiqueta="Costo materiales ($)">
          <input inputMode="numeric" className={`${CAMPO} h-11`} value={materiales} onChange={(e) => setMateriales(e.target.value)} />
        </Campo>
      </div>
      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <button type="button" onClick={onCerrar} className="min-h-11 rounded-md border border-neutral-300 px-4 text-sm">
          Cancelar
        </button>
        <BotonGuardar guardando={guardando} />
      </DialogFooter>
    </form>
  );
}

export type DatosDocumento = {
  intervencionId: string;
  tipoDocumento: TipoDocumentoFachada;
  categoria: CategoriaDocumentoFachada;
  archivo: File;
};

const TIPOS_DOCUMENTO: TipoDocumentoFachada[] = ["cotizacion", "factura", "boleta"];

export function textoIntervencion(i: IntervencionDemo): string {
  return `${i.tipos.map((t) => TIPO_DEMO_LABEL[t]).join(" + ")} · ${formatoFecha(i.fechaInicio)}`;
}

/** Subir un documento: siempre asociado a una intervención y a su tipo. */
export function DialogoDocumento({
  abierto,
  nombreFachada: nombre,
  intervenciones,
  onCerrar,
  onGuardar,
}: {
  abierto: boolean;
  nombreFachada: string;
  intervenciones: IntervencionDemo[];
  onCerrar: () => void;
  onGuardar: (datos: DatosDocumento) => void | Promise<void>;
}) {
  return (
    <Dialog open={abierto} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {abierto ? (
          <FormDocumento nombre={nombre} intervenciones={intervenciones} onCerrar={onCerrar} onGuardar={onGuardar} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormDocumento({
  nombre,
  intervenciones,
  onCerrar,
  onGuardar,
}: {
  nombre: string;
  intervenciones: IntervencionDemo[];
  onCerrar: () => void;
  onGuardar: (datos: DatosDocumento) => void | Promise<void>;
}) {
  const ordenadas = [...intervenciones].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
  const [intervencionId, setIntervencionId] = useState(ordenadas[0]?.id ?? "");
  const [tipoDocumento, setTipoDocumento] = useState<TipoDocumentoFachada>("cotizacion");
  const [categoria, setCategoria] = useState<CategoriaDocumentoFachada>("mano_de_obra");
  const [archivo, setArchivo] = useState<File | null>(null);
  const { guardando, error, setError, guardar } = useGuardado();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!intervencionId) return setError("Elige la intervención.");
    if (!archivo) return setError("Elige el archivo.");
    void guardar(() => onGuardar({ intervencionId, tipoDocumento, categoria, archivo }));
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Subir documento</DialogTitle>
        <DialogDescription>{nombre}</DialogDescription>
      </DialogHeader>
      {ordenadas.length === 0 ? (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Primero registra o programa una intervención: cada documento va asociado a una.
        </p>
      ) : (
        <>
          <Campo etiqueta="Intervención">
            <select className={`${CAMPO} h-11`} value={intervencionId} onChange={(e) => setIntervencionId(e.target.value)}>
              {ordenadas.map((i) => (
                <option key={i.id} value={i.id}>
                  {textoIntervencion(i)}
                </option>
              ))}
            </select>
          </Campo>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Tipo de documento">
              <select
                className={`${CAMPO} h-11`}
                value={tipoDocumento}
                onChange={(e) => setTipoDocumento(e.target.value as TipoDocumentoFachada)}
              >
                {TIPOS_DOCUMENTO.map((t) => (
                  <option key={t} value={t}>
                    {TIPO_DOCUMENTO_FACHADA_LABEL[t]}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="¿De qué es?">
              <select
                className={`${CAMPO} h-11`}
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CategoriaDocumentoFachada)}
              >
                {CATEGORIAS_DOCUMENTO_FACHADA.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORIA_DOCUMENTO_FACHADA_LABEL[c]}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <Campo etiqueta="Archivo (PDF o imagen)">
            <input
              type="file"
              accept="application/pdf,image/*"
              className="block w-full text-sm"
              onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
            />
          </Campo>
        </>
      )}
      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <button type="button" onClick={onCerrar} className="min-h-11 rounded-md border border-neutral-300 px-4 text-sm">
          Cancelar
        </button>
        {ordenadas.length ? <BotonGuardar guardando={guardando} /> : null}
      </DialogFooter>
    </form>
  );
}

/** "¿En qué fachada?": para registrar o programar desde la vista principal. */
export function DialogoElegirFachada({
  abierto,
  titulo,
  fachadas,
  onElegir,
  onCerrar,
}: {
  abierto: boolean;
  titulo: string;
  fachadas: FachadaVista[];
  onElegir: (codigo: string) => void;
  onCerrar: () => void;
}) {
  const [busqueda, setBusqueda] = useState("");
  const filas = filtrarFachadas(fachadas, busqueda, "todas");
  return (
    <Dialog
      open={abierto}
      onOpenChange={(a) => {
        if (!a) {
          setBusqueda("");
          onCerrar();
        }
      }}
    >
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>¿En qué fachada?</DialogTitle>
          <DialogDescription>{titulo}</DialogDescription>
        </DialogHeader>
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por código, unidad o calle"
          aria-label="Buscar fachada"
          className={`${CAMPO} h-11`}
        />
        <ul className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1">
          {filas.map((f) => (
            <li key={f.codigo}>
              <button
                type="button"
                onClick={() => {
                  setBusqueda("");
                  onElegir(f.codigo);
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-md border border-neutral-200 px-3 py-2 text-left text-sm hover:bg-neutral-50"
              >
                <span className="font-mono text-xs text-neutral-500">{f.codigo}</span>
                <span className="min-w-0 flex-1 truncate">
                  {nombreFachada(f)} · hacia {f.hacia}
                </span>
              </button>
            </li>
          ))}
          {filas.length === 0 ? <li className="py-6 text-center text-sm text-neutral-500">Ninguna coincide.</li> : null}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

export type DatosFachadaEditables = {
  m2Medido: number | null;
  orientacion: Orientacion | null;
  daAAnden: boolean;
};

/** m² reales, orientación y "da a un andén" de una fachada. */
export function DialogoDatosFachada({
  fachada,
  orientacionDisponible,
  onCerrar,
  onGuardar,
}: {
  /** null = cerrado. */
  fachada: FachadaVista | null;
  /** false si el SQL de orientación todavía no está aplicado: solo se editan los m². */
  orientacionDisponible: boolean;
  onCerrar: () => void;
  onGuardar: (datos: DatosFachadaEditables) => void | Promise<void>;
}) {
  return (
    <Dialog open={fachada != null} onOpenChange={(abierta) => (abierta ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {fachada ? (
          <FormDatosFachada
            fachada={fachada}
            orientacionDisponible={orientacionDisponible}
            onCerrar={onCerrar}
            onGuardar={onGuardar}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormDatosFachada({
  fachada,
  orientacionDisponible,
  onCerrar,
  onGuardar,
}: {
  fachada: FachadaVista;
  orientacionDisponible: boolean;
  onCerrar: () => void;
  onGuardar: (datos: DatosFachadaEditables) => void | Promise<void>;
}) {
  const [m2, setM2] = useState(
    fachada.m2Medido != null && fachada.m2Medido > 0 ? String(fachada.m2Medido).replace(".", ",") : "",
  );
  const [orientacion, setOrientacion] = useState<Orientacion | "">(fachada.orientacion ?? "");
  const [anden, setAnden] = useState(fachada.daAAnden === true);
  const { guardando, error, setError, guardar } = useGuardado();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const leido = leerM2(m2);
    if (!leido.ok) return setError(leido.mensaje);
    void guardar(() =>
      onGuardar({ m2Medido: leido.valor, orientacion: orientacion || null, daAAnden: anden }),
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Editar datos de la fachada</DialogTitle>
        <DialogDescription>
          {fachada.codigo} · {nombreFachada(fachada)}
        </DialogDescription>
      </DialogHeader>
      <Campo
        etiqueta="m² reales (medidos)"
        ayuda={`Si lo dejas vacío, se usa el estimado del plano: ${formatoM2(fachada.m2Estimado)}.`}
      >
        <input
          inputMode="decimal"
          className={`${CAMPO} h-11`}
          value={m2}
          placeholder={`Estimado: ${formatoM2(fachada.m2Estimado)}`}
          onChange={(e) => setM2(e.target.value)}
        />
      </Campo>
      {orientacionDisponible ? (
        <>
          <Campo etiqueta="Orientación">
            <select
              className={`${CAMPO} h-11`}
              value={orientacion}
              onChange={(e) => setOrientacion(e.target.value as Orientacion | "")}
            >
              <option value="">Sin dato</option>
              {ORIENTACIONES.map((o) => (
                <option key={o} value={o}>
                  {ORIENTACION_LABEL[o]}
                </option>
              ))}
            </select>
          </Campo>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="h-5 w-5" checked={anden} onChange={(e) => setAnden(e.target.checked)} />
            Da a un andén
          </label>
        </>
      ) : (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
          La orientación se podrá editar cuando se aplique su SQL en la base.
        </p>
      )}
      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <button type="button" onClick={onCerrar} className="min-h-11 rounded-md border border-neutral-300 px-4 text-sm">
          Cancelar
        </button>
        <BotonGuardar guardando={guardando} />
      </DialogFooter>
    </form>
  );
}

/** Empresa usuaria de cada bodega o local de la fachada. Se guarda en Recintos. */
export function DialogoEmpresas({
  fachada,
  onCerrar,
  onGuardar,
}: {
  /** null = cerrado. */
  fachada: FachadaVista | null;
  onCerrar: () => void;
  onGuardar: (cambios: { recintoId: string; empresa: string | null }[]) => void | Promise<void>;
}) {
  return (
    <Dialog open={fachada != null} onOpenChange={(abierta) => (abierta ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {fachada ? <FormEmpresas fachada={fachada} onCerrar={onCerrar} onGuardar={onGuardar} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function FormEmpresas({
  fachada,
  onCerrar,
  onGuardar,
}: {
  fachada: FachadaVista;
  onCerrar: () => void;
  onGuardar: (cambios: { recintoId: string; empresa: string | null }[]) => void | Promise<void>;
}) {
  const recintos: EmpresaUsuaria[] = fachada.empresas ?? [];
  const [valores, setValores] = useState<Record<string, string>>(
    Object.fromEntries(recintos.map((r) => [r.recintoId, r.empresa ?? ""])),
  );
  const { guardando, error, guardar } = useGuardado();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const cambios = recintos
      .filter((r) => (valores[r.recintoId] ?? "").trim() !== (r.empresa ?? ""))
      .map((r) => ({ recintoId: r.recintoId, empresa: (valores[r.recintoId] ?? "").trim() || null }));
    if (cambios.length === 0) return onCerrar();
    void guardar(() => onGuardar(cambios));
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Empresa usuaria</DialogTitle>
        <DialogDescription>
          {fachada.codigo} · {nombreFachada(fachada)}. Es el mismo dato del módulo Recintos (arrendatario actual): si lo
          cambias aquí, también cambia allá.
        </DialogDescription>
      </DialogHeader>
      {recintos.map((r) => (
        <Campo key={r.recintoId} etiqueta={r.recinto}>
          <input
            className={`${CAMPO} h-11`}
            value={valores[r.recintoId] ?? ""}
            placeholder="Sin empresa usuaria"
            onChange={(e) => setValores((v) => ({ ...v, [r.recintoId]: e.target.value }))}
          />
        </Campo>
      ))}
      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <button type="button" onClick={onCerrar} className="min-h-11 rounded-md border border-neutral-300 px-4 text-sm">
          Cancelar
        </button>
        <BotonGuardar guardando={guardando} />
      </DialogFooter>
    </form>
  );
}
