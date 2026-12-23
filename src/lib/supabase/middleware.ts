import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  esRutaDemoFachadas,
  isProtectedDashboardPath,
  moduloFromPathname,
} from "@/lib/modulos";
import { getPublicSupabaseEnv } from "@/lib/supabase/env";
import { puedeVerRentas } from "@/lib/rentas/permisos";
import { puedeVerNominas, soloNominas } from "@/lib/nominas/permisos";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { url, anonKey } = getPublicSupabaseEnv();

  const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isLoginRoute = pathname === "/login" || pathname.startsWith("/login/");
  const isProtectedRoute = isProtectedDashboardPath(pathname);

  if (!user && isProtectedRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirectedFrom", pathname);
    return NextResponse.redirect(url);
  }

  if (user && isLoginRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/trabajos";
    return NextResponse.redirect(url);
  }

  if (user && isProtectedRoute) {
    const modulo = moduloFromPathname(pathname);

    if (modulo) {
      const { data: perfil } = await supabase
        .from("perfiles")
        .select("rol")
        .eq("id", user.id)
        .maybeSingle();

      if (!perfil?.rol) {
        const url = request.nextUrl.clone();
        url.pathname = "/login";
        return NextResponse.redirect(url);
      }

      // Quien solo ve Nóminas (Jessica) no entra a otros módulos. (El Gerente General y el Administrador nunca
      // son "solo Nóminas": a ellos no se les pregunta, para no sumar una consulta en cada página.)
      if (modulo !== "nominas" && perfil.rol !== "admin" && perfil.rol !== "pablo" && (await soloNominas(supabase))) {
        const url = request.nextUrl.clone();
        url.pathname = "/nominas";
        url.search = "";
        return NextResponse.redirect(url);
      }

      // Rentas: la ven solo el Gerente General y las personas anotadas como lectoras (lo decide la base).
      // Nóminas: el Gerente General y el equipo de Nóminas (lo decide la base).
      const puedeVer =
        modulo === "rentas"
          ? await puedeVerRentas(supabase)
          : modulo === "nominas"
            ? await puedeVerNominas(supabase)
            : Boolean(
              (
                await supabase
                  .from("modulo_permisos")
                  .select("puede_ver")
                  .eq("rol", perfil.rol)
                  .eq("modulo", modulo)
                  .maybeSingle()
              ).data?.puede_ver,
            );

      if (!puedeVer) {
        const url = request.nextUrl.clone();
        // Evitar bucle si tampoco puede ver trabajos
        url.pathname = modulo === "trabajos" ? "/login" : "/trabajos";
        return NextResponse.redirect(url);
      }

      if (
        esRutaDemoFachadas(pathname) &&
        perfil.rol !== "admin" &&
        perfil.rol !== "pablo"
      ) {
        const url = request.nextUrl.clone();
        url.pathname = "/trabajos";
        return NextResponse.redirect(url);
      }
    }
  }

  return supabaseResponse;
}
