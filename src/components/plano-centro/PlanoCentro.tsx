"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as EventoPuntero } from "react";
import { Minus, Plus } from "lucide-react";
import {
  BASE_PLANO,
  ESPACIOS_PLANO,
  UNIDADES_PLANO,
  type FormaPlano,
  type RotuloPlano,
} from "@/components/fachadas/plano/geometria";
import {
  ALTO_PLANO,
  ANCHO_PLANO,
  centroRect,
  FRANJA_VICTOR_JARA,
  moverRect,
  rectEntre,
  rectValido,
  redimensionarRect,
  type RectPlano,
} from "@/lib/plano-centro/zonas";

/**
 * Plano del centro reutilizable con una capa de zonas rectangulares encima.
 * El fondo es el plano simplificado de Fachadas (se lee, no se cambia). Hoy lo usan los Jardines;
 * Recintos puede reutilizarlo con otra capa (estacionamientos) pasándole sus propias zonas.
 *
 * - Clic (o Enter) en una zona: onAbrir.
 * - `dibujando`: arrastrar sobre el plano marca una zona nueva (onDibujado).
 * - `editando`: la zona se mueve arrastrándola y cambia de tamaño con la esquina de abajo a la derecha.
 * - Lupa (+ / −) para acercar; con zoom, el plano se recorre deslizando (scroll normal).
 */

export type ZonaPlano = {
  id: string;
  codigo: string;
  nombre: string;
  rect: RectPlano;
  color: { fondo: string; borde: string };
  /** Texto extra para lectores de pantalla y la ayuda al pasar el mouse. */
  detalle?: string;
};

const ZOOMS = [1, 1.5, 2, 3, 4] as const;

function puntosAttr(puntos: readonly (readonly [number, number])[]): string {
  return puntos.map((p) => `${p[0]},${p[1]}`).join(" ");
}

function Rotulo({ rotulo }: { rotulo: RotuloPlano }) {
  return (
    <text
      x={rotulo.x}
      y={rotulo.y}
      fill={rotulo.fill}
      fontSize={rotulo.size}
      textAnchor={rotulo.textAnchor}
      transform={rotulo.rotacion == null ? undefined : `rotate(${rotulo.rotacion} ${rotulo.x} ${rotulo.y})`}
      pointerEvents="none"
    >
      {rotulo.texto}
    </text>
  );
}

function Forma({ forma }: { forma: FormaPlano }) {
  const points = puntosAttr(forma.puntos);
  return (
    <g pointerEvents="none">
      {forma.puntos.length >= 3 ? (
        <polygon
          points={points}
          fill={forma.fill}
          stroke={forma.stroke ?? "none"}
          strokeWidth={forma.strokeWidth ?? undefined}
          strokeDasharray={forma.dash ?? undefined}
          strokeLinejoin="round"
        />
      ) : null}
      {forma.puntos.length === 2 ? (
        <polyline
          points={points}
          fill="none"
          stroke={forma.stroke ?? "none"}
          strokeWidth={forma.strokeWidth ?? undefined}
          strokeDasharray={forma.dash ?? undefined}
        />
      ) : null}
      {forma.rotulos.map((r, i) => (
        <Rotulo key={i} rotulo={r} />
      ))}
    </g>
  );
}

/** El fondo del plano (calles, sitios, bodegas y locales). */
export function FondoPlanoCentro() {
  return (
    <>
      {BASE_PLANO.map((f, i) => (
        <Forma key={f.id ?? `base-${i}`} forma={f} />
      ))}
      {ESPACIOS_PLANO.map((f, i) => (
        <Forma key={f.id ?? `esp-${i}`} forma={f} />
      ))}
      {UNIDADES_PLANO.map((u) => (
        <Forma key={u.id} forma={u.forma} />
      ))}
    </>
  );
}

/** Capa extra (solo Jardines): la franja entre las construcciones y la calle Víctor Jara. */
function FranjaVictorJara() {
  const { calle, franja, entradaN26 } = FRANJA_VICTOR_JARA;
  return (
    <g pointerEvents="none">
      <rect x={0} y={franja.y} width={franja.x + franja.ancho} height={franja.alto} fill="#FFFFFF" />
      <rect x={calle.x} y={calle.y} width={calle.ancho} height={calle.alto} fill="#E4E6EA" />
      <text x={13} y={450} fill="#8A9099" fontSize={11} textAnchor="middle" transform="rotate(-90 13 450)">
        CALLE VÍCTOR JARA
      </text>
      <rect x={franja.x} y={franja.y} width={franja.ancho} height={franja.alto} fill="#EEF3EA" />
      <text x={56} y={300} fill="#9AA0A8" fontSize={9} textAnchor="middle" transform="rotate(-90 56 300)">
        FRANJA VÍCTOR JARA
      </text>
      <text x={entradaN26.x} y={entradaN26.y} fill="#9AA0A8" fontSize={8} textAnchor="middle" transform={`rotate(-90 ${entradaN26.x} ${entradaN26.y})`}>
        N°26
      </text>
    </g>
  );
}

type Arrastre =
  | { tipo: "dibujar"; inicio: { x: number; y: number }; actual: { x: number; y: number } }
  | { tipo: "mover" | "tamano"; inicio: { x: number; y: number }; original: RectPlano };

export function PlanoCentro({
  zonas,
  etiqueta,
  seleccionada = null,
  onAbrir,
  dibujando = false,
  onDibujado,
  editando = null,
  onCambiarEdicion,
  compacto = false,
  zoomInicial = 1,
  franjaVictorJara = false,
}: {
  zonas: ZonaPlano[];
  /** Nombre del plano para lectores de pantalla (ej. "Plano de jardines"). */
  etiqueta: string;
  seleccionada?: string | null;
  onAbrir?: (id: string) => void;
  dibujando?: boolean;
  onDibujado?: (rect: RectPlano) => void;
  /** La zona que se está moviendo o agrandando, con su rectángulo provisorio. */
  editando?: { id: string; rect: RectPlano } | null;
  onCambiarEdicion?: (rect: RectPlano) => void;
  /** Sin lupa ni clics: para mostrar dónde está algo. */
  compacto?: boolean;
  zoomInicial?: number;
  /** Dibuja la franja entre las construcciones y la calle Víctor Jara (solo el plano de Jardines). */
  franjaVictorJara?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const cajaRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(zoomInicial);
  const [arrastre, setArrastre] = useState<Arrastre | null>(null);
  const centroAntes = useRef<{ x: number; y: number } | null>(null);
  const enfocado = useRef(false);
  const capturando = dibujando || editando != null;

  function aPlano(clientX: number, clientY: number): { x: number; y: number } | null {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = svg.createSVGPoint();
    p.x = clientX;
    p.y = clientY;
    const r = p.matrixTransform(ctm.inverse());
    return { x: r.x, y: r.y };
  }

  /** Lleva el scroll a un punto del plano (para mostrar la zona elegida al acercar). */
  function mirarA(punto: { x: number; y: number }) {
    const caja = cajaRef.current;
    if (!caja) return;
    const ancho = caja.scrollWidth;
    const alto = caja.scrollHeight;
    caja.scrollLeft = (punto.x / ANCHO_PLANO) * ancho - caja.clientWidth / 2;
    caja.scrollTop = (punto.y / ALTO_PLANO) * alto - caja.clientHeight / 2;
  }

  function cambiarZoom(delta: 1 | -1) {
    const caja = cajaRef.current;
    if (caja && caja.scrollWidth > 0) {
      centroAntes.current = {
        x: ((caja.scrollLeft + caja.clientWidth / 2) / caja.scrollWidth) * ANCHO_PLANO,
        y: ((caja.scrollTop + caja.clientHeight / 2) / caja.scrollHeight) * ALTO_PLANO,
      };
    }
    const i = ZOOMS.findIndex((z) => z >= zoom);
    const siguiente = ZOOMS[Math.min(Math.max((i < 0 ? 0 : i) + delta, 0), ZOOMS.length - 1)]!;
    setZoom(siguiente);
  }

  // Al cambiar el zoom se mantiene el mismo centro a la vista.
  useLayoutEffect(() => {
    if (centroAntes.current) {
      mirarA(centroAntes.current);
      centroAntes.current = null;
    }
  }, [zoom]);

  // Al empezar a editar una zona, se muestra.
  const idEditando = editando?.id ?? null;
  useEffect(() => {
    if (!idEditando) return;
    const z = zonas.find((x) => x.id === idEditando);
    if (!z) return;
    const cuadro = requestAnimationFrame(() => mirarA(centroRect(z.rect)));
    return () => cancelAnimationFrame(cuadro);
    // Solo al cambiar de zona editada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idEditando]);

  // Al abrir con zoom (ficha de un jardín), se muestra la zona elegida. Se espera a que el plano tenga
  // su tamaño final (estilos cargados) antes de mover el scroll.
  useEffect(() => {
    if (enfocado.current || zoom === 1 || !seleccionada) return;
    const z = zonas.find((x) => x.id === seleccionada);
    if (!z) return;
    let cuadro = 0;
    const mirar = () => {
      cuadro = requestAnimationFrame(() => {
        mirarA(centroRect(z.rect));
        enfocado.current = true;
      });
    };
    if (document.readyState === "complete") mirar();
    else window.addEventListener("load", mirar, { once: true });
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener("load", mirar);
    };
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccionada]);

  function alBajar(e: EventoPuntero<Element>, objetivo: "fondo" | "cuerpo" | "esquina") {
    if (compacto) return;
    const p = aPlano(e.clientX, e.clientY);
    if (!p) return;
    if (editando && (objetivo === "cuerpo" || objetivo === "esquina")) {
      e.preventDefault();
      svgRef.current?.setPointerCapture(e.pointerId);
      setArrastre({ tipo: objetivo === "cuerpo" ? "mover" : "tamano", inicio: p, original: editando.rect });
      return;
    }
    if (dibujando && objetivo === "fondo") {
      e.preventDefault();
      svgRef.current?.setPointerCapture(e.pointerId);
      setArrastre({ tipo: "dibujar", inicio: p, actual: p });
    }
  }

  function alMover(e: EventoPuntero<SVGSVGElement>) {
    if (!arrastre) return;
    const p = aPlano(e.clientX, e.clientY);
    if (!p) return;
    if (arrastre.tipo === "dibujar") {
      setArrastre({ ...arrastre, actual: p });
      return;
    }
    const dx = p.x - arrastre.inicio.x;
    const dy = p.y - arrastre.inicio.y;
    onCambiarEdicion?.(arrastre.tipo === "mover" ? moverRect(arrastre.original, dx, dy) : redimensionarRect(arrastre.original, dx, dy));
  }

  function alSoltar(e: EventoPuntero<SVGSVGElement>) {
    if (!arrastre) return;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
    if (arrastre.tipo === "dibujar") {
      const r = rectEntre(arrastre.inicio, arrastre.actual);
      if (rectValido(r)) onDibujado?.(r);
    }
    setArrastre(null);
  }

  const nuevo = arrastre?.tipo === "dibujar" ? rectEntre(arrastre.inicio, arrastre.actual) : null;
  // Lo que se edita se dibuja al final, encima de las demás zonas.
  const ordenadas = [...zonas].sort((a, b) => Number(a.id === editando?.id) - Number(b.id === editando?.id));
  const grosor = 2 / Math.max(zoom, 1);

  return (
    <div className="relative">
      <div
        ref={cajaRef}
        className={`overflow-auto rounded-lg border border-neutral-200 bg-[#F8F9FA] ${compacto ? "" : "max-h-[70dvh]"}`}
      >
        <svg
          ref={svgRef}
          role="group"
          aria-label={etiqueta}
          viewBox={`0 0 ${ANCHO_PLANO} ${ALTO_PLANO}`}
          className="block h-auto select-none"
          style={{
            width: `${zoom * 100}%`,
            maxWidth: "none",
            touchAction: capturando ? "none" : "auto",
            cursor: dibujando ? "crosshair" : undefined,
            fontFamily: "Manrope, sans-serif",
          }}
          onPointerMove={alMover}
          onPointerUp={alSoltar}
          onPointerCancel={() => setArrastre(null)}
        >
          <FondoPlanoCentro />
          {franjaVictorJara ? <FranjaVictorJara /> : null}
          <rect
            x={0}
            y={0}
            width={ANCHO_PLANO}
            height={ALTO_PLANO}
            fill="transparent"
            pointerEvents={dibujando ? "all" : "none"}
            onPointerDown={(e) => alBajar(e, "fondo")}
          />
          {ordenadas.map((z) => {
            const enEdicion = editando?.id === z.id;
            const r = enEdicion ? editando!.rect : z.rect;
            const elegida = seleccionada === z.id;
            const atenuada = (editando && !enEdicion) || (compacto && seleccionada && !elegida);
            const tamTexto = Math.max(7, Math.min(16, r.alto * 0.55, (r.ancho / Math.max(z.codigo.length, 2)) * 1.4));
            const interactiva = !compacto && !dibujando && !editando && !!onAbrir;
            const titulo = `${z.codigo} · ${z.nombre}${z.detalle ? ` · ${z.detalle}` : ""}`;
            return (
              <g key={z.id} opacity={atenuada ? 0.35 : 1}>
                <rect
                  data-zona={z.id}
                  x={r.x}
                  y={r.y}
                  width={r.ancho}
                  height={r.alto}
                  rx={3}
                  fill={z.color.fondo}
                  stroke={enEdicion ? "#111827" : z.color.borde}
                  strokeWidth={(elegida || enEdicion ? 3 : 1.6) * (compacto ? 1.4 : 1)}
                  strokeDasharray={enEdicion ? "6 4" : undefined}
                  vectorEffect="non-scaling-stroke"
                  role={interactiva ? "button" : undefined}
                  tabIndex={interactiva ? 0 : undefined}
                  aria-label={interactiva ? titulo : undefined}
                  style={{ cursor: interactiva ? "pointer" : enEdicion ? "move" : undefined, touchAction: enEdicion ? "none" : undefined }}
                  pointerEvents={interactiva || enEdicion ? "all" : "none"}
                  onClick={interactiva ? () => onAbrir?.(z.id) : undefined}
                  onKeyDown={
                    interactiva
                      ? (e) => {
                          if (e.key !== "Enter" && e.key !== " ") return;
                          e.preventDefault();
                          onAbrir?.(z.id);
                        }
                      : undefined
                  }
                  onPointerDown={enEdicion ? (e) => alBajar(e, "cuerpo") : undefined}
                >
                  <title>{titulo}</title>
                </rect>
                <text
                  x={r.x + r.ancho / 2}
                  y={r.y + r.alto / 2 + tamTexto * 0.35}
                  textAnchor="middle"
                  fontSize={tamTexto}
                  fontWeight={700}
                  fill="#14532D"
                  pointerEvents="none"
                >
                  {z.codigo}
                </text>
                {enEdicion ? (
                  <circle
                    cx={r.x + r.ancho}
                    cy={r.y + r.alto}
                    r={Math.max(6, 14 / zoom)}
                    fill="#111827"
                    stroke="#fff"
                    strokeWidth={grosor}
                    style={{ cursor: "nwse-resize", touchAction: "none" }}
                    aria-label="Arrastra para cambiar el tamaño"
                    onPointerDown={(e) => alBajar(e, "esquina")}
                  />
                ) : null}
              </g>
            );
          })}
          {nuevo && nuevo.ancho > 0 && nuevo.alto > 0 ? (
            <rect
              x={nuevo.x}
              y={nuevo.y}
              width={nuevo.ancho}
              height={nuevo.alto}
              fill="#BBF7D0"
              fillOpacity={0.7}
              stroke="#15803D"
              strokeWidth={2}
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          ) : null}
        </svg>
      </div>
      {compacto ? null : (
        <div className="absolute right-2 top-2 flex flex-col overflow-hidden rounded-lg border border-neutral-300 bg-white shadow-sm">
          <button
            type="button"
            aria-label="Acercar"
            disabled={zoom >= ZOOMS[ZOOMS.length - 1]}
            onClick={() => cambiarZoom(1)}
            className="flex size-10 items-center justify-center disabled:opacity-40"
          >
            <Plus className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Alejar"
            disabled={zoom <= ZOOMS[0]}
            onClick={() => cambiarZoom(-1)}
            className="flex size-10 items-center justify-center border-t disabled:opacity-40"
          >
            <Minus className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
