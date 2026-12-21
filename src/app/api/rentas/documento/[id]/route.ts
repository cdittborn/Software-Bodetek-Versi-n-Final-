import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createR2Client, getR2BucketName } from "@/lib/r2/client";
import { keyPerteneceACarpeta } from "@/lib/storage/autorizarCarpeta";
import { carpetaRentas, RENTAS_UUID_RE } from "@/lib/rentas/rutas";

/**
 * Abre un documento de un contrato de Rentas. Los contratos no tienen link público: la base solo entrega
 * la fila a quien puede ver Rentas, y entonces se redirige a un link firmado que dura 5 minutos.
 */
export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!RENTAS_UUID_RE.test(id)) return NextResponse.json({ error: "Documento inválido" }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { data: doc } = await supabase
    .from("rentas_documentos")
    .select("contrato_id, object_key, nombre_archivo")
    .eq("id", id)
    .maybeSingle();
  if (!doc || !keyPerteneceACarpeta(doc.object_key as string, carpetaRentas(doc.contrato_id as string))) {
    return NextResponse.json({ error: "Documento no encontrado o sin acceso" }, { status: 404 });
  }

  const nombre = String(doc.nombre_archivo).replace(/["\\\r\n]/g, "_");
  const url = await getSignedUrl(
    createR2Client(),
    new GetObjectCommand({
      Bucket: getR2BucketName(),
      Key: doc.object_key as string,
      ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(nombre)}`,
    }),
    { expiresIn: 5 * 60 },
  );
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
