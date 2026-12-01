import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cargarDatosEventoFiltracion } from "@/lib/filtracion/cargarDatosEventoFiltracion";
import { cargarComprasEvento } from "@/lib/filtracion/cargarComprasEvento";
import { enriquecerProyectos } from "@/lib/filtracion/completitud";
import { ordenarProyectos } from "@/lib/filtracion/filtrosEvento";
import { EventoMaterialesVista } from "@/components/emergencias/evento-materiales/EventoMaterialesVista";
import { EventoFicha } from "@/components/emergencias/EventoFicha";
import { ComparacionComprasPlanilla } from "@/components/contingencias/ComparacionComprasPlanilla";
import { cargarGastosEvento } from "@/lib/contingencias/cargar";
import { comprasAgregadasAGastos, comprasTambienEnGastos } from "@/lib/contingencias/comprasYGastos";
import { compararCompras } from "@/lib/contingencias/compararMateriales";

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string; eventoId: string }>;
};

/** Pestaña "Materiales" del evento: las compras de materiales de siempre. */
export default async function EventoMaterialesPage({ params }: PageProps) {
  const { categoriaId, subtipoId, eventoId } = await params;
  const supabase = await createClient();
  const datos = await cargarDatosEventoFiltracion(supabase, { categoriaId, subtipoId, eventoId });
  if (!datos) notFound();

  const proyectos = ordenarProyectos(enriquecerProyectos(datos.emergencias));
  const [materiales, gastos] = await Promise.all([
    cargarComprasEvento(supabase, datos.eventoId, proyectos),
    cargarGastosEvento(supabase, datos.eventoId, { urls: false }),
  ]);
  const insumos = gastos.gastos.filter((g) => g.tipo === "insumo");

  return (
    <EventoFicha supabase={supabase} datos={datos} activa="materiales">
      <EventoMaterialesVista
        categoriaId={datos.categoriaId}
        subtipoId={datos.subtipoId}
        eventoId={datos.eventoId}
        eventoNombre={datos.eventoNombre}
        compras={materiales.compras}
        proyectos={materiales.proyectos}
        puedeEditar={datos.puedeEditar}
        tablasPendientes={materiales.tablasPendientes}
        sinEncabezado
        recintosCompactos
        // Compras que también están registradas en Gastos: solo llevan una etiqueta.
        tambienEnGastos={comprasTambienEnGastos(materiales.compras, gastos.gastos)}
        alFinal={
          insumos.length > 0 && materiales.compras.length > 0 ? (
            <ComparacionComprasPlanilla
              comparacion={compararCompras(materiales.compras, gastos.gastos)}
              insumos={insumos.length}
              agregadas={comprasAgregadasAGastos(materiales.compras, gastos.gastos)}
            />
          ) : null
        }
      />
    </EventoFicha>
  );
}
