import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createR2Client, getR2BucketName } from "@/lib/r2/client";
import { keyPerteneceACarpeta } from "@/lib/storage/autorizarCarpeta";
import { CARPETA_NOMINAS, NOMINAS_UUID_RE } from "@/lib/nominas/rutas";

/**
 * Abre un PDF o foto de Nóminas. La base solo entrega la fila a quien ve Nóminas, y entonces se redirige a
 * un link firmado que dura 5 minutos.
 */
export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!NOMINAS_UUID_RE.test(id)) return NextResponse.json({ error: "Archivo inválido" }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { data: archivo } = await supabase
    .from("nomina_archivos")
    .select("object_key, nombre_archivo")
    .eq("id", id)
    .maybeSingle();
  if (!archivo || !keyPerteneceACarpeta(String(archivo.object_key), CARPETA_NOMINAS)) {
    return NextResponse.json({ error: "Archivo no encontrado o sin acceso" }, { status: 404 });
  }

  const nombre = String(archivo.nombre_archivo).replace(/["\\\r\n]/g, "_");
  const url = await getSignedUrl(
    createR2Client(),
    new GetObjectCommand({
      Bucket: getR2BucketName(),
      Key: String(archivo.object_key),
      ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(nombre)}`,
    }),
    { expiresIn: 5 * 60 },
  );
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
