/**
 * Filas de la base (tablas rentas_*) → tipos de la app, y al revés. Sin acceso a la base: se puede probar.
 */
import type {
  Arrendatario,
  CampoRevisado,
  Contacto,
  Contrato,
  DecisionDiferencia,
  Documento,
  Estado2027,
  FilaHistorial,
  LecturaCampo,
  RecintoRenta,
  RevisionIA,
  TipoContacto,
  TipoDocumento,
} from "@/lib/rentas/tipos";
import { CAMPOS_REVISADOS, ESTADO_2027 } from "@/lib/rentas/tipos";

type Num = number | string | null;

/** numeric llega como texto o número según el cliente. */
export function aNumero(v: Num): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export type FilaArrendatario = { id: string; nombre: string };
export type FilaContacto = {
  arrendatario_id: string;
  tipo: string;
  nombre: string;
  cargo: string;
  mail: string;
  celular: string;
};
export type FilaRecinto = {
  id: string;
  nombre: string;
  sitio: string;
  grupo: string;
  calle: string;
  recinto_id: string | null;
  orden: number;
};
export type FilaContrato = {
  id: string;
  numero: number;
  arrendatario_id: string;
  unidad_historial: string;
  descripcion: string;
  direccion: string;
  bodega_p1: Num;
  bodega_p2: Num;
  local_p1: Num;
  oficina_p1: Num;
  oficina_p2: Num;
  canon_uf: Num;
  garantia_uf: Num;
  historial_alzas: string;
  proximo_reajuste_texto: string;
  proximo_reajuste_fecha: string | null;
  inicio_plazo: string;
  vencimiento: string;
  prorroga: string;
  aviso_termino: string;
  notas: string;
  por_confirmar: boolean;
  duda: string;
  estado_2027: string | null;
  renta_objetivo_2027: Num;
};
export type FilaContratoRecinto = { contrato_id: string; recinto_id: string };
export type FilaHistorialBase = {
  mes: string;
  unidad: string;
  arrendatario: string;
  arrendatario_clave: string;
  renta_uf: Num;
  vacante: boolean;
  estimado: boolean;
  nota: string;
};
export type FilaDocumento = {
  id: string;
  contrato_id: string;
  tipo: string;
  nombre_archivo: string;
  object_key: string;
  creado_en: string;
};
export type FilaRevision = {
  id: string;
  contrato_id: string;
  creado_en: string;
  modelo: string;
  documento_ids: string[] | null;
  lecturas: unknown;
  decisiones: unknown;
};

export const COLUMNAS_CONTRATO =
  "id, numero, arrendatario_id, unidad_historial, descripcion, direccion, bodega_p1, bodega_p2, local_p1, oficina_p1, oficina_p2, canon_uf, garantia_uf, historial_alzas, proximo_reajuste_texto, proximo_reajuste_fecha, inicio_plazo, vencimiento, prorroga, aviso_termino, notas, por_confirmar, duda, estado_2027, renta_objetivo_2027";

const TIPOS_CONTACTO_OK = new Set<TipoContacto>(["jefe_local", "pagos", "gerente"]);
const TIPOS_DOCUMENTO_OK = new Set<TipoDocumento>(["contrato", "anexo", "acta_entrega", "otro"]);
const ESTADOS_OK = new Set<string>(ESTADO_2027.map((e) => e.estado));

export function mapearArrendatarios(filas: FilaArrendatario[], contactos: FilaContacto[]): Arrendatario[] {
  return filas
    .map((a) => ({
      id: a.id,
      nombre: a.nombre,
      contactos: contactos
        .filter((c) => c.arrendatario_id === a.id && TIPOS_CONTACTO_OK.has(c.tipo as TipoContacto))
        .map(
          (c): Contacto => ({
            tipo: c.tipo as TipoContacto,
            nombre: c.nombre ?? "",
            cargo: c.cargo ?? "",
            mail: c.mail ?? "",
            celular: c.celular ?? "",
          }),
        ),
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export function mapearRecintos(filas: FilaRecinto[]): RecintoRenta[] {
  return filas
    .map((r) => ({
      id: r.id,
      nombre: r.nombre,
      sitio: r.sitio,
      grupo: r.grupo ?? "",
      calle: r.calle ?? "",
      recintoId: r.recinto_id,
      orden: r.orden ?? 0,
    }))
    .sort((a, b) => a.orden - b.orden);
}

export function mapearContrato(c: FilaContrato, recintos: FilaContratoRecinto[], ordenRecinto: (id: string) => number): Contrato {
  return {
    id: c.id,
    numero: c.numero,
    arrendatarioId: c.arrendatario_id,
    recintoIds: recintos
      .filter((r) => r.contrato_id === c.id)
      .map((r) => r.recinto_id)
      .sort((a, b) => ordenRecinto(a) - ordenRecinto(b)),
    unidadHistorial: c.unidad_historial ?? "",
    descripcion: c.descripcion ?? "",
    direccion: c.direccion ?? "",
    superficies: {
      bodegaP1: aNumero(c.bodega_p1) ?? 0,
      bodegaP2: aNumero(c.bodega_p2) ?? 0,
      localP1: aNumero(c.local_p1) ?? 0,
      oficinaP1: aNumero(c.oficina_p1) ?? 0,
      oficinaP2: aNumero(c.oficina_p2) ?? 0,
    },
    canonUf: aNumero(c.canon_uf),
    garantiaUf: aNumero(c.garantia_uf),
    historialAlzas: c.historial_alzas ?? "",
    proximoReajusteTexto: c.proximo_reajuste_texto ?? "",
    proximoReajusteFecha: c.proximo_reajuste_fecha ? c.proximo_reajuste_fecha.slice(0, 10) : null,
    inicioPlazo: c.inicio_plazo ?? "",
    vencimiento: c.vencimiento ?? "",
    prorroga: c.prorroga ?? "",
    avisoTermino: c.aviso_termino ?? "",
    notas: c.notas ?? "",
    porConfirmar: Boolean(c.por_confirmar),
    duda: c.duda ?? "",
    estado2027: c.estado_2027 && ESTADOS_OK.has(c.estado_2027) ? (c.estado_2027 as Estado2027) : null,
    rentaObjetivo2027: aNumero(c.renta_objetivo_2027),
  };
}

/** Lo que se guarda al editar un contrato (sin número, arrendatario ni recintos). */
export function contratoAFila(c: Contrato) {
  return {
    descripcion: c.descripcion,
    direccion: c.direccion,
    bodega_p1: c.superficies.bodegaP1,
    bodega_p2: c.superficies.bodegaP2,
    local_p1: c.superficies.localP1,
    oficina_p1: c.superficies.oficinaP1,
    oficina_p2: c.superficies.oficinaP2,
    canon_uf: c.canonUf,
    garantia_uf: c.garantiaUf,
    historial_alzas: c.historialAlzas,
    proximo_reajuste_texto: c.proximoReajusteTexto,
    proximo_reajuste_fecha: c.proximoReajusteFecha,
    inicio_plazo: c.inicioPlazo,
    vencimiento: c.vencimiento,
    prorroga: c.prorroga,
    aviso_termino: c.avisoTermino,
    notas: c.notas,
    por_confirmar: c.porConfirmar,
    duda: c.duda,
    estado_2027: c.estado2027,
    renta_objetivo_2027: c.rentaObjetivo2027,
  };
}

export function mapearHistorial(f: FilaHistorialBase): FilaHistorial {
  return {
    mes: f.mes.slice(0, 7),
    unidad: f.unidad,
    arrendatario: f.arrendatario ?? "",
    clave: f.arrendatario_clave ?? "",
    rentaUf: aNumero(f.renta_uf) ?? 0,
    vacante: Boolean(f.vacante),
    estimado: Boolean(f.estimado),
    nota: f.nota ?? "",
  };
}

export function mapearDocumento(d: FilaDocumento): Documento {
  return {
    id: d.id,
    contratoId: d.contrato_id,
    tipo: TIPOS_DOCUMENTO_OK.has(d.tipo as TipoDocumento) ? (d.tipo as TipoDocumento) : "otro",
    nombreArchivo: d.nombre_archivo,
    objectKey: d.object_key,
    url: `/api/rentas/documento/${d.id}`,
    creadoEn: d.creado_en,
  };
}

const ESTADOS_LECTURA = new Set(["coincide", "diferente", "no_encontrado", "ilegible"]);
const CAMPOS_OK = new Set<string>(CAMPOS_REVISADOS);

/** Las lecturas guardadas (jsonb): se descarta lo que no tenga la forma esperada. */
export function leerLecturas(v: unknown): LecturaCampo[] {
  if (!Array.isArray(v)) return [];
  const salida: LecturaCampo[] = [];
  for (const x of v) {
    if (!x || typeof x !== "object") continue;
    const l = x as Record<string, unknown>;
    if (typeof l.campo !== "string" || !CAMPOS_OK.has(l.campo)) continue;
    if (typeof l.estado !== "string" || !ESTADOS_LECTURA.has(l.estado)) continue;
    salida.push({
      campo: l.campo as CampoRevisado,
      estado: l.estado as LecturaCampo["estado"],
      valorDocumento: typeof l.valorDocumento === "string" ? l.valorDocumento : "",
      valorNumero: typeof l.valorNumero === "number" ? l.valorNumero : null,
      documento: typeof l.documento === "string" ? l.documento : "",
      pagina: typeof l.pagina === "number" ? l.pagina : null,
      cita: typeof l.cita === "string" ? l.cita : "",
      comentario: typeof l.comentario === "string" ? l.comentario : "",
    });
  }
  return salida;
}

export function leerDecisiones(v: unknown): Partial<Record<CampoRevisado, DecisionDiferencia>> {
  const salida: Partial<Record<CampoRevisado, DecisionDiferencia>> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return salida;
  for (const [k, d] of Object.entries(v as Record<string, unknown>)) {
    if (CAMPOS_OK.has(k) && (d === "usar_contrato" || d === "ignorar")) salida[k as CampoRevisado] = d;
  }
  return salida;
}

export function mapearRevision(r: FilaRevision): RevisionIA {
  return {
    id: r.id,
    contratoId: r.contrato_id,
    creadoEn: r.creado_en,
    modelo: r.modelo ?? "",
    documentoIds: r.documento_ids ?? [],
    lecturas: leerLecturas(r.lecturas),
    decisiones: leerDecisiones(r.decisiones),
  };
}
