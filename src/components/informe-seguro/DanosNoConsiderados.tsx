"use client";

import { AlertTriangle, Play } from "lucide-react";
import { BotonAnexo } from "@/components/informe-seguro/BotonAnexo";
import {
  SECCIONES_ANEXO,
  TITULO_ANEXO,
  datosAnexo,
  type RecintoAnexo,
  type ZonaAnexo,
} from "@/lib/informe-seguro/anexoNoConsiderados";
import type { FuenteMedia, FuenteProyecto } from "@/lib/informe-seguro/fuente";
import { AMBAR, MOTIVO_RECINTO_LABEL, etiquetaZona, type MarcaLiquidador } from "@/lib/informe-seguro/marcasLiquidador";
import type { BorradorInforme } from "@/lib/informe-seguro/snapshot";

type Props = {
  fuente: FuenteProyecto[];
  borrador: BorradorInforme;
  urls: Record<string, string>;
  marcas: MarcaLiquidador[] | null;
};

function urlDe(m: FuenteMedia, urls: Record<string, string>): { img: string | null; abrir: string | null } {
  const miniatura = m.thumbnailKey ? urls[m.thumbnailKey] : undefined;
  const original = urls[m.key];
  return {
    img: miniatura ?? (m.tipoArchivo === "video" ? null : (original ?? null)),
    abrir: original ?? miniatura ?? null,
  };
}

function Foto({ m, etiqueta, color, urls }: { m: FuenteMedia | null; etiqueta: string; color: string; urls: Record<string, string> }) {
  if (!m) return null;
  const { img, abrir } = urlDe(m, urls);
  const contenido = (
    <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#EBEBE8]">
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt={`${etiqueta}: ${m.nombre ?? "foto"}`} className="size-full object-cover" loading="lazy" />
      ) : null}
      {m.tipoArchivo === "video" ? (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-black/55 text-white">
            <Play className="size-5" aria-hidden />
          </span>
        </span>
      ) : null}
    </span>
  );
  return (
    <figure className="flex min-w-0 flex-col gap-1.5">
      <figcaption>
        <span className="rounded-md px-2 py-0.5 text-xs font-bold text-white" style={{ background: color }}>
          {etiqueta}
        </span>
      </figcaption>
      {abrir ? (
        <a href={abrir} target="_blank" rel="noreferrer" aria-label={`Abrir ${etiqueta.toLowerCase()} en grande`}>
          {contenido}
        </a>
      ) : (
        contenido
      )}
    </figure>
  );
}

function Fotos({ z, urls }: { z: ZonaAnexo; urls: Record<string, string> }) {
  if (!z.antes && !z.despues) {
    return <p className="text-[13px] text-[#5B6169] italic">Sin fotos elegidas para el informe en esta zona.</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      <Foto m={z.antes} etiqueta="ANTES (daño)" color="#8A4B00" urls={urls} />
      <Foto m={z.despues} etiqueta="DESPUÉS (reparación)" color="#0B5E3E" urls={urls} />
    </div>
  );
}

function Zona({ z, conRecinto, urls }: { z: ZonaAnexo; conRecinto: boolean; urls: Record<string, string> }) {
  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-[#E3E4E1] bg-[#FAFAF8] p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-[15px] font-extrabold">{conRecinto ? `${z.recinto} · ${z.zonaLabel}` : z.zonaLabel}</h4>
        <span
          className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold"
          style={{ background: AMBAR.fondo, borderColor: AMBAR.borde, color: AMBAR.texto }}
        >
          <AlertTriangle className="size-3.5" aria-hidden />
          {etiquetaZona(z.zona)}
        </span>
      </div>
      {z.texto ? <p className="text-base leading-relaxed">{z.texto}</p> : null}
      <Fotos z={z} urls={urls} />
    </div>
  );
}

function Recintos({ titulo, motivo, recintos, urls }: { titulo: string; motivo: string; recintos: RecintoAnexo[]; urls: Record<string, string> }) {
  if (recintos.length === 0) return null;
  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-lg font-extrabold">{titulo}</h3>
      {recintos.map((r) => (
        <div key={r.trabajoId} className="flex flex-col gap-3 rounded-[14px] border border-[#E3E4E1] bg-white p-4 min-[760px]:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-[18px] font-extrabold">{r.titulo}</h4>
            <span
              className="inline-flex items-center gap-1 rounded-md border-2 px-2 py-0.5 text-xs font-bold"
              style={{ background: AMBAR.fondo, borderColor: AMBAR.borde, color: AMBAR.texto }}
            >
              <AlertTriangle className="size-3.5" aria-hidden />
              {motivo}
            </span>
          </div>
          {r.zonas.length === 0 ? (
            <p className="text-[13px] text-[#5B6169] italic">Sin zonas pasadas al informe.</p>
          ) : (
            r.zonas.map((z) => <Zona key={z.zona} z={z} conRecinto={false} urls={urls} />)
          )}
        </div>
      ))}
    </section>
  );
}

/** Pestaña "Daños no considerados en la inspección" (vista del liquidador): lo mismo que el anexo en PDF. */
export function DanosNoConsiderados({ fuente, borrador, urls, marcas }: Props) {
  const d = datosAnexo(fuente, borrador, marcas);
  const numeros: [number, string][] = [
    [d.resumen.noLevantados, "Recintos no levantados"],
    [d.resumen.soloFotos, "Recintos inspeccionados solo con fotos"],
    [d.resumen.zonasNoAnotadas, "Zonas no anotadas en recintos inspeccionados"],
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 rounded-[14px] border border-[#E3E4E1] bg-white p-4 min-[760px]:p-6">
        <h2 className="text-[20px] font-extrabold">{TITULO_ANEXO}</h2>
        <p className="text-[15px] text-[#3A3F46]">
          Daños levantados por Bodetek que no aparecen en el anexo de inspección del liquidador. Cada punto trae lo que
          se levantó y fotos del daño (antes) y, cuando hay, de la reparación (después).
        </p>
        <div className="grid grid-cols-1 gap-2 min-[560px]:grid-cols-3">
          {numeros.map(([n, texto]) => (
            <div
              key={texto}
              className="rounded-[12px] border-2 px-4 py-3"
              style={{ background: AMBAR.fondo, borderColor: AMBAR.borde, color: AMBAR.texto }}
            >
              <p className="text-[28px] leading-none font-extrabold">{n}</p>
              <p className="mt-1 text-[13px] font-semibold">{texto}</p>
            </div>
          ))}
        </div>
        <BotonAnexo fuente={fuente} borrador={borrador} urls={urls} marcas={marcas} />
      </div>

      {!d.hay ? (
        <p className="text-sm text-[#5B6169]">No hay daños marcados como no considerados en recintos validados.</p>
      ) : null}

      <Recintos titulo={SECCIONES_ANEXO.noLevantados} motivo={MOTIVO_RECINTO_LABEL.no_levantado} recintos={d.noLevantados} urls={urls} />
      <Recintos titulo={SECCIONES_ANEXO.soloFotos} motivo={MOTIVO_RECINTO_LABEL.solo_fotos} recintos={d.soloFotos} urls={urls} />

      {d.zonas.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h3 className="text-lg font-extrabold">{SECCIONES_ANEXO.zonas}</h3>
          {/* Tabla en computador; en celular, tarjetas (las zonas de abajo ya traen el texto). */}
          <div className="hidden overflow-hidden rounded-[14px] border border-[#E3E4E1] bg-white min-[760px]:block">
            <table className="w-full text-left text-sm">
              <thead style={{ background: AMBAR.texto }} className="text-white">
                <tr>
                  <th className="px-3 py-2.5 font-bold">Recinto</th>
                  <th className="px-3 py-2.5 font-bold">Zona</th>
                  <th className="px-3 py-2.5 font-bold">Descripción</th>
                </tr>
              </thead>
              <tbody>
                {d.zonas.map((z) => (
                  <tr key={`${z.trabajoId}:${z.zona}`} className="border-t border-[#EFEFEC] align-top">
                    <td className="px-3 py-2.5 font-semibold whitespace-nowrap">{z.recinto}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{z.zonaLabel}</td>
                    <td className="px-3 py-2.5">{z.texto}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h4 className="text-[15px] font-extrabold text-[#3A3F46] max-[759px]:hidden">Fotos por zona</h4>
          {d.zonas.map((z) => (
            <Zona key={`${z.trabajoId}:${z.zona}`} z={z} conRecinto urls={urls} />
          ))}
        </section>
      ) : null}
    </div>
  );
}
