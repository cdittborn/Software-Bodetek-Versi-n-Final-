import { createClient } from "@/lib/supabase/server";
import { parsearCarpetaFachada } from "@/lib/fachadas/carpetas";
import { recintoDeCarpetaLetreros } from "@/lib/letreros/reglas";
import { intervencionDeCarpetaPortico } from "@/lib/portico/rutas";
import { intervencionDeCarpetaSeccion } from "@/lib/secciones-imagen/rutas";
import { contratoDeCarpetaRentas } from "@/lib/rentas/rutas";
import { puedeEditarRentas } from "@/lib/rentas/permisos";
import { esCarpetaNominas } from "@/lib/nominas/rutas";
import { papelNominas } from "@/lib/nominas/permisos";

export const UUID_RE =
  "[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";

export type AccionStorage = "subir" | "eliminar";

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

type AuthzOk = { ok: true };
type AuthzFail = { ok: false; status: number; error: string };
export type AuthzResult = AuthzOk | AuthzFail;

type ErrorRpc = { code?: string; message?: string } | null;

/** Solo 42883: la función no existe. Cualquier otro error rechaza. */
function funcionAunNoExiste(error: ErrorRpc): boolean {
  return error?.code === "42883";
}

/**
 * true: la ve. false: no la ve. null: la fila no existe.
 * "pendiente": la función todavía no está en la base, y se deja el permiso de hoy.
 */
async function consultarVisibilidad(
  supabase: SupabaseServer,
  fn: "ve_trabajo" | "ve_evento" | "ve_fachadas" | "ve_compra" | "ve_letreros",
  args?: Record<string, string>,
): Promise<boolean | null | "pendiente" | "error"> {
  const { data, error } = await supabase.rpc(fn, args);
  if (funcionAunNoExiste(error)) return "pendiente";
  if (error) return "error";
  if (data === true) return true;
  if (data === false) return false;
  return null;
}

function respuestaVisibilidad(
  visto: boolean | null | "pendiente" | "error",
  mensaje: string,
): AuthzResult | null {
  if (visto === "pendiente" || visto === true) return null;
  if (visto === "error") {
    return { ok: false, status: 500, error: "No se pudo comprobar el acceso" };
  }
  return { ok: false, status: 403, error: mensaje };
}

export {
  parsearCarpetaFachada,
  carpetaFachadaGeneral,
  carpetaFachadaPlano,
  carpetaIntervencionDocs,
  carpetaIntervencionFotos,
  type PrefijoFachada,
} from "@/lib/fachadas/carpetas";

function mensajeFachada(accion: AccionStorage): string {
  return accion === "eliminar"
    ? "No tienes permiso para eliminar archivos de esta fachada"
    : "No tienes permiso para subir archivos a esta fachada";
}

function mensajeTrabajo(accion: AccionStorage): string {
  return accion === "eliminar"
    ? "No tienes permiso para eliminar archivos de este trabajo"
    : "No tienes permiso para subir archivos a este trabajo";
}

async function rolUsuario(
  supabase: SupabaseServer,
  userId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("perfiles")
    .select("rol")
    .eq("id", userId)
    .maybeSingle();
  return data?.rol ?? null;
}

export async function autorizarCarpeta(
  supabase: SupabaseServer,
  userId: string,
  carpeta: string,
  accion: AccionStorage = "subir",
  eventoId?: string | null,
): Promise<AuthzResult> {
  const trabajoMatch = new RegExp(`^trabajos/(${UUID_RE})$`, "i").exec(carpeta);
  if (trabajoMatch) {
    const trabajoId = trabajoMatch[1];
    const { data: trabajo } = await supabase
      .from("trabajos")
      .select("id, categoria_id")
      .eq("id", trabajoId)
      .maybeSingle();

    if (!trabajo) {
      return {
        ok: false,
        status: 403,
        error: "Trabajo no encontrado o sin acceso",
      };
    }

    const [{ data: esPrivada }, { data: esDueno }, rol] = await Promise.all([
      supabase.rpc("categoria_es_privada", {
        p_categoria_id: trabajo.categoria_id,
      }),
      supabase.rpc("soy_dueno_categoria", {
        p_categoria_id: trabajo.categoria_id,
      }),
      rolUsuario(supabase, userId),
    ]);

    const puedeEscribir = esPrivada
      ? Boolean(esDueno)
      : ["admin", "pablo", "asistente"].includes(rol ?? "");

    if (!puedeEscribir) {
      return {
        ok: false,
        status: 403,
        error: mensajeTrabajo(accion),
      };
    }

    const visto = await consultarVisibilidad(supabase, "ve_trabajo", {
      p_trabajo_id: trabajoId,
    });
    const bloqueo = respuestaVisibilidad(visto, mensajeTrabajo(accion));
    if (bloqueo) return bloqueo;
    return { ok: true };
  }

  const recintoMatch = new RegExp(
    `^recintos/(${UUID_RE})/(documentos|planos)$`,
    "i",
  ).exec(carpeta);
  if (recintoMatch) {
    const recintoId = recintoMatch[1];
    const rol = await rolUsuario(supabase, userId);
    if (!["admin", "pablo"].includes(rol ?? "")) {
      return {
        ok: false,
        status: 403,
        error:
          accion === "eliminar"
            ? "No tienes permiso para eliminar archivos de este recinto"
            : "No tienes permiso para subir archivos a este recinto",
      };
    }
    const { data: recinto } = await supabase
      .from("recintos")
      .select("id")
      .eq("id", recintoId)
      .maybeSingle();
    if (!recinto) {
      return {
        ok: false,
        status: 403,
        error: "Recinto no encontrado o sin acceso",
      };
    }
    return { ok: true };
  }

  const compraMatch = new RegExp(`^compras/(${UUID_RE})$`, "i").exec(carpeta);
  if (compraMatch) {
    const rol = await rolUsuario(supabase, userId);
    if (!["admin", "pablo", "asistente"].includes(rol ?? "")) {
      return {
        ok: false,
        status: 403,
        error:
          accion === "eliminar"
            ? "No tienes permiso para eliminar facturas de materiales"
            : "No tienes permiso para subir facturas de materiales",
      };
    }

    const compraId = compraMatch[1];
    const mensajeCompra =
      accion === "eliminar"
        ? "No tienes permiso para eliminar facturas de materiales"
        : "No tienes permiso para subir facturas de materiales";
    const compra = await consultarVisibilidad(supabase, "ve_compra", {
      p_compra_id: compraId,
    });
    if (compra === "error") {
      return { ok: false, status: 500, error: "No se pudo comprobar el acceso" };
    }
    if (compra === false) return { ok: false, status: 403, error: mensajeCompra };
    if (compra === true || compra === "pendiente") return { ok: true };

    if (!eventoId) {
      return { ok: false, status: 403, error: "Falta el evento de la compra" };
    }
    const evento = await consultarVisibilidad(supabase, "ve_evento", {
      p_evento_id: eventoId,
    });
    const bloqueoEvento = respuestaVisibilidad(evento, mensajeCompra);
    if (bloqueoEvento) return bloqueoEvento;
    return { ok: true };
  }

  // Gastos y cotizaciones de un evento de Contingencias (el evento es la contingencia).
  const eventoMatch = new RegExp(`^eventos/(${UUID_RE})/(gastos|cotizaciones)$`, "i").exec(carpeta);
  if (eventoMatch) {
    const mensajeEvento =
      accion === "eliminar"
        ? "No tienes permiso para eliminar documentos de gastos"
        : "No tienes permiso para subir documentos de gastos";
    const rol = await rolUsuario(supabase, userId);
    if (!["admin", "pablo", "asistente"].includes(rol ?? "")) {
      return { ok: false, status: 403, error: mensajeEvento };
    }
    const { data: evento, error } = await supabase
      .from("eventos")
      .select("id")
      .eq("id", eventoMatch[1])
      .maybeSingle();
    if (error) {
      return { ok: false, status: 500, error: "No se pudo comprobar el evento" };
    }
    if (!evento) {
      return { ok: false, status: 403, error: "Evento no encontrado o sin acceso" };
    }
    const visto = await consultarVisibilidad(supabase, "ve_evento", {
      p_evento_id: eventoMatch[1],
    });
    const bloqueo = respuestaVisibilidad(visto, mensajeEvento);
    if (bloqueo) return bloqueo;
    return { ok: true };
  }

  if (carpeta === "planos") {
    const rol = await rolUsuario(supabase, userId);
    if (!["admin", "pablo"].includes(rol ?? "")) {
      return {
        ok: false,
        status: 403,
        error:
          accion === "eliminar"
            ? "No tienes permiso para eliminar planos del complejo"
            : "No tienes permiso para subir planos del complejo",
      };
    }
    return { ok: true };
  }

  const fachadaCarpeta = parsearCarpetaFachada(carpeta);
  if (fachadaCarpeta) {
    const rol = await rolUsuario(supabase, userId);
    if (!["admin", "pablo", "asistente"].includes(rol ?? "")) {
      return {
        ok: false,
        status: 403,
        error: mensajeFachada(accion),
      };
    }

    const { data: fachada } = await supabase
      .from("fachadas")
      .select("id")
      .eq("id", fachadaCarpeta.fachadaId)
      .maybeSingle();
    if (!fachada) {
      return {
        ok: false,
        status: 403,
        error: "Fachada no encontrada o sin acceso",
      };
    }

    if (fachadaCarpeta.kind === "fotos" || fachadaCarpeta.kind === "docs") {
      const { data: intervencion } = await supabase
        .from("fachada_intervenciones")
        .select("id, fachada_id")
        .eq("id", fachadaCarpeta.intervencionId)
        .maybeSingle();
      if (
        !intervencion ||
        intervencion.fachada_id !== fachadaCarpeta.fachadaId
      ) {
        return {
          ok: false,
          status: 403,
          error: "Intervención no encontrada o sin acceso",
        };
      }
    }

    const visto = await consultarVisibilidad(supabase, "ve_fachadas");
    const bloqueo = respuestaVisibilidad(visto, mensajeFachada(accion));
    if (bloqueo) return bloqueo;
    return { ok: true };
  }

  // Letreros de locales: letreros/<recinto>. Suben Gerente General, Administrador y Asistente;
  // borran Gerente General y Administrador (igual que Fachadas).
  const recintoLetreros = recintoDeCarpetaLetreros(carpeta);
  if (recintoLetreros) {
    const rol = await rolUsuario(supabase, userId);
    const roles = accion === "eliminar" ? ["admin", "pablo"] : ["admin", "pablo", "asistente"];
    const mensaje =
      accion === "eliminar"
        ? "No tienes permiso para eliminar fotos de letreros"
        : "No tienes permiso para subir fotos de letreros";
    if (!roles.includes(rol ?? "")) {
      return { ok: false, status: 403, error: mensaje };
    }
    const { data: recinto } = await supabase
      .from("recintos")
      .select("id, tipo")
      .eq("id", recintoLetreros)
      .maybeSingle();
    if (!recinto || (recinto.tipo !== "local" && recinto.tipo !== "bodega")) {
      return { ok: false, status: 403, error: "Recinto no encontrado o no es local ni bodega" };
    }
    const visto = await consultarVisibilidad(supabase, "ve_letreros");
    // Sin el SQL de Letreros aplicado no se sube nada.
    if (visto === "pendiente") {
      return { ok: false, status: 503, error: "Falta aplicar en la base el SQL de Letreros de locales" };
    }
    const bloqueo = respuestaVisibilidad(visto, mensaje);
    if (bloqueo) return bloqueo;
    return { ok: true };
  }

  // Pórtico de entrada: portico/<intervencion>. Suben Gerente General, Administrador y Asistente;
  // borran Gerente General y Administrador (igual que Fachadas).
  const intervencionPortico = intervencionDeCarpetaPortico(carpeta);
  if (intervencionPortico) {
    const rol = await rolUsuario(supabase, userId);
    const roles = accion === "eliminar" ? ["admin", "pablo"] : ["admin", "pablo", "asistente"];
    const mensaje =
      accion === "eliminar"
        ? "No tienes permiso para eliminar archivos del pórtico"
        : "No tienes permiso para subir archivos al pórtico";
    if (!roles.includes(rol ?? "")) {
      return { ok: false, status: 403, error: mensaje };
    }
    // La base solo la muestra si el usuario ve el pórtico (ve_portico).
    const { data: intervencion, error } = await supabase
      .from("portico_intervenciones")
      .select("id")
      .eq("id", intervencionPortico)
      .maybeSingle();
    if (error) {
      return error.code === "42P01" || error.code === "PGRST205"
        ? { ok: false, status: 503, error: "Falta aplicar en la base el SQL del Pórtico de entrada" }
        : { ok: false, status: 500, error: "No se pudo comprobar el trabajo del pórtico" };
    }
    if (!intervencion) {
      return { ok: false, status: 403, error: "Trabajo del pórtico no encontrado o sin acceso" };
    }
    return { ok: true };
  }

  // Jardines y Banderas: jardines/<intervencion> o banderas/<intervencion>. Igual que el Pórtico:
  // suben Gerente General, Administrador y Asistente; borran Gerente General y Administrador.
  const trabajoSeccion = intervencionDeCarpetaSeccion(carpeta);
  if (trabajoSeccion) {
    const nombre = trabajoSeccion.seccion === "jardines" ? "Jardines" : "Banderas";
    const rol = await rolUsuario(supabase, userId);
    const roles = accion === "eliminar" ? ["admin", "pablo"] : ["admin", "pablo", "asistente"];
    if (!roles.includes(rol ?? "")) {
      return {
        ok: false,
        status: 403,
        error: accion === "eliminar" ? `No tienes permiso para eliminar archivos de ${nombre}` : `No tienes permiso para subir archivos a ${nombre}`,
      };
    }
    // La base solo lo muestra si el usuario ve la sección (ve_jardines / ve_banderas).
    const { data: intervencion, error } = await supabase
      .from(`${trabajoSeccion.seccion}_intervenciones`)
      .select("id")
      .eq("id", trabajoSeccion.intervencionId)
      .maybeSingle();
    if (error) {
      return error.code === "42P01" || error.code === "PGRST205"
        ? { ok: false, status: 503, error: "Falta aplicar en la base el SQL de Jardines y Banderas" }
        : { ok: false, status: 500, error: `No se pudo comprobar el trabajo de ${nombre}` };
    }
    if (!intervencion) {
      return { ok: false, status: 403, error: `Trabajo de ${nombre} no encontrado o sin acceso` };
    }
    return { ok: true };
  }

  // Rentas: rentas/<contrato>. Solo el Gerente General (lo decide la base con rentas_puede_editar).
  const contratoRentas = contratoDeCarpetaRentas(carpeta);
  if (contratoRentas) {
    if (!(await puedeEditarRentas(supabase))) {
      return {
        ok: false,
        status: 403,
        error: accion === "eliminar" ? "No tienes permiso para eliminar documentos de Rentas" : "No tienes permiso para subir documentos a Rentas",
      };
    }
    const { data: contrato } = await supabase.from("rentas_contratos").select("id").eq("id", contratoRentas).maybeSingle();
    if (!contrato) {
      return { ok: false, status: 403, error: "Contrato no encontrado o sin acceso" };
    }
    return { ok: true };
  }

  // Nóminas: nominas/documentos. Suben Pablo y Cristóbal (lo decide la base con nomina_papel); la base
  // además impide adjuntar a una quincena presentada o aprobada.
  if (esCarpetaNominas(carpeta)) {
    const papel = await papelNominas(supabase);
    if (papel !== "gerente" && papel !== "prepara") {
      return {
        ok: false,
        status: 403,
        error: accion === "eliminar" ? "No tienes permiso para quitar archivos de Nóminas" : "No tienes permiso para subir archivos a Nóminas",
      };
    }
    return { ok: true };
  }

  return {
    ok: false,
    status: 400,
    error: "Carpeta no permitida",
  };
}

export function carpetaTrabajo(trabajoId: string): string {
  return `trabajos/${trabajoId}`;
}

export function carpetaCompra(compraId: string): string {
  return `compras/${compraId}`;
}

export function keyPerteneceACarpeta(key: string, carpeta: string): boolean {
  const prefijo = `${carpeta.replace(/^\/+|\/+$/g, "")}/`;
  const normalizada = key.replace(/^\/+/, "");
  return (
    normalizada.startsWith(prefijo) &&
    !normalizada.includes("..") &&
    normalizada.length > prefijo.length
  );
}
