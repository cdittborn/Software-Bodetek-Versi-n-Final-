import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { claveConfigurada, cifrar, descifrar, MENSAJE_FALTA_CLAVE, ultimosDigitos } from "@/lib/nominas/cifrado";
import { rutFmt } from "@/lib/nominas/motor";
import { papelNominas } from "@/lib/nominas/permisos";
import type { Cuenta } from "@/lib/nominas/tipos";

/**
 * Cuentas bancarias de Nóminas, completas. Solo para el Gerente General y quien paga (lo exige la base:
 * a los demás la tabla no les entrega filas). El número se cifra y se descifra aquí, en el servidor.
 */

const sinCache = (body: unknown, status = 200) => {
  const r = NextResponse.json(body, { status });
  r.headers.set("Cache-Control", "private, no-store");
  return r;
};

async function acceso() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: sinCache({ error: "No autenticado" }, 401) } as const;
  const papel = await papelNominas(supabase);
  if (papel !== "gerente" && papel !== "paga") {
    return { error: sinCache({ error: "Solo Cristóbal y Jessica ven y cambian las cuentas bancarias." }, 403) } as const;
  }
  return { supabase } as const;
}

export async function GET() {
  const a = await acceso();
  if ("error" in a) return a.error;
  const { data, error } = await a.supabase.from("nomina_cuentas").select("*");
  if (error) return sinCache({ error: error.message }, 500);
  const cuentas: (Cuenta & { ilegible: boolean })[] = (data ?? []).map((r) => {
    const numero = descifrar(String(r.numero_cifrado ?? ""));
    return {
      proveedorId: String(r.proveedor_id),
      titular: String(r.titular ?? ""),
      rut: String(r.rut ?? ""),
      banco: String(r.banco ?? ""),
      tipo: String(r.tipo ?? ""),
      numero: numero ?? "",
      ultimos: String(r.ultimos ?? ""),
      mail: String(r.mail ?? ""),
      nota: String(r.nota ?? ""),
      ilegible: numero === null,
    };
  });
  return sinCache({ cuentas, claveConfigurada: claveConfigurada() });
}

const esquema = z.object({
  proveedorId: z.string().uuid(),
  titular: z.string().max(200),
  rut: z.string().max(20),
  banco: z.string().max(100),
  tipo: z.string().max(60),
  numero: z.string().max(40),
  mail: z.string().max(200),
  nota: z.string().max(500),
});

export async function POST(request: Request) {
  const a = await acceso();
  if ("error" in a) return a.error;
  const parsed = esquema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return sinCache({ error: "Datos inválidos" }, 400);
  const c = parsed.data;
  const numero = c.numero.trim();
  if (numero && !claveConfigurada()) return sinCache({ error: MENSAJE_FALTA_CLAVE }, 503);

  // Si el número no cambió, se deja el mismo cifrado (así no parece un cambio de cuenta).
  const { data: antes } = await a.supabase
    .from("nomina_cuentas")
    .select("numero_cifrado")
    .eq("proveedor_id", c.proveedorId)
    .maybeSingle();
  const previo = antes ? descifrar(String(antes.numero_cifrado ?? "")) : null;
  const numeroCifrado = !numero ? "" : previo === numero ? String(antes!.numero_cifrado) : cifrar(numero);

  const fila = {
    proveedor_id: c.proveedorId,
    titular: c.titular.trim(),
    rut: rutFmt(c.rut),
    banco: c.banco.trim(),
    tipo: c.tipo.trim(),
    numero_cifrado: numeroCifrado,
    ultimos: ultimosDigitos(numero),
    mail: c.mail.trim(),
    nota: c.nota.trim(),
  };
  const { data, error } = await a.supabase.from("nomina_cuentas").upsert(fila, { onConflict: "proveedor_id" }).select("proveedor_id");
  if (error) return sinCache({ error: error.message }, error.code === "42501" ? 403 : 500);
  if (!data?.length) return sinCache({ error: "No tienes permiso para cambiar esta cuenta." }, 403);
  return sinCache({ ok: true });
}
