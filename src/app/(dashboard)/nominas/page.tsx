import { redirect } from "next/navigation";
import { PaginaNominas } from "@/components/nominas/PaginaNominas";
import { cargarNominas } from "@/lib/nominas/cargar";
import { papelNominas } from "@/lib/nominas/permisos";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/supabase/sesion";

export const metadata = { title: "Nóminas" };

/**
 * Nóminas: cierre de nómina por quincena (Pablo prepara y presenta → Cristóbal aprueba, y queda cerrada,
 * o devuelve). Los pagos se hacen fuera del software. La ven solo Cristóbal, Pablo, Jessica y Constanza.
 */
export default async function NominasPage() {
  const user = await getAuthUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const papel = await papelNominas(supabase);
  if (!papel) redirect("/trabajos");

  const datos = await cargarNominas(supabase);
  return <PaginaNominas datos={datos} papel={papel} yo={user.id} />;
}
