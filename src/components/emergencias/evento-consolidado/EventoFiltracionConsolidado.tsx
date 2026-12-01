"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FormularioEmergencia } from "@/components/emergencias/FormularioEmergencia";
import { EventoFiltracionBarraCompacta } from "@/components/emergencias/evento-consolidado/EventoFiltracionBarraCompacta";
import { EventoFiltracionCardLista } from "@/components/emergencias/evento-consolidado/EventoFiltracionCardLista";
import { EventoFiltracionFiltros } from "@/components/emergencias/evento-consolidado/EventoFiltracionFiltros";
import { EventoFiltracionHeader } from "@/components/emergencias/evento-consolidado/EventoFiltracionHeader";
import { EventoFiltracionPie } from "@/components/emergencias/evento-consolidado/EventoFiltracionPie";
import { EventoFiltracionTabla } from "@/components/emergencias/evento-consolidado/EventoFiltracionTabla";
import { KPIS_COTIZACION, sinCotizacionEnCompletitud } from "@/lib/filtracion/ocultarCotizacion";
import {
  calcularAgregadoEvento,
  enriquecerProyectos,
  type ProyectoFiltracionEnriquecido,
} from "@/lib/filtracion/completitud";
import { filtrarPorTokensCampo, type FiltroCampoToken } from "@/lib/filtracion/filtrosCampoEvento";
import {
  contarKpis,
  fechaMasRecienteEvento,
  filtrarProyectos,
  ordenarProyectos,
  sumaMontos,
  type KpiFiltro,
} from "@/lib/filtracion/filtrosEvento";
import type { EmergenciaConMedia, RecintoOption } from "@/lib/trabajos";
import type { ProveedorOption } from "@/lib/proveedores";

type EventoFiltracionConsolidadoProps = {
  emergencias: EmergenciaConMedia[];
  recintos: RecintoOption[];
  proveedores: ProveedorOption[];
  categoriaId: string;
  subtipoId: string;
  eventoId: string;
  eventoNombre: string;
  puedeEditar: boolean;
  /** Dentro de la ficha con pestañas: el título y los botones los muestra la ficha. */
  sinEncabezado?: boolean;
  /** Propuesta: sin columna, contador ni pendientes de cotización (ver ocultarCotizacion.ts). */
  ocultarCotizacion?: boolean;
};

export function EventoFiltracionConsolidado({
  emergencias,
  recintos,
  proveedores,
  categoriaId,
  subtipoId,
  eventoId,
  eventoNombre,
  puedeEditar,
  sinEncabezado = false,
  ocultarCotizacion = false,
}: EventoFiltracionConsolidadoProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [emergenciaEditando, setEmergenciaEditando] =
    useState<EmergenciaConMedia | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [kpiActivo, setKpiActivo] = useState<KpiFiltro | null>(null);
  const [tokens, setTokens] = useState<FiltroCampoToken[]>([]);
  const [panelFiltrosAbierto, setPanelFiltrosAbierto] = useState(false);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);

  const proyectos = useMemo(() => {
    const enriquecidos = enriquecerProyectos(emergencias);
    return ordenarProyectos(ocultarCotizacion ? enriquecidos.map(sinCotizacionEnCompletitud) : enriquecidos);
  }, [emergencias, ocultarCotizacion]);

  const agregado = useMemo(
    () => calcularAgregadoEvento(proyectos),
    [proyectos],
  );

  const kpis = useMemo(() => contarKpis(proyectos), [proyectos]);

  const ultimaActividad = useMemo(
    () => fechaMasRecienteEvento(proyectos),
    [proyectos],
  );

  const filtrados = useMemo(() => {
    const base = filtrarProyectos(proyectos, { busqueda, kpiActivo });
    return filtrarPorTokensCampo(base, tokens);
  }, [proyectos, busqueda, kpiActivo, tokens]);

  const montos = useMemo(() => sumaMontos(proyectos), [proyectos]);

  function abrirCrear() {
    setEmergenciaEditando(null);
    setOpen(true);
  }

  function abrirEditar(p: ProyectoFiltracionEnriquecido) {
    setEmergenciaEditando(p);
    setOpen(true);
  }

  function cerrarFormulario(next: boolean) {
    setOpen(next);
    if (!next) setEmergenciaEditando(null);
  }

  function toggleKpi(kpi: KpiFiltro) {
    setKpiActivo((prev) => (prev === kpi ? null : kpi));
  }

  function toggleExpand(id: string) {
    setExpandidoId((prev) => (prev === id ? null : id));
  }

  if (proyectos.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        {sinEncabezado ? null : <EventoFiltracionHeader
          categoriaId={categoriaId}
          subtipoId={subtipoId}
          eventoId={eventoId}
          eventoNombre={eventoNombre}
          totalProyectos={0}
          ultimaActividad={null}
          puedeEditar={puedeEditar}
          onNueva={abrirCrear}
        />}
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="text-muted-foreground">
            Este evento aún no tiene filtración-proyectos.
          </p>
          {puedeEditar ? (
            <Button
              type="button"
              className="mt-4 min-h-[44px] bg-[#c8102e] text-white hover:bg-[#a4131f]"
              onClick={abrirCrear}
            >
              Crear la primera filtración-proyecto
            </Button>
          ) : null}
        </div>
        <FormularioEmergencia
          open={open}
          onOpenChange={cerrarFormulario}
          categoriaId={categoriaId}
          subtipoId={subtipoId}
          eventoId={eventoId}
          recintos={recintos}
          proveedores={proveedores}
          emergencia={null}
          onSuccess={() => router.refresh()}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {sinEncabezado ? (
        puedeEditar ? (
          <div className="flex justify-end">
            <Button
              type="button"
              className="h-11 min-h-[44px] w-full bg-[#c8102e] text-white hover:bg-[#a4131f] sm:w-auto"
              onClick={abrirCrear}
            >
              Nueva filtración-proyecto
            </Button>
          </div>
        ) : null
      ) : <EventoFiltracionHeader
        categoriaId={categoriaId}
        subtipoId={subtipoId}
        eventoId={eventoId}
        eventoNombre={eventoNombre}
        totalProyectos={proyectos.length}
        ultimaActividad={ultimaActividad}
        puedeEditar={puedeEditar}
        onNueva={abrirCrear}
      />}

      <EventoFiltracionBarraCompacta
        agregado={agregado}
        kpis={kpis}
        kpiActivo={kpiActivo}
        onToggleKpi={toggleKpi}
        ocultarKpis={ocultarCotizacion ? KPIS_COTIZACION : undefined}
      />

      <EventoFiltracionFiltros
        busqueda={busqueda}
        onBusquedaChange={setBusqueda}
        tokens={tokens}
        onTokensChange={setTokens}
        proyectos={proyectos}
        visibles={filtrados.length}
        total={proyectos.length}
        panelAbierto={panelFiltrosAbierto}
        onPanelOpenChange={setPanelFiltrosAbierto}
      />

      <EventoFiltracionTabla
        proyectos={filtrados}
        expandidoId={expandidoId}
        onToggleExpand={toggleExpand}
        onEditar={abrirEditar}
        puedeEditar={puedeEditar}
        hayProyectosEnEvento
        ocultarCotizacion={ocultarCotizacion}
      />

      <EventoFiltracionCardLista
        proyectos={filtrados}
        expandidoId={expandidoId}
        onToggleExpand={toggleExpand}
        onEditar={abrirEditar}
        puedeEditar={puedeEditar}
        hayProyectosEnEvento
      />

      <EventoFiltracionPie
        totalProyectos={proyectos.length}
        valorEvento={montos.valorEvento}
        cotizaciones={ocultarCotizacion ? null : montos.cotizaciones}
      />

      <FormularioEmergencia
        open={open}
        onOpenChange={cerrarFormulario}
        categoriaId={categoriaId}
        subtipoId={subtipoId}
        eventoId={eventoId}
        recintos={recintos}
        proveedores={proveedores}
        emergencia={emergenciaEditando}
        media={emergenciaEditando?.media}
        onSuccess={() => router.refresh()}
      />
    </div>
  );
}
