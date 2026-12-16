/**
 * Letreros de locales: carga (servidor). Los recintos salen del módulo Recintos (solo Local y Bodega);
 * no se crean a mano. Uno nuevo aparece solo, "Sin registro".
 */
import type { createClient } from "@/lib/supabase/server";
import { construirUrlPublica } from "@/lib/r2/utils";
import {
  compararCodigo,
  esTipoFoto,
  esTipoRecintoLetrero,
  type Etapa,
  type FotoLetrero,
  type Letrero,
  type RecintoLetreros,
  type RegistroLetrero,
} from "@/lib/letreros/reglas";

type Cliente = Awaited<ReturnType<typeof createClient>>;

type FilaFoto = {
  id: string;
  object_key: string;
  thumbnail_key: string | null;
  nombre_archivo: string | null;
  tipo: string;
  es_principal: boolean;
  orden: number;
  exif_fecha: string | null;
};

type FilaRegistro = {
  id: string;
  recinto_id: string;
  letrero: string;
  etapa: string;
  fecha_foto: string;
  fecha_registro: string;
  registrado_por: string | null;
  sin_letrero_existente: boolean;
  observaciones: string | null;
  letrero_fotos: FilaFoto[] | null;
};

export type CargaLetreros =
  | { ok: true; recintos: RecintoLetreros[] }
  | { ok: false; faltaSql: boolean; error: string };

function faltaTabla(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (/letrero_(registros|fotos)/.test(error.message ?? "") &&
      /does not exist|could not find/i.test(error.message ?? ""))
  );
}

// Sin importar Fachadas: esta carga la usa la página compartida de subtipos (la misma de Lluvias).
function urlPublica(key: string | null): string | null {
  if (!key) return null;
  try {
    return construirUrlPublica(key);
  } catch (err) {
    console.error("[letreros url]", err instanceof Error ? err.message : err);
    return null;
  }
}

function mapearFoto(f: FilaFoto): FotoLetrero {
  return {
    id: f.id,
    objectKey: f.object_key,
    thumbnailKey: f.thumbnail_key,
    url: urlPublica(f.object_key),
    thumbnailUrl: urlPublica(f.thumbnail_key),
    nombreArchivo: f.nombre_archivo,
    tipo: esTipoFoto(f.tipo) ? f.tipo : "detalle",
    esPrincipal: f.es_principal,
    orden: f.orden,
    exifFecha: f.exif_fecha,
  };
}

export async function cargarLetreros(
  supabase: Cliente,
  opciones: { recintoId?: string } = {},
): Promise<CargaLetreros> {
  let qRecintos = supabase
    .from("recintos")
    .select("id, codigo, nombre, tipo, arrendatario_actual")
    .in("tipo", ["local", "bodega"]);
  let qRegistros = supabase
    .from("letrero_registros")
    .select(
      "id, recinto_id, letrero, etapa, fecha_foto, fecha_registro, registrado_por, sin_letrero_existente, observaciones, letrero_fotos (id, object_key, thumbnail_key, nombre_archivo, tipo, es_principal, orden, exif_fecha)",
    );
  if (opciones.recintoId) {
    qRecintos = qRecintos.eq("id", opciones.recintoId);
    qRegistros = qRegistros.eq("recinto_id", opciones.recintoId);
  }

  const [recintosRes, registrosRes] = await Promise.all([qRecintos, qRegistros]);
  if (recintosRes.error) {
    return { ok: false, faltaSql: false, error: recintosRes.error.message };
  }
  if (registrosRes.error) {
    return {
      ok: false,
      faltaSql: faltaTabla(registrosRes.error),
      error: registrosRes.error.message,
    };
  }

  const registros = (registrosRes.data ?? []) as unknown as FilaRegistro[];

  // Nombres de quienes registraron.
  const ids = [...new Set(registros.map((r) => r.registrado_por).filter((x): x is string => Boolean(x)))];
  const nombres = new Map<string, string>();
  if (ids.length) {
    const { data: perfiles } = await supabase.from("perfiles").select("id, nombre").in("id", ids);
    for (const p of perfiles ?? []) {
      if (p.nombre) nombres.set(p.id as string, p.nombre as string);
    }
  }

  const porRecinto = new Map<string, FilaRegistro[]>();
  for (const r of registros) {
    const lista = porRecinto.get(r.recinto_id) ?? [];
    lista.push(r);
    porRecinto.set(r.recinto_id, lista);
  }

  const recintos: RecintoLetreros[] = [];
  for (const fila of recintosRes.data ?? []) {
    if (!esTipoRecintoLetrero(fila.tipo)) continue;
    const r: RecintoLetreros = {
      id: fila.id,
      codigo: fila.codigo,
      nombre: fila.nombre,
      tipo: fila.tipo,
      arrendatario: fila.arrendatario_actual?.trim() || null,
      letreros: {
        marca: { antes: null, despues: null },
        numero: { antes: null, despues: null },
      },
    };
    for (const reg of porRecinto.get(fila.id) ?? []) {
      if ((reg.letrero !== "marca" && reg.letrero !== "numero") || (reg.etapa !== "antes" && reg.etapa !== "despues")) {
        continue;
      }
      const registro: RegistroLetrero = {
        id: reg.id,
        letrero: reg.letrero as Letrero,
        etapa: reg.etapa as Etapa,
        fechaFoto: reg.fecha_foto,
        fechaRegistro: reg.fecha_registro,
        registradoPor: reg.registrado_por ? (nombres.get(reg.registrado_por) ?? null) : null,
        sinLetreroExistente: reg.sin_letrero_existente,
        observaciones: reg.observaciones,
        fotos: (reg.letrero_fotos ?? []).map(mapearFoto).sort((a, b) => a.orden - b.orden),
      };
      r.letreros[registro.letrero][registro.etapa] = registro;
    }
    recintos.push(r);
  }
  recintos.sort((a, b) => compararCodigo(a.codigo, b.codigo));
  return { ok: true, recintos };
}
