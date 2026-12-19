import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser, getPerfil } from "@/lib/supabase/sesion";
import { EventosListado } from "@/components/emergencias/EventosListado";
import { ProyectosPatentesListado } from "@/components/patentes/ProyectosPatentesListado";
import { TechosListado } from "@/components/techos/TechosListado";
import { TareasPrivadasListado } from "@/components/tareas-privadas/TareasPrivadasListado";
import { LetrerosListado } from "@/components/letreros/LetrerosListado";
import { cargarLetreros } from "@/lib/letreros/cargar";
import { porticoHref } from "@/lib/portico/rutas";
import { seccionHref } from "@/lib/secciones-imagen/rutas";
import {
  isCategoriaOtrosTrabajosCD,
  isSubtipoClientesPatentes,
  isSubtipoLetrerosLocales,
  isSubtipoLluviasYTemporales,
  isSubtipoPorticoEntrada,
  isSubtipoRecepcionObras,
  isSubtipoRevisionesMantenciones,
  seccionImagenDeSubtipo,
  type EventoListado,
  type ProyectoPatenteListado,
  type RecintoOption,
  type TareaPrivadaListado,
  type TechoListado,
} from "@/lib/trabajos";
import { leerCategoria, leerSubtipo } from "@/lib/categorias/lectura";

type Relacion<T> = T | T[] | null;

function one<T>(value: Relacion<T>): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

type PageProps = {
  params: Promise<{ categoriaId: string; subtipoId: string }>;
};

export default async function SubtipoTrabajosPage({ params }: PageProps) {
  const { categoriaId, subtipoId } = await params;
  const supabase = await createClient();
  const user = await getAuthUser();

  if (!user) redirect("/login");

  const [categoria, subtipo, perfil] = await Promise.all([
    leerCategoria(supabase, categoriaId),
    leerSubtipo(supabase, subtipoId),
    getPerfil(user.id),
  ]);

  if (!categoria || !subtipo || subtipo.categoria_id !== categoriaId) {
    notFound();
  }

  const permisoQuery = supabase
    .from("modulo_permisos")
    .select("puede_editar")
    .eq("rol", perfil?.rol ?? "")
    .eq("modulo", "trabajos")
    .maybeSingle();

  if (isCategoriaOtrosTrabajosCD(categoria.clave)) {
    const [{ data: permiso }, { data: tareasRaw }] = await Promise.all([
      permisoQuery,
      supabase
        .from("trabajos")
        .select(
          "id, titulo, descripcion, estado, prioridad, created_at, categoria_id, subtipo_id",
        )
        .eq("categoria_id", categoriaId)
        .eq("subtipo_id", subtipoId)
        .order("created_at", { ascending: false }),
    ]);
    const puedeEditar = permiso?.puede_editar === true;

    const tareas: TareaPrivadaListado[] = (tareasRaw ?? []).map((t) => ({
      id: t.id,
      titulo: t.titulo,
      descripcion: t.descripcion,
      estado: t.estado,
      prioridad: t.prioridad ?? null,
      created_at: t.created_at,
      categoria_id: t.categoria_id,
      subtipo_id: t.subtipo_id ?? subtipoId,
    }));

    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <TareasPrivadasListado
          titulo={subtipo.nombre}
          subtitulo={categoria.nombre}
          tareas={tareas}
          categoriaId={categoriaId}
          subtipoId={subtipoId}
          puedeEditar={puedeEditar}
        />
      </main>
    );
  }

  if (isSubtipoRevisionesMantenciones(subtipo.clave)) {
    const [{ data: permiso }, { data: techosRaw }] = await Promise.all([
      permisoQuery,
      supabase
        .from("trabajos")
        .select(
          `
        id,
        titulo,
        descripcion,
        materiales,
        plan_accion,
        estado,
        created_at,
        periodicidad_dias,
        fecha_ultima_revision,
        proxima_mantencion,
        categoria_id,
        subtipo_id
      `,
        )
        .eq("categoria_id", categoriaId)
        .eq("subtipo_id", subtipoId)
        .order("titulo", { ascending: true }),
    ]);
    const puedeEditar = permiso?.puede_editar === true;

    const techos: TechoListado[] = (techosRaw ?? []).map((row) => ({
      id: row.id,
      titulo: row.titulo,
      descripcion: row.descripcion,
      materiales: row.materiales,
      plan_accion: row.plan_accion,
      estado: row.estado,
      created_at: row.created_at,
      periodicidad_dias: row.periodicidad_dias,
      fecha_ultima_revision: row.fecha_ultima_revision,
      proxima_mantencion: row.proxima_mantencion,
      categoria_id: row.categoria_id,
      subtipo_id: row.subtipo_id,
    }));

    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <TechosListado
          techos={techos}
          categoriaId={categoriaId}
          subtipoId={subtipoId}
          puedeEditar={puedeEditar}
        />
      </main>
    );
  }

  if (isSubtipoClientesPatentes(subtipo.clave) || isSubtipoRecepcionObras(subtipo.clave)) {
    const [{ data: permiso }, { data: proyectosRaw }, { data: recintosRaw }] =
      await Promise.all([
        permisoQuery,
        supabase
          .from("trabajos")
          .select(
            `
          id,
          titulo,
          descripcion,
          estado,
          created_at,
          fecha_termino,
          recinto_id,
          categoria_id,
          subtipo_id,
          recintos ( id, codigo, nombre )
        `,
          )
          .eq("categoria_id", categoriaId)
          .eq("subtipo_id", subtipoId)
          .order("created_at", { ascending: false }),
        supabase
          .from("recintos")
          .select("id, codigo, nombre, arrendatario_actual")
          .order("codigo"),
      ]);
    const puedeEditar = permiso?.puede_editar === true;

    const proyectos: ProyectoPatenteListado[] = (proyectosRaw ?? []).map((row) => {
      const recinto = one(
        row.recintos as Relacion<{ id: string; codigo: string; nombre: string }>,
      );
      return {
        id: row.id,
        titulo: row.titulo,
        descripcion: row.descripcion,
        estado: row.estado,
        created_at: row.created_at,
        fecha_termino: row.fecha_termino,
        recinto_id: row.recinto_id,
        recinto_codigo: recinto?.codigo ?? null,
        recinto_nombre: recinto?.nombre ?? null,
        categoria_id: row.categoria_id,
        subtipo_id: row.subtipo_id,
      };
    });

    const esRecepcion = isSubtipoRecepcionObras(subtipo.clave);

    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <ProyectosPatentesListado
          variante={esRecepcion ? "recepcion" : "clientes"}
          titulo={subtipo.nombre}
          subtitulo={
            esRecepcion
              ? "Proyectos de recepción de obras: descripción, acciones, presupuesto y pagos"
              : "Cada cliente en proceso es un proyecto. Adjunta documentos, patente provisoria y acciones."
          }
          proyectos={proyectos}
          recintos={(recintosRaw ?? []) as RecintoOption[]}
          categoriaId={categoriaId}
          subtipoId={subtipoId}
          puedeEditar={puedeEditar}
        />
      </main>
    );
  }

  // Pórtico de entrada: vive en /trabajos/portico/… (fuera de este segmento compartido, como Fachadas).
  if (isSubtipoPorticoEntrada(subtipo.clave)) {
    redirect(porticoHref(categoriaId, subtipoId));
  }

  // Jardines y Banderas: viven en /trabajos/imagen/<seccion>/… (como el Pórtico).
  const seccionImagen = seccionImagenDeSubtipo(subtipo.clave);
  if (seccionImagen) {
    redirect(seccionHref(seccionImagen, categoriaId, subtipoId));
  }

  if (isSubtipoLetrerosLocales(subtipo.clave)) {
    const carga = await cargarLetreros(supabase);
    if (!carga.ok) {
      return (
        <main className="mx-auto w-full max-w-5xl px-4 py-10">
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {carga.faltaSql
              ? "Falta aplicar en la base el SQL de Letreros de locales. Sin eso esta pantalla no puede cargar."
              : `No se pudo cargar Letreros de locales: ${carga.error}`}
          </p>
        </main>
      );
    }
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <LetrerosListado
          recintos={carga.recintos}
          categoriaId={categoriaId}
          subtipoId={subtipoId}
          titulo={subtipo.nombre}
          subtitulo={categoria.nombre}
        />
      </main>
    );
  }

  if (!isSubtipoLluviasYTemporales(subtipo.clave)) {
    const { count } = await supabase
      .from("trabajos")
      .select("id", { count: "exact", head: true })
      .eq("categoria_id", categoriaId)
      .eq("subtipo_id", subtipoId);

    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">{subtipo.nombre}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{categoria.nombre}</p>
        <p className="mt-6 text-sm text-muted-foreground">
          Vista específica pendiente. Hay {count ?? 0} trabajo(s) en este subtipo.
        </p>
      </main>
    );
  }

  const [{ data: permiso }, { data: eventosRaw }] = await Promise.all([
    permisoQuery,
    supabase
      .from("eventos")
      .select("id, nombre, fecha, created_at")
      .eq("subtipo_id", subtipoId)
      .order("fecha", { ascending: false }),
  ]);
  const puedeEditar = permiso?.puede_editar === true;

  const eventoIds = (eventosRaw ?? []).map((e) => e.id);
  const counts = new Map<string, number>();
  if (eventoIds.length > 0) {
    const { data: proyectos } = await supabase
      .from("trabajos")
      .select("evento_id")
      .in("evento_id", eventoIds);
    for (const p of proyectos ?? []) {
      if (!p.evento_id) continue;
      counts.set(p.evento_id, (counts.get(p.evento_id) ?? 0) + 1);
    }
  }

  const eventos: EventoListado[] = (eventosRaw ?? []).map((e) => ({
    id: e.id,
    nombre: e.nombre,
    fecha: e.fecha,
    created_at: e.created_at,
    proyectos_count: counts.get(e.id) ?? 0,
  }));

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <EventosListado
        titulo={subtipo.nombre}
        categoria={categoria.nombre}
        eventos={eventos}
        categoriaId={categoriaId}
        subtipoId={subtipoId}
        puedeEditar={puedeEditar}
      />
    </main>
  );
}
