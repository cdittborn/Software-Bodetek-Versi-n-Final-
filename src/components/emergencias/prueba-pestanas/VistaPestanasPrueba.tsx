/**
 * VISTA DE PRUEBA (solo `npm run dev`, solo con ?vista=pestanas): el evento real
 * con la ficha propuesta en pestañas. Solo lectura: no guarda nada, no cambia
 * el menú ni la base. Los gastos salen de la planilla local (data/), no de la base.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { GastosPrueba } from "@/components/emergencias/prueba-pestanas/GastosPrueba";
import { EventoPestanas, type SeccionEvento } from "@/components/emergencias/EventoPestanas";
import { EventoDashboardAvance } from "@/components/emergencias/evento-dashboard/EventoDashboardAvance";
import { EventoMaterialesVista } from "@/components/emergencias/evento-materiales/EventoMaterialesVista";
import { cargarTotalMaterialesEvento } from "@/lib/filtracion/cargarTotalMaterialesEvento";
import { cargarComprasEvento } from "@/lib/filtracion/cargarComprasEvento";
import { ordenarProyectos } from "@/lib/filtracion/filtrosEvento";
import { EventoFiltracionConsolidado } from "@/components/emergencias/evento-consolidado/EventoFiltracionConsolidado";
import { rangoFechasGastos, type Contingencia } from "@/lib/contingencias/gastos";
import {
  completarGastosDesdeCompras,
  comprasAgregadasAGastos,
  comprasTambienEnGastos,
} from "@/lib/contingencias/comprasYGastos";
import { compararCompras } from "@/lib/contingencias/compararMateriales";
import { ComparacionComprasPlanilla } from "@/components/contingencias/ComparacionComprasPlanilla";
import { EVENTO_PLANILLA_ID, leerPlanillaLocal } from "@/lib/contingencias/planillaLocal";
import type { cargarDatosEventoFiltracion } from "@/lib/filtracion/cargarDatosEventoFiltracion";
import { enriquecerProyectos } from "@/lib/filtracion/completitud";
import { hoyIsoChile } from "@/lib/informe-seguro/fechas";
import { fuenteDesdeProyectos } from "@/lib/informe-seguro/fuente";
import { leerInforme } from "@/lib/informe-seguro/persistir";
import { leerMarcasLocales } from "@/lib/informe-seguro/marcasLocales";
import { resolverMarcasIniciales } from "@/lib/informe-seguro/marcasLiquidador";
import { combinarBorrador, type EncabezadoInforme } from "@/lib/informe-seguro/snapshot";
import { informeSeguroPublicoHref } from "@/lib/informe-seguro/rutas";
import { EditorInformePrueba } from "@/components/emergencias/prueba-pestanas/EditorInformePrueba";
import Link from "next/link";
import { eventoHref, subtipoHref } from "@/lib/trabajos";

type DatosEvento = NonNullable<Awaited<ReturnType<typeof cargarDatosEventoFiltracion>>>;

type Props = {
  supabase: SupabaseClient;
  datos: DatosEvento;
  rol: string | null;
  pestana: SeccionEvento;
  /** Direcciones de las secciones y de la lista (por defecto, la página real con ?vista=pestanas). */
  hrefPestana?: (p: SeccionEvento) => string;
  hrefLista?: string;
  /** Nombre a mostrar (la demo muestra el que quedaría con el SQL). */
  nombre?: string;
  /** Aviso de arriba; null para no mostrarlo (la demo tiene el suyo). */
  aviso?: React.ReactNode | null;
};

export function esVistaPestanasPrueba(vista: string | string[] | undefined): boolean {
  return process.env.NODE_ENV !== "production" && vista === "pestanas";
}

export function pestanaDesdeParametro(p: string | string[] | undefined): SeccionEvento {
  return p === "gastos" || p === "informe" || p === "dashboard" || p === "materiales" ? p : "filtraciones";
}

function previewsDe(datos: DatosEvento): Record<string, string> {
  const urls: Record<string, string> = {};
  for (const e of datos.emergencias) {
    for (const m of [...e.media.antes, ...e.media.despues]) {
      if (m.url && m.publicUrl) urls[m.url] = m.publicUrl;
      if (m.thumbnail_key && m.thumbnailPublicUrl) urls[m.thumbnail_key] = m.thumbnailPublicUrl;
    }
  }
  return urls;
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{children}</p>;
}

export async function VistaPestanasPrueba({
  supabase,
  datos,
  rol,
  pestana,
  hrefPestana,
  hrefLista,
  nombre,
  aviso,
}: Props) {
  const { categoriaId, subtipoId, eventoId } = datos;
  const base = eventoHref(categoriaId, subtipoId, eventoId);
  const href =
    hrefPestana ?? ((p: SeccionEvento) => `${base}?vista=pestanas${p === "filtraciones" ? "" : `&pestana=${p}`}`);

  const [{ data: evento }, planilla] = await Promise.all([
    supabase.from("eventos").select("fecha").eq("id", eventoId).maybeSingle(),
    eventoId === EVENTO_PLANILLA_ID
      ? leerPlanillaLocal({ subtipoId, subcategoria: "Lluvias", evento: null })
      : Promise.resolve({ excel: null, excelOriginal: null, error: null }),
  ]);
  const fechaEvento = (evento?.fecha as string | null) ?? "";
  const nombreVisible = nombre ?? datos.eventoNombre;
  // Compras de "Materiales comprados" (con tu sesión): completan los gastos agregados desde
  // una compra (Suminco) y ponen la etiqueta "También en Gastos" a las que ya están en la planilla.
  const compras = await cargarComprasEvento(
    supabase,
    datos.eventoId,
    ordenarProyectos(enriquecerProyectos(datos.emergencias)),
  );
  const gastosPlanilla = planilla.excel
    ? completarGastosDesdeCompras(
        planilla.excel.contingencia.gastos,
        compras.compras,
        datos.emergencias.map((e) => ({
          trabajoId: e.id,
          recintoId: e.recinto_id,
          codigo: e.recinto_codigo,
          arrendatario: e.recinto_arrendatario,
        })),
        planilla.excel.destinos,
      )
    : null;
  const gastos =
    planilla.excel && gastosPlanilla
      ? { ...planilla.excel.contingencia, nombre: nombreVisible, gastos: gastosPlanilla }
      : null;
  const tambienEnGastos = gastosPlanilla ? comprasTambienEnGastos(compras.compras, gastosPlanilla) : [];
  const rango = gastos ? rangoFechasGastos(gastos.gastos) : null;

  return (
    <div className="flex flex-col gap-6">
      {aviso !== undefined ? aviso : (
      <div className="rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <p>
          <strong>Vista de prueba en tu computador · solo lectura.</strong>{" "}Así se vería este evento dentro de
          Contingencias › Lluvias, con sus pestañas. No se guarda nada y el menú y la base no cambian.
        </p>
        <p className="mt-1">
          Filtraciones, recintos y fotos son los reales. Los gastos salen de la planilla corregida de este computador. Con
          el SQL, el evento pasaría a llamarse &ldquo;Lluvias · Agosto 2026&rdquo;.{" "}
          <Link href={base} className="inline-flex min-h-[44px] items-center font-medium underline">
            Volver a la vista actual
          </Link>
        </p>
      </div>
      )}

      <EventoPestanas
        categoria="Contingencias"
        subcategoria="Lluvias"
        hrefSubcategoria={hrefLista ?? subtipoHref(categoriaId, subtipoId)}
        nombre={nombreVisible}
        fechaEvento={fechaEvento}
        primerGasto={rango?.desde ?? null}
        ultimoGasto={rango?.hasta ?? null}
        activa={pestana}
        hrefs={{
          filtraciones: href("filtraciones"),
          gastos: href("gastos"),
          materiales: href("materiales"),
          informe: href("informe"),
        }}
        contadores={{
          filtraciones: datos.emergencias.length,
          ...(gastos ? { gastos: gastos.gastos.length } : {}),
          materiales: compras.compras.length,
        }}
        hrefsExtra={{ dashboard: href("dashboard") }}
      />

      {pestana === "dashboard" ? (
        <SeccionDashboard supabase={supabase} datos={datos} />
      ) : null}
      {pestana === "materiales" ? (
        <SeccionMateriales
          datos={datos}
          materiales={compras}
          tambienEnGastos={tambienEnGastos}
          comparacion={
            gastosPlanilla && compras.compras.length > 0 ? (
              <ComparacionComprasPlanilla
                // Se compara con la planilla tal como venía (sin los gastos agregados desde una compra).
                comparacion={compararCompras(
                  compras.compras,
                  gastosPlanilla.filter((g) => !g.origenCompra),
                )}
                insumos={gastosPlanilla.filter((g) => g.tipo === "insumo" && !g.origenCompra).length}
                agregadas={comprasAgregadasAGastos(compras.compras, gastosPlanilla)}
              />
            ) : null
          }
        />
      ) : null}

      {pestana === "filtraciones" ? (
        <EventoFiltracionConsolidado
          emergencias={datos.emergencias}
          recintos={datos.recintos}
          proveedores={datos.proveedores}
          categoriaId={categoriaId}
          subtipoId={subtipoId}
          eventoId={eventoId}
          eventoNombre={datos.eventoNombre}
          puedeEditar={false}
          sinEncabezado
          ocultarCotizacion
        />
      ) : null}

      {pestana === "gastos" ? (
        gastos ? (
          <GastosPrueba
            contingencia={gastos}
            destinos={planilla.excel!.destinos}
            hrefLista={hrefLista ?? subtipoHref(categoriaId, subtipoId)}
          />
        ) : (
          <Aviso>
            {planilla.error
              ? `No se pudo leer la planilla: ${planilla.error}`
              : "Esta vista de prueba solo tiene la planilla de gastos del Temporal 16 ago 2026, guardada en este computador."}
          </Aviso>
        )
      ) : null}

      {pestana === "informe" ? (
        <PestanaInforme
          supabase={supabase}
          datos={datos}
          rol={rol}
          fechaEvento={fechaEvento}
          hrefDashboard={href("dashboard")}
          gastos={gastos}
        />
      ) : null}
    </div>
  );
}

/** "Dashboard general" dentro de la ficha (solo lectura: sin crear ni editar). */
async function SeccionDashboard({ supabase, datos }: { supabase: SupabaseClient; datos: DatosEvento }) {
  const materiales = await cargarTotalMaterialesEvento(
    supabase,
    datos.emergencias.map((e) => e.id),
  );
  return (
    <EventoDashboardAvance
      emergencias={datos.emergencias}
      recintos={datos.recintos}
      proveedores={datos.proveedores}
      categoriaId={datos.categoriaId}
      subtipoId={datos.subtipoId}
      eventoId={datos.eventoId}
      eventoNombre={datos.eventoNombre}
      puedeEditar={false}
      materiales={materiales}
      sinEncabezado
    />
  );
}

/** "Materiales comprados" dentro de la ficha (solo lectura: sin registrar compras). */
function SeccionMateriales({
  datos,
  materiales,
  tambienEnGastos,
  comparacion,
}: {
  datos: DatosEvento;
  materiales: Awaited<ReturnType<typeof cargarComprasEvento>>;
  /** Compras que también están en la planilla: solo llevan una etiqueta. */
  tambienEnGastos: string[];
  /** Comparación con la planilla: al final de la página y cerrada. */
  comparacion: React.ReactNode;
}) {
  return (
    <EventoMaterialesVista
      categoriaId={datos.categoriaId}
      subtipoId={datos.subtipoId}
      eventoId={datos.eventoId}
      eventoNombre={datos.eventoNombre}
      compras={materiales.compras}
      proyectos={materiales.proyectos}
      puedeEditar={false}
      tablasPendientes={materiales.tablasPendientes}
      sinEncabezado
      recintosCompactos
      tambienEnGastos={tambienEnGastos}
      alFinal={comparacion}
    />
  );
}

/**
 * "Visualización de informe": el mismo editor del informe para el seguro que se usa hoy,
 * con los datos reales y el link del liquidador de siempre. Sin gastos por ahora.
 * Solo lectura: "Guardar cambios" desactivado y el link no se cambia (EditorInformePrueba).
 */
async function PestanaInforme({
  supabase,
  datos,
  rol,
  fechaEvento,
  hrefDashboard,
  gastos,
}: {
  supabase: SupabaseClient;
  datos: DatosEvento;
  rol: string | null;
  fechaEvento: string;
  hrefDashboard: string;
  /** Gastos (planilla corregida + Suminco) para la pestaña "Gastos" del liquidador. */
  gastos: Contingencia | null;
}) {
  // Igual que la página del informe: solo Gerente General y Administrador.
  if (rol !== "admin" && rol !== "pablo") {
    return <Aviso>El informe lo ven solo el Gerente General y el Administrador.</Aviso>;
  }
  const leido = await leerInforme(supabase, datos.eventoId);
  if (leido.pendiente) return <Aviso>La tabla del informe todavía no está en la base.</Aviso>;

  // Igual que la página del informe de hoy (…/e/[eventoId]/informe/page.tsx).
  const fuente = fuenteDesdeProyectos(enriquecerProyectos(datos.emergencias), datos.proveedores);
  const encabezado: EncabezadoInforme = {
    nombre: `Informe para seguro — ${datos.eventoNombre}`,
    nombreEvento: datos.eventoNombre,
    fechaEvento: fechaEvento || null,
    direccionCentro: "",
    numeroSiniestro: null,
    numeroPoliza: null,
    contactoBodetek: "",
    fechaEmision: hoyIsoChile(),
  };
  const inicial = combinarBorrador(fuente, leido.informe?.borrador ?? null, encabezado);
  // Marcas "No incluido en su inspección": las de la base (las reales). Si la base no tiene,
  // la lista local (data/). En esta vista se pueden poner y quitar, pero nada se guarda.
  const deLaBase = leido.informe?.marcas && leido.informe.marcas.length > 0 ? leido.informe.marcas : null;
  const locales = deLaBase ? null : await leerMarcasLocales(datos.eventoId);
  const resueltas = deLaBase
    ? { marcas: deLaBase, sinRecinto: [] }
    : locales?.marcas
      ? resolverMarcasIniciales(fuente, locales.marcas)
      : null;

  return (
    <div className="flex flex-col gap-4">
      {resueltas ? (
        <p className="rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>Marcas &ldquo;No incluido en su inspección&rdquo; (prueba):</strong>{" "}
          {deLaBase ? "son las de la base (las reales)" : "vienen de la lista local (la base todavía no tiene marcas)"}:{" "}
          {resueltas.marcas.filter((m) => m.zona).length} zonas marcadas, más{" "}
          {resueltas.marcas.filter((m) => !m.zona).length} recintos no levantados o vistos solo con fotos. Usa
          &ldquo;Ver como liquidador&rdquo; para verlo como él. Puedes ponerlas y quitarlas, y bajar el PDF, pero{" "}
          <strong>nada se guarda</strong>: al recargar vuelven a como están.
          {locales && locales.supuestos.length > 0 ? ` Supuestos por confirmar con Cristóbal: ${locales.supuestos.join("; ")}.` : null}
          {resueltas.sinRecinto.length > 0
            ? ` No calzaron con ningún recinto: ${resueltas.sinRecinto.map((m) => `${m.codigo} ${m.arrendatario ?? ""}`.trim()).join(", ")}.`
            : null}
        </p>
      ) : locales?.error ? (
        <Aviso>{locales.error}</Aviso>
      ) : null}
      <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <strong>Vista de prueba:</strong>{" "}es el mismo editor del informe para el seguro, con los datos reales. Puedes
        revisar, marcar y usar &ldquo;Ver como liquidador&rdquo;, pero <strong>&ldquo;Guardar cambios&rdquo; está
        desactivado</strong>: nada se guarda y al recargar vuelve a como está hoy. El link del liquidador es el mismo de
        siempre.
      </p>
      <div className="overflow-hidden rounded-xl border border-zinc-200">
        <EditorInformePrueba
          fuente={fuente}
          inicial={inicial}
          previews={previewsDe(datos)}
          tokenActivo={leido.informe?.tokenActivo ?? false}
          linkPath={leido.informe ? informeSeguroPublicoHref(leido.informe.token) : null}
          dashboardHref={hrefDashboard}
          gastos={gastos}
          marcas={resueltas?.marcas ?? null}
        />
      </div>
    </div>
  );
}
