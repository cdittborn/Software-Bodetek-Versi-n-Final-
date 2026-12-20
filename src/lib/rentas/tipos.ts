/**
 * Tipos de la sección Rentas (tablas `rentas_*`): arrendatarios con sus contactos, recintos, contratos
 * (un contrato puede cubrir varios recintos "juntos"), el historial mensual por local sacado de las hojas
 * del Excel, los documentos de cada contrato y la revisión con IA "Anotado vs. Contrato".
 */

export type TipoContacto = "jefe_local" | "pagos" | "gerente";

export const TIPOS_CONTACTO: { tipo: TipoContacto; label: string }[] = [
  { tipo: "jefe_local", label: "Jefe de local" },
  { tipo: "pagos", label: "Pagos" },
  { tipo: "gerente", label: "Gerente o dueño" },
];

export type Contacto = {
  tipo: TipoContacto;
  nombre: string;
  cargo: string;
  mail: string;
  celular: string;
};

/** La empresa. Los contactos van por arrendatario (sirven para todos sus contratos). */
export type Arrendatario = {
  id: string;
  nombre: string;
  contactos: Contacto[];
};

/** Local, bodega u oficina, como en el Excel de rentas. Puede tener el link a la ficha de Recintos. */
export type RecintoRenta = {
  id: string;
  nombre: string;
  sitio: string;
  /** "Recinto 10", "Galpón 1"… (vacío si no tiene). */
  grupo: string;
  calle: string;
  /** Ficha en la sección Recintos (solo para abrirla; Rentas no la cambia). */
  recintoId: string | null;
  orden: number;
};

export type Superficies = {
  bodegaP1: number;
  bodegaP2: number;
  localP1: number;
  oficinaP1: number;
  oficinaP2: number;
};

export const SUPERFICIES_LABEL: { clave: keyof Superficies; label: string }[] = [
  { clave: "bodegaP1", label: "Bodega piso 1" },
  { clave: "bodegaP2", label: "Bodega piso 2 / altillo" },
  { clave: "localP1", label: "Local piso 1" },
  { clave: "oficinaP1", label: "Oficina piso 1" },
  { clave: "oficinaP2", label: "Oficina piso 2" },
];

export type Estado2027 =
  | "acordado"
  | "valor_acordado"
  | "renovacion_contrato"
  | "en_negociacion"
  | "se_va"
  | "sin_propuesta";

export const ESTADO_2027: { estado: Estado2027; label: string; asegurado: boolean }[] = [
  { estado: "acordado", label: "Nuevo contrato acordado", asegurado: true },
  { estado: "valor_acordado", label: "Valor acordado", asegurado: true },
  { estado: "renovacion_contrato", label: "Renovación según contrato", asegurado: true },
  { estado: "en_negociacion", label: "En negociación", asegurado: false },
  { estado: "se_va", label: "Se va, buscar reemplazo", asegurado: false },
  { estado: "sin_propuesta", label: "Sin propuesta aún", asegurado: false },
];

/**
 * Un contrato, con las columnas del Excel. Las fechas de inicio, vencimiento, prórroga y aviso se guardan como
 * texto porque el Excel las anota de muchas formas ("01/04/17 2 años", "VC = 31/03/19"…). La fecha del
 * próximo reajuste sí es una fecha: de ella salen las alertas.
 */
export type Contrato = {
  id: string;
  numero: number;
  arrendatarioId: string;
  recintoIds: string[];
  /** Nombre del local en el historial mensual (ej. "Locales L2 y L3"). */
  unidadHistorial: string;
  /** "M2. Edificados (Datos Gabriel)" del Excel. */
  descripcion: string;
  direccion: string;
  superficies: Superficies;
  canonUf: number | null;
  garantiaUf: number | null;
  historialAlzas: string;
  proximoReajusteTexto: string;
  proximoReajusteFecha: string | null; // YYYY-MM-DD
  inicioPlazo: string;
  vencimiento: string;
  prorroga: string;
  avisoTermino: string;
  notas: string;
  porConfirmar: boolean;
  duda: string;
  estado2027: Estado2027 | null;
  /** Renta que se espera tener en 2027 (UF al mes). */
  rentaObjetivo2027: number | null;
};

/** Una fila por mes y por local, como las hojas mensuales del Excel. */
export type FilaHistorial = {
  mes: string; // YYYY-MM
  unidad: string;
  arrendatario: string;
  /** Mismo valor = mismo arrendatario aunque el Excel lo escriba distinto. */
  clave: string;
  rentaUf: number;
  vacante: boolean;
  /** Fila calculada (ej. la mitad de la Bodega 2 antes de dividirse en 2A y 2B). */
  estimado: boolean;
  nota: string;
};

export type TipoDocumento = "contrato" | "anexo" | "acta_entrega" | "otro";

export const TIPO_DOCUMENTO_LABEL: Record<TipoDocumento, string> = {
  contrato: "Contrato",
  anexo: "Anexo",
  acta_entrega: "Acta de entrega",
  otro: "Otro",
};

export type Documento = {
  id: string;
  contratoId: string;
  tipo: TipoDocumento;
  nombreArchivo: string;
  objectKey: string;
  url: string;
  creadoEn: string;
};

/** Datos que la IA busca en el contrato y sus anexos. */
export type CampoRevisado =
  | "canonUf"
  | "garantiaUf"
  | "superficieTotal"
  | "inicioPlazo"
  | "vencimiento"
  | "proximoReajuste"
  | "prorroga"
  | "avisoTermino";

export const CAMPOS_REVISADOS: CampoRevisado[] = [
  "canonUf",
  "garantiaUf",
  "superficieTotal",
  "inicioPlazo",
  "vencimiento",
  "proximoReajuste",
  "prorroga",
  "avisoTermino",
];

export type EstadoLectura = "coincide" | "diferente" | "no_encontrado" | "ilegible";

/** Lo que la IA leyó para un dato. */
export type LecturaCampo = {
  campo: CampoRevisado;
  estado: EstadoLectura;
  /** Lo que dice el documento, tal cual (o vacío si no lo encontró). */
  valorDocumento: string;
  /** El mismo valor como número (canon, garantía y superficie), si lo tiene. */
  valorNumero: number | null;
  /** Nombre del archivo donde lo encontró. */
  documento: string;
  pagina: number | null;
  cita: string;
  comentario: string;
};

export type DecisionDiferencia = "usar_contrato" | "ignorar";

export type RevisionIA = {
  id: string;
  contratoId: string;
  creadoEn: string;
  modelo: string;
  documentoIds: string[];
  lecturas: LecturaCampo[];
  decisiones: Partial<Record<CampoRevisado, DecisionDiferencia>>;
};
