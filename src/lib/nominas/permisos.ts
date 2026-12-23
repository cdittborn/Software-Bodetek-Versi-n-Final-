/**
 * Quién ve Nóminas y qué hace. Lo decide la base (nomina_papel): el Gerente General hace todo; Pablo
 * prepara y presenta; Constanza (y por ahora Jessica) solo ven. Los pagos no se hacen en el software.
 * Si la función todavía no existe (falta el SQL) o hay un error, nadie la ve.
 */
import type { Papel } from "@/lib/nominas/tipos";

type ClienteRpc = {
  rpc: (fn: string) => PromiseLike<{ data: unknown; error: unknown }>;
};

export async function papelNominas(supabase: ClienteRpc): Promise<Papel | null> {
  try {
    const { data, error } = await supabase.rpc("nomina_papel");
    if (error) return null;
    // "paga" (quien pagaba) ya no existe en el software: si alguien quedó así en la base, solo ve.
    if (data === "paga") return "ve";
    return data === "gerente" || data === "prepara" || data === "ve" ? data : null;
  } catch {
    return null;
  }
}

export async function puedeVerNominas(supabase: ClienteRpc): Promise<boolean> {
  return (await papelNominas(supabase)) !== null;
}

/** true si la persona solo debe ver Nóminas (Jessica): el resto del software se le esconde. */
export async function soloNominas(supabase: ClienteRpc): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("nomina_solo");
    return !error && data === true;
  } catch {
    return false;
  }
}
