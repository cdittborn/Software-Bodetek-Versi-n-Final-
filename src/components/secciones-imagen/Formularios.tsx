"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { leerMonto } from "@/components/portico/Formularios";
import { SUGERENCIAS_BANDERA, type ConfigSeccion } from "@/lib/secciones-imagen/config";
import {
  EJECUTOR_LABEL,
  ESTADO_LABEL,
  type DatosElemento,
  type DatosIntervencion,
  type Ejecutor,
  type Elemento,
  type EstadoIntervencion,
  type Frecuencias,
  type ValorCampo,
} from "@/lib/secciones-imagen/logica";

/** Cotizaciones, facturas y boletas: el mismo formulario del Pórtico (no se cambia). */
export { DialogoDocumento } from "@/components/portico/Formularios";

// ---------------------------------------------------------------------------------------------
// Piezas (copiadas del Pórtico, que no se toca)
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

function Chips({
  opciones,
  etiquetas,
  elegidos,
  onCambiar,
}: {
  opciones: readonly string[];
  etiquetas: Record<string, string>;
  elegidos: string[];
  onCambiar: (nuevos: string[]) => void;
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
            className={`min-h-10 rounded-full border px-3 text-sm ${activo ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white"}`}
          >
            {etiquetas[o] ?? o}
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
      <button type="submit" disabled={ocupado} className="h-11 rounded-xl bg-[#e30613] px-4 text-sm font-semibold text-white disabled:opacity-60">
        {ocupado ? "Guardando…" : textoGuardar}
      </button>
    </DialogFooter>
  );
}

async function intentar(fn: () => void | Promise<void>, setOcupado: (b: boolean) => void, setError: (s: string | null) => void) {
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

function montoTexto(n: number | null): string {
  return n == null ? "" : new Intl.NumberFormat("es-CL").format(n);
}

// ---------------------------------------------------------------------------------------------
// Trabajo (nuevo, programar o editar)
// ---------------------------------------------------------------------------------------------

export type InicioIntervencion = {
  /** Cambia cada vez que se abre el formulario, para que parta limpio. */
  clave: string;
  titulo: string;
  valores: DatosIntervencion;
};

export function intervencionVacia(hoy: string, parcial: Partial<DatosIntervencion> = {}): DatosIntervencion {
  return {
    tipos: [],
    elementoIds: [],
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
  config,
  inicio,
  elementos,
  proveedores,
  onGuardar,
  onCerrar,
}: {
  config: ConfigSeccion;
  inicio: InicioIntervencion | null;
  elementos: Elemento[];
  proveedores: string[];
  onGuardar: (datos: DatosIntervencion) => void | Promise<void>;
  onCerrar: () => void;
}) {
  return (
    <Dialog open={inicio != null} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {inicio ? (
          <FormIntervencion
            key={inicio.clave}
            config={config}
            inicio={inicio}
            elementos={elementos}
            proveedores={proveedores}
            onGuardar={onGuardar}
            onCerrar={onCerrar}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormIntervencion({
  config,
  inicio,
  elementos,
  proveedores,
  onGuardar,
  onCerrar,
}: {
  config: ConfigSeccion;
  inicio: InicioIntervencion;
  elementos: Elemento[];
  proveedores: string[];
  onGuardar: (datos: DatosIntervencion) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const v = inicio.valores;
  const [tipos, setTipos] = useState<string[]>(v.tipos);
  const [elegidos, setElegidos] = useState<string[]>(v.elementoIds);
  const [fechaInicio, setFechaInicio] = useState(v.fechaInicio);
  const [fechaTermino, setFechaTermino] = useState(v.fechaTermino ?? "");
  const [estado, setEstado] = useState<EstadoIntervencion>(v.estado);
  const [ejecutor, setEjecutor] = useState<Ejecutor>(v.ejecutor);
  const [proveedor, setProveedor] = useState(v.proveedor ?? "");
  const [maestros, setMaestros] = useState(v.maestros ?? "");
  const [manoObra, setManoObra] = useState(montoTexto(v.manoObra));
  const [costoEstimado, setCostoEstimado] = useState(montoTexto(v.costoEstimado));
  const [descripcion, setDescripcion] = useState(v.descripcion);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Se muestran los en uso y, si el trabajo ya tenía alguno retirado, también ese.
  const visibles = elementos.filter((e) => e.activo || v.elementoIds.includes(e.id));
  const ids = visibles.map((e) => e.id);
  const etiquetas = Object.fromEntries(visibles.map((e) => [e.id, `${e.codigo} · ${e.nombre}`]));
  const todos = ids.length > 0 && ids.every((id) => elegidos.includes(id));
  const uno = config.articulo === "la" ? "una" : "un";

  function guardar(e: FormEvent) {
    e.preventDefault();
    if (elegidos.length === 0) return setError(`Elige al menos ${uno} ${config.singular}.`);
    if (tipos.length === 0) return setError("Elige al menos un tipo de trabajo.");
    if (!fechaInicio) return setError("Falta la fecha de inicio.");
    if (fechaTermino && fechaTermino < fechaInicio) return setError("La fecha de término no puede ser antes del inicio.");
    const datos: DatosIntervencion = {
      tipos,
      elementoIds: ids.filter((id) => elegidos.includes(id)),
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
        <DialogDescription>
          Un trabajo puede cubrir varios {config.plural} y tener varios tipos. Su costo se reparte en partes iguales.
        </DialogDescription>
      </DialogHeader>
      <Campo etiqueta={config.titulo}>
        {visibles.length === 0 ? (
          <p className="text-sm text-neutral-500">
            Aún no hay {config.plural}. Agrega {uno} primero.
          </p>
        ) : (
          <div className="space-y-2">
            <Chips opciones={ids} etiquetas={etiquetas} elegidos={elegidos} onCambiar={setElegidos} />
            {visibles.length > 1 ? (
              <button type="button" onClick={() => setElegidos(todos ? [] : ids)} className="text-xs font-medium underline">
                {todos ? "Quitar todos" : `Elegir tod${config.articulo === "la" ? "as" : "os"}`}
              </button>
            ) : null}
          </div>
        )}
      </Campo>
      <Campo etiqueta="Tipo de trabajo">
        <Chips opciones={config.tipos} etiquetas={config.tipoLabel} elegidos={tipos} onCambiar={setTipos} />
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
        <select className={CLASE_SELECT} value={estado} onChange={(e) => setEstado(e.target.value as EstadoIntervencion)}>
          {(Object.keys(ESTADO_LABEL) as EstadoIntervencion[]).map((s) => (
            <option key={s} value={s}>
              {ESTADO_LABEL[s]}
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
              className={`min-h-11 flex-1 rounded-xl border px-3 text-sm ${ejecutor === x ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"}`}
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
          <Input list={`${config.seccion}-proveedores`} value={proveedor} onChange={(e) => setProveedor(e.target.value)} />
          <datalist id={`${config.seccion}-proveedores`}>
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
// Jardín o bandera (agregar o editar)
// ---------------------------------------------------------------------------------------------

export type InicioElemento = { clave: string; titulo: string; valores: DatosElemento; nota?: string };

export function elementoVacio(config: ConfigSeccion, codigo: string): DatosElemento {
  const datos: Record<string, ValorCampo> = {};
  for (const c of config.campos) datos[c.columna] = c.columna === config.columnaActivo ? true : null;
  return { codigo, nombre: "", ubicacion: "", notas: "", datos };
}

export function DialogoElemento({
  config,
  inicio,
  onGuardar,
  onCerrar,
}: {
  config: ConfigSeccion;
  inicio: InicioElemento | null;
  onGuardar: (datos: DatosElemento) => void | Promise<void>;
  onCerrar: () => void;
}) {
  return (
    <Dialog open={inicio != null} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {inicio ? <FormElemento key={inicio.clave} config={config} inicio={inicio} onGuardar={onGuardar} onCerrar={onCerrar} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function textoValor(v: ValorCampo): string {
  return v == null ? "" : typeof v === "number" ? String(v).replace(".", ",") : String(v);
}

function FormElemento({
  config,
  inicio,
  onGuardar,
  onCerrar,
}: {
  config: ConfigSeccion;
  inicio: InicioElemento;
  onGuardar: (datos: DatosElemento) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const v = inicio.valores;
  const [codigo, setCodigo] = useState(v.codigo);
  const [nombre, setNombre] = useState(v.nombre);
  const [ubicacion, setUbicacion] = useState(v.ubicacion);
  const [notas, setNotas] = useState(v.notas);
  const [campos, setCampos] = useState<Record<string, string>>(() =>
    Object.fromEntries(config.campos.map((c) => [c.columna, c.tipo === "si_no" ? (v.datos[c.columna] == null ? "" : v.datos[c.columna] ? "si" : "no") : textoValor(v.datos[c.columna] ?? null)])),
  );
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const esBandera = config.seccion === "banderas";

  function guardar(e: FormEvent) {
    e.preventDefault();
    if (!codigo.trim()) return setError("Falta el código.");
    if (!nombre.trim()) return setError(esBandera ? "Falta qué bandera es." : "Falta el nombre.");
    const datos: Record<string, ValorCampo> = {};
    for (const c of config.campos) {
      const t = (campos[c.columna] ?? "").trim();
      if (c.tipo === "si_no") datos[c.columna] = t === "" ? (c.columna === config.columnaActivo ? true : null) : t === "si";
      else if (c.tipo === "m2") {
        if (!t) datos[c.columna] = null;
        else {
          const n = Number(t.replace(/\./g, "").replace(",", "."));
          if (!Number.isFinite(n) || n <= 0) return setError(`${c.etiqueta}: escribe un número mayor que 0, o déjalo vacío.`);
          datos[c.columna] = Math.round(n * 10) / 10;
        }
      } else datos[c.columna] = t || null;
    }
    void intentar(
      () => onGuardar({ codigo: codigo.trim(), nombre: nombre.trim(), ubicacion: ubicacion.trim(), notas: notas.trim(), datos }),
      setOcupado,
      setError,
    );
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{inicio.titulo}</DialogTitle>
        {inicio.nota ? <DialogDescription>{inicio.nota}</DialogDescription> : null}
      </DialogHeader>
      <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
        <Campo etiqueta="Código">
          <Input value={codigo} onChange={(e) => setCodigo(e.target.value)} maxLength={20} />
        </Campo>
        <Campo etiqueta={esBandera ? "¿Qué bandera es?" : "Nombre"}>
          <Input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={200}
            list={esBandera ? "banderas-sugerencias" : undefined}
            placeholder={esBandera ? "Ej: Chile" : "Ej: Área verde frente"}
          />
          {esBandera ? (
            <datalist id="banderas-sugerencias">
              {SUGERENCIAS_BANDERA.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          ) : null}
        </Campo>
      </div>
      <Campo etiqueta={esBandera ? "Ubicación aproximada" : "Ubicación"} ayuda={config.ayudaUbicacion}>
        <Input value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} maxLength={500} />
      </Campo>
      {config.campos.map((c) =>
        c.tipo === "si_no" ? (
          <Campo key={c.columna} etiqueta={c.etiqueta} ayuda={c.ayuda}>
            <select
              className={CLASE_SELECT}
              value={campos[c.columna] ?? ""}
              onChange={(e) => setCampos({ ...campos, [c.columna]: e.target.value })}
            >
              {c.columna === config.columnaActivo ? null : <option value="">No sé</option>}
              <option value="si">Sí</option>
              <option value="no">No</option>
            </select>
          </Campo>
        ) : (
          <Campo key={c.columna} etiqueta={c.etiqueta} ayuda={c.ayuda}>
            <Input
              value={campos[c.columna] ?? ""}
              onChange={(e) => setCampos({ ...campos, [c.columna]: e.target.value })}
              inputMode={c.tipo === "m2" ? "decimal" : undefined}
              placeholder={c.placeholder}
              maxLength={c.max}
              list={c.sugerencias ? `${config.seccion}-${c.columna}` : undefined}
            />
            {c.sugerencias ? (
              <datalist id={`${config.seccion}-${c.columna}`}>
                {c.sugerencias.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            ) : null}
          </Campo>
        ),
      )}
      <Campo etiqueta="Notas">
        <Textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} maxLength={2000} />
      </Campo>
      <MensajeError texto={error} />
      <Pie onCerrar={onCerrar} ocupado={ocupado} />
    </form>
  );
}

// ---------------------------------------------------------------------------------------------
// Frecuencias (una sola por sección)
// ---------------------------------------------------------------------------------------------

export function DialogoFrecuencias({
  config,
  abierto,
  frecuencias,
  onGuardar,
  onCerrar,
}: {
  config: ConfigSeccion;
  abierto: boolean;
  frecuencias: Frecuencias;
  onGuardar: (f: Frecuencias) => void | Promise<void>;
  onCerrar: () => void;
}) {
  return (
    <Dialog open={abierto} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {abierto ? <FormFrecuencias config={config} frecuencias={frecuencias} onGuardar={onGuardar} onCerrar={onCerrar} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function FormFrecuencias({
  config,
  frecuencias,
  onGuardar,
  onCerrar,
}: {
  config: ConfigSeccion;
  frecuencias: Frecuencias;
  onGuardar: (f: Frecuencias) => void | Promise<void>;
  onCerrar: () => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [valores, setValores] = useState<Record<string, string>>(() =>
    Object.fromEntries(config.tipos.map((t) => [t, frecuencias[t] == null ? "" : String(frecuencias[t])])),
  );
  const [error, setError] = useState<string | null>(null);

  function guardar(e: FormEvent) {
    e.preventDefault();
    const nuevas: Frecuencias = {};
    for (const t of config.tipos) {
      const texto = (valores[t] ?? "").trim();
      if (!texto) {
        nuevas[t] = null;
        continue;
      }
      const n = Number(texto);
      if (!Number.isInteger(n) || n <= 0 || n > 120) {
        return setError(`${config.tipoLabel[t]}: escribe un número de meses entre 1 y 120, o déjalo vacío.`);
      }
      nuevas[t] = n;
    }
    void intentar(() => onGuardar(nuevas), setOcupado, setError);
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Frecuencia de mantención</DialogTitle>
        <DialogDescription>
          Cada cuántos meses se repite cada tipo de trabajo, para todos los {config.plural}. Vacío = solo cuando se necesita.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        {config.tipos.map((t) => (
          <label key={t} className="flex items-center justify-between gap-3">
            <span className="text-sm">{config.tipoLabel[t]}</span>
            <span className="flex items-center gap-2">
              <Input
                inputMode="numeric"
                className="w-20 text-right"
                value={valores[t] ?? ""}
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
