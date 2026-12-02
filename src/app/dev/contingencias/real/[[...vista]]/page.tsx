import Link from "next/link";
import { notFound } from "next/navigation";
import { MenuDemo } from "@/app/dev/contingencias/MenuDemo";
import type { SeccionEvento } from "@/components/emergencias/EventoPestanas";
import { VistaPestanasPrueba } from "@/components/emergencias/prueba-pestanas/VistaPestanasPrueba";
import { resumenContingencia } from "@/lib/contingencias/gastos";
import { EVENTO_PLANILLA_ID, leerPlanillaLocal } from "@/lib/contingencias/planillaLocal";
import { cargarDatosEventoFiltracion } from "@/lib/filtracion/cargarDatosEventoFiltracion";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { CLAVE_SUBTIPO, formatFechaCl, formatMontoClp } from "@/lib/trabajos";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ vista?: string[] }>;
};

const BASE = "/dev/contingencias/real";
/** Nombre que tendría el evento con el SQL (hoy: "Temporal 16 ago 2026"). */
const NOMBRE_NUEVO: Record<string, string> = { [EVENTO_PLANILLA_ID]: "Lluvias · Agosto 2026" };

const hrefEvento = (id: string, p: SeccionEvento = "filtraciones") =>
  p === "filtraciones" ? `${BASE}/e/${id}` : `${BASE}/e/${id}/${p}`;

/**
 * Demo con DATOS REALES (solo `npm run dev`; en producción responde 404).
 * Lee con la sesión de quien la abre, igual que la app. Solo lectura: no guarda nada
 * y no cambia el menú real ni la base. Los gastos salen de la planilla local (data/).
 *
 *   /dev/contingencias/real                 → Contingencias › Lluvias (eventos reales)
 *   /dev/contingencias/real/e/[id]          → pestaña Filtraciones (tabla real)
 *   /dev/contingencias/real/e/[id]/gastos   → pestaña Gastos (planilla corregida)
 *   /dev/contingencias/real/e/[id]/informe  → pestaña Visualización de informe (borrador real + gastos)
 *   /dev/contingencias/real/e/[id]/dashboard   → Dashboard general (dentro de la misma ficha)
 *   /dev/contingencias/real/e/[id]/materiales  → pestaña Materiales (lo de Materiales comprados)
 */
export default async function DemoDatosRealesPage({ params }: PageProps) {
  if (process.env.NODE_ENV === "production") notFound();
  const { vista = [] } = await params;

  let pestana: SeccionEvento | null = null;
  let eventoId: string | null = null;
  if (vista.length === 0) {
    // lista
  } else if (vista[0] === "e" && vista.length === 2) {
    eventoId = vista[1]!;
    pestana = "filtraciones";
  } else if (
    vista[0] === "e" &&
    vista.length === 3 &&
    (vista[2] === "gastos" || vista[2] === "informe" || vista[2] === "dashboard" || vista[2] === "materiales")
  ) {
    eventoId = vista[1]!;
    pestana = vista[2];
  } else {
    notFound();
  }

  return (
    <Marco enEvento={eventoId != null} eventoId={eventoId}>
      <Contenido eventoId={eventoId} pestana={pestana} />
    </Marco>
  );
}

async function Contenido({ eventoId, pestana }: { eventoId: string | null; pestana: SeccionEvento | null }) {
  const user = await getAuthUser();
  if (!user) {
    return (
      <Aviso>
        Para ver los datos reales, primero inicia sesión en la app en este computador (
        <Link href="/login" className="font-medium underline">
          localhost:3000/login
        </Link>
        ) y vuelve a esta página.
      </Aviso>
    );
  }
  const supabase = await createClient();
  const perfil = await getPerfil(user.id);

  const { data: sub } = await supabase
    .from("trabajo_subtipos")
    .select("id, categoria_id, nombre")
    .eq("clave", CLAVE_SUBTIPO.lluviasTemporales)
    .maybeSingle();
  if (!sub) return <Aviso>No se encontró &ldquo;Lluvias y temporales&rdquo;, o tu usuario no puede verla.</Aviso>;

  if (eventoId && pestana) {
    const datos = await cargarDatosEventoFiltracion(supabase, {
      categoriaId: sub.categoria_id as string,
      subtipoId: sub.id as string,
      eventoId,
    });
    if (!datos) return <Aviso>Ese evento no existe en Lluvias y temporales, o tu usuario no puede verlo.</Aviso>;
    // Con el SQL ya aplicado el evento ya tiene su nombre nuevo: el aviso solo sale si todavía no.
    const nuevo = NOMBRE_NUEVO[eventoId] !== datos.eventoNombre ? NOMBRE_NUEVO[eventoId] : undefined;
    return (
      <div className="flex flex-col gap-3">
        {nuevo ? (
          <p className="text-xs text-muted-foreground">Hoy se llama &ldquo;{datos.eventoNombre}&rdquo;; con el SQL pasa a &ldquo;{nuevo}&rdquo;.</p>
        ) : null}
        <VistaPestanasPrueba
          supabase={supabase}
          datos={datos}
          rol={perfil?.rol ?? null}
          pestana={pestana}
          hrefPestana={(p) => hrefEvento(eventoId, p)}
          hrefLista={BASE}
          nombre={nuevo}
          aviso={null}
        />
      </div>
    );
  }

  // Lista de Lluvias con los eventos reales
  const { data: eventosRaw } = await supabase
    .from("eventos")
    .select("id, nombre, fecha")
    .eq("subtipo_id", sub.id)
    .order("fecha", { ascending: false });
  const eventos = eventosRaw ?? [];
  const ids = eventos.map((e) => e.id as string);
  const conteo = new Map<string, number>();
  if (ids.length > 0) {
    const { data: trabajos } = await supabase.from("trabajos").select("evento_id").in("evento_id", ids);
    for (const t of trabajos ?? []) {
      if (t.evento_id) conteo.set(t.evento_id as string, (conteo.get(t.evento_id as string) ?? 0) + 1);
    }
  }
  const planilla = ids.includes(EVENTO_PLANILLA_ID)
    ? await leerPlanillaLocal({ subtipoId: sub.id as string, subcategoria: "Lluvias", evento: null })
    : null;
  const resumenPlanilla = planilla?.excel ? resumenContingencia(planilla.excel.contingencia.gastos) : null;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="text-xs text-muted-foreground">Contingencias</p>
        <h1 className="text-xl font-semibold md:text-2xl">Lluvias</h1>
        <p className="max-w-xl text-sm text-muted-foreground">
          Eventos reales de hoy en &ldquo;Lluvias y temporales&rdquo;. Cada evento reúne sus filtraciones, sus gastos y su
          informe.
        </p>
      </header>
      {eventos.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No hay eventos.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {eventos.map((e) => {
            const id = e.id as string;
            const nuevo = NOMBRE_NUEVO[id];
            const conGastos = id === EVENTO_PLANILLA_ID && resumenPlanilla;
            return (
              <li key={id}>
                <Link
                  href={hrefEvento(id)}
                  className="flex h-full flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-400"
                >
                  <div>
                    <p className="text-base font-semibold">{nuevo ?? (e.nombre as string)}</p>
                    <p className="text-xs text-muted-foreground">
                      Evento del {formatFechaCl(e.fecha as string)}
                      {nuevo ? ` · hoy: ${e.nombre as string}` : ""}
                    </p>
                  </div>
                  <div className="mt-auto grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-2xl font-semibold tabular-nums">{conteo.get(id) ?? 0}</p>
                      <p className="text-xs text-muted-foreground">filtraciones</p>
                    </div>
                    <div>
                      {conGastos ? (
                        <>
                          <p className="text-2xl font-semibold tabular-nums">{formatMontoClp(resumenPlanilla.neto)}</p>
                          <p className="text-xs text-muted-foreground">gastos neto · {resumenPlanilla.n} gastos</p>
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground">Sin planilla de gastos en este computador</p>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Marco({ children, enEvento, eventoId }: { children: React.ReactNode; enEvento: boolean; eventoId: string | null }) {
  return (
    <main className="min-h-screen w-full bg-[#f6f7f8] text-neutral-900">
      <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <p>
            <strong>Demo con datos reales · solo lectura.</strong>{" "}Filtraciones, recintos y fotos vienen de la base; los
            gastos, de la planilla corregida de este computador. No se guarda nada y el menú real y la base no cambian.
          </p>
          <nav aria-label="Vistas de la demo" className="flex flex-wrap gap-1">
            <Enlace href={BASE} activo={!enEvento}>
              Lista
            </Enlace>
            <Enlace href={hrefEvento(eventoId ?? EVENTO_PLANILLA_ID)} activo={enEvento}>
              Evento
            </Enlace>
            <Enlace href="/dev/contingencias" activo={false}>
              ← Demo inventada
            </Enlace>
          </nav>
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 md:grid-cols-[210px_minmax(0,1fr)] md:py-8">
        <div className={enEvento ? "hidden md:block" : undefined}>
          <MenuDemo hrefLluvias={BASE} />
        </div>
        <div className="min-w-0">
          {enEvento ? (
            <p className="mb-4 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs text-muted-foreground">
              Ojo: al abrir una filtración desde la tabla o el dashboard entras a su página real de hoy, donde sí se
              puede editar.
            </p>
          ) : null}
          {children}
        </div>
      </div>
    </main>
  );
}

function Enlace({ href, activo, children }: { href: string; activo: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={activo ? "page" : undefined}
      className={cn("inline-flex min-h-[44px] items-center rounded-md px-3 font-medium", activo ? "bg-amber-200" : "hover:bg-amber-100")}
    >
      {children}
    </Link>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{children}</p>;
}
