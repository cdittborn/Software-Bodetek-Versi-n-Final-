import { redirect } from "next/navigation";
import { PaginaRentas } from "@/components/rentas/PaginaRentas";
import { cargarRentas } from "@/lib/rentas/cargar";
import { iaConfigurada } from "@/lib/rentas/ia";
import { hoyChile } from "@/lib/rentas/logica";
import { puedeEditarRentas, puedeVerRentas } from "@/lib/rentas/permisos";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/supabase/sesion";

export const metadata = { title: "Rentas" };

/**
 * Rentas: contratos de arriendo, indicadores, documentos con revisión IA y contactos.
 * La ven solo el Gerente General (ve y edita) y las personas anotadas como lectoras (solo ven).
 */
export default async function RentasPage() {
  const user = await getAuthUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [puedeVer, puedeEditar] = await Promise.all([puedeVerRentas(supabase), puedeEditarRentas(supabase)]);
  if (!puedeVer) redirect("/trabajos");

  const datos = await cargarRentas(supabase);
  return <PaginaRentas datos={datos} puedeEditar={puedeEditar} iaConfigurada={iaConfigurada()} hoy={hoyChile()} />;
}
