/**
 * Nóminas: tipos. Los nombres de los campos siguen al sistema de nóminas que Cristóbal ya usaba
 * ("Cierre de nomina Bodetek"), para que la lógica se pueda comparar línea a línea.
 */

/** Quién hace qué en Nóminas. Los pagos no se hacen en el software: no hay papel de "paga". */
export type Papel = "gerente" | "prepara" | "ve";

/** Estados de la base. "con_jessica" = aprobada y cerrada (los pagos se hacen fuera del software). */
export type EstadoQuincena =
  | "historica"
  | "preparacion"
  | "revision"
  | "con_jessica"
  | "por_autorizar"
  | "autorizada"
  | "pagada";

export type AccionFlujo =
  | "presentar"
  | "retirar"
  | "aprobar"
  | "devolver_pablo";

export type CentroCosto = "" | "GGCC" | "BODETEK" | "POR DEFINIR";
export type Pm = "" | "PM-PF" | "PM-INPF" | "PM-OTROS";
export type TipoDoc = "FACTURA" | "GUIA DESPACHO" | "BOLETA HONORARIOS" | "BOLETA" | "CAJA CHICA" | "SIN DOCUMENTO";
export type TipoMov = "FACTURA" | "BOLETA" | "SIN DOCUMENTO";

/** Enlace del historial (Drive) o archivo subido (a = id en nomina_archivos). */
export type Enlace = { t: string; u?: string; a?: string };

/** Una factura, boleta o guía de una quincena. */
export type Doc = {
  id: string;
  /** Quincena: "2026-12-1". */
  p: string;
  orden: number;
  estado: "Pendiente" | "Pagada";
  sec: "spot" | "recurrente";
  prov: string;
  rut: string;
  tipo: TipoDoc;
  folio: string;
  oc: string;
  fecha: string;
  vence: string;
  glosa: string;
  neto: number;
  iva: number;
  bruto: number;
  nc: number;
  cc: CentroCosto;
  pm: Pm;
  cat: string;
  sub: string;
  /** null = según el proveedor. */
  rec: boolean | null;
  r1: string;
  r2: string;
  com: string;
  ok: Record<string, boolean>;
  links: Enlace[];
  /** Caja chica conectada (su monto sale de los movimientos). */
  caja: number | null;
  /** Calculado: reparto por centro de costo de una caja conectada. */
  split?: { GGCC: number; BODETEK: number; "": number };
};

export type Mov = {
  id: string;
  caja: number;
  n: number;
  fecha: string;
  doc: string;
  tipo: TipoMov;
  empresa: string;
  glosa: string;
  monto: number;
  cc: CentroCosto;
  cat: string;
  sub: string;
  rec: boolean | null;
  com: string;
  ok: Record<string, boolean>;
  links: Enlace[];
  /** Calculado: quincena de la nómina en que va su caja. */
  p?: string;
};

export type Caja = { n: number; fecha: string; asignado: number; nombre: string; url: string };

export type Proveedor = {
  id: string;
  nombre: string;
  rut: string;
  recurrente: boolean;
  caja: boolean;
  nota: string;
};

export type Eje = "cc" | "cat" | "pm";

export type Regla = {
  id: string;
  eje: Eje;
  nombre: string;
  destino: string;
  palabras: string[];
  proveedores: string[];
  excepto: string[];
  modo: "o" | "y";
  activa: boolean;
  orden: number;
  texto: string;
  origen: string;
};

export type Quincena = { id: string; estado: EstadoQuincena };

export type Observacion = {
  id: string;
  /** id del documento o del movimiento observado. */
  objeto: string;
  nota: string;
  respuesta: string;
  respuestaEn: string | null;
  creadoPor: string | null;
  creadoEn: string;
};

export type Evento = {
  id: number;
  p: string;
  accion: AccionFlujo;
  estado: EstadoQuincena;
  nota: string;
  total: number | null;
  documentos: number | null;
  por: string | null;
  en: string;
};

export type Archivo = { id: string; objeto: string; nombre: string };

export type Persona = { id: string; nombre: string; papel: Papel };

/** Todo lo que carga la página. */
export type DatosNominas = {
  quincenas: Quincena[];
  docs: Doc[];
  movs: Mov[];
  cajas: Caja[];
  provs: Proveedor[];
  reglas: Regla[];
  obs: Observacion[];
  eventos: Evento[];
  archivos: Archivo[];
  personas: Persona[];
};
