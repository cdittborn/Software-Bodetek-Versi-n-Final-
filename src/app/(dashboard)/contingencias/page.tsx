import { redirect } from "next/navigation";
import { AvisoTablasPendientes } from "@/components/contingencias/AvisoTablasPendientes";
import { hrefCategoriaContingencias } from "@/lib/contingencias/cargar";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/supabase/sesion";

/** Dirección antigua: Contingencias ahora es una categoría del menú. */
export default async function ContingenciasPage() {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  const destino = await hrefCategoriaContingencias(await createClient());
  if (destino) redirect(destino);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10">
      <AvisoTablasPendientes />
    </main>
  );
}
