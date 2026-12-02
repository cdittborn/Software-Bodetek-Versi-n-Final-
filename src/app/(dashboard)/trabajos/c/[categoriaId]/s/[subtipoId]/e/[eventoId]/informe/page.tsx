import { notFound, redirect } from "next/navigation";
import { EditorInformeAcciones } from "@/components/informe-seguro/EditorInformeAcciones";
import { AvisoPestana, EventoFicha } from "@/components/emergencias/EventoFicha";
import { hoyIsoChile } from "@/lib/informe-seguro/fechas";
import { fuenteDesdeProyectos } from "@/lib/informe-seguro/fuente";
import { informeSeguroPublicoHref } from "@/lib/informe-seguro/rutas";
import { leerInforme } from "@/lib/informe-seguro/persistir";
import { combinarBorrador, type EncabezadoInforme } from "@/lib/informe-seguro/snapshot";
import { createClient } from "@/lib/supabase/server";
import { getPerfil } from "@/lib/supabase/sesion";
import {
  cargarDatosEventoFiltracion,
  type DatosEventoFiltracion,
} from "@/lib/filtracion/cargarDatosEventoFiltracion";
import { enriquecerProyectos } from "@/lib/filtracion/completitud";
import { cargarFichaGastos } from "@/lib/contingencias/cargar";
import { gastosParaLiquidador } from "@/lib/contingencias/liquidador";
import { leerSubtipo } from "@/lib/categorias/lectura";
import { eventoDashboardHref } from "@/lib/trabajos";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; eventoId: string }>;
};

export const dynamic = "force-dynamic";

function previewsDe(datos: DatosEventoFiltracion): Record<string, string> {
  const urls: Record<string, string> = {};
  for (const emergencia of datos.emergencias) {
    for (const media of [...emergencia.media.antes, ...emergencia.media.despues]) {
      if (media.url && media.publicUrl) urls[media.url] = media.publicUrl;
      if (media.thumbnail_key && media.thumbnailPublicUrl) {
        urls[media.thumbnail_key] = media.thumbnailPublicUrl;
      }
    }
  }
  return urls;
}

/** Pestaña "Visualización de informe": el editor del informe para el seguro. */
export default async function InformeSeguroPage({ params }: PageProps) {
  const { categoriaId, subtipoId, eventoId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const perfil = await getPerfil(user.id);
  // Solo el Gerente General y el Administrador (como hasta ahora).
  if (perfil?.rol !== "admin" && perfil?.rol !== "pablo") {
    redirect(eventoDashboardHref(categoriaId, subtipoId, eventoId));
  }

  const datos = await cargarDatosEventoFiltracion(supabase, { categoriaId, subtipoId, eventoId });
  if (!datos) notFound();

  const [{ data: evento }, leido, subtipo] = await Promise.all([
    supabase.from("eventos").select("fecha").eq("id", eventoId).maybeSingle(),
    leerInforme(supabase, eventoId),
    leerSubtipo(supabase, subtipoId),
  ]);

  if (leido.pendiente) {
    return (
      <EventoFicha supabase={supabase} datos={datos} activa="informe">
        <AvisoPestana>
          La tabla del informe todavía no está en la base. El editor queda disponible cuando se
          aplique la migración.
        </AvisoPestana>
      </EventoFicha>
    );
  }

  const gastos = await cargarFichaGastos(supabase, {
    eventoId,
    subtipoId,
    subcategoria: subtipo?.nombre ?? "Lluvias",
  });

  const fuente = fuenteDesdeProyectos(enriquecerProyectos(datos.emergencias), datos.proveedores);
  const encabezado: EncabezadoInforme = {
    nombre: `Informe para seguro — ${datos.eventoNombre}`,
    nombreEvento: datos.eventoNombre,
    fechaEvento: (evento?.fecha as string | null) ?? null,
    direccionCentro: "",
    numeroSiniestro: null,
    numeroPoliza: null,
    contactoBodetek: "",
    fechaEmision: hoyIsoChile(),
  };
  const inicial = combinarBorrador(fuente, leido.informe?.borrador ?? null, encabezado);

  return (
    <EventoFicha supabase={supabase} datos={datos} activa="informe">
      <div className="overflow-hidden rounded-xl border border-zinc-200">
        <EditorInformeAcciones
          fuente={fuente}
          inicial={inicial}
          previews={previewsDe(datos)}
          tokenActivo={leido.informe?.tokenActivo ?? false}
          linkPath={leido.informe ? informeSeguroPublicoHref(leido.informe.token) : null}
          categoriaId={categoriaId}
          subtipoId={subtipoId}
          eventoId={eventoId}
          guardadoPorVersion={leido.conVersion}
          gastos={
            gastos.contingencia && gastos.contingencia.gastos.length > 0
              ? gastosParaLiquidador(gastos.contingencia)
              : null
          }
          mostrarGastos={leido.informe?.mostrarGastos ?? false}
          marcas={leido.informe?.marcas ?? null}
        />
      </div>
    </EventoFicha>
  );
}
