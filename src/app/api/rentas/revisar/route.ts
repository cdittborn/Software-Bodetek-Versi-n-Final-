import { GetObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createR2Client, getR2BucketName } from "@/lib/r2/client";
import { keyPerteneceACarpeta } from "@/lib/storage/autorizarCarpeta";
import {
  MENSAJE_FALTA_CLAVE,
  MODELO_IA_RENTAS,
  TOPE_BYTES_REVISION,
  iaConfigurada,
  leerConIA,
  mensajeErrorIA,
  type DocumentoParaLeer,
} from "@/lib/rentas/ia";
import { COLUMNAS_CONTRATO, mapearContrato, type FilaContrato } from "@/lib/rentas/mapear";
import { puedeEditarRentas } from "@/lib/rentas/permisos";
import { carpetaRentas } from "@/lib/rentas/rutas";
import type { TipoDocumento } from "@/lib/rentas/tipos";

/** Leer varios PDF puede tomar un par de minutos. */
export const maxDuration = 300;

const schema = z.object({ contratoId: z.string().uuid() });

const ORDEN_TIPO: TipoDocumento[] = ["contrato", "anexo", "acta_entrega", "otro"];

function tipoDeArchivo(nombre: string, contentType: string | undefined): string {
  const ext = nombre.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf") return "application/pdf";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return contentType?.split(";")[0]?.trim() || "application/pdf";
}

/**
 * "Revisar con IA": lee los documentos del contrato y guarda lo que dice cada uno (no cambia el contrato).
 * Solo el Gerente General. Sin ANTHROPIC_API_KEY responde "Falta configurar la clave de Anthropic" y no hace nada más.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    const { contratoId } = parsed.data;

    if (!(await puedeEditarRentas(supabase))) {
      return NextResponse.json({ error: "Solo el Gerente General puede revisar contratos con IA." }, { status: 403 });
    }
    if (!iaConfigurada()) return NextResponse.json({ error: MENSAJE_FALTA_CLAVE }, { status: 503 });

    const [{ data: fila }, { data: docs, error: errDocs }] = await Promise.all([
      supabase
        .from("rentas_contratos")
        .select(`${COLUMNAS_CONTRATO}, rentas_arrendatarios (nombre)`)
        .eq("id", contratoId)
        .maybeSingle(),
      supabase.from("rentas_documentos").select("id, tipo, nombre_archivo, object_key, creado_en").eq("contrato_id", contratoId),
    ]);
    if (!fila) return NextResponse.json({ error: "Contrato no encontrado o sin acceso" }, { status: 404 });
    if (errDocs) return NextResponse.json({ error: "No se pudieron leer los documentos" }, { status: 500 });

    const carpeta = carpetaRentas(contratoId);
    const lista = (docs ?? [])
      .filter((d) => keyPerteneceACarpeta(d.object_key as string, carpeta))
      .sort(
        (a, b) =>
          ORDEN_TIPO.indexOf(a.tipo as TipoDocumento) - ORDEN_TIPO.indexOf(b.tipo as TipoDocumento) ||
          String(a.creado_en).localeCompare(String(b.creado_en)),
      );
    if (!lista.length) return NextResponse.json({ error: "Sube el contrato o un anexo para poder revisarlo." }, { status: 400 });

    const r2 = createR2Client();
    const bucket = getR2BucketName();
    const documentos: DocumentoParaLeer[] = [];
    let total = 0;
    for (const d of lista) {
      const obj = await r2.send(new GetObjectCommand({ Bucket: bucket, Key: d.object_key as string }));
      const bytes = obj.Body ? await obj.Body.transformToByteArray() : new Uint8Array();
      total += bytes.byteLength;
      if (total > TOPE_BYTES_REVISION) {
        return NextResponse.json(
          { error: "Los documentos de este contrato pesan más de 20 MB en total. Sube versiones más livianas." },
          { status: 413 },
        );
      }
      const nombre = d.nombre_archivo as string;
      documentos.push({ nombre, tipo: d.tipo as TipoDocumento, mediaType: tipoDeArchivo(nombre, obj.ContentType), bytes });
    }

    const contrato = mapearContrato(fila as unknown as FilaContrato, [], () => 0);
    const arr = (fila as { rentas_arrendatarios?: { nombre?: string } | { nombre?: string }[] | null }).rentas_arrendatarios;
    const arrendatario = (Array.isArray(arr) ? arr[0]?.nombre : arr?.nombre) ?? "";

    let lecturas;
    try {
      lecturas = await leerConIA(contrato, arrendatario, documentos);
    } catch (err) {
      console.error("[rentas revisar IA]", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: mensajeErrorIA(err) }, { status: 502 });
    }

    const { data: revision, error } = await supabase
      .from("rentas_revisiones")
      .insert({
        contrato_id: contratoId,
        modelo: MODELO_IA_RENTAS,
        documento_ids: lista.map((d) => d.id),
        lecturas,
        decisiones: {},
      })
      .select("id, contrato_id, creado_en, modelo, documento_ids, lecturas, decisiones")
      .single();
    if (error) return NextResponse.json({ error: `No se pudo guardar la revisión: ${error.message}` }, { status: 500 });
    return NextResponse.json({ revision });
  } catch (err) {
    console.error("[rentas revisar]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "No se pudo revisar con IA" }, { status: 500 });
  }
}
