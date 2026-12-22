/**
 * Nóminas: tipos. Los nombres de los campos siguen al sistema de nóminas que Cristóbal ya usaba
 * ("Cierre de nomina Bodetek"), para que la lógica se pueda comparar línea a línea.
 */

export type Papel = "gerente" | "prepara" | "paga" | "ve";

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
  | "devolver_pablo"
  | "preparar"
  | "autorizar"
  | "devolver_jessica"
  | "pagar";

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

/** Lo que ven todos de una cuenta: banco, tipo y últimos dígitos. */
export type CuentaResumen = { proveedorId: string; banco: string; tipo: string; ultimos: string; rut: string; nota: string };

/** La cuenta completa (solo Cristóbal y Jessica). */
export type Cuenta = CuentaResumen & { titular: string; numero: string; mail: string };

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
  cuentas: CuentaResumen[];
  personas: Persona[];
  /** Avisos de "cambió después de aprobar/autorizar" por quincena. */
  rotos: Record<string, string>;
};
