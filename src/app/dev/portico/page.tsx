import { notFound } from "next/navigation";
import { DemoPortico } from "@/app/dev/portico/DemoPortico";

/**
 * Demo del Pórtico de entrada (Trabajos › Imagen › Pórtico de entrada) para revisar con gerencia.
 * Datos inventados; nada se guarda en la base. Solo existe con `npm run dev`; en producción responde 404.
 *
 *   /dev/portico
 */
export default function PorticoDevPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <DemoPortico />;
}
