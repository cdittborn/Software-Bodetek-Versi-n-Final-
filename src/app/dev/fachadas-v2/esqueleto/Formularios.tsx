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
  EJECUTORES_DEMO,
  EJECUTOR_DEMO_LABEL,
  TIPOS_DEMO,
  TIPO_DEMO_LABEL,
  validarIntervencion,
  type EjecutorDemo,
  type EvaluacionDemo,
  type IntervencionDemo,
  type TipoDemo,
} from "@/app/dev/fachadas-v2/esqueleto/logica";

const CAMPO = "w-full rounded-md border border-neutral-300 bg-white px-3 text-sm";
const ETIQUETA = "mb-1 block text-sm font-medium text-neutral-800";

function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className={ETIQUETA}>{etiqueta}</span>
      {children}
      {ayuda ? <span className="mt-1 block text-xs text-neutral-500">{ayuda}</span> : null}
    </label>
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
  onGuardar: (datos: DatosIntervencion) => void;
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
  onGuardar: (datos: DatosIntervencion) => void;
}) {
  const [tipos, setTipos] = useState<TipoDemo[]>([]);
  const [fechaInicio, setFechaInicio] = useState(modo === "registrar" ? hoy : "");
  const [fechaTermino, setFechaTermino] = useState("");
  const [ejecutor, setEjecutor] = useState<EjecutorDemo>("maestros_bodetek");
  const [manoObra, setManoObra] = useState("");
  const [materiales, setMateriales] = useState("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);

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
    onGuardar(datos);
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
        <button type="submit" className="min-h-11 rounded-md bg-[#e30613] px-4 text-sm font-medium text-white">
          Guardar
        </button>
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
  onGuardar: (datos: EvaluacionDemo) => void;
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
  onGuardar: (datos: EvaluacionDemo) => void;
}) {
  const [fecha, setFecha] = useState(actual?.fecha ?? hoy);
  const [limpieza, setLimpieza] = useState(actual?.ultimaLimpieza ?? "");
  const [reparacion, setReparacion] = useState(actual?.ultimaReparacion ?? "");
  const [pintura, setPintura] = useState(actual?.ultimaPintura ?? "");
  const [error, setError] = useState<string | null>(null);

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!fecha) return setError("Falta la fecha de evaluación.");
    if (fecha > hoy) return setError("La fecha de evaluación no puede ser futura.");
    if ([limpieza, reparacion, pintura].some((f) => f && f > hoy)) {
      return setError("Las fechas de trabajos anteriores no pueden ser futuras.");
    }
    onGuardar({
      fecha,
      ultimaLimpieza: limpieza || null,
      ultimaReparacion: reparacion || null,
      ultimaPintura: pintura || null,
    });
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
        <button type="submit" className="min-h-11 rounded-md bg-[#e30613] px-4 text-sm font-medium text-white">
          Guardar
        </button>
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
  onGuardar: (datos: { fechaTermino: string; costoManoObra: number; costoMateriales: number }) => void;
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
  onGuardar: (datos: { fechaTermino: string; costoManoObra: number; costoMateriales: number }) => void;
}) {
  const planificada = intervencion.fechaTermino ?? intervencion.fechaInicio;
  const [fechaTermino, setFechaTermino] = useState(planificada <= hoy ? planificada : hoy);
  const [manoObra, setManoObra] = useState(String(intervencion.costoManoObra || ""));
  const [materiales, setMateriales] = useState(String(intervencion.costoMateriales || ""));
  const [error, setError] = useState<string | null>(null);

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const costoManoObra = aNumero(manoObra);
    const costoMateriales = aNumero(materiales);
    if (!fechaTermino) return setError("Falta la fecha de término.");
    if (fechaTermino > hoy) return setError("La fecha de término no puede ser futura.");
    if (![costoManoObra, costoMateriales].every((n) => Number.isFinite(n) && n >= 0)) {
      return setError("Revisa los costos.");
    }
    onGuardar({ fechaTermino, costoManoObra, costoMateriales });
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
        <button type="submit" className="min-h-11 rounded-md bg-[#e30613] px-4 text-sm font-medium text-white">
          Guardar
        </button>
      </DialogFooter>
    </form>
  );
}
