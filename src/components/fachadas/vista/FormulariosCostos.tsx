"use client";

import { useState, type FormEvent } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BotonGuardar, CAMPO, Campo, textoIntervencion, useGuardado } from "@/components/fachadas/vista/Formularios";
import { CATEGORIA_DOCUMENTO_FACHADA_LABEL, TIPO_DOCUMENTO_FACHADA_LABEL } from "@/lib/fachadas/indicadores";
import {
  BLOQUE_LABEL,
  leerCantidad,
  leerPesos,
  tipoSugerido,
  totalPintura,
  UNIDADES_PINTURA,
  HOJALATERIA_TIPO_LABEL,
  type BloqueId,
  type HojalateriaTipo,
  type CategoriaDocumento,
  type DocumentoCosto,
  type TipoDocumento,
} from "@/lib/fachadas/vista/costos";
import { formatoPesos, TIPO_DEMO_LABEL, type FachadaVista, type IntervencionDemo } from "@/lib/fachadas/vista/logica";
import type { ProveedorVista } from "@/lib/fachadas/vista/real";
import type { DatosDocumentoCosto, DatosPintura, EleccionProveedor } from "@/lib/fachadas/vista/guardarReal";

const TIPOS: TipoDocumento[] = ["cotizacion", "factura", "boleta"];
const CATEGORIAS: CategoriaDocumento[] = ["mano_de_obra", "materiales", "hojalateria"];

export const ESTADOS_DOCUMENTO: Record<TipoDocumento, { valor: string; etiqueta: string }[]> = {
  cotizacion: [
    { valor: "pendiente", etiqueta: "Pendiente" },
    { valor: "aprobada", etiqueta: "Aprobada" },
    { valor: "rechazada", etiqueta: "Rechazada" },
  ],
  factura: [
    { valor: "pendiente", etiqueta: "Pendiente de pago" },
    { valor: "pagada", etiqueta: "Pagada" },
  ],
  boleta: [
    { valor: "pendiente", etiqueta: "Pendiente de pago" },
    { valor: "pagada", etiqueta: "Pagada" },
  ],
};

export function etiquetaEstadoDocumento(tipo: TipoDocumento, estado: string): string {
  return ESTADOS_DOCUMENTO[tipo].find((e) => e.valor === estado)?.etiqueta ?? estado;
}

const NUEVO = "__nuevo__";

function MensajeError({ texto }: { texto: string | null }) {
  return texto ? (
    <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
      {texto}
    </p>
  ) : null;
}

function Cancelar({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 rounded-md border border-neutral-300 px-4 text-sm">
      Cancelar
    </button>
  );
}

/** Lista de proveedores (la general) + "Nuevo proveedor…" con su nombre. */
function SelectorProveedor({
  proveedores,
  valor,
  onCambiar,
}: {
  proveedores: ProveedorVista[];
  valor: EleccionProveedor;
  onCambiar: (valor: EleccionProveedor) => void;
}) {
  const esNuevo = valor.nuevo != null;
  return (
    <div className="space-y-2">
      <Campo etiqueta="Proveedor">
        <select
          className={`${CAMPO} h-11`}
          value={esNuevo ? NUEVO : (valor.proveedorId ?? "")}
          onChange={(e) =>
            onCambiar(
              e.target.value === NUEVO
                ? { proveedorId: null, nuevo: "" }
                : { proveedorId: e.target.value || null, nuevo: null },
            )
          }
        >
          <option value="">— Sin proveedor —</option>
          {proveedores.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
          <option value={NUEVO}>+ Nuevo proveedor…</option>
        </select>
      </Campo>
      {esNuevo ? (
        <Campo etiqueta="Nombre del proveedor nuevo" ayuda="Queda también en la lista general de Proveedores.">
          <input
            className={`${CAMPO} h-11`}
            value={valor.nuevo ?? ""}
            maxLength={200}
            autoFocus
            onChange={(e) => onCambiar({ proveedorId: null, nuevo: e.target.value })}
          />
        </Campo>
      ) : null}
    </div>
  );
}

function revisarProveedor(valor: EleccionProveedor): string | null {
  if (valor.nuevo != null && !valor.nuevo.trim())
    return "Escribe el nombre del proveedor nuevo o elige uno de la lista.";
  return null;
}

// ----------------------------------------------------------------------------------------------------------
// Documento con N°, fecha, monto, proveedor y estado (subir uno nuevo o corregir uno subido)
// ----------------------------------------------------------------------------------------------------------

export type ContextoDocumento = {
  /** Intervención fija (desde su bloque) o elegir entre las de la fachada. */
  intervencionId?: string;
  categoria?: CategoriaDocumento;
  /** Si viene, se corrige este documento. */
  documento?: DocumentoCosto;
};

export function DialogoDocumentoCosto({
  contexto,
  nombreFachada,
  intervenciones,
  proveedores,
  hoy,
  conNota = false,
  conHojalateriaTipo = false,
  onCerrar,
  onGuardar,
}: {
  /** false si el SQL de hojalatería servicio/materiales (20261212120000) no está aplicado. */
  conHojalateriaTipo?: boolean;
  contexto: ContextoDocumento | null;
  nombreFachada: string;
  intervenciones: IntervencionDemo[];
  proveedores: ProveedorVista[];
  hoy: string;
  /** false si el SQL de la nota (20261210120000) no está aplicado: no se muestra el campo. */
  conNota?: boolean;
  onCerrar: () => void;
  onGuardar: (datos: DatosDocumentoCosto) => void | Promise<void>;
}) {
  return (
    <Dialog open={contexto != null} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {contexto ? (
          <FormDocumentoCosto
            contexto={contexto}
            nombreFachada={nombreFachada}
            intervenciones={intervenciones}
            proveedores={proveedores}
            hoy={hoy}
            conNota={conNota}
            conHojalateriaTipo={conHojalateriaTipo}
            onCerrar={onCerrar}
            onGuardar={onGuardar}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormDocumentoCosto({
  contexto,
  nombreFachada,
  intervenciones,
  proveedores,
  hoy,
  conNota,
  conHojalateriaTipo,
  onCerrar,
  onGuardar,
}: {
  conHojalateriaTipo: boolean;
  contexto: ContextoDocumento;
  nombreFachada: string;
  intervenciones: IntervencionDemo[];
  proveedores: ProveedorVista[];
  hoy: string;
  conNota: boolean;
  onCerrar: () => void;
  onGuardar: (datos: DatosDocumentoCosto) => void | Promise<void>;
}) {
  const doc = contexto.documento;
  const ordenadas = [...intervenciones].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
  const fija = doc?.intervencionId ?? contexto.intervencionId;
  const [intervencionId, setIntervencionId] = useState(fija ?? ordenadas[0]?.id ?? "");
  const categoriaInicial = doc?.categoria ?? contexto.categoria ?? "mano_de_obra";
  // Materiales y hojalatería casi nunca tienen cotización: parten como factura.
  const [tipo, setTipo] = useState<TipoDocumento>(doc?.tipo ?? tipoSugerido(categoriaInicial));
  const [tipoElegido, setTipoElegido] = useState(Boolean(doc));
  const [categoria, setCategoria] = useState<CategoriaDocumento>(categoriaInicial);
  const [nota, setNota] = useState(doc?.nota ?? "");
  const [hojaTipo, setHojaTipo] = useState<HojalateriaTipo | "">(doc?.hojalateriaTipo ?? "");
  const [numero, setNumero] = useState(doc?.numero ?? "");
  const [fecha, setFecha] = useState(doc?.fecha ?? hoy);
  const [monto, setMonto] = useState(doc?.valorNeto ? doc.valorNeto.toLocaleString("es-CL") : "");
  const [estado, setEstado] = useState(doc?.estado ?? "pendiente");
  const [proveedor, setProveedor] = useState<EleccionProveedor>({
    proveedorId: doc ? doc.proveedorId : null,
    nuevo: null,
  });
  const [archivo, setArchivo] = useState<File | null>(null);
  const { guardando, error, setError, guardar } = useGuardado();
  const intervencion = ordenadas.find((i) => i.id === intervencionId);

  function cambiarTipo(t: TipoDocumento) {
    setTipo(t);
    setTipoElegido(true);
    if (!ESTADOS_DOCUMENTO[t].some((e) => e.valor === estado)) setEstado("pendiente");
  }

  function cambiarCategoria(c: CategoriaDocumento) {
    setCategoria(c);
    if (tipoElegido) return;
    const t = tipoSugerido(c);
    setTipo(t);
    if (!ESTADOS_DOCUMENTO[t].some((e) => e.valor === estado)) setEstado("pendiente");
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!intervencionId) return setError("Elige la intervención.");
    if (!doc && !archivo) return setError("Elige el archivo.");
    const pesos = leerPesos(monto);
    if (!pesos.ok) return setError(pesos.mensaje);
    const errProveedor = revisarProveedor(proveedor);
    if (errProveedor) return setError(errProveedor);
    if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return setError("Revisa la fecha.");
    if (conHojalateriaTipo && categoria === "hojalateria" && !hojaTipo) {
      return setError("Indica si la hojalatería es Servicio o Materiales.");
    }
    void guardar(() =>
      onGuardar({
        intervencionId,
        tipoDocumento: tipo,
        categoria,
        numero: numero.trim() || null,
        fecha: fecha || null,
        valorNeto: pesos.valor,
        estado,
        proveedor,
        archivo,
        ...(conNota ? { nota: nota.trim() || null } : {}),
        ...(conHojalateriaTipo ? { hojalateriaTipo: categoria === "hojalateria" && hojaTipo ? hojaTipo : null } : {}),
      }),
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{doc ? "Editar documento" : "Subir documento"}</DialogTitle>
        <DialogDescription>{nombreFachada}</DialogDescription>
      </DialogHeader>
      {ordenadas.length === 0 ? (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Primero registra o programa una intervención: cada documento va asociado a una.
        </p>
      ) : (
        <>
          {fija ? (
            <p className="text-sm text-neutral-700">
              <span className="font-medium">Intervención:</span> {intervencion ? textoIntervencion(intervencion) : "—"}
            </p>
          ) : (
            <Campo etiqueta="Intervención">
              <select
                className={`${CAMPO} h-11`}
                value={intervencionId}
                onChange={(e) => setIntervencionId(e.target.value)}
              >
                {ordenadas.map((i) => (
                  <option key={i.id} value={i.id}>
                    {textoIntervencion(i)}
                  </option>
                ))}
              </select>
            </Campo>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Tipo de documento">
              <select
                className={`${CAMPO} h-11`}
                value={tipo}
                onChange={(e) => cambiarTipo(e.target.value as TipoDocumento)}
              >
                {TIPOS.map((t) => (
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
                onChange={(e) => cambiarCategoria(e.target.value as CategoriaDocumento)}
              >
                {CATEGORIAS.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORIA_DOCUMENTO_FACHADA_LABEL[c]}
                  </option>
                ))}
              </select>
            </Campo>
            {conHojalateriaTipo && categoria === "hojalateria" ? (
              <fieldset className="sm:col-span-2">
                <legend className="mb-1 text-sm font-medium text-neutral-800">Esta hojalatería es…</legend>
                <div className="flex flex-wrap gap-2">
                  {(["servicio", "materiales"] as const).map((t) => (
                    <label
                      key={t}
                      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm ${
                        hojaTipo === t ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white"
                      }`}
                    >
                      <input
                        type="radio"
                        name="hojalateria-tipo"
                        className="sr-only"
                        checked={hojaTipo === t}
                        onChange={() => setHojaTipo(t)}
                      />
                      {HOJALATERIA_TIPO_LABEL[t]}
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  Servicio (trabajo del hojalatero): suma a Proveedores. Materiales (planchas de zinc, zincalum, PV4…):
                  suma a Materiales y va en Suministro.
                </p>
              </fieldset>
            ) : null}
            <Campo etiqueta="N° (opcional)">
              <input
                className={`${CAMPO} h-11`}
                value={numero}
                maxLength={60}
                onChange={(e) => setNumero(e.target.value)}
              />
            </Campo>
            <Campo etiqueta="Fecha">
              <input type="date" className={`${CAMPO} h-11`} value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </Campo>
            <Campo etiqueta="Monto neto (sin IVA)" ayuda="En una boleta, el total de la boleta.">
              <input
                className={`${CAMPO} h-11`}
                inputMode="numeric"
                placeholder="Ej: 1.720.000"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
              />
            </Campo>
            <Campo etiqueta="Estado">
              <select className={`${CAMPO} h-11`} value={estado} onChange={(e) => setEstado(e.target.value)}>
                {ESTADOS_DOCUMENTO[tipo].map((e) => (
                  <option key={e.valor} value={e.valor}>
                    {e.etiqueta}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <SelectorProveedor proveedores={proveedores} valor={proveedor} onCambiar={setProveedor} />
          <Campo
            etiqueta={doc ? "Cambiar archivo (opcional)" : "Archivo (PDF o imagen)"}
            ayuda={doc ? `Archivo actual: ${doc.nombre}` : undefined}
          >
            <input
              type="file"
              accept="application/pdf,image/*"
              className="block w-full text-sm"
              onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
            />
          </Campo>
          {conNota ? (
            <Campo
              etiqueta="Nota (opcional)"
              ayuda="Ej.: «Esta factura incluye materiales de F-18 y F-19: $300.000 para F-18 y $200.000 para F-19»."
            >
              <textarea
                rows={3}
                maxLength={2000}
                className={`${CAMPO} py-2`}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
              />
            </Campo>
          ) : null}
          <p className="text-xs text-neutral-500">
            El costo de la intervención se calcula con las facturas y boletas. Las cotizaciones no suman y no son
            obligatorias (los materiales casi nunca tienen).
          </p>
        </>
      )}
      <MensajeError texto={error} />
      <DialogFooter>
        <Cancelar onClick={onCerrar} />
        {ordenadas.length ? <BotonGuardar guardando={guardando} /> : null}
      </DialogFooter>
    </form>
  );
}

// ----------------------------------------------------------------------------------------------------------
// Proveedor de un bloque
// ----------------------------------------------------------------------------------------------------------

export type ContextoProveedor = {
  intervencion: IntervencionDemo;
  bloque: BloqueId;
  proveedorId: string | null;
};

export function DialogoProveedorBloque({
  contexto,
  proveedores,
  onCerrar,
  onGuardar,
}: {
  contexto: ContextoProveedor | null;
  proveedores: ProveedorVista[];
  onCerrar: () => void;
  onGuardar: (eleccion: EleccionProveedor) => void | Promise<void>;
}) {
  return (
    <Dialog open={contexto != null} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {contexto ? (
          <FormProveedorBloque
            contexto={contexto}
            proveedores={proveedores}
            onCerrar={onCerrar}
            onGuardar={onGuardar}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FormProveedorBloque({
  contexto,
  proveedores,
  onCerrar,
  onGuardar,
}: {
  contexto: ContextoProveedor;
  proveedores: ProveedorVista[];
  onCerrar: () => void;
  onGuardar: (eleccion: EleccionProveedor) => void | Promise<void>;
}) {
  const [valor, setValor] = useState<EleccionProveedor>({
    proveedorId: contexto.proveedorId,
    nuevo: null,
  });
  const { guardando, error, setError, guardar } = useGuardado();
  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const err = revisarProveedor(valor);
    if (err) return setError(err);
    void guardar(() => onGuardar(valor));
  }
  return (
    <form onSubmit={enviar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Proveedor · {BLOQUE_LABEL[contexto.bloque]}</DialogTitle>
        <DialogDescription>{textoIntervencion(contexto.intervencion)}</DialogDescription>
      </DialogHeader>
      <SelectorProveedor proveedores={proveedores} valor={valor} onCambiar={setValor} />
      <MensajeError texto={error} />
      <DialogFooter>
        <Cancelar onClick={onCerrar} />
        <BotonGuardar guardando={guardando} />
      </DialogFooter>
    </form>
  );
}

// ----------------------------------------------------------------------------------------------------------
// Pintura usada (solo informativa)
// ----------------------------------------------------------------------------------------------------------

export function DialogoPintura({
  intervencion,
  onCerrar,
  onGuardar,
}: {
  intervencion: IntervencionDemo | null;
  onCerrar: () => void;
  onGuardar: (datos: DatosPintura) => void | Promise<void>;
}) {
  return (
    <Dialog open={intervencion != null} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {intervencion ? <FormPintura intervencion={intervencion} onCerrar={onCerrar} onGuardar={onGuardar} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function FormPintura({
  intervencion,
  onCerrar,
  onGuardar,
}: {
  intervencion: IntervencionDemo;
  onCerrar: () => void;
  onGuardar: (datos: DatosPintura) => void | Promise<void>;
}) {
  const [marca, setMarca] = useState("");
  const [color, setColor] = useState("");
  const [unidad, setUnidad] = useState<string>(UNIDADES_PINTURA[0]);
  const [cantidad, setCantidad] = useState("");
  const [precio, setPrecio] = useState("");
  const { guardando, error, setError, guardar } = useGuardado();

  const cant = leerCantidad(cantidad);
  const pesos = leerPesos(precio);
  const total = cant.ok && pesos.ok ? totalPintura({ cantidad: cant.valor, precioUnitario: pesos.valor }) : null;

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!marca.trim() && !color.trim()) return setError("Escribe al menos la marca o el color.");
    if (!cant.ok) return setError(cant.mensaje);
    if (!pesos.ok) return setError(pesos.mensaje);
    void guardar(() =>
      onGuardar({
        marca,
        color,
        unidad,
        cantidad: cant.valor,
        precioUnitario: pesos.valor,
      }),
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Agregar pintura usada</DialogTitle>
        <DialogDescription>{textoIntervencion(intervencion)}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Marca o calidad">
          <input className={`${CAMPO} h-11`} value={marca} maxLength={120} onChange={(e) => setMarca(e.target.value)} />
        </Campo>
        <Campo etiqueta="Color">
          <input className={`${CAMPO} h-11`} value={color} maxLength={120} onChange={(e) => setColor(e.target.value)} />
        </Campo>
        <Campo etiqueta="Unidad">
          <select className={`${CAMPO} h-11`} value={unidad} onChange={(e) => setUnidad(e.target.value)}>
            {UNIDADES_PINTURA.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Cantidad">
          <input
            className={`${CAMPO} h-11`}
            inputMode="decimal"
            placeholder="Ej: 4"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
          />
        </Campo>
        <Campo etiqueta="Precio por unidad">
          <input
            className={`${CAMPO} h-11`}
            inputMode="numeric"
            placeholder="Ej: 25.990"
            value={precio}
            onChange={(e) => setPrecio(e.target.value)}
          />
        </Campo>
        <div>
          <span className="mb-1 block text-sm font-medium text-neutral-800">Total</span>
          <p className="flex h-11 items-center text-sm font-semibold">{total != null ? formatoPesos(total) : "—"}</p>
        </div>
      </div>
      <p className="rounded-md bg-neutral-100 px-3 py-2 text-xs text-neutral-600">
        Solo informativo: no suma al costo de la intervención (el costo sale de las facturas y boletas).
      </p>
      <MensajeError texto={error} />
      <DialogFooter>
        <Cancelar onClick={onCerrar} />
        <BotonGuardar guardando={guardando} />
      </DialogFooter>
    </form>
  );
}

// ----------------------------------------------------------------------------------------------------------
// Frecuencias (cada cuántos meses toca cada trabajo)
// ----------------------------------------------------------------------------------------------------------

export type DatosFrecuencias = {
  limpieza: number;
  reparacion: number;
  pintura: number;
  hojalateria: number | null;
};

export function DialogoFrecuencias({
  fachada,
  nombreFachada,
  fase2Disponible,
  onCerrar,
  onGuardar,
}: {
  fachada: FachadaVista | null;
  nombreFachada: string;
  /** Sin el SQL de la fase 2 no se puede guardar la de hojalatería. */
  fase2Disponible: boolean;
  onCerrar: () => void;
  onGuardar: (datos: DatosFrecuencias) => void | Promise<void>;
}) {
  return (
    <Dialog open={fachada != null} onOpenChange={(a) => (a ? null : onCerrar())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {fachada ? (
          <FormFrecuencias
            fachada={fachada}
            nombreFachada={nombreFachada}
            fase2Disponible={fase2Disponible}
            onCerrar={onCerrar}
            onGuardar={onGuardar}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

const MESES_MAX = 240;

function FormFrecuencias({
  fachada,
  nombreFachada,
  fase2Disponible,
  onCerrar,
  onGuardar,
}: {
  fachada: FachadaVista;
  nombreFachada: string;
  fase2Disponible: boolean;
  onCerrar: () => void;
  onGuardar: (datos: DatosFrecuencias) => void | Promise<void>;
}) {
  const f = fachada.frecuencias;
  const [valores, setValores] = useState({
    limpieza: String(f?.limpieza || 6),
    reparacion: String(f?.reparacion || 24),
    pintura: String(f?.pintura || 24),
    hojalateria: f?.hojalateria ? String(f.hojalateria) : "",
  });
  const { guardando, error, setError, guardar } = useGuardado();

  function leer(texto: string): number | null {
    const t = texto.trim();
    if (!/^\d+$/.test(t)) return null;
    const n = Number(t);
    return n >= 1 && n <= MESES_MAX ? n : null;
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const limpieza = leer(valores.limpieza);
    const reparacion = leer(valores.reparacion);
    const pintura = leer(valores.pintura);
    if (limpieza == null || reparacion == null || pintura == null) {
      return setError(`Escribe los meses como número entero entre 1 y ${MESES_MAX}.`);
    }
    let hojalateria: number | null = null;
    if (valores.hojalateria.trim()) {
      hojalateria = leer(valores.hojalateria);
      if (hojalateria == null)
        return setError(`Hojalatería: escribe un número entero entre 1 y ${MESES_MAX}, o déjalo vacío.`);
    }
    void guardar(() => onGuardar({ limpieza, reparacion, pintura, hojalateria }));
  }

  const filas = [
    ["limpieza", TIPO_DEMO_LABEL.limpieza],
    ["reparacion", TIPO_DEMO_LABEL.reparacion],
    ["pintura", TIPO_DEMO_LABEL.pintura],
  ] as const;

  return (
    <form onSubmit={enviar} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Cada cuántos meses</DialogTitle>
        <DialogDescription>{nombreFachada}</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3">
        {filas.map(([clave, etiqueta]) => (
          <Campo key={clave} etiqueta={`${etiqueta} (meses)`}>
            <input
              className={`${CAMPO} h-11`}
              inputMode="numeric"
              value={valores[clave]}
              onChange={(e) => setValores((v) => ({ ...v, [clave]: e.target.value }))}
            />
          </Campo>
        ))}
        <Campo
          etiqueta={`${TIPO_DEMO_LABEL.hojalateria} (meses)`}
          ayuda={fase2Disponible ? "Vacío = sin frecuencia." : "Disponible cuando se aplique el SQL de la fase 2."}
        >
          <input
            className={`${CAMPO} h-11 disabled:bg-neutral-100`}
            inputMode="numeric"
            disabled={!fase2Disponible}
            value={valores.hojalateria}
            onChange={(e) => setValores((v) => ({ ...v, hojalateria: e.target.value }))}
          />
        </Campo>
      </div>
      <p className="text-xs text-neutral-500">
        La próxima intervención se calcula con el último trabajo terminado más estos meses. No va al calendario.
      </p>
      <MensajeError texto={error} />
      <DialogFooter>
        <Cancelar onClick={onCerrar} />
        <BotonGuardar guardando={guardando} />
      </DialogFooter>
    </form>
  );
}
