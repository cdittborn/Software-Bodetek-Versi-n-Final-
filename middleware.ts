import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { redireccionLluviasAntigua } from "@/lib/contingencias/rutas";

export async function middleware(request: NextRequest) {
  // Links antiguos de Techumbres y canales › Lluvias y temporales → Contingencias › Lluvias.
  const nueva = redireccionLluviasAntigua(request.nextUrl.pathname);
  if (nueva) {
    const url = request.nextUrl.clone();
    url.pathname = nueva;
    return NextResponse.redirect(url, 308);
  }
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Coincide con todas las rutas excepto:
     * - _next/static (assets estáticos)
     * - _next/image (optimización de imágenes)
     * - favicon.ico y archivos de imagen comunes
     * - /dev/fachadas-mobile, /dev/fachadas-v2, /dev/informe-seguro y /dev/contingencias (demos locales; 404 en producción)
     * /informe-seguro/[token] sí pasa por el middleware, pero no exige login.
     */
    "/((?!_next/static|_next/image|favicon.ico|dev/fachadas-mobile|dev/fachadas-v2|dev/informe-seguro|dev/contingencias|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
