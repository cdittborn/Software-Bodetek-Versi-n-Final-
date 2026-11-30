"use client";

import { useMemo, useState } from "react";
import { FileText, TriangleAlert, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  TIPO_DOCUMENTO_LABEL,
  TIPO_GASTO_LABEL,
  TIPOS_GASTO,
  erroresGasto,
  estadoReparto,
  ivaSugerido,
  repartoIgual,
  type GastoContingencia,
  type OpcionDestino,
  type RepartoGasto,
  type TipoDocumento,
  type TipoGasto,
} from "@/lib/contingencias/gastos";
import { lecturaUtil, leerCotizacion, leerFactura } from "@/lib/contingencias/leerDocumento";
import { esPdf, textoDelPdf } from "@/lib/contingencias/leerPdf";
import { alertasContingencia, empresaParecida, normalizarEmpresa } from "@/lib/contingencias/alertas";
// quienPaga (propuesta)
import { SelectorQuienPaga } from "@/components/contingencias/SelectorQuienPaga";
import type { Pagador } from "@/lib/contingencias/quienPaga";
import { parseEnteroClp } from "@/lib/filtracion/materiales";
import { formatMontoClp } from "@/lib/trabajos";
import {
  avanceCotizacion,
  etiquetaCotizacion,
  type Cotizacion,
} from "@/lib/contingencias/cotizaciones";
import { cn } from "@/lib/utils";

export type GastoNuevo = Omit<GastoContingencia, "id">;

/** PDFs elegidos en el formulario (se suben al guardar). */
export type ArchivosGasto = { documento: File | null; cotizacion: File | null };

type Props = {
  destinos: OpcionDestino[];
  /** Gastos ya registrados: para revisar cuotas/cotizaciones y sugerir empresas. */
  gastosExistentes?: GastoContingencia[];
  /** quienPaga (propuesta): muestra el selector "¿Quién paga?". */
  conQuienPaga?: boolean;
  onGuardar: (gasto: GastoNuevo, archivos: ArchivosGasto) => void | Promise<void>;
  onCancelar?: () => void;
  /** Texto del botón principal (en la demo dice que no se guarda). */
  textoGuardar?: string;
  /**
   * Cotizaciones del evento. Si vienen, la factura se asocia a una de ellas (y a una
   * cuota) en vez de escribir el N° y el monto cotizado a mano.
   */
  cotizaciones?: Cotizacion[];
};

/** Campos que se pueden llenar leyendo el PDF. */
type CampoAuto =
  | "empresa"
  | "fecha"
  | "tipoDocumento"
  | "numeroDocumento"
  | "neto"
  | "iva"
  | "numeroCotizacion"
  | "montoCotizacion";

export type EstadoLectura =
  | { estado: "vacio" }
  | { estado: "leyendo" }
  | { estado: "leido"; campos: number }
  | { estado: "sin_datos" };

export const MENSAJE_SOLO_PDF = "Solo se aceptan archivos PDF.";
export const MENSAJE_PDF_ILEGIBLE =
  "No pudimos leer este PDF. Puede ser un escaneo o una foto. Completa los datos a mano o sube el PDF original de la factura electrónica (el que llega por correo o se descarga del SII).";
const NOTA_LEIDO = "Leído del documento, revisa que esté bien";

export const CAMPO =
  "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 text-base outline-none md:text-sm focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10";
export const CAMPO_LEIDO = "border-sky-400 bg-sky-50/60";

function claveDe(d: Pick<OpcionDestino, "recintoId" | "destino">): string {
  return d.recintoId ?? `texto:${d.destino}`;
}


/** Formulario "Registrar gasto" con lectura del PDF y reparto por bodega (montos netos). */
const ID_BORRADOR = "__gasto-nuevo";

export function FormularioGasto({
  destinos,
  gastosExistentes = [],
  conQuienPaga = false,
  onGuardar,
  onCancelar,
  textoGuardar = "Guardar gasto",
  cotizaciones,
}: Props) {
  const [tipo, setTipo] = useState<TipoGasto>("contratista");
  const [empresa, setEmpresa] = useState("");
  const [fecha, setFecha] = useState("");
  const [detalle, setDetalle] = useState("");
  const [tipoDocumento, setTipoDocumento] = useState<TipoDocumento>("factura");
  const [numeroDocumento, setNumeroDocumento] = useState("");
  const [numeroCotizacion, setNumeroCotizacion] = useState("");
  const [montoCotizacionTxt, setMontoCotizacionTxt] = useState("");
  const [cuotaNumeroTxt, setCuotaNumeroTxt] = useState("");
  const [cuotaDeTxt, setCuotaDeTxt] = useState("");
  const [quienPaga, setQuienPaga] = useState<Pagador>("por_definir");
  const [netoTxt, setNetoTxt] = useState("");
  const [ivaTxt, setIvaTxt] = useState("");
  const [ivaManual, setIvaManual] = useState(false);
  const [documento, setDocumento] = useState<File | null>(null);
  const [cotizacion, setCotizacion] = useState<File | null>(null);
  const [lecturaDoc, setLecturaDoc] = useState<EstadoLectura>({ estado: "vacio" });
  const [lecturaCot, setLecturaCot] = useState<EstadoLectura>({ estado: "vacio" });
  const [totalDocumento, setTotalDocumento] = useState<number | null>(null);
  const [leidos, setLeidos] = useState<Set<CampoAuto>>(new Set());
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const [repartos, setRepartos] = useState<RepartoGasto[]>([]);
  const [destinoAgregar, setDestinoAgregar] = useState("");
  const [cotizacionId, setCotizacionId] = useState("");

  const neto = parseEnteroClp(netoTxt);
  const ivaCalculado = neto != null ? ivaSugerido(neto, tipoDocumento) : null;
  const iva = ivaManual ? parseEnteroClp(ivaTxt) : ivaCalculado;
  const total = neto != null && iva != null ? neto + iva : null;
  const totalNoCoincide =
    totalDocumento != null && total != null && Math.abs(totalDocumento - total) > 1;

  const estado = estadoReparto(neto ?? 0, repartos);
  const errores = erroresGasto({
    tipo,
    empresa,
    fecha,
    detalle,
    tipoDocumento,
    numeroDocumento,
    valorNeto: neto,
    valorIva: iva,
    repartos,
  });

  const esContratista = tipo === "contratista";
  /** Con cotizaciones del evento: la factura se asocia a una (todos los tipos menos personal). */
  const modoCotizaciones = cotizaciones !== undefined;
  const opcionesCotizacion = (cotizaciones ?? []).filter((c) => c.tipo === tipo && c.estado !== "rechazada");
  const cotizacionElegida = opcionesCotizacion.find((c) => c.id === cotizacionId) ?? null;
  const conCuota = modoCotizaciones ? cotizacionElegida != null : esContratista;
  const cuotaNumero = parseEnteroClp(cuotaNumeroTxt);
  const cuotaDe = parseEnteroClp(cuotaDeTxt);
  const cuotaIncompleta = (cuotaNumeroTxt.trim() !== "") !== (cuotaDeTxt.trim() !== "");
  const cuotaInvalida =
    cuotaNumero != null && cuotaDe != null && (cuotaNumero < 1 || cuotaDe < 1 || cuotaNumero > cuotaDe);
  const cuota =
    conCuota && cuotaNumero != null && cuotaDe != null && !cuotaInvalida
      ? { numero: cuotaNumero, de: cuotaDe }
      : null;

  const empresasExistentes = [
    ...new Set(gastosExistentes.filter((g) => g.tipo !== "personal").map((g) => normalizarEmpresa(g.empresa))),
  ];
  const sugerenciaEmpresa =
    tipo !== "personal" && empresa.trim() ? empresaParecida(empresa, empresasExistentes) : null;

  /** Avisos en vivo del gasto que se está escribiendo (no impiden guardar). */
  const avisos = (() => {
    if (neto == null || iva == null) return [];
    const borrador: GastoContingencia = {
      id: ID_BORRADOR,
      tipo,
      empresa: normalizarEmpresa(empresa),
      fecha: fecha || null,
      detalle,
      tipoDocumento: tipo === "personal" ? "otro" : tipoDocumento,
      numeroDocumento: numeroDocumento || null,
      numeroCotizacion: modoCotizaciones
        ? (cotizacionElegida?.numero ?? null)
        : esContratista
          ? numeroCotizacion.trim() || null
          : null,
      montoCotizacion: modoCotizaciones
        ? (cotizacionElegida?.montoNeto ?? null)
        : esContratista
          ? parseEnteroClp(montoCotizacionTxt)
          : null,
      valorNeto: neto,
      valorIva: iva,
      valorTotal: neto + iva,
      tieneDocumentoAdjunto: false,
      tieneCotizacionAdjunta: false,
      cuota,
      repartos,
    };
    return alertasContingencia([...gastosExistentes, borrador], {
      nombresBodegas: destinos.map((d) => d.destino),
    }).filter((a) => a.gastoIds.includes(ID_BORRADOR) && a.tipo !== "empresa_parecida");
  })();

  const disponibles = useMemo(() => {
    const usados = new Set(repartos.map(claveDe));
    return destinos.filter((d) => !usados.has(claveDe(d)));
  }, [destinos, repartos]);

  /** Quita la marca "Leído del documento" cuando la persona edita el campo. */
  function editado(campo: CampoAuto) {
    setLeidos((s) => {
      if (!s.has(campo)) return s;
      const n = new Set(s);
      n.delete(campo);
      return n;
    });
  }

  /** Un campo se llena desde el PDF solo si está vacío o si ya venía del PDF: no pisa lo escrito a mano. */
  function sePuedeLlenar(campo: CampoAuto, valorActual: string): boolean {
    return !valorActual.trim() || leidos.has(campo);
  }

  async function leerDocumento(file: File) {
    setDocumento(file);
    setTotalDocumento(null);
    setLecturaDoc({ estado: "leyendo" });
    const d = leerFactura(await textoDelPdf(file));
    if (!lecturaUtil(d)) {
      setLecturaDoc({ estado: "sin_datos" });
      return;
    }
    const nuevos = new Set(leidos);
    const marcar = (c: CampoAuto) => nuevos.add(c);
    if (d.empresa && sePuedeLlenar("empresa", empresa)) {
      setEmpresa(d.empresa);
      marcar("empresa");
    }
    if (d.fecha && sePuedeLlenar("fecha", fecha)) {
      setFecha(d.fecha);
      marcar("fecha");
    }
    if (d.tipoDocumento) {
      setTipoDocumento(d.tipoDocumento);
      marcar("tipoDocumento");
    }
    if (d.numeroDocumento && sePuedeLlenar("numeroDocumento", numeroDocumento)) {
      setNumeroDocumento(d.numeroDocumento);
      marcar("numeroDocumento");
    }
    if (d.neto != null && sePuedeLlenar("neto", netoTxt)) {
      setNetoTxt(String(d.neto));
      marcar("neto");
      if (d.iva != null) {
        setIvaManual(true);
        setIvaTxt(String(d.iva));
        marcar("iva");
      } else {
        setIvaManual(false);
      }
    }
    if (d.total != null) setTotalDocumento(d.total);
    setLeidos(nuevos);
    setLecturaDoc({ estado: "leido", campos: d.leidos.length });
  }

  async function leerCotizacionPdf(file: File) {
    setCotizacion(file);
    setLecturaCot({ estado: "leyendo" });
    const c = leerCotizacion(await textoDelPdf(file));
    if (!c.numero && c.monto == null) {
      setLecturaCot({ estado: "sin_datos" });
      return;
    }
    const nuevos = new Set(leidos);
    if (c.numero && sePuedeLlenar("numeroCotizacion", numeroCotizacion)) {
      setNumeroCotizacion(c.numero);
      nuevos.add("numeroCotizacion");
    }
    if (c.monto != null && sePuedeLlenar("montoCotizacion", montoCotizacionTxt)) {
      setMontoCotizacionTxt(String(c.monto));
      nuevos.add("montoCotizacion");
    }
    setLeidos(nuevos);
    // Aquí solo se usan el N° y el monto (la empresa y la fecha son de la factura).
    setLecturaCot({
      estado: "leido",
      campos: c.leidos.filter((x) => x === "numeroCotizacion" || x === "montoCotizacion").length,
    });
  }

  function quitarDocumento() {
    setDocumento(null);
    setTotalDocumento(null);
    setLecturaDoc({ estado: "vacio" });
  }

  function quitarCotizacion() {
    setCotizacion(null);
    setLecturaCot({ estado: "vacio" });
  }

  function agregarDestino(clave: string) {
    const d = destinos.find((x) => claveDe(x) === clave);
    if (!d) return;
    const resto = Math.max(0, (neto ?? 0) - estado.asignado);
    setRepartos((rs) => [...rs, { ...d, montoNeto: resto }]);
    setDestinoAgregar("");
  }

  function repartirIgual() {
    if (neto == null || repartos.length === 0) return;
    setRepartos(repartoIgual(neto, repartos));
  }

  async function guardar() {
    if (errores.length > 0 || neto == null || iva == null || guardando || cuotaIncompleta || cuotaInvalida) return;
    const conCotizacion = modoCotizaciones ? cotizacionElegida != null : tipo === "contratista";
    const conDocumento = tipo !== "personal";
    const gasto: GastoNuevo = {
      tipo,
      empresa: normalizarEmpresa(empresa),
      fecha: fecha || null,
      detalle: detalle.trim(),
      tipoDocumento,
      numeroDocumento: numeroDocumento.trim() || null,
      numeroCotizacion: modoCotizaciones
        ? (cotizacionElegida?.numero ?? null)
        : conCotizacion
          ? numeroCotizacion.trim() || null
          : null,
      montoCotizacion: modoCotizaciones
        ? (cotizacionElegida?.montoNeto ?? null)
        : conCotizacion
          ? parseEnteroClp(montoCotizacionTxt)
          : null,
      valorNeto: neto,
      valorIva: iva,
      valorTotal: neto + iva,
      tieneDocumentoAdjunto: conDocumento && documento != null,
      tieneCotizacionAdjunta: modoCotizaciones ? !!cotizacionElegida?.tienePdf : conCotizacion && cotizacion != null,
      cuota: conCotizacion ? cuota : null,
      ...(modoCotizaciones ? { cotizacionId: cotizacionElegida?.id ?? null } : {}),
      ...(conQuienPaga ? { quienPaga } : {}),
      repartos,
    };
    setErrorGuardar(null);
    setGuardando(true);
    try {
      await onGuardar(gasto, {
        documento: conDocumento ? documento : null,
        cotizacion: conCotizacion && !modoCotizaciones ? cotizacion : null,
      });
    } catch (e) {
      setErrorGuardar(e instanceof Error ? e.message : "No se pudo guardar el gasto");
    } finally {
      setGuardando(false);
    }
  }

  const esPersonal = tipo === "personal";
  const marca = (c: CampoAuto) => (leidos.has(c) ? CAMPO_LEIDO : "");

  return (
    <form
      className="flex flex-col gap-5 rounded-xl border-2 border-[#c8102e] bg-white p-4 md:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <div>
        <h2 className="text-base font-semibold">Registrar gasto</h2>
        <p className="text-xs text-muted-foreground">
          Sube la factura o boleta y los datos se llenan solos. Los montos van sin IVA (neto).
        </p>
      </div>

      {!esPersonal ? (
        <ZonaPdf
          titulo="Factura o boleta (PDF)"
          ayuda="Arrastra el PDF aquí o toca para elegirlo. Llenaremos empresa, fecha, número y montos."
          grande
          archivo={documento}
          lectura={lecturaDoc}
          onArchivo={leerDocumento}
          onQuitar={quitarDocumento}
        />
      ) : null}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Tipo de gasto</legend>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {TIPOS_GASTO.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tipo === t}
              onClick={() => setTipo(t)}
              className={cn(
                "min-h-[44px] rounded-md border px-3 text-sm font-medium",
                tipo === t
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-300 bg-white hover:bg-zinc-50",
              )}
            >
              {TIPO_GASTO_LABEL[t]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Campo label={esPersonal ? "Nombre" : "Empresa"} leido={leidos.has("empresa")}>
            <input
              className={cn(CAMPO, marca("empresa"))}
              value={empresa}
              onChange={(e) => {
                setEmpresa(e.target.value);
                editado("empresa");
              }}
              onBlur={() => setEmpresa((v) => normalizarEmpresa(v))}
            />
          </Campo>
          {sugerenciaEmpresa ? (
            <div className="flex flex-wrap items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <span>
                Se parece a <strong>{sugerenciaEmpresa}</strong>, ya registrada. ¿Es la misma?
              </span>
              <button
                type="button"
                onClick={() => {
                  setEmpresa(sugerenciaEmpresa);
                  editado("empresa");
                }}
                className="inline-flex min-h-[44px] items-center rounded-md border border-amber-300 bg-white px-3 font-medium hover:bg-amber-100"
              >
                Usar «{sugerenciaEmpresa}»
              </button>
            </div>
          ) : null}
        </div>
        <Campo label="Fecha (opcional)" leido={leidos.has("fecha")}>
          <input
            type="date"
            className={cn(CAMPO, marca("fecha"))}
            value={fecha}
            onChange={(e) => {
              setFecha(e.target.value);
              editado("fecha");
            }}
          />
        </Campo>
        <Campo label={esPersonal ? "Detalle (opcional)" : "Detalle"} className="md:col-span-2">
          <textarea
            className={cn(CAMPO, "h-auto min-h-[72px] py-2")}
            value={detalle}
            onChange={(e) => setDetalle(e.target.value)}
            placeholder={esPersonal ? "Ej: costo empresa septiembre y octubre" : "Ej: reparación techumbre bodega 12"}
          />
        </Campo>

        {!esPersonal ? (
          <>
            <Campo label="Tipo de documento" leido={leidos.has("tipoDocumento")}>
              <select
                className={cn(CAMPO, marca("tipoDocumento"))}
                value={tipoDocumento}
                onChange={(e) => {
                  setTipoDocumento(e.target.value as TipoDocumento);
                  setIvaManual(false);
                  editado("tipoDocumento");
                  editado("iva");
                }}
              >
                {(Object.keys(TIPO_DOCUMENTO_LABEL) as TipoDocumento[]).map((d) => (
                  <option key={d} value={d}>
                    {TIPO_DOCUMENTO_LABEL[d]}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="N° de documento" leido={leidos.has("numeroDocumento")}>
              <input
                className={cn(CAMPO, marca("numeroDocumento"))}
                value={numeroDocumento}
                onChange={(e) => {
                  setNumeroDocumento(e.target.value);
                  editado("numeroDocumento");
                }}
              />
            </Campo>
          </>
        ) : null}
      </div>

      <div className="grid gap-4 rounded-lg bg-zinc-50 p-3 md:grid-cols-3">
        <Campo label="Valor neto" leido={leidos.has("neto")}>
          <input
            className={cn(CAMPO, marca("neto"))}
            inputMode="numeric"
            value={netoTxt}
            onChange={(e) => {
              setNetoTxt(e.target.value);
              setIvaManual(false);
              editado("neto");
              editado("iva");
            }}
            placeholder="0"
          />
        </Campo>
        <Campo
          label={tipoDocumento === "boleta_honorarios" && !esPersonal ? "IVA (boleta: sin IVA)" : "IVA"}
          leido={leidos.has("iva")}
        >
          <input
            className={cn(CAMPO, marca("iva"))}
            inputMode="numeric"
            value={ivaManual ? ivaTxt : ivaCalculado != null ? String(ivaCalculado) : ""}
            onChange={(e) => {
              setIvaManual(true);
              setIvaTxt(e.target.value);
              editado("iva");
            }}
          />
        </Campo>
        <Campo label="Total" leido={leidos.has("neto") && leidos.has("iva")}>
          <p className="flex h-11 items-center px-1 text-lg font-semibold tabular-nums">
            {total != null ? formatMontoClp(total) : "—"}
          </p>
        </Campo>
        {totalNoCoincide ? (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 md:col-span-3">
            El total del documento es {formatMontoClp(totalDocumento!)} y no coincide con neto + IVA (
            {formatMontoClp(total!)}). Revisa los montos.
          </p>
        ) : null}
      </div>

      {modoCotizaciones && !esPersonal ? (
        <div className="flex flex-col gap-4 rounded-lg border border-zinc-200 p-3">
          <Campo label="¿A qué cotización corresponde? (opcional)">
            <select
              className={CAMPO}
              value={cotizacionElegida?.id ?? ""}
              onChange={(e) => {
                const id = e.target.value;
                setCotizacionId(id);
                const c = opcionesCotizacion.find((x) => x.id === id);
                // Sugiere las bodegas de la cotización si todavía no hay reparto.
                if (c && repartos.length === 0 && c.bodegas.length > 0) {
                  setRepartos(c.bodegas.map((b) => ({ recintoId: b.recintoId, destino: b.destino, montoNeto: 0 })));
                }
              }}
            >
              <option value="">Sin cotización</option>
              {opcionesCotizacion.map((c) => (
                <option key={c.id} value={c.id}>
                  {etiquetaCotizacion(c, avanceCotizacion(c, gastosExistentes))}
                </option>
              ))}
            </select>
          </Campo>
          {opcionesCotizacion.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No hay cotizaciones de {TIPO_GASTO_LABEL[tipo].toLowerCase()}. Agrégala primero con &ldquo;+ Agregar
              cotización&rdquo;.
            </p>
          ) : null}
          {cotizacionElegida?.estado === "pendiente" ? (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Esta cotización está pendiente: al guardar la factura pasa a Aprobada.
            </p>
          ) : null}
          {cotizacionElegida ? (
            <fieldset className="flex flex-col gap-1.5 text-sm">
              <legend className="mb-1.5 font-medium">Cuota (opcional)</legend>
              <div className="flex items-center gap-2">
                <input
                  aria-label="Número de cuota"
                  className={cn(CAMPO, "w-20 text-center")}
                  inputMode="numeric"
                  placeholder="1"
                  value={cuotaNumeroTxt}
                  onChange={(e) => setCuotaNumeroTxt(e.target.value)}
                />
                <span className="text-muted-foreground">de</span>
                <input
                  aria-label="Total de cuotas"
                  className={cn(CAMPO, "w-20 text-center")}
                  inputMode="numeric"
                  placeholder="2"
                  value={cuotaDeTxt}
                  onChange={(e) => setCuotaDeTxt(e.target.value)}
                />
              </div>
              <span className="text-xs text-muted-foreground">
                Si la cotización se paga en partes, indica qué cuota es esta factura.
              </span>
              {cuotaIncompleta || cuotaInvalida ? (
                <span className="text-xs font-medium text-[#a4131f]">
                  {cuotaInvalida ? "La cuota debe ser entre 1 y el total de cuotas." : "Completa los dos números de la cuota."}
                </span>
              ) : null}
            </fieldset>
          ) : null}
        </div>
      ) : tipo === "contratista" ? (
        <div className="flex flex-col gap-4 rounded-lg border border-zinc-200 p-3">
          <ZonaPdf
            titulo="Cotización (PDF, opcional)"
            ayuda="Llenaremos el N° y el monto cotizado."
            archivo={cotizacion}
            lectura={lecturaCot}
            onArchivo={leerCotizacionPdf}
            onQuitar={quitarCotizacion}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <Campo label="N° de cotización" leido={leidos.has("numeroCotizacion")}>
              <input
                className={cn(CAMPO, marca("numeroCotizacion"))}
                value={numeroCotizacion}
                onChange={(e) => {
                  setNumeroCotizacion(e.target.value);
                  editado("numeroCotizacion");
                }}
              />
            </Campo>
            <Campo label="Monto cotizado (neto)" leido={leidos.has("montoCotizacion")}>
              <input
                className={cn(CAMPO, marca("montoCotizacion"))}
                inputMode="numeric"
                value={montoCotizacionTxt}
                onChange={(e) => {
                  setMontoCotizacionTxt(e.target.value);
                  editado("montoCotizacion");
                }}
              />
            </Campo>
          </div>
          <fieldset className="flex flex-col gap-1.5 text-sm">
            <legend className="mb-1.5 font-medium">Cuota (opcional)</legend>
            <div className="flex items-center gap-2">
              <input
                aria-label="Número de cuota"
                className={cn(CAMPO, "w-20 text-center")}
                inputMode="numeric"
                placeholder="1"
                value={cuotaNumeroTxt}
                onChange={(e) => setCuotaNumeroTxt(e.target.value)}
              />
              <span className="text-muted-foreground">de</span>
              <input
                aria-label="Total de cuotas"
                className={cn(CAMPO, "w-20 text-center")}
                inputMode="numeric"
                placeholder="2"
                value={cuotaDeTxt}
                onChange={(e) => setCuotaDeTxt(e.target.value)}
              />
            </div>
            <span className="text-xs text-muted-foreground">
              Si la cotización se paga en partes, indica qué cuota es (en vez de escribir “50%” en el detalle).
            </span>
            {cuotaIncompleta || cuotaInvalida ? (
              <span className="text-xs font-medium text-[#a4131f]">
                {cuotaInvalida ? "La cuota debe ser entre 1 y el total de cuotas." : "Completa los dos números de la cuota."}
              </span>
            ) : null}
          </fieldset>
        </div>
      ) : null}

      {conQuienPaga ? <SelectorQuienPaga valor={quienPaga} onCambiar={setQuienPaga} /> : null}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">Reparto por bodega (neto)</legend>
        {esPersonal ? (
          <p className="text-xs text-muted-foreground">
            El personal puede quedar sin repartir: se mostrará como “Sin repartir” en el total por bodega.
          </p>
        ) : null}

        {repartos.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {repartos.map((r, i) => (
              <li key={claveDe(r)} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm">
                  {r.destino}
                  {!r.recintoId ? <span className="ml-1 text-xs text-sky-800">(sin recinto)</span> : null}
                </span>
                <input
                  aria-label={`Monto para ${r.destino}`}
                  className={cn(CAMPO, "w-36 text-right tabular-nums")}
                  inputMode="numeric"
                  value={String(r.montoNeto)}
                  onChange={(e) => {
                    const v = parseEnteroClp(e.target.value) ?? 0;
                    setRepartos((rs) => rs.map((x, j) => (j === i ? { ...x, montoNeto: v } : x)));
                  }}
                />
                <button
                  type="button"
                  aria-label={`Quitar ${r.destino}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-md border border-zinc-300 text-lg text-zinc-600 hover:bg-zinc-50"
                  onClick={() => setRepartos((rs) => rs.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            aria-label="Agregar bodega o espacio"
            className={cn(CAMPO, "sm:flex-1")}
            value={destinoAgregar}
            onChange={(e) => agregarDestino(e.target.value)}
          >
            <option value="">+ Agregar bodega o espacio…</option>
            {disponibles.map((d) => (
              <option key={claveDe(d)} value={claveDe(d)}>
                {d.destino}
                {d.recintoId ? "" : " (sin recinto)"}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            className="h-11 min-h-[44px]"
            disabled={repartos.length < 2 || neto == null}
            onClick={repartirIgual}
          >
            Partes iguales
          </Button>
        </div>

        {neto != null && neto > 0 && repartos.length > 0 ? (
          <p
            className={cn(
              "rounded-md px-3 py-2 text-sm font-medium",
              estado.cuadra ? "bg-emerald-50 text-emerald-800" : "bg-[#fdeced] text-[#a4131f]",
            )}
          >
            {estado.cuadra
              ? `Reparto completo: ${formatMontoClp(estado.asignado)}`
              : estado.falta > 0
                ? `Repartido ${formatMontoClp(estado.asignado)} de ${formatMontoClp(neto)} · Falta repartir ${formatMontoClp(estado.falta)}`
                : `Repartido ${formatMontoClp(estado.asignado)}: sobran ${formatMontoClp(-estado.falta)}`}
          </p>
        ) : null}
      </fieldset>

      {avisos.length > 0 ? (
        <div role="status" className="flex flex-col gap-1.5">
          <p className="text-sm font-medium text-amber-900">Revisa antes de guardar (puedes guardar igual):</p>
          <ul className="flex flex-col gap-1.5">
            {avisos.map((a) => (
              <li
                key={a.clave}
                className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
              >
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>{a.mensaje}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 border-t border-zinc-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <p className={cn("text-sm font-medium", errores.length ? "text-[#a4131f]" : "text-emerald-700")}>
            {errores.length ? `Falta: ${errores.join(", ")}` : "Todo listo para guardar"}
          </p>
          {errorGuardar ? (
            <p role="alert" className="text-sm font-medium text-[#a4131f]">
              {errorGuardar}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {onCancelar ? (
            <Button type="button" variant="outline" className="h-11 min-h-[44px]" onClick={onCancelar}>
              Cancelar
            </Button>
          ) : null}
          <Button
            type="submit"
            disabled={errores.length > 0 || guardando || cuotaIncompleta || cuotaInvalida}
            className="h-11 min-h-[44px] bg-[#c8102e] text-white hover:bg-[#a4131f]"
          >
            {guardando ? "Guardando…" : textoGuardar}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function Campo({
  label,
  children,
  className,
  leido,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
  leido?: boolean;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5 text-sm", className)}>
      <label className="flex flex-col gap-1.5">
        <span className="font-medium">{label}</span>
        {children}
      </label>
      {leido ? <span className="text-xs font-medium text-sky-800">{NOTA_LEIDO}</span> : null}
    </div>
  );
}

/** Recuadro para subir un PDF (clic o arrastrar). Solo acepta PDF. */
export function ZonaPdf({
  titulo,
  ayuda,
  grande,
  textoBoton,
  archivo,
  lectura,
  onArchivo,
  onQuitar,
}: {
  titulo: string;
  ayuda: string;
  grande?: boolean;
  /** Texto del recuadro vacío (por defecto, el de la factura). */
  textoBoton?: string;
  archivo: File | null;
  lectura: EstadoLectura;
  onArchivo: (file: File) => void | Promise<void>;
  onQuitar: () => void;
}) {
  const [arrastrando, setArrastrando] = useState(false);
  const [errorTipo, setErrorTipo] = useState<string | null>(null);

  function recibir(file: File | undefined | null) {
    if (!file) return;
    if (!esPdf(file)) {
      setErrorTipo(MENSAJE_SOLO_PDF);
      return;
    }
    setErrorTipo(null);
    void onArchivo(file);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{titulo}</span>
      {archivo ? (
        <div className="flex flex-col gap-2 rounded-lg border border-zinc-300 bg-zinc-50 p-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex min-w-0 items-center gap-2 text-sm">
            <FileText aria-hidden className="size-5 shrink-0 text-[#c8102e]" />
            <span className="truncate">{archivo.name}</span>
          </span>
          <div className="flex gap-2">
            <label className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-md border border-zinc-300 bg-white px-3 text-sm font-medium hover:bg-zinc-100 sm:flex-none">
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(e) => {
                  recibir(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              Cambiar
            </label>
            <button
              type="button"
              onClick={() => {
                setErrorTipo(null);
                onQuitar();
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-md border border-zinc-300 bg-white px-3 text-sm font-medium hover:bg-zinc-100 sm:flex-none"
            >
              Quitar
            </button>
          </div>
        </div>
      ) : (
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setArrastrando(true);
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastrando(false);
            recibir(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 text-center",
            grande ? "min-h-[140px] py-6" : "min-h-[88px] py-4",
            arrastrando ? "border-[#c8102e] bg-[#fdeced]" : "border-zinc-300 bg-white hover:bg-zinc-50",
          )}
        >
          <input
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => {
              recibir(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <UploadCloud aria-hidden className={cn("text-zinc-400", grande ? "size-8" : "size-6")} />
          <span className="text-sm font-medium">{textoBoton ?? (grande ? "Subir PDF de la factura o boleta" : "Subir PDF")}</span>
          <span className="max-w-md text-xs text-muted-foreground">{ayuda}</span>
        </label>
      )}

      {errorTipo ? (
        <p role="alert" className="text-sm font-medium text-[#a4131f]">
          {errorTipo}
        </p>
      ) : null}
      {lectura.estado === "leyendo" ? (
        <p className="text-sm text-muted-foreground">Leyendo el documento…</p>
      ) : null}
      {lectura.estado === "leido" ? (
        <p className="rounded-md bg-sky-50 px-3 py-2 text-sm text-sky-900">
          Leímos {lectura.campos} dato{lectura.campos === 1 ? "" : "s"} del documento. Revisa los campos marcados en azul.
        </p>
      ) : null}
      {lectura.estado === "sin_datos" ? (
        <p role="status" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {MENSAJE_PDF_ILEGIBLE}
        </p>
      ) : null}
    </div>
  );
}
