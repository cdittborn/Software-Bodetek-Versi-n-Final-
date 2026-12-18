"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  EJECUTOR_LABEL,
  ESTADO_PORTICO_LABEL,
  PARTES_PORTICO,
  PARTE_PORTICO_LABEL,
  TIPOS_DOCUMENTO,
  TIPOS_PORTICO,
  TIPO_DOCUMENTO_LABEL,
  TIPO_PORTICO_LABEL,
  type DocumentoPortico,
  type Ejecutor,
  type EstadoIntervencionPortico,
  type IntervencionPortico,
  type PartePortico,
  type Portico,
  type TipoDocumento,
  type TipoPortico,
} from "@/lib/portico/logica";

// ---------------------------------------------------------------------------------------------
// Piezas
// ---------------------------------------------------------------------------------------------

function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{etiqueta}</span>
      {children}
      {ayuda ? <span className="block text-xs text-muted-foreground">{ayuda}</span> : null}
    </label>
  );
}

function Chips<T extends string>({
  opciones,
  etiquetas,
  elegidos,
  onCambiar,
}: {
  opciones: readonly T[];
  etiquetas: Record<T, string>;
  elegidos: T[];
  onCambiar: (nuevos: T[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {opciones.map((o) => {
        const activo = elegidos.includes(o);
        return (
          <button
            key={o}
            type="button"
            aria-pressed={activo}
            onClick={() => onCambiar(activo ? elegidos.filter((x) => x !== o) : opciones.filter((x) => x === o || elegidos.includes(x)))}
            className={`min-h-10 rounded-full border px-3 text-sm ${
              activo ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white"
            }`}
          >
            {etiquetas[o]}
          </button>
        );
      })}
    </div>
  );
}

const CLASE_SELECT = "h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm";

function Pie({ onCerrar, ocupado, textoGuardar = "Guardar" }: { onCerrar: () => void; ocupado?: boolean; textoGuardar?: string }) {
  return (
    <DialogFooter className="gap-2">
      <button type="button" onClick={onCerrar} disabled={ocupado} className="h-11 rounded-xl border px-4 text-sm disabled:opacity-60">
        Cancelar
      </button>
      <button
        type="submit"
        disabled={ocupado}
        className="h-11 rounded-xl bg-[#e30613] px-4 text-sm font-semibold text-white disabled:opacity-60"
      >
        {ocupado ? "Guardando…" : textoGuardar}
      </button>
    </DialogFooter>
  );
}

/** Guarda mostrando "Guardando…"; si falla, deja el formulario abierto con el mensaje. */
async function intentar(
  fn: () => void | Promise<void>,
  setOcupado: (b: boolean) => void,
  setError: (s: string | null) => void,
) {
  setOcupado(true);
  setError(null);
  try {
    await fn();
  } catch (err) {
    setError(err instanceof Error ? err.message : "No se pudo guardar.");
  } finally {
    setOcupado(false);
  }
}

function MensajeError({ texto }: { texto: string | null }) {
  return texto ? (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
      {texto}
    </p>
  ) : null;
}

/** "1.380.000" o "$ 1380000" → 1380000. Vacío → null. */
export function leerMonto(texto: string): number | null {
  const digitos = texto.replace(/\D/g, "");
  return digitos ? Number(digitos) : null;
}

function montoTexto(n: number | null): string {
  return n == null ? "" : new Intl.NumberFormat("es-CL").format(n);
}

// ---------------------------------------------------------------------------------------------
// Intervención (nueva, programar o editar)
// ---------------------------------------------------------------------------------------------

export type DatosIntervencion = Omit<IntervencionPortico, "id">;

export type InicioIntervencion = {
  /** Cambia cada vez que se abre el formulario, para que parta limpio. */
  clave: string;
  titulo: string;
  valores: DatosIntervencion;
};

export function intervencionVacia(hoy: string, parcial: Partial<DatosIntervencion> = {}): DatosIntervencion {
  return {
    tipos: [],
    partes: [],
    fechaInicio: hoy,
    fechaTermino: null,
    estado: "programada",
    ejecutor: "proveedor",
    proveedor: null,
    maestros: null,
    manoObra: null,
    costoEstimado: null,
    descripcion: "",
    ...parcial,
  };
}

export function DialogoIntervencion({
  inicio,
  proveedores,
  onGuardar,
  onCerrar,
}: {
  inicio: InicioIntervencion | null;
  proveedores: string[];
  onGuardar: (datos: DatosIntervencion) => void | Promise<void>;
  onCerrar: () => void;
}) {
  return (
    <Dialog open={inicio != null} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {inicio ? (
          <FormIntervencion key={inicio.clave} inicio={inicio} proveedores={proveedores} onGuardar={onGuardar} onCerrar={onCerrar} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormIntervencion({
  inicio,
  proveedores,
  onGuardar,
  onCerrar,
}: {
  inicio: InicioIntervencion;
  proveedores: string[];
  onGuardar: (datos: DatosIntervencion) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const v = inicio.valores;
  const [tipos, setTipos] = useState<TipoPortico[]>(v.tipos);
  const [partes, setPartes] = useState<PartePortico[]>(v.partes);
  const [fechaInicio, setFechaInicio] = useState(v.fechaInicio);
  const [fechaTermino, setFechaTermino] = useState(v.fechaTermino ?? "");
  const [estado, setEstado] = useState<EstadoIntervencionPortico>(v.estado);
  const [ejecutor, setEjecutor] = useState<Ejecutor>(v.ejecutor);
  const [proveedor, setProveedor] = useState(v.proveedor ?? "");
  const [maestros, setMaestros] = useState(v.maestros ?? "");
  const [manoObra, setManoObra] = useState(montoTexto(v.manoObra));
  const [costoEstimado, setCostoEstimado] = useState(montoTexto(v.costoEstimado));
  const [descripcion, setDescripcion] = useState(v.descripcion);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  function guardar(e: FormEvent) {
    e.preventDefault();
    if (tipos.length === 0) return setError("Elige al menos un tipo de trabajo.");
    if (!fechaInicio) return setError("Falta la fecha de inicio.");
    if (fechaTermino && fechaTermino < fechaInicio) return setError("La fecha de término no puede ser antes del inicio.");
    const datos: DatosIntervencion = {
      tipos,
      partes,
      fechaInicio,
      fechaTermino: fechaTermino || null,
      estado,
      ejecutor,
      proveedor: ejecutor === "proveedor" ? proveedor.trim() : null,
      maestros: ejecutor === "maestros" ? maestros.trim() || null : null,
      manoObra: ejecutor === "maestros" ? leerMonto(manoObra) : null,
      costoEstimado: leerMonto(costoEstimado),
      descripcion: descripcion.trim(),
    };
    void intentar(() => onGuardar(datos), setOcupado, setError);
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{inicio.titulo}</DialogTitle>
        <DialogDescription>Un trabajo puede tener varios tipos y tocar varias partes del pórtico.</DialogDescription>
      </DialogHeader>
      <Campo etiqueta="Tipo de trabajo">
        <Chips opciones={TIPOS_PORTICO} etiquetas={TIPO_PORTICO_LABEL} elegidos={tipos} onCambiar={setTipos} />
      </Campo>
      <Campo etiqueta="Partes del pórtico" ayuda="Opcional. Sirve para filtrar el historial por parte.">
        <Chips opciones={PARTES_PORTICO} etiquetas={PARTE_PORTICO_LABEL} elegidos={partes} onCambiar={setPartes} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Inicio">
          <Input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} required />
        </Campo>
        <Campo etiqueta="Término" ayuda="Opcional">
          <Input type="date" value={fechaTermino} onChange={(e) => setFechaTermino(e.target.value)} />
        </Campo>
      </div>
      <Campo etiqueta="Estado">
        <select className={CLASE_SELECT} value={estado} onChange={(e) => setEstado(e.target.value as EstadoIntervencionPortico)}>
          {(Object.keys(ESTADO_PORTICO_LABEL) as EstadoIntervencionPortico[]).map((s) => (
            <option key={s} value={s}>
              {ESTADO_PORTICO_LABEL[s]}
            </option>
          ))}
        </select>
      </Campo>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">¿Quién lo hace?</legend>
        <div className="flex gap-2">
          {(["maestros", "proveedor"] as const).map((x) => (
            <button
              key={x}
              type="button"
              aria-pressed={ejecutor === x}
              onClick={() => setEjecutor(x)}
              className={`min-h-11 flex-1 rounded-xl border px-3 text-sm ${
                ejecutor === x ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"
              }`}
            >
              {EJECUTOR_LABEL[x]}
            </button>
          ))}
        </div>
      </fieldset>
      {ejecutor === "proveedor" ? (
        <Campo
          etiqueta="Proveedor"
          ayuda="Elige de la lista de Proveedores o escribe uno nuevo (se agrega a la lista). Puede quedar vacío si aún no se sabe."
        >
          <Input list="portico-proveedores" value={proveedor} onChange={(e) => setProveedor(e.target.value)} />
          <datalist id="portico-proveedores">
            {proveedores.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </Campo>
      ) : (
        <>
          <Campo etiqueta="Maestros" ayuda="Opcional. Quiénes trabajaron.">
            <Input value={maestros} onChange={(e) => setMaestros(e.target.value)} />
          </Campo>
          <Campo etiqueta="Mano de obra ($ neto)" ayuda="Se anota a mano. Suma al costo cuando el trabajo está terminado.">
            <Input inputMode="numeric" value={manoObra} onChange={(e) => setManoObra(e.target.value)} placeholder="0" />
          </Campo>
        </>
      )}
      <Campo etiqueta="Costo estimado ($ neto)" ayuda="Opcional. Se usa solo si aún no hay cotización.">
        <Input inputMode="numeric" value={costoEstimado} onChange={(e) => setCostoEstimado(e.target.value)} placeholder="0" />
      </Campo>
      <Campo etiqueta="Descripción">
        <Textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)} rows={3} />
      </Campo>
      <MensajeError texto={error} />
      <Pie onCerrar={onCerrar} ocupado={ocupado} />
    </form>
  );
}

// ---------------------------------------------------------------------------------------------
// Documento (cotización, factura o boleta)
// ---------------------------------------------------------------------------------------------

export type DatosDocumento = Pick<DocumentoPortico, "tipo" | "numero" | "fecha" | "monto" | "nota">;

export function DialogoDocumento({
  abierto,
  hoy,
  actual,
  onGuardar,
  onCerrar,
}: {
  abierto: boolean;
  hoy: string;
  /** Si viene, se está editando ese documento. */
  actual: DocumentoPortico | null;
  /** `archivo`: el PDF o foto elegido (solo al agregar). */
  onGuardar: (datos: DatosDocumento, archivo: File | null) => void | Promise<void>;
  onCerrar: () => void;
}) {
  return (
    <Dialog open={abierto} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {abierto ? <FormDocumento key={actual?.id ?? "nuevo"} hoy={hoy} actual={actual} onGuardar={onGuardar} onCerrar={onCerrar} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function FormDocumento({
  hoy,
  actual,
  onGuardar,
  onCerrar,
}: {
  hoy: string;
  actual: DocumentoPortico | null;
  onGuardar: (datos: DatosDocumento, archivo: File | null) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const [tipo, setTipo] = useState<TipoDocumento>(actual?.tipo ?? "factura");
  const [numero, setNumero] = useState(actual?.numero ?? "");
  const [fecha, setFecha] = useState(actual?.fecha ?? hoy);
  const [monto, setMonto] = useState(montoTexto(actual?.monto ?? null));
  const [nota, setNota] = useState(actual?.nota ?? "");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  function guardar(e: FormEvent) {
    e.preventDefault();
    const valor = leerMonto(monto);
    if (valor == null) return setError("Falta el monto.");
    if (!fecha) return setError("Falta la fecha.");
    const datos: DatosDocumento = { tipo, numero: numero.trim(), fecha, monto: valor, nota: nota.trim() };
    void intentar(() => onGuardar(datos, actual ? null : archivo), setOcupado, setError);
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{actual ? "Editar documento" : "Agregar documento"}</DialogTitle>
        <DialogDescription>Las cotizaciones solo cuentan como costo estimado. Facturas y boletas suman al costo real.</DialogDescription>
      </DialogHeader>
      <div className="flex gap-2">
        {TIPOS_DOCUMENTO.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tipo === t}
            onClick={() => setTipo(t)}
            className={`min-h-11 flex-1 rounded-xl border text-sm ${tipo === t ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"}`}
          >
            {TIPO_DOCUMENTO_LABEL[t]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="N° (opcional)">
          <Input value={numero} onChange={(e) => setNumero(e.target.value)} />
        </Campo>
        <Campo etiqueta="Fecha">
          <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
        </Campo>
      </div>
      <Campo etiqueta="Monto ($ neto, sin IVA)">
        <Input inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0" />
      </Campo>
      <Campo etiqueta="Nota (opcional)">
        <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} />
      </Campo>
      {actual ? (
        <p className="text-xs text-neutral-600">
          Archivo: {actual.archivoNombre ?? "sin archivo"}. Para cambiar el archivo, borra el documento y agrégalo de nuevo.
        </p>
      ) : (
        <Campo etiqueta="Archivo (PDF o foto, opcional)">
          <input
            type="file"
            accept="application/pdf,image/*"
            className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:bg-white file:px-3 file:py-2"
            onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
          />
        </Campo>
      )}
      <MensajeError texto={error} />
      <Pie onCerrar={onCerrar} ocupado={ocupado} />
    </form>
  );
}

// ---------------------------------------------------------------------------------------------
// Datos del pórtico y frecuencias
// ---------------------------------------------------------------------------------------------

export function DialogoDatosPortico({
  abierto,
  portico,
  onGuardar,
  onCerrar,
}: {
  abierto: boolean;
  portico: Portico;
  onGuardar: (datos: Omit<Portico, "frecuencias">) => void | Promise<void>;
  onCerrar: () => void;
}) {
  return (
    <Dialog open={abierto} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {abierto ? <FormDatos portico={portico} onGuardar={onGuardar} onCerrar={onCerrar} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function FormDatos({
  portico,
  onGuardar,
  onCerrar,
}: {
  portico: Portico;
  onGuardar: (datos: Omit<Portico, "frecuencias">) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [d, setD] = useState({ ...portico, fechaInstalacion: portico.fechaInstalacion ?? "" });
  const cambiar = (k: keyof typeof d) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const datos: Omit<Portico, "frecuencias"> = {
          nombre: d.nombre.trim() || "Pórtico de entrada",
          ubicacion: d.ubicacion.trim(),
          medidas: d.medidas.trim(),
          materiales: d.materiales.trim(),
          fechaInstalacion: d.fechaInstalacion || null,
          notas: d.notas.trim(),
        };
        void intentar(() => onGuardar(datos), setOcupado, setError);
      }}
      className="space-y-4"
    >
      <DialogHeader>
        <DialogTitle>Datos del pórtico</DialogTitle>
      </DialogHeader>
      <Campo etiqueta="Nombre">
        <Input value={d.nombre} onChange={cambiar("nombre")} />
      </Campo>
      <Campo etiqueta="Ubicación">
        <Input value={d.ubicacion} onChange={cambiar("ubicacion")} />
      </Campo>
      <Campo etiqueta="Medidas">
        <Input value={d.medidas} onChange={cambiar("medidas")} placeholder="Ej: 12 m de ancho × 6 m de alto" />
      </Campo>
      <Campo etiqueta="Materiales">
        <Textarea value={d.materiales} onChange={cambiar("materiales")} rows={2} />
      </Campo>
      <Campo etiqueta="Fecha de instalación" ayuda="Opcional">
        <Input type="date" value={d.fechaInstalacion} onChange={cambiar("fechaInstalacion")} />
      </Campo>
      <Campo etiqueta="Notas">
        <Textarea value={d.notas} onChange={cambiar("notas")} rows={2} />
      </Campo>
      <MensajeError texto={error} />
      <Pie onCerrar={onCerrar} ocupado={ocupado} />
    </form>
  );
}

export function DialogoFrecuencias({
  abierto,
  frecuencias,
  onGuardar,
  onCerrar,
}: {
  abierto: boolean;
  frecuencias: Portico["frecuencias"];
  onGuardar: (f: Portico["frecuencias"]) => void | Promise<void>;
  onCerrar: () => void;
}) {
  return (
    <Dialog open={abierto} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {abierto ? <FormFrecuencias frecuencias={frecuencias} onGuardar={onGuardar} onCerrar={onCerrar} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function FormFrecuencias({
  frecuencias,
  onGuardar,
  onCerrar,
}: {
  frecuencias: Portico["frecuencias"];
  onGuardar: (f: Portico["frecuencias"]) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [valores, setValores] = useState<Record<TipoPortico, string>>(
    () => Object.fromEntries(TIPOS_PORTICO.map((t) => [t, frecuencias[t] == null ? "" : String(frecuencias[t])])) as Record<TipoPortico, string>,
  );
  const [error, setError] = useState<string | null>(null);

  function guardar(e: FormEvent) {
    e.preventDefault();
    const nuevas = {} as Portico["frecuencias"];
    for (const t of TIPOS_PORTICO) {
      const texto = valores[t].trim();
      if (!texto) {
        nuevas[t] = null;
        continue;
      }
      const n = Number(texto);
      if (!Number.isInteger(n) || n <= 0 || n > 120) {
        return setError(`${TIPO_PORTICO_LABEL[t]}: escribe un número de meses entre 1 y 120, o déjalo vacío.`);
      }
      nuevas[t] = n;
    }
    void intentar(() => onGuardar(nuevas), setOcupado, setError);
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Frecuencia de mantención</DialogTitle>
        <DialogDescription>Cada cuántos meses se repite cada tipo de trabajo. Vacío = solo cuando se necesita.</DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        {TIPOS_PORTICO.map((t) => (
          <label key={t} className="flex items-center justify-between gap-3">
            <span className="text-sm">{TIPO_PORTICO_LABEL[t]}</span>
            <span className="flex items-center gap-2">
              <Input
                inputMode="numeric"
                className="w-20 text-right"
                value={valores[t]}
                onChange={(e) => setValores({ ...valores, [t]: e.target.value })}
                placeholder="—"
              />
              <span className="w-12 text-sm text-neutral-500">meses</span>
            </span>
          </label>
        ))}
      </div>
      <MensajeError texto={error} />
      <Pie onCerrar={onCerrar} ocupado={ocupado} />
    </form>
  );
}
