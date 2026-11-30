import Link from "next/link";

/** Maqueta del menú lateral después del cambio (la usan la demo inventada y la de datos reales). */
export function MenuDemo({ hrefLluvias }: { hrefLluvias: string }) {
  return (
    <aside aria-label="Menú (maqueta)" className="rounded-xl border border-zinc-200 bg-white p-3 text-sm md:self-start">
      <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Menú (maqueta)</p>
      <p className="px-2 py-1.5 font-semibold text-muted-foreground">Techumbres y canales</p>
      <p className="py-1.5 pl-6 pr-2 text-muted-foreground">Revisiones y mantenciones periódicas</p>
      <p className="px-2 py-1.5 text-muted-foreground">Imagen</p>
      <p className="mt-1 flex items-center gap-2 px-2 py-1.5 font-semibold">
        <span aria-hidden className="size-2.5 rounded-full bg-[#C7707D]" />
        Contingencias
      </p>
      <ul className="pl-4">
        <li>
          <Link href={hrefLluvias} className="flex min-h-[44px] items-center rounded-md bg-zinc-100 px-2 font-medium">
            Lluvias
          </Link>
        </li>
      </ul>
      <p className="mt-2 px-2 text-xs text-muted-foreground">
        &ldquo;Lluvias y temporales&rdquo; salió de Techumbres y canales y ahora es Contingencias › Lluvias, con todo
        lo que tenía.
      </p>
    </aside>
  );
}
