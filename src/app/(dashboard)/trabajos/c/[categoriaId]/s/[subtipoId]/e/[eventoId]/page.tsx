import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { cargarDatosEventoFiltracion } from "@/lib/filtracion/cargarDatosEventoFiltracion";
import { hrefContingenciaDeEvento } from "@/lib/contingencias/cargar";
import { EventoFiltracionConsolidado } from "@/components/emergencias/evento-consolidado/EventoFiltracionConsolidado";
import {
  VistaPestanasPrueba,
  esVistaPestanasPrueba,
  pestanaDesdeParametro,
} from "@/components/emergencias/prueba-pestanas/VistaPestanasPrueba";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; eventoId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function EventoProyectosPage({ params, searchParams }: PageProps) {
  const { categoriaId, subtipoId, eventoId } = await params;
  const { vista, pestana } = await searchParams;
  const supabase = await createClient();
  const [datos, hrefGastosContingencia] = await Promise.all([
    cargarDatosEventoFiltracion(supabase, {
      categoriaId,
      subtipoId,
      eventoId,
    }),
    // Contingencia enlazada a este evento (si existe y la persona la puede ver).
    hrefContingenciaDeEvento(supabase, eventoId),
  ]);

  if (!datos) notFound();

  // Vista de prueba de la ficha con pestañas: solo en este computador (npm run dev) y solo con ?vista=pestanas.
  if (esVistaPestanasPrueba(vista)) {
    const user = await getAuthUser();
    const perfil = user ? await getPerfil(user.id) : null;
    return (
      <main className="mx-auto w-full max-w-[1400px] px-4 py-10">
        <VistaPestanasPrueba
          supabase={supabase}
          datos={datos}
          rol={perfil?.rol ?? null}
          pestana={pestanaDesdeParametro(pestana)}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1400px] px-4 py-10">
      <EventoFiltracionConsolidado
        emergencias={datos.emergencias}
        recintos={datos.recintos}
        proveedores={datos.proveedores}
        categoriaId={datos.categoriaId}
        subtipoId={datos.subtipoId}
        eventoId={datos.eventoId}
        eventoNombre={datos.eventoNombre}
        hrefGastosContingencia={hrefGastosContingencia}
        puedeEditar={datos.puedeEditar}
      />
    </main>
  );
}
