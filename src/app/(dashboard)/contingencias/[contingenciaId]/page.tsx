import { notFound, redirect } from "next/navigation";
import { hrefContingencia } from "@/lib/contingencias/cargar";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/supabase/sesion";

type PageProps = {
  params: Promise<{ contingenciaId: string }>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Dirección antigua: lleva a la ficha dentro de Contingencias › subcategoría. */
export default async function ContingenciaAntiguaPage({ params }: PageProps) {
  const { contingenciaId } = await params;
  if (!UUID.test(contingenciaId)) notFound();
  const user = await getAuthUser();
  if (!user) redirect("/login");
  const destino = await hrefContingencia(await createClient(), contingenciaId);
  if (!destino) notFound();
  redirect(destino);
}
