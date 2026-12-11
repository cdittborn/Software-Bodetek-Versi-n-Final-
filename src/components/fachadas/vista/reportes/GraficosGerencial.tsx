"use client";

/**
 * Gráficos del Reporte gerencial (recharts). Se cargan aparte (next/dynamic, sin SSR) para no pesar en el
 * Reporte general. Colores: mano de obra azul, materiales naranjo, hojalatería violeta, remuneración verde agua (paleta validada);
 * los estados usan los mismos colores del plano.
 */

import { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatoPesos } from "@/lib/fachadas/vista/logica";
import { textoPct, type BarraMonto, type FilaMes, type GrupoValorM2 } from "@/lib/fachadas/vista/gerencial";

export const COLOR_MANO_OBRA = "#257de0";
export const COLOR_MATERIALES = "#f47230";
export const COLOR_HOJALATERIA = "#6a4ce2";
export const COLOR_REMUNERACION = "#00b894";
/** Valor por m² que sale de facturas (sin cotización): mismo azul, más claro, con borde. */
const COLOR_FACTURA = "#a9cbf2";

const EJE = { fontSize: 11, fill: "#52525b" };

function suscribir(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}

/** En pantallas chicas la columna de nombres y el espacio de la etiqueta se achican para que se vean las barras. */
function useAngosto(): boolean {
  return useSyncExternalStore(suscribir, () => window.innerWidth < 640, () => false);
}
const GRILLA = "#ececec";

function pesosCortos(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toLocaleString("es-CL", { maximumFractionDigits: 1 })} M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(n / 1_000).toLocaleString("es-CL")} mil`;
  return `$${Math.round(n).toLocaleString("es-CL")}`;
}

const tooltipEstilo = {
  contentStyle: { borderRadius: 8, borderColor: "#e4e4e7", fontSize: 12 },
  cursor: { fill: "rgba(0,0,0,0.04)" },
};

export type TrozoDona = { nombre: string; monto: number; color: string };

/** Dona de mano de obra / materiales (/ remuneración), con leyenda que dice monto y %. */
export function DonaCostos({ trozos }: { trozos: TrozoDona[] }) {
  const total = trozos.reduce((s, t) => s + t.monto, 0);
  if (total <= 0) return <p className="text-sm text-neutral-500">Sin costos en el período.</p>;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="h-44 w-44 shrink-0" role="img" aria-label={trozos.map((t) => `${t.nombre} ${textoPct((t.monto / total) * 100)}`).join(", ")}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={trozos.filter((t) => t.monto > 0)}
              dataKey="monto"
              nameKey="nombre"
              innerRadius="58%"
              outerRadius="100%"
              stroke="#ffffff"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {trozos
                .filter((t) => t.monto > 0)
                .map((t) => (
                  <Cell key={t.nombre} fill={t.color} />
                ))}
            </Pie>
            <Tooltip
              {...tooltipEstilo}
              formatter={(v) => [`${formatoPesos(Number(v))} (${textoPct((Number(v) / total) * 100)})`]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="min-w-0 space-y-2 text-sm">
        {trozos.map((t) => (
          <li key={t.nombre} className="flex items-start gap-2">
            <span className="mt-1 inline-block h-3 w-3 shrink-0 rounded-sm" style={{ background: t.color }} aria-hidden />
            <span>
              <span className="font-medium">{t.nombre}</span>
              <span className="block tabular-nums text-neutral-600">
                {formatoPesos(t.monto)} · {textoPct((t.monto / total) * 100)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Barras horizontales de mayor a menor, con el monto (y el %) al final de cada barra. */
export function BarrasMonto({ filas, conPorcentaje = false }: { filas: BarraMonto[]; conPorcentaje?: boolean }) {
  const angosto = useAngosto();
  if (!filas.length) return <p className="text-sm text-neutral-500">Sin costos en el período.</p>;
  const datos = filas.map((f) => ({
    ...f,
    etiqueta: conPorcentaje ? `${pesosCortos(f.monto)} · ${textoPct(f.porcentaje)}` : pesosCortos(f.monto),
  }));
  const alto = Math.max(120, filas.length * (angosto ? 40 : 30) + 30);
  return (
    <div className="w-full min-w-0" style={{ height: alto }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} layout="vertical" margin={{ top: 4, right: angosto ? 86 : 110, left: 4, bottom: 4 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke={GRILLA} />
          <XAxis type="number" tick={EJE} tickFormatter={pesosCortos} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="nombre" width={angosto ? 104 : 190} tick={EJE} interval={0} axisLine={false} tickLine={false} />
          <Tooltip
            {...tooltipEstilo}
            formatter={(v, _n, item) => [
              `${formatoPesos(Number(v))} (${textoPct((item?.payload as BarraMonto | undefined)?.porcentaje ?? 0)} del total)`,
              "Costo",
            ]}
          />
          <Bar dataKey="monto" fill={COLOR_MANO_OBRA} radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
            <LabelList dataKey="etiqueta" position="right" style={{ fontSize: 11, fill: "#27272a" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Valor por m² de un trabajo: una barra por proveedor. Las que salen de facturas van más claras y marcadas. */
export function BarrasValorM2({ grupo }: { grupo: GrupoValorM2 }) {
  const datos = grupo.barras.map((b) => ({
    ...b,
    etiqueta: `${formatoPesos(b.valorM2)}/m²${b.fuente !== "cotizacion" ? " *" : ""}`,
  }));
  const angosto = useAngosto();
  const alto = Math.max(70, grupo.barras.length * (angosto ? 40 : 30) + 30);
  return (
    <div className="w-full min-w-0" style={{ height: alto }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} layout="vertical" margin={{ top: 4, right: angosto ? 86 : 110, left: 4, bottom: 4 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke={GRILLA} />
          <XAxis type="number" tick={EJE} tickFormatter={(v: number) => formatoPesos(v)} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="proveedor" width={angosto ? 104 : 190} tick={EJE} interval={0} axisLine={false} tickLine={false} />
          <Tooltip
            {...tooltipEstilo}
            formatter={(v, _n, item) => {
              const b = item?.payload as (typeof datos)[number] | undefined;
              const origen = b?.fuente === "cotizacion" ? "según cotización" : b?.fuente === "factura" ? "según factura (sin cotización)" : "cotización y factura";
              return [
                `${formatoPesos(Number(v))}/m² · ${b?.intervenciones ?? 0} ${b?.intervenciones === 1 ? "trabajo" : "trabajos"}, ${Math.round(b?.m2 ?? 0).toLocaleString("es-CL")} m² · ${origen}`,
                "Valor m²",
              ];
            }}
          />
          <Bar dataKey="valorM2" radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
            {datos.map((b) => (
              <Cell
                key={b.proveedor}
                fill={b.fuente === "cotizacion" ? COLOR_MANO_OBRA : COLOR_FACTURA}
                stroke={b.fuente === "cotizacion" ? undefined : COLOR_MANO_OBRA}
                strokeDasharray={b.fuente === "cotizacion" ? undefined : "4 2"}
              />
            ))}
            <LabelList dataKey="etiqueta" position="right" style={{ fontSize: 11, fill: "#27272a" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Gasto por mes (según fecha de término), apilado por tipo de costo. */
export function BarrasMes({ meses, conRemuneracion }: { meses: FilaMes[]; conRemuneracion: boolean }) {
  if (!meses.some((m) => m.total > 0)) return <p className="text-sm text-neutral-500">Sin gastos en el período.</p>;
  const datos = meses.map((m) => ({ ...m, corta: m.etiqueta.split(" ")[0] }));
  const varios = new Set(meses.map((m) => m.mes.slice(0, 4))).size > 1;
  return (
    <div className="h-72 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={GRILLA} />
          <XAxis dataKey={varios ? "etiqueta" : "corta"} tick={EJE} tickLine={false} axisLine={{ stroke: "#d4d4d8" }} />
          <YAxis tick={EJE} tickFormatter={pesosCortos} width={72} axisLine={false} tickLine={false} />
          <Tooltip
            {...tooltipEstilo}
            labelFormatter={(_l, p) => (p?.[0]?.payload as FilaMes | undefined)?.etiqueta ?? ""}
            formatter={(v, n) => [formatoPesos(Number(v)), String(n)]}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} iconType="square" />
          <Bar dataKey="manoObra" name="Proveedores - Mano de obra" stackId="m" fill={COLOR_MANO_OBRA} stroke="#ffffff" strokeWidth={1} isAnimationActive={false} />
          <Bar
            dataKey="materiales"
            name="Materiales"
            stackId="m"
            fill={COLOR_MATERIALES}
            stroke="#ffffff"
            strokeWidth={1}
            isAnimationActive={false}
          />
          <Bar
            dataKey="hojalateria"
            name="Hojalatería"
            stackId="m"
            fill={COLOR_HOJALATERIA}
            stroke="#ffffff"
            strokeWidth={1}
            radius={conRemuneracion ? undefined : [4, 4, 0, 0]}
            isAnimationActive={false}
          />
          {conRemuneracion ? (
            <Bar
              dataKey="remuneracion"
              name="Remuneración Bodetek"
              stackId="m"
              fill={COLOR_REMUNERACION}
              stroke="#ffffff"
              strokeWidth={1}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          ) : null}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
