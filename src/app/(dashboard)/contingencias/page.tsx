import { redirect } from "next/navigation";
import { hrefContingenciasLluvias } from "@/lib/contingencias/cargar";

/** Dirección antigua: Contingencias ahora es una categoría del menú (Contingencias › Lluvias). */
export default function ContingenciasPage() {
  redirect(hrefContingenciasLluvias());
}
