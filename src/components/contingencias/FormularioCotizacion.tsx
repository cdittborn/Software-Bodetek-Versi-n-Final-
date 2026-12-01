"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  CAMPO,
  CAMPO_LEIDO,
  Campo,
  ZonaPdf,
  type EstadoLectura,
} from "@/components/contingencias/FormularioGasto";
import {
  ESTADO_COTIZACION_LABEL,
  ESTADOS_COTIZACION,
  TIPOS_CON_COTIZACION,
  type Cotizacion,
  type EstadoCotizacion,
} from "@/lib/contingencias/cotizaciones";
import { TIPO_GASTO_LABEL, type OpcionDestino, type TipoGasto } from "@/lib/contingencias/gastos";
import { leerCotizacion } from "@/lib/contingencias/leerDocumento";
import { textoDelPdf } from "@/lib/contingencias/leerPdf";
import { parseEnteroClp } from "@/lib/filtracion/materiales";
import { cn } from "@/lib/utils";

export type CotizacionNueva = Omit<Cotizacion, "id">;

type CampoAuto = "empresa" | "numero" | "fecha" | "monto";

const claveDe = (d: OpcionDestino) => d.recintoId ?? `texto:${d.destino}`;

type Props = {
  destinos: OpcionDestino[];
  onGuardar: (c: CotizacionNueva, pdf: File | null) => void | Promise<void>;
  onCancelar: () => void;
  textoGuardar?: string;
};

/** "Agregar cotización": se sube el PDF, se leen empresa, N°, fecha y monto neto, y se eligen las bodegas. */
export function FormularioCotizacion({ destinos, onGuardar, onCancelar, textoGuardar = "Guardar cotización" }: Props) {
  const [tipo, setTipo] = useState<TipoGasto>("contratista");
  const [empresa, setEmpresa] = useState("");
  const [numero, setNumero] = useState("");
  const [fecha, setFecha] = useState("");
  const [montoTxt, setMontoTxt] = useState("");
  const [estado, setEstado] = useState<EstadoCotizacion>("pendiente");
  const [bodegas, setBodegas] = useState<OpcionDestino[]>([]);
  const [agregar, setAgregar] = useState("");
  const [pdf, setPdf] = useState<File | null>(null);
  const [lectura, setLectura] = useState<EstadoLectura>({ estado: "vacio" });
  const [leidos, setLeidos] = useState<Set<CampoAuto>>(new Set());
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const monto = parseEnteroClp(montoTxt);
  const faltan: string[] = [];
  if (!empresa.trim()) faltan.push("empresa");
  if (monto == null || monto <= 0) faltan.push("monto neto");
  if (bodegas.length === 0) faltan.push("bodegas");

  const editado = (c: CampoAuto) =>
    setLeidos((s) => {
      if (!s.has(c)) return s;
      const n = new Set(s);
      n.delete(c);
      return n;
    });
  const marca = (c: CampoAuto) => (leidos.has(c) ? CAMPO_LEIDO : "");

  async function leer(file: File) {
    setPdf(file);
    setLectura({ estado: "leyendo" });
    const d = leerCotizacion(await textoDelPdf(file));
    if (d.leidos.length === 0) {
      setLectura({ estado: "sin_datos" });
      return;
    }
    // Solo llena campos vacíos o que ya venían del PDF: no pisa lo escrito a mano.
    const puede = (c: CampoAuto, v: string) => !v.trim() || leidos.has(c);
    const n = new Set(leidos);
    if (d.empresa && puede("empresa", empresa)) {
      setEmpresa(d.empresa);
      n.add("empresa");
    }
    if (d.numero && puede("numero", numero)) {
      setNumero(d.numero);
      n.add("numero");
    }
    if (d.fecha && puede("fecha", fecha)) {
      setFecha(d.fecha);
      n.add("fecha");
    }
    if (d.monto != null && puede("monto", montoTxt)) {
      setMontoTxt(String(d.monto));
      n.add("monto");
    }
    setLeidos(n);
    setLectura({ estado: "leido", campos: d.leidos.length });
  }

  async function guardar() {
    if (faltan.length || guardando || monto == null) return;
    setError(null);
    setGuardando(true);
    try {
      await onGuardar(
        {
          tipo,
          empresa: empresa.trim(),
          numero: numero.trim() || null,
          fecha: fecha || null,
          montoNeto: monto,
          estado,
          bodegas,
          tienePdf: !!pdf,
          pdfNombre: pdf?.name ?? null,
        },
        pdf,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar la cotización");
      setGuardando(false);
    }
  }

  const disponibles = destinos.filter((d) => !bodegas.some((b) => claveDe(b) === claveDe(d)));

  return (
    <form
      className="flex flex-col gap-5 rounded-xl border-2 border-[#c8102e] bg-white p-4 md:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <div>
        <h2 className="text-base font-semibold">Agregar cotización</h2>
        <p className="text-xs text-muted-foreground">
          Sube el PDF y los datos se llenan solos. El monto va sin IVA (neto). Los montos por bodega van después, en cada
          factura.
        </p>
      </div>

      <ZonaPdf
        titulo="Cotización (PDF)"
        ayuda="Arrastra el PDF aquí o toca para elegirlo. Llenaremos empresa, N°, fecha y monto neto."
        textoBoton="Subir PDF de la cotización"
        grande
        archivo={pdf}
        lectura={lectura}
        onArchivo={leer}
        onQuitar={() => {
          setPdf(null);
          setLectura({ estado: "vacio" });
        }}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Tipo de gasto</legend>
        <div className="grid grid-cols-3 gap-2">
          {TIPOS_CON_COTIZACION.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tipo === t}
              onClick={() => setTipo(t)}
              className={cn(
                "min-h-[44px] rounded-md border px-2 text-sm font-medium",
                tipo === t ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white hover:bg-zinc-50",
              )}
            >
              {TIPO_GASTO_LABEL[t]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        <Campo label="Empresa" leido={leidos.has("empresa")}>
          <input
            className={cn(CAMPO, marca("empresa"))}
            value={empresa}
            onChange={(e) => {
              setEmpresa(e.target.value);
              editado("empresa");
            }}
          />
        </Campo>
        <Campo label="N° de cotización (opcional)" leido={leidos.has("numero")}>
          <input
            className={cn(CAMPO, marca("numero"))}
            value={numero}
            onChange={(e) => {
              setNumero(e.target.value);
              editado("numero");
            }}
          />
        </Campo>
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
        <Campo label="Monto neto" leido={leidos.has("monto")}>
          <input
            inputMode="numeric"
            className={cn(CAMPO, marca("monto"))}
            value={montoTxt}
            onChange={(e) => {
              setMontoTxt(e.target.value);
              editado("monto");
            }}
            placeholder="Ej: 1500000"
          />
        </Campo>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Estado</legend>
        <div className="grid grid-cols-3 gap-2">
          {ESTADOS_COTIZACION.map((e) => (
            <button
              key={e}
              type="button"
              aria-pressed={estado === e}
              onClick={() => setEstado(e)}
              className={cn(
                "min-h-[44px] rounded-md border px-2 text-sm font-medium",
                estado === e ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white hover:bg-zinc-50",
              )}
            >
              {ESTADO_COTIZACION_LABEL[e]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Bodegas que cubre</span>
        {bodegas.length ? (
          <ul className="flex flex-wrap gap-2">
            {bodegas.map((b) => (
              <li key={claveDe(b)}>
                <button
                  type="button"
                  onClick={() => setBodegas((xs) => xs.filter((x) => claveDe(x) !== claveDe(b)))}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-zinc-300 bg-zinc-50 px-3 text-sm hover:bg-zinc-100"
                  aria-label={`Quitar ${b.destino}`}
                >
                  {b.destino} <span aria-hidden>×</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Aún no eliges bodegas.</p>
        )}
        <select
          className={CAMPO}
          value={agregar}
          onChange={(e) => {
            const d = destinos.find((x) => claveDe(x) === e.target.value);
            if (d) setBodegas((xs) => [...xs, d]);
            setAgregar("");
          }}
        >
          <option value="">+ Agregar bodega o espacio…</option>
          {disponibles.map((d) => (
            <option key={claveDe(d)} value={claveDe(d)}>
              {d.destino}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-3 border-t border-zinc-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className={cn("text-sm font-medium", faltan.length ? "text-[#a4131f]" : "text-emerald-700")}>
            {faltan.length ? `Falta: ${faltan.join(", ")}` : "Todo listo"}
          </p>
          {error ? (
            <p role="alert" className="text-sm font-medium text-[#a4131f]">
              {error}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant="outline" className="h-11 min-h-[44px]" onClick={onCancelar}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={faltan.length > 0 || guardando}
            className="h-11 min-h-[44px] bg-[#c8102e] text-white hover:bg-[#a4131f]"
          >
            {guardando ? "Guardando…" : textoGuardar}
          </Button>
        </div>
      </div>
    </form>
  );
}
