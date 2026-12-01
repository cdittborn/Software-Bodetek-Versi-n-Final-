import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { formatFechaCl } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

export type PestanaEvento = "filtraciones" | "gastos" | "materiales" | "informe";
/** Secciones que se abren con los botones del encabezado (dentro de la misma ficha). */
export type SeccionExtraEvento = "dashboard";
export type SeccionEvento = PestanaEvento | SeccionExtraEvento;

const ETIQUETA_EXTRA: Record<SeccionExtraEvento, string> = {
  dashboard: "Dashboard general",
};

/** Las pestañas, en este orden. */
const ETIQUETA: Record<PestanaEvento, string> = {
  filtraciones: "Filtraciones",
  gastos: "Gastos",
  materiales: "Materiales",
  informe: "Visualización de informe",
};

type Props = {
  /** "Contingencias › Lluvias" con enlace a la lista de eventos. */
  categoria: string;
  subcategoria: string;
  hrefSubcategoria: string;
  nombre: string;
  /** Período: fecha del evento y primera/última fecha de gasto. */
  fechaEvento: string;
  primerGasto: string | null;
  ultimoGasto: string | null;
  activa: SeccionEvento;
  hrefs: Record<PestanaEvento, string>;
  /** Botón "Dashboard general", que abre su sección en esta misma ficha. */
  hrefsExtra?: Record<SeccionExtraEvento, string>;
  /** Contadores junto a cada pestaña (ej. 24 filtraciones, 68 gastos). */
  contadores?: Partial<Record<PestanaEvento, number>>;
  /** Botones extra del encabezado. */
  acciones?: React.ReactNode;
};

/** Encabezado de un evento de Contingencias con sus pestañas: Filtraciones, Gastos, Materiales y Visualización de informe. */
export function EventoPestanas({
  categoria,
  subcategoria,
  hrefSubcategoria,
  nombre,
  fechaEvento,
  primerGasto,
  ultimoGasto,
  activa,
  hrefs,
  hrefsExtra,
  contadores = {},
  acciones,
}: Props) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {categoria} ›{" "}
            <Link href={hrefSubcategoria} className="inline-flex min-h-[44px] items-center hover:underline">
              {subcategoria}
            </Link>
          </p>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight">{nombre}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Evento: <span className="text-zinc-900">{formatFechaCl(fechaEvento)}</span>
            {primerGasto ? (
              <>
                {" · "}Gastos:{" "}
                <span className="text-zinc-900">
                  {primerGasto === ultimoGasto || !ultimoGasto
                    ? formatFechaCl(primerGasto)
                    : `${formatFechaCl(primerGasto)} al ${formatFechaCl(ultimoGasto)}`}
                </span>
              </>
            ) : null}
          </p>
        </div>
        {acciones || hrefsExtra ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
            {hrefsExtra
              ? (Object.keys(ETIQUETA_EXTRA) as SeccionExtraEvento[]).map((s) => (
                  <Link
                    key={s}
                    href={hrefsExtra[s]}
                    aria-current={activa === s ? "page" : undefined}
                    className={cn(
                      // Amarillo pastel con borde amarillo más oscuro; texto casi negro para que se lea bien.
                      "inline-flex h-11 min-h-[44px] items-center justify-center rounded-md border-2 px-4 text-sm font-semibold text-amber-950",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 focus-visible:ring-offset-2",
                      activa === s
                        ? "border-amber-600 bg-amber-300"
                        : "border-amber-400 bg-amber-100 hover:bg-amber-200",
                    )}
                  >
                    {ETIQUETA_EXTRA[s]}
                  </Link>
                ))
              : null}
            {acciones}
          </div>
        ) : null}
      </div>
      {/* En celular, las pestañas en dos filas (que se vean todas); desde tablet, en una. */}
      <nav aria-label="Secciones del evento">
        <ul className="grid grid-cols-2 gap-x-1 border-b border-zinc-200 sm:flex sm:flex-wrap">
          {(Object.keys(ETIQUETA) as PestanaEvento[]).map((p) => (
            <li key={p}>
              <Link
                href={hrefs[p]}
                aria-current={p === activa ? "page" : undefined}
                className={cn(
                  "-mb-px flex min-h-[44px] items-center gap-2 border-b-2 px-3 text-sm font-medium sm:px-4",
                  p === activa
                    ? "border-[#c8102e] text-zinc-900"
                    : "border-transparent text-muted-foreground hover:text-zinc-900",
                )}
              >
                {ETIQUETA[p]}
                {contadores[p] != null ? (
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs tabular-nums text-zinc-700">
                    {contadores[p]}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

/** Estilo de los botones extra del encabezado. */
export const claseAccionEvento = cn(buttonVariants({ variant: "outline" }), "h-11 min-h-[44px] justify-center");
