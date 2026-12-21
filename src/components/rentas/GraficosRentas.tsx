"use client";

/**
 * Gráficos de Rentas (recharts). Se cargan aparte (next/dynamic, sin SSR).
 * Colores de la paleta validada del proyecto (los mismos del Reporte gerencial de Fachadas).
 */

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { etiquetaMes, formatoNumero, formatoUf } from "@/lib/rentas/logica";
import type { ResumenMes } from "@/lib/rentas/indicadores";

export const COLOR_AZUL = "#257de0";
export const COLOR_NARANJO = "#f47230";
export const COLOR_VIOLETA = "#6a4ce2";
export const COLOR_GRIS = "#a1a1aa";
/** "Por conseguir" en la meta: mismo azul, más claro. */
export const COLOR_AZUL_CLARO = "#a9cbf2";

const EJE = { fontSize: 11, fill: "#52525b" };
const GRILLA = "#ececec";
const tooltipEstilo = {
  contentStyle: { borderRadius: 8, borderColor: "#e4e4e7", fontSize: 12 },
  cursor: { fill: "rgba(0,0,0,0.04)" },
};

/** Renta mensual (UF) mes a mes. El eje no parte en 0 (se dice en el título), como en la presentación. */
export function GraficoRentaMensual({ serie, marcaMes }: { serie: ResumenMes[]; marcaMes: string }) {
  const datos = serie.map((s) => ({ ...s, etiqueta: etiquetaMes(s.mes) }));
  const min = Math.min(...serie.map((s) => s.rentaUf));
  const piso = Math.max(0, Math.floor((min * 0.92) / 50) * 50);
  return (
    <div>
      <p className="mb-1 text-xs text-neutral-500">Eje desde {formatoUf(piso, 0)}</p>
      <div className="h-64 w-full min-w-0" role="img" aria-label={`Renta mensual de ${datos[0]?.etiqueta} a ${datos.at(-1)?.etiqueta}`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={datos} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRILLA} />
            <XAxis dataKey="etiqueta" tick={EJE} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={28} />
            <YAxis
              domain={[piso, "auto"]}
              tick={EJE}
              axisLine={false}
              tickLine={false}
              width={56}
              tickFormatter={(v) => formatoNumero(Number(v))}
            />
            <Tooltip
              {...tooltipEstilo}
              cursor={{ stroke: "#a1a1aa", strokeWidth: 1 }}
              formatter={(v, _n, item) => {
                const p = item?.payload as ResumenMes | undefined;
                const vac = p?.vacantes ?? 0;
                return [`${formatoUf(Number(v))} · ${vac === 0 ? "todo arrendado" : `${vac} local${vac === 1 ? "" : "es"} vacío${vac === 1 ? "" : "s"}`}`, "Renta del mes"];
              }}
            />
            <ReferenceLine
              x={etiquetaMes(marcaMes)}
              stroke="#52525b"
              strokeDasharray="4 3"
              label={{ value: "Desde", position: "insideTopLeft", fontSize: 11, fill: "#52525b" }}
            />
            <Area
              type="linear"
              dataKey="rentaUf"
              stroke={COLOR_AZUL}
              strokeWidth={2}
              fill={COLOR_AZUL}
              fillOpacity={0.08}
              isAnimationActive={false}
              activeDot={{ r: 4 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export type BarraUf = { nombre: string; uf: number; color: string; detalle?: string };

/** Barras horizontales en UF al mes, con el valor al final de cada una (para el origen del alza y la meta). */
export function BarrasUf({ filas }: { filas: BarraUf[] }) {
  const datos = filas.map((f) => ({ ...f, etiqueta: `${f.uf > 0 ? "+" : ""}${formatoNumero(f.uf, 1)} UF` }));
  const alto = Math.max(100, filas.length * 34 + 24);
  return (
    <div className="w-full min-w-0" style={{ height: alto }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} layout="vertical" margin={{ top: 4, right: 80, left: 4, bottom: 4 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke={GRILLA} />
          <XAxis type="number" tick={EJE} axisLine={false} tickLine={false} tickFormatter={(v) => formatoNumero(Number(v))} />
          <YAxis type="category" dataKey="nombre" width={170} tick={EJE} interval={0} axisLine={false} tickLine={false} />
          <ReferenceLine x={0} stroke="#a1a1aa" />
          <Tooltip
            {...tooltipEstilo}
            formatter={(v, _n, item) => {
              const p = item?.payload as BarraUf | undefined;
              return [`${formatoUf(Number(v))} al mes${p?.detalle ? ` · ${p.detalle}` : ""}`, ""];
            }}
          />
          <Bar dataKey="uf" radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
            {datos.map((d) => (
              <Cell key={d.nombre} fill={d.color} />
            ))}
            <LabelList dataKey="etiqueta" position="right" style={{ fontSize: 11, fill: "#27272a" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
