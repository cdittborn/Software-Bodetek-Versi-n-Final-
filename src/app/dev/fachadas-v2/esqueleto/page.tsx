import { notFound } from "next/navigation";
import { DemoEsqueleto } from "@/app/dev/fachadas-v2/esqueleto/DemoEsqueleto";

/**
 * Esqueleto de Fachadas (Imagen › Fachadas) para revisar con gerencia.
 * Solo el plano y sus 69 fachadas son reales; todo parte vacío y nada se guarda en la base.
 * Solo existe con `npm run dev`. En producción responde 404.
 *
 *   /dev/fachadas-v2/esqueleto          → vista principal
 *   /dev/fachadas-v2/esqueleto#F-01     → ficha de la fachada F-01
 */
export default function FachadasEsqueletoDevPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <DemoEsqueleto />;
}
