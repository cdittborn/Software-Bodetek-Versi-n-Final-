"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { BloqueGuardado } from "@/components/letreros/BloqueGuardado";
import { BloqueNuevo } from "@/components/letreros/BloqueNuevo";
import { PildoraEstado, VisorFotos } from "@/components/letreros/Piezas";
import {
  despuesHabilitado,
  ETAPAS,
  estadoLetrero,
  formatFecha,
  fotoPrincipal,
  NOMBRE_ETAPA,
  NOMBRE_LETRERO,
  NOMBRE_TIPO_RECINTO,
  puedeBorrarRegistro,
  type Etapa,
  type Letrero,
  type ParLetrero,
  type RecintoLetreros,
} from "@/lib/letreros/reglas";

function Comparacion({ par, letrero }: { par: ParLetrero; letrero: Letrero }) {
  const [abierta, setAbierta] = useState<number | null>(null);
  if (!par.antes || !par.despues) return null;
  const lados = ETAPAS.map((e) => {
    const reg = par[e]!;
    const foto = fotoPrincipal(reg.fotos);
    return {
      etapa: e,
      fecha: reg.fechaFoto,
      src: foto?.url ?? foto?.thumbnailUrl ?? null,
      titulo: `${NOMBRE_LETRERO[letrero]} · ${NOMBRE_ETAPA[e]} · ${formatFecha(reg.fechaFoto)}`,
    };
  });
  return (
    <div className="border-b px-4 py-3" data-comparacion>
      <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Comparación</p>
      <div className="grid grid-cols-2 gap-3">
        {lados.map((l, i) => (
          <figure key={l.etapa} className="flex flex-col gap-1">
            <button type="button" onClick={() => setAbierta(i)} className="block">
              {l.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={l.src} alt={l.titulo} className="aspect-[4/3] max-h-80 w-full rounded-lg bg-zinc-100 object-cover" />
              ) : (
                <span className="block aspect-[4/3] max-h-80 w-full rounded-lg bg-zinc-100" />
              )}
            </button>
            <figcaption className="text-xs">
              <b>{NOMBRE_ETAPA[l.etapa]}</b> · {formatFecha(l.fecha)}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Se compara la foto principal (★) de cada registro. Se cambia abriendo una foto del registro.
      </p>
      {abierta != null ? (
        <VisorFotos
          fotos={lados.map((l) => ({ id: l.etapa, src: l.src, titulo: l.titulo }))}
          indice={abierta}
          onCambiar={setAbierta}
          onCerrar={() => setAbierta(null)}
        />
      ) : null}
    </div>
  );
}

function BloqueEtapa({
  recinto,
  letrero,
  etapa,
  hoy,
  puedeEditar,
  puedeBorrar,
}: {
  recinto: RecintoLetreros;
  letrero: Letrero;
  etapa: Etapa;
  hoy: string;
  puedeEditar: boolean;
  puedeBorrar: boolean;
}) {
  const par = recinto.letreros[letrero];
  const registro = par[etapa];
  let cuerpo: React.ReactNode;
  if (registro) {
    cuerpo = (
      <BloqueGuardado
        key={registro.id}
        recintoId={recinto.id}
        registro={registro}
        hoy={hoy}
        puedeEditar={puedeEditar}
        puedeBorrar={puedeBorrar}
        puedeBorrarBloque={puedeBorrarRegistro(par, etapa)}
      />
    );
  } else if (etapa === "despues" && !despuesHabilitado(par)) {
    cuerpo = (
      <p className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-6 text-sm text-muted-foreground">
        <Lock className="size-4 shrink-0" /> Disponible cuando se guarde el registro &quot;Antes&quot;.
      </p>
    );
  } else if (!puedeEditar) {
    cuerpo = <p className="rounded-lg border border-dashed px-3 py-6 text-sm text-muted-foreground">Sin registro todavía.</p>;
  } else {
    cuerpo = <BloqueNuevo recintoId={recinto.id} letrero={letrero} etapa={etapa} hoy={hoy} />;
  }
  return (
    <div className="flex min-w-0 flex-col gap-2 p-4" data-bloque={`${letrero}-${etapa}`}>
      <h3
        className={
          etapa === "antes"
            ? "text-sm font-semibold text-amber-700"
            : "text-sm font-semibold text-emerald-700"
        }
      >
        {NOMBRE_ETAPA[etapa]}
      </h3>
      {cuerpo}
    </div>
  );
}

export function FichaLetreros({
  recinto,
  hrefVolver,
  hoy,
  puedeEditar,
  puedeBorrar,
}: {
  recinto: RecintoLetreros;
  hrefVolver: string;
  hoy: string;
  puedeEditar: boolean;
  puedeBorrar: boolean;
}) {
  const tarjetas: { letrero: Letrero; desc: string }[] = [
    { letrero: "marca", desc: "Logo e información gráfica" },
    {
      letrero: "numero",
      desc: `${recinto.tipo === "local" ? "Número del local" : "Número de la bodega"} (${recinto.codigo})`,
    },
  ];
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link href={hrefVolver} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
          <ArrowLeft className="size-4" /> Volver a todos los recintos
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{recinto.arrendatario ?? recinto.nombre}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {NOMBRE_TIPO_RECINTO[recinto.tipo]} · {recinto.codigo} · Letreros de locales
        </p>
      </div>

      {tarjetas.map(({ letrero, desc }) => {
        const par = recinto.letreros[letrero];
        return (
          <section key={letrero} className="overflow-hidden rounded-xl border bg-card shadow-sm" data-letrero={letrero}>
            <header className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
              <h2 className="font-semibold">{NOMBRE_LETRERO[letrero]}</h2>
              <PildoraEstado estado={estadoLetrero(par)} />
              <span className="ml-auto text-xs text-muted-foreground">{desc}</span>
            </header>
            <Comparacion par={par} letrero={letrero} />
            <div className="grid divide-y md:grid-cols-2 md:divide-x md:divide-y-0">
              {ETAPAS.map((etapa) => (
                <BloqueEtapa
                  key={etapa}
                  recinto={recinto}
                  letrero={letrero}
                  etapa={etapa}
                  hoy={hoy}
                  puedeEditar={puedeEditar}
                  puedeBorrar={puedeBorrar}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
