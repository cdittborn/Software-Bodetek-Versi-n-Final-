import { hoyIsoChile } from "@/lib/fachadas/ficha";
import { prepararPaginaSeccion } from "@/lib/secciones-imagen/pagina";
import { SECCION_UUID_RE } from "@/lib/secciones-imagen/rutas";
import { VistaSeccion } from "@/components/secciones-imagen/VistaSeccion";
import { AvisoSeccion } from "@/components/secciones-imagen/Piezas";

type PageProps = {
  params: Promise<{ seccion: string; categoriaId: string; subtipoId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/** Imagen › Jardines o Banderas: indicadores, plano (jardines), lista, mantenciones, costos, calendario e historial. */
export default async function SeccionImagenPage({ params, searchParams }: PageProps) {
  const { seccion, categoriaId, subtipoId } = await params;
  const sp = await searchParams;
  const { config, carga, puedeEditar } = await prepararPaginaSeccion(seccion, categoriaId, subtipoId);
  if (!carga.ok) return <AvisoSeccion titulo={config.titulo} faltaSql={carga.faltaSql} error={carga.error} />;
  const editar = typeof sp.editar === "string" && SECCION_UUID_RE.test(sp.editar) ? sp.editar : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-4 md:py-10">
      <VistaSeccion
        key={editar ?? "vista"}
        seccion={config.seccion}
        datos={carga}
        hoy={hoyIsoChile()}
        puedeEditar={puedeEditar}
        categoriaId={categoriaId}
        subtipoId={subtipoId}
        editarInicial={editar}
      />
    </main>
  );
}
