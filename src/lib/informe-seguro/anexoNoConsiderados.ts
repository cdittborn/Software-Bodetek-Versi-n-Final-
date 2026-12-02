/**
 * "Anexo: daños no considerados en la inspección": lo que Bodetek levantó y el liquidador
 * no anotó, a partir de las marcas confirmadas "No incluido en su inspección".
 *
 * Igual que el resto del informe: solo recintos validados y zonas con su texto pasado al
 * informe. Los mismos datos sirven para el PDF y para la pestaña del liquidador.
 *
 * Fotos de cada zona: primero la de ANTES (el daño) y, si hay, al lado la de DESPUÉS
 * (respaldo de la reparación). Solo fotos elegidas para el informe. Si ninguna foto del
 * recinto tiene esa zona, se usan las del recinto sin zona y, si tampoco hay, cualquiera
 * del recinto.
 *
 * Sin dependencias de pantalla ni de servidor: se prueba con node:test.
 */
import { TIPO_PROBLEMA_LABEL, type TipoProblema } from "@/lib/filtracion/problemas";
import type { FuenteMedia, FuenteProyecto, MomentoMedia } from "@/lib/informe-seguro/fuente";
import {
  marcaDeRecinto,
  marcasConfirmadas,
  puntosFaltantes,
  type MarcaLiquidador,
} from "@/lib/informe-seguro/marcasLiquidador";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";
import { armarVistaLiquidador, mediaSeleccionada, seccionDe } from "@/lib/informe-seguro/vista";

export const TITULO_ANEXO = "Anexo: daños no considerados en la inspección";
export const BOTON_ANEXO = "Descargar anexo de daños no considerados";
export const PESTANA_ANEXO = "Daños no considerados en la inspección";

export const SECCIONES_ANEXO = {
  noLevantados: "Recintos no incluidos en la inspección",
  soloFotos: "Recintos inspeccionados solo con fotos",
  zonas: "Zonas no incluidas en recintos inspeccionados",
} as const;

export type ZonaAnexo = {
  trabajoId: string;
  /** "1B · SERV. GLOBALES" */
  recinto: string;
  zona: TipoProblema;
  zonaLabel: string;
  texto: string;
  /** Foto del daño (sección ANTES). */
  antes: FuenteMedia | null;
  /** Respaldo de la reparación (sección DESPUÉS), al lado. */
  despues: FuenteMedia | null;
};

export type RecintoAnexo = {
  trabajoId: string;
  codigo: string;
  titulo: string;
  zonas: ZonaAnexo[];
};

export type DatosAnexo = {
  resumen: { noLevantados: number; soloFotos: number; zonasNoAnotadas: number };
  noLevantados: RecintoAnexo[];
  soloFotos: RecintoAnexo[];
  /** Zonas no anotadas de recintos que sí inspeccionó (sin marca de recinto). */
  zonas: ZonaAnexo[];
  /** Hay algo que mostrar. */
  hay: boolean;
};

function primera(lista: FuenteMedia[]): FuenteMedia | null {
  // Fotos antes que videos; después, por fecha de subida.
  const orden = [...lista].sort(
    (a, b) =>
      Number(a.tipoArchivo === "video") - Number(b.tipoArchivo === "video") ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
  return orden[0] ?? null;
}

/** Foto de una zona en una sección: de esa zona; si no hay, del recinto sin zona; si no, cualquiera del recinto. */
export function fotoDeZona(
  proyecto: FuenteProyecto,
  borrador: BorradorInforme,
  zona: TipoProblema,
  seccion: MomentoMedia,
): FuenteMedia | null {
  const elegidas = proyecto.media.filter((m) => mediaSeleccionada(borrador, m.id) && seccionDe(borrador, m) === seccion);
  return (
    primera(elegidas.filter((m) => m.problemaTipo === zona)) ??
    primera(elegidas.filter((m) => m.problemaTipo == null)) ??
    primera(elegidas)
  );
}

export function datosAnexo(
  fuente: FuenteProyecto[],
  borrador: BorradorInforme,
  marcas: MarcaLiquidador[] | null,
): DatosAnexo {
  const confirmadas = marcasConfirmadas(marcas ?? []);
  const vista = armarVistaLiquidador(fuente, borrador);
  const puntos = puntosFaltantes(vista.fuente, vista.borrador, confirmadas).filter((p) => p.visible);
  const textos = new Map(vista.borrador.subproyectos.map((s) => [`${s.trabajoId}:${s.tipo}`, s.descripcionSeguro.trim()]));

  const zonasDe = (p: FuenteProyecto): ZonaAnexo[] =>
    p.subproyectos
      .filter((s) => puntos.some((x) => x.trabajoId === p.trabajoId && x.zona === s.tipo))
      .map((s) => ({
        trabajoId: p.trabajoId,
        recinto: `${p.recintoCodigo} · ${p.arrendatario}`,
        zona: s.tipo,
        zonaLabel: TIPO_PROBLEMA_LABEL[s.tipo],
        texto: textos.get(`${p.trabajoId}:${s.tipo}`) ?? "",
        antes: fotoDeZona(p, vista.borrador, s.tipo, "antes"),
        despues: fotoDeZona(p, vista.borrador, s.tipo, "despues"),
      }));

  const noLevantados: RecintoAnexo[] = [];
  const soloFotos: RecintoAnexo[] = [];
  const zonas: ZonaAnexo[] = [];
  for (const p of vista.fuente) {
    const recinto = marcaDeRecinto(confirmadas, p.trabajoId);
    const z = zonasDe(p);
    if (recinto && recinto.motivo !== "zona_no_anotada") {
      const r = { trabajoId: p.trabajoId, codigo: p.codigo, titulo: `${p.recintoCodigo} · ${p.arrendatario}`, zonas: z };
      (recinto.motivo === "no_levantado" ? noLevantados : soloFotos).push(r);
    } else {
      zonas.push(...z);
    }
  }
  const resumen = { noLevantados: noLevantados.length, soloFotos: soloFotos.length, zonasNoAnotadas: zonas.length };
  return { resumen, noLevantados, soloFotos, zonas, hay: noLevantados.length + soloFotos.length + zonas.length > 0 };
}

export function nombreArchivoAnexo(nombreEvento: string): string {
  const base = nombreEvento
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `anexo-danos-no-considerados-${base || "evento"}.pdf`;
}
