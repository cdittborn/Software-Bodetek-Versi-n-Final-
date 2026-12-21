/**
 * Quién ve y quién edita Rentas. Lo decide la base (funciones rentas_puede_ver / rentas_puede_editar):
 * ve y edita el Gerente General (rol admin); además ven (sin editar) las personas anotadas en
 * rentas_lectores. Si las funciones todavía no existen (falta el SQL) o hay un error, nadie la ve.
 */

type ClienteRpc = {
  rpc: (fn: string) => PromiseLike<{ data: unknown; error: unknown }>;
};

async function consultar(supabase: ClienteRpc, fn: "rentas_puede_ver" | "rentas_puede_editar"): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc(fn);
    return !error && data === true;
  } catch {
    return false;
  }
}

export function puedeVerRentas(supabase: ClienteRpc): Promise<boolean> {
  return consultar(supabase, "rentas_puede_ver");
}

export function puedeEditarRentas(supabase: ClienteRpc): Promise<boolean> {
  return consultar(supabase, "rentas_puede_editar");
}
