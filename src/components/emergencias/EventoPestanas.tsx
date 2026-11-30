import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { formatFechaCl } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

export type PestanaEvento = "filtraciones" | "gastos" | "informe";

const ETIQUETA: Record<PestanaEvento, string> = {
  filtraciones: "Filtraciones",
  gastos: "Gastos",
  informe: "Informe",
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
  activa: PestanaEvento;
  hrefs: Record<PestanaEvento, string>;
  /** Contadores junto a cada pestaña (ej. 24 filtraciones, 68 gastos). */
  contadores?: Partial<Record<PestanaEvento, number>>;
  /** Botones extra del encabezado (Dashboard general, Materiales comprados). */
  acciones?: React.ReactNode;
};

/** Encabezado de un evento de Contingencias con sus pestañas: Filtraciones, Gastos e Informe. */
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
        {acciones ? <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">{acciones}</div> : null}
      </div>
      <nav aria-label="Secciones del evento" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex min-w-max gap-1 border-b border-zinc-200">
          {(Object.keys(ETIQUETA) as PestanaEvento[]).map((p) => (
            <li key={p}>
              <Link
                href={hrefs[p]}
                aria-current={p === activa ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 text-sm font-medium",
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
