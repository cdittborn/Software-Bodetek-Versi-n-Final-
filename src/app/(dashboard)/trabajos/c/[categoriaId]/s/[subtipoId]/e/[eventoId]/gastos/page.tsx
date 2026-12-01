import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { cargarDatosEventoFiltracion } from "@/lib/filtracion/cargarDatosEventoFiltracion";
import { cargarFichaGastos, permisoContingencias } from "@/lib/contingencias/cargar";
import { leerSubtipo } from "@/lib/categorias/lectura";
import { AvisoTablasPendientes } from "@/components/contingencias/AvisoTablasPendientes";
import { GastosEvento } from "@/components/contingencias/GastosEvento";
import { EventoFicha } from "@/components/emergencias/EventoFicha";
import { subtipoHref } from "@/lib/trabajos";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; eventoId: string }>;
};

export const dynamic = "force-dynamic";

/** Pestaña "Gastos" del evento: facturas, cotizaciones, reparto por bodega y aprendizajes. */
export default async function EventoGastosPage({ params }: PageProps) {
  const { categoriaId, subtipoId, eventoId } = await params;
  const supabase = await createClient();
  const user = await getAuthUser();
  if (!user) redirect("/login");

  const [datos, perfil, subtipo] = await Promise.all([
    cargarDatosEventoFiltracion(supabase, { categoriaId, subtipoId, eventoId }),
    getPerfil(user.id),
    leerSubtipo(supabase, subtipoId),
  ]);
  if (!datos) notFound();

  const [permiso, ficha] = await Promise.all([
    permisoContingencias(supabase, perfil?.rol ?? ""),
    cargarFichaGastos(supabase, { eventoId, subtipoId, subcategoria: subtipo?.nombre ?? "Lluvias" }),
  ]);

  return (
    <EventoFicha supabase={supabase} datos={datos} activa="gastos">
      {ficha.tablasPendientes ? (
        <AvisoTablasPendientes />
      ) : ficha.error ? (
        <p className="text-sm text-destructive">{ficha.error}</p>
      ) : ficha.contingencia ? (
        <GastosEvento
          contingencia={ficha.contingencia}
          cotizaciones={ficha.cotizaciones}
          destinos={ficha.destinos}
          hrefLista={subtipoHref(categoriaId, subtipoId)}
          puedeEditar={permiso.puedeEditar}
        />
      ) : null}
    </EventoFicha>
  );
}
