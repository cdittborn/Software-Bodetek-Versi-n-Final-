"use client";

import { AlertTriangle } from "lucide-react";
import type { TipoProblema } from "@/lib/filtracion/problemas";
import {
  AMBAR,
  ETIQUETA_MARCA,
  MOTIVO_RECINTO_LABEL,
  etiquetaZona,
  TEXTO_OCULTA,
  textoAviso,
  type CambioMarca,
  type MarcaLiquidador,
  type MotivoRecinto,
  type PuntoFaltante,
} from "@/lib/informe-seguro/marcasLiquidador";

const CHIP = "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold";
const BOTON = "h-11 rounded-lg border border-[#D5D7D3] bg-white px-3 text-[13px] font-semibold text-[#3A3F46] disabled:opacity-50";

/** Aviso de arriba. Liquidador: cuántos puntos faltan. Edición: confirmadas y por revisar. */
export function AvisoMarcas(props: {
  editando: boolean;
  visibles: number;
  porRevisar: number;
  filtroActivo: boolean;
  onFiltro: () => void;
}) {
  const { editando, visibles, porRevisar, filtroActivo } = props;
  if (!editando && visibles === 0) return null;
  return (
    <div
      role="status"
      className="mt-4 flex flex-col gap-3 rounded-[14px] border-2 px-4 py-3.5 min-[760px]:flex-row min-[760px]:items-center min-[760px]:justify-between"
      style={{ background: AMBAR.fondo, borderColor: AMBAR.borde, color: AMBAR.texto }}
    >
      <p className="flex items-start gap-2 text-[15px] font-semibold">
        <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
        <span>
          {editando ? (
            <>
              Marcas &ldquo;{ETIQUETA_MARCA}&rdquo;: el liquidador ve {visibles}{" "}
              {visibles === 1 ? "punto" : "puntos"}.
              {porRevisar > 0 ? (
                <>
                  {" "}
                  <strong>
                    {porRevisar} {porRevisar === 1 ? "marca está" : "marcas están"} por revisar
                  </strong>{" "}
                  (no las ve hasta que las confirmes).
                </>
              ) : null}
            </>
          ) : (
            textoAviso(visibles)
          )}
        </span>
      </p>
      {/* En la edición filtra la lista de recintos (Pendientes de inspección…), no este botón. */}
      {editando ? null : (
        <button
          type="button"
          onClick={props.onFiltro}
          aria-pressed={filtroActivo}
          className="h-11 shrink-0 rounded-[10px] border-2 bg-white px-4 text-sm font-bold"
          style={{ borderColor: AMBAR.borde, color: AMBAR.texto }}
        >
          {filtroActivo
            ? "Ver todos los recintos"
            : editando
              ? `Ver solo las por revisar (${porRevisar})`
              : "Ver solo lo que falta"}
        </button>
      )}
    </div>
  );
}

/** Indicador en la lista de recintos. */
export function IndicadorMarcas({ zonas, recinto, porRevisar }: { zonas: number; recinto: boolean; porRevisar: number }) {
  if (zonas === 0 && !recinto && porRevisar === 0) return null;
  const titulo =
    porRevisar > 0
      ? `${porRevisar} por revisar`
      : `${ETIQUETA_MARCA}${zonas > 0 ? `: ${zonas} ${zonas === 1 ? "zona" : "zonas"}` : ""}`;
  return (
    <span
      title={titulo}
      aria-label={titulo}
      className={`${CHIP} whitespace-nowrap ${porRevisar > 0 ? "border-dashed" : ""}`}
      style={{ background: AMBAR.fondo, borderColor: AMBAR.borde, color: AMBAR.texto }}
    >
      <AlertTriangle className="size-3.5" aria-hidden />
      {porRevisar > 0 ? `${porRevisar} por revisar` : zonas > 0 ? zonas : "!"}
    </span>
  );
}

/** Etiqueta ámbar del recinto (encabezado). */
export function EtiquetaMarcaRecinto({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <p
      className="mt-3 inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-sm font-bold"
      style={{ background: AMBAR.fondo, borderColor: AMBAR.borde, color: AMBAR.texto }}
    >
      <AlertTriangle className="size-4 shrink-0" aria-hidden />
      {texto}
    </p>
  );
}

/** En la edición: por qué el recinto no está en la inspección del liquidador. */
export function ControlMarcaRecinto(props: {
  trabajoId: string;
  marca: MarcaLiquidador | null;
  ocupado: boolean;
  onCambio: (c: CambioMarca) => void;
}) {
  const actual: MotivoRecinto | null =
    props.marca && props.marca.motivo !== "zona_no_anotada" ? props.marca.motivo : null;
  const opciones: [MotivoRecinto | null, string][] = [
    [null, "Sí lo inspeccionó"],
    ["no_levantado", MOTIVO_RECINTO_LABEL.no_levantado],
    ["solo_fotos", MOTIVO_RECINTO_LABEL.solo_fotos],
  ];
  return (
    <div className="mt-3 flex flex-col gap-1.5">
      <p className="text-[13px] font-semibold text-[#5B6169]">¿El liquidador inspeccionó este recinto?</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Inspección del liquidador">
        {opciones.map(([valor, texto]) => {
          const elegido = actual === valor;
          return (
            <button
              key={texto}
              type="button"
              role="radio"
              aria-checked={elegido}
              disabled={props.ocupado}
              onClick={() => !elegido && props.onCambio({ tipo: "recinto", trabajoId: props.trabajoId, motivo: valor })}
              className="h-11 rounded-lg border-2 px-3 text-[13px] font-semibold disabled:opacity-50"
              style={
                elegido
                  ? valor
                    ? { background: AMBAR.fondo, borderColor: AMBAR.borde, color: AMBAR.texto }
                    : { background: "#DDF2E8", borderColor: "#0B6B47", color: "#0B5E3E" }
                  : { background: "#FFFFFF", borderColor: "#D5D7D3", color: "#3A3F46" }
              }
            >
              {texto}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Marca de una zona en "Qué pasó": etiqueta ámbar y, en la edición, poner/quitar/confirmar. */
export function MarcaZona(props: {
  trabajoId: string;
  zona: TipoProblema;
  punto: PuntoFaltante | null;
  editando: boolean;
  ocupado: boolean;
  onCambio?: (c: CambioMarca) => void;
}) {
  const { punto, editando } = props;
  if (!editando) {
    return punto?.visible ? (
      <span className={CHIP} style={{ background: AMBAR.fondo, borderColor: AMBAR.borde, color: AMBAR.texto }}>
        <AlertTriangle className="size-3.5" aria-hidden />
        {etiquetaZona(props.zona)}
      </span>
    ) : null;
  }
  const onCambio = props.onCambio;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {punto ? (
          <span
            className={`${CHIP} ${punto.porRevisar ? "border-dashed" : ""}`}
            style={{ background: AMBAR.fondo, borderColor: AMBAR.borde, color: AMBAR.texto }}
          >
            <AlertTriangle className="size-3.5" aria-hidden />
            {punto.porRevisar ? `Por revisar · ${etiquetaZona(props.zona)}` : etiquetaZona(props.zona)}
          </span>
        ) : null}
        {onCambio ? (
          punto ? (
            <>
              {punto.porRevisar ? (
                <button
                  type="button"
                  disabled={props.ocupado}
                  onClick={() => onCambio({ tipo: "confirmar", trabajoId: props.trabajoId, zona: props.zona })}
                  className="h-11 rounded-lg border-2 px-3 text-[13px] font-bold disabled:opacity-50"
                  style={{ background: AMBAR.fondo, borderColor: AMBAR.borde, color: AMBAR.texto }}
                >
                  Confirmar marca
                </button>
              ) : null}
              <button
                type="button"
                disabled={props.ocupado}
                onClick={() => onCambio({ tipo: "zona", trabajoId: props.trabajoId, zona: props.zona, marcada: false })}
                className={BOTON}
              >
                Quitar marca
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={props.ocupado}
              onClick={() => onCambio({ tipo: "zona", trabajoId: props.trabajoId, zona: props.zona, marcada: true })}
              className={BOTON}
            >
              Marcar: {ETIQUETA_MARCA.toLowerCase()}
            </button>
          )
        ) : null}
      </div>
      {punto && punto.motivoOculta ? (
        <p className="text-[13px]" style={{ color: AMBAR.texto }}>
          {TEXTO_OCULTA[punto.motivoOculta]}
        </p>
      ) : null}
    </div>
  );
}
