/**
 * Rentas · "Revisar con IA" (solo servidor): Claude lee el contrato y sus anexos y dice, dato por dato,
 * qué dice el documento comparado con lo anotado. Nunca cambia datos: la persona decide.
 * Sin ANTHROPIC_API_KEY queda apagado.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { CAMPO_LABEL, valorAnotado } from "@/lib/rentas/logica";
import { CAMPOS_REVISADOS, TIPO_DOCUMENTO_LABEL, type Contrato, type LecturaCampo, type TipoDocumento } from "@/lib/rentas/tipos";

export const MODELO_IA_RENTAS = "claude-opus-5-5";
export const MENSAJE_FALTA_CLAVE = "Falta configurar la clave de Anthropic";
/** Tope de lo que se manda en una revisión (la API acepta hasta 32 MB por pedido, y el base64 suma un tercio). */
export const TOPE_BYTES_REVISION = 20 * 1024 * 1024;

export function iaConfigurada(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

const esquemaLectura = z.object({
  campo: z.enum(CAMPOS_REVISADOS as [LecturaCampo["campo"], ...LecturaCampo["campo"][]]),
  estado: z.enum(["coincide", "diferente", "no_encontrado", "ilegible"]),
  valorDocumento: z.string(),
  valorNumero: z.number().nullable(),
  documento: z.string(),
  pagina: z.number().int().nullable(),
  cita: z.string(),
  comentario: z.string(),
});

export const esquemaRevision = z.object({ lecturas: z.array(esquemaLectura) });

export type DocumentoParaLeer = {
  nombre: string;
  tipo: TipoDocumento;
  mediaType: string;
  bytes: Uint8Array;
};

const QUE_BUSCAR: Record<LecturaCampo["campo"], string> = {
  canonUf: "renta o canon mensual vigente hoy, en UF (si hay reajustes ya aplicados por anexos, el valor que rige hoy)",
  garantiaUf: "monto de la garantía, en UF",
  superficieTotal: "superficie total arrendada en m² (suma de todos los pisos y recintos del contrato)",
  inicioPlazo: "fecha de inicio del contrato y su plazo",
  vencimiento: "fecha de vencimiento vigente o cómo se renueva",
  proximoReajuste: "reajuste: porcentaje, cada cuánto y desde qué fecha",
  prorroga: "prórroga o renovación automática",
  avisoTermino: "plazo y forma del aviso de término",
};

export function armarInstrucciones(c: Contrato, arrendatario: string): string {
  const filas = CAMPOS_REVISADOS.map(
    (campo) => `- ${campo} (${CAMPO_LABEL[campo]}): busca la ${QUE_BUSCAR[campo]}. Anotado hoy: "${valorAnotado(c, campo) || "(vacío)"}"`,
  ).join("\n");
  return [
    `Eres un asistente que revisa contratos de arriendo chilenos de un complejo de bodegas y locales.`,
    `Arriba van los documentos del contrato Nº ${c.numero} de "${arrendatario}" (contrato, anexos, actas).`,
    `Léelos completos. Si un anexo cambia una cláusula, manda el documento más reciente (mira las fechas escritas en cada uno).`,
    ``,
    `Para cada dato de esta lista, di qué dice el documento y compáralo con lo anotado:`,
    filas,
    ``,
    `Reglas:`,
    `- estado: "coincide" si dicen lo mismo aunque estén escritos distinto; "diferente" si no; "no_encontrado" si los documentos no lo dicen; "ilegible" si la parte que lo diría no se puede leer.`,
    `- valorDocumento: lo que dice el documento, corto y tal cual (vacío si no está).`,
    `- valorNumero: solo para canonUf, garantiaUf y superficieTotal, el número (UF o m²) con punto decimal; si no hay, null.`,
    `- documento: nombre del archivo donde está; pagina: número de página (null si no sabes); cita: el texto exacto, máximo 200 caracteres.`,
    `- comentario: una frase en español simple si hay algo que conviene saber (por ejemplo, que un anexo cambió el valor); si no, vacío.`,
    `- No inventes: si no estás seguro, usa "no_encontrado" y explícalo en comentario.`,
    `- Devuelve exactamente un elemento por cada dato de la lista, en el mismo orden.`,
  ].join("\n");
}

function bloqueDocumento(d: DocumentoParaLeer): Anthropic.ContentBlockParam {
  const data = Buffer.from(d.bytes).toString("base64");
  if (d.mediaType === "image/jpeg" || d.mediaType === "image/png" || d.mediaType === "image/webp" || d.mediaType === "image/gif") {
    return { type: "image", source: { type: "base64", media_type: d.mediaType, data } };
  }
  return { type: "document", source: { type: "base64", media_type: "application/pdf", data }, title: d.nombre };
}

/** Ordena lo leído según la lista de datos y completa los que falten como "no encontrado". */
export function normalizarLecturas(lecturas: z.infer<typeof esquemaLectura>[]): LecturaCampo[] {
  return CAMPOS_REVISADOS.map((campo) => {
    const l = lecturas.find((x) => x.campo === campo);
    if (!l) {
      return {
        campo,
        estado: "no_encontrado",
        valorDocumento: "",
        valorNumero: null,
        documento: "",
        pagina: null,
        cita: "",
        comentario: "La IA no devolvió este dato.",
      };
    }
    return {
      campo,
      estado: l.estado,
      valorDocumento: l.valorDocumento.trim(),
      valorNumero: Number.isFinite(l.valorNumero) ? l.valorNumero : null,
      documento: l.documento.trim(),
      pagina: l.pagina !== null && l.pagina > 0 ? l.pagina : null,
      cita: l.cita.trim().slice(0, 400),
      comentario: l.comentario.trim(),
    };
  });
}

export async function leerConIA(c: Contrato, arrendatario: string, documentos: DocumentoParaLeer[]): Promise<LecturaCampo[]> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const contenido: Anthropic.ContentBlockParam[] = [];
  documentos.forEach((d, i) => {
    contenido.push({ type: "text", text: `Documento ${i + 1}: "${d.nombre}" (${TIPO_DOCUMENTO_LABEL[d.tipo]})` });
    contenido.push(bloqueDocumento(d));
  });
  contenido.push({ type: "text", text: armarInstrucciones(c, arrendatario) });

  const stream = client.messages.stream({
    model: MODELO_IA_RENTAS,
    max_tokens: 16000,
    output_config: { effort: "high", format: zodOutputFormat(esquemaRevision) },
    messages: [{ role: "user", content: contenido }],
  });
  const mensaje = await stream.finalMessage();
  if (mensaje.stop_reason === "refusal") throw new Error("La IA no quiso revisar estos documentos.");
  if (mensaje.stop_reason === "max_tokens") throw new Error("La respuesta de la IA quedó cortada. Intenta de nuevo.");
  const salida = mensaje.parsed_output;
  if (!salida) throw new Error("La IA no devolvió una respuesta válida. Intenta de nuevo.");
  return normalizarLecturas(salida.lecturas);
}

/** Mensaje claro para la persona según el error de la API. */
export function mensajeErrorIA(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "La clave de Anthropic no es válida. Revísala en la configuración.";
  if (err instanceof Anthropic.PermissionDeniedError) return "La clave de Anthropic no tiene permiso para usar este modelo.";
  if (err instanceof Anthropic.RateLimitError) return "La IA está ocupada. Espera un minuto y vuelve a intentar.";
  if (err instanceof Anthropic.BadRequestError) return `La IA no pudo leer los documentos: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError) return "No hubo conexión con la IA. Vuelve a intentar.";
  if (err instanceof Anthropic.APIError) return "La IA tuvo un problema. Vuelve a intentar en un rato.";
  return err instanceof Error ? err.message : "No se pudo revisar con IA";
}
