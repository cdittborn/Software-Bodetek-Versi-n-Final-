"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PantallaInformeSeguro } from "@/components/informe-seguro/PantallaInformeSeguro";
import type { FuenteProyecto } from "@/lib/informe-seguro/fuente";
import type { ResultadoPersistir } from "@/lib/informe-seguro/resultado";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";
import type { Contingencia } from "@/lib/contingencias/gastos";
import type { CambioMarca, MarcaLiquidador } from "@/lib/informe-seguro/marcasLiquidador";

type InformeSeguroRutaProps = {
  modoInicial?: "edicion" | "liquidador";
  controles: boolean;
  fuente: FuenteProyecto[];
  inicial: BorradorInforme;
  urls: Record<string, string>;
  dashboardHref?: string;
  linkPath?: string | null;
  tokenActivo?: boolean;
  persistenciaId?: string;
  guardadoPorVersion?: boolean;
  onGuardar?: (borrador: BorradorInforme) => Promise<ResultadoPersistir>;
  onActivar?: () => Promise<ResultadoPersistir>;
  onDesactivar?: () => Promise<ResultadoPersistir>;
  onRegenerar?: () => Promise<ResultadoPersistir>;
  /** ANTES y DESPUÉS muestran todos los archivos del recinto y se elige en cuál va cada uno. */
  eleccionLibre?: boolean;
  /** Gastos del evento para la pestaña "Gastos" del liquidador (propuesta). */
  gastos?: Contingencia | null;
  mostrarGastosInicial?: boolean;
  onCambiarMostrarGastos?: (mostrar: boolean) => Promise<{ ok: boolean; error?: string }>;
  descargaPdf?: boolean;
  marcas?: MarcaLiquidador[] | null;
  onCambiarMarca?: (c: CambioMarca) => Promise<{ ok: boolean; error?: string }>;
};

export function InformeSeguroRuta(props: InformeSeguroRutaProps) {
  const params = useSearchParams();
  const [modo, setModo] = useState<"edicion" | "liquidador">(props.modoInicial ?? "edicion");
  const [recinto, setRecinto] = useState<string | null>(() => params.get("recinto"));

  useEffect(() => {
    const alVolver = () => {
      setRecinto(new URLSearchParams(window.location.search).get("recinto"));
    };
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, []);

  function ir(codigo: string | null) {
    setRecinto(codigo);
    const query = new URLSearchParams(window.location.search);
    if (codigo) query.set("recinto", codigo);
    else query.delete("recinto");
    const texto = query.toString();
    const url = `${window.location.pathname}${texto ? `?${texto}` : ""}`;
    // Cambia ?recinto= sin pedir de nuevo el informe al servidor.
    window.history.pushState(null, "", url);
    window.scrollTo(0, 0);
  }

  return (
    <PantallaInformeSeguro
      modo={props.modoInicial === "liquidador" ? "liquidador" : modo}
      controles={props.controles}
      fuente={props.fuente}
      inicial={props.inicial}
      urls={props.urls}
      recintoCodigo={recinto}
      onElegirRecinto={(codigo) => ir(codigo)}
      onVolverLista={() => ir(null)}
      dashboardHref={props.dashboardHref}
      linkPath={props.linkPath}
      tokenActivo={props.tokenActivo}
      persistenciaId={props.persistenciaId}
      guardadoPorVersion={props.guardadoPorVersion}
      onGuardar={props.onGuardar}
      onActivar={props.onActivar}
      onDesactivar={props.onDesactivar}
      onRegenerar={props.onRegenerar}
      eleccionLibre={props.eleccionLibre}
      gastos={props.gastos}
      mostrarGastosInicial={props.mostrarGastosInicial}
      onCambiarMostrarGastos={props.onCambiarMostrarGastos}
      descargaPdf={props.descargaPdf}
      marcas={props.marcas}
      onCambiarMarca={props.onCambiarMarca}
      onAlternarModo={
        props.controles && props.modoInicial !== "liquidador"
          ? () => setModo((actual) => (actual === "edicion" ? "liquidador" : "edicion"))
          : undefined
      }
    />
  );
}
