/**
 * Datos INVENTADOS para la demo del Pórtico de entrada (/dev/portico).
 * Las fechas son relativas a hoy, para que siempre haya algo atrasado, algo pronto y algo al día.
 * Los proveedores y montos son de ejemplo; nada de esto existe en la base.
 */

import {
  FRECUENCIA_INICIAL,
  sumarDias,
  sumarMeses,
  type DocumentoPortico,
  type FotoPortico,
  type IntervencionPortico,
  type MomentoFoto,
  type Portico,
} from "@/lib/portico/logica";

export const PORTICO_VACIO: Portico = {
  nombre: "Pórtico de entrada",
  ubicacion: "",
  medidas: "",
  materiales: "",
  fechaInstalacion: null,
  notas: "",
  frecuencias: { ...FRECUENCIA_INICIAL },
};

/** Dibujo simple de un pórtico, para que la demo tenga fotos sin usar fotos reales. */
export function fotoEjemplo(titulo: string, momento: MomentoFoto): string {
  const limpio = momento === "despues";
  const fondo = limpio ? "#dbeafe" : "#e5e7eb";
  const estructura = limpio ? "#1f2937" : "#6b7280";
  const letrero = limpio ? "#e30613" : "#9f5f5f";
  const manchas = limpio
    ? ""
    : `<circle cx="120" cy="150" r="14" fill="#78716c" opacity=".45"/><circle cx="470" cy="210" r="18" fill="#78716c" opacity=".4"/><rect x="250" y="62" width="60" height="8" fill="#57534e" opacity=".5"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
<rect width="640" height="420" fill="${fondo}"/>
<rect y="330" width="640" height="90" fill="#9ca3af"/>
<rect x="90" y="90" width="40" height="240" fill="${estructura}"/>
<rect x="510" y="90" width="40" height="240" fill="${estructura}"/>
<rect x="70" y="50" width="500" height="70" rx="6" fill="${letrero}"/>
<text x="320" y="97" font-family="Arial" font-size="34" font-weight="700" fill="#fff" text-anchor="middle">BODETEK</text>
${manchas}
<rect x="0" y="370" width="640" height="50" fill="#111827" opacity=".7"/>
<text x="320" y="402" font-family="Arial" font-size="20" fill="#fff" text-anchor="middle">${titulo} · foto de ejemplo</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export type DatosPortico = {
  portico: Portico;
  intervenciones: IntervencionPortico[];
  documentos: DocumentoPortico[];
  fotos: FotoPortico[];
};

export function ejemploPortico(hoy: string): DatosPortico {
  const portico: Portico = {
    nombre: "Pórtico de entrada",
    ubicacion: "Acceso principal, frente a la calle (ejemplo)",
    medidas: "12 m de ancho × 6 m de alto (ejemplo)",
    materiales: "Estructura metálica pintada, letrero de acrílico con luz LED, portón corredera (ejemplo)",
    fechaInstalacion: "2019-03-01",
    notas: "Datos inventados para la demo.",
    frecuencias: { ...FRECUENCIA_INICIAL },
  };

  const hace = (meses: number, dias = 0) => sumarDias(sumarMeses(hoy, -meses), -dias);

  const intervenciones: IntervencionPortico[] = [
    {
      id: "pi-1",
      tipos: ["pintura", "reparacion"],
      partes: ["estructura", "terminaciones"],
      fechaInicio: hace(14, 10),
      fechaTermino: hace(14),
      estado: "terminada",
      ejecutor: "proveedor",
      proveedor: "Pinturas del Sur (ejemplo)",
      maestros: null,
      manoObra: null,
      costoEstimado: null,
      descripcion: "Lijado, reparación de óxido en pilares y pintura completa de la estructura.",
    },
    {
      id: "pi-2",
      tipos: ["iluminacion"],
      partes: ["iluminacion", "letrero"],
      fechaInicio: hace(11, 1),
      fechaTermino: hace(11, 1),
      estado: "terminada",
      ejecutor: "proveedor",
      proveedor: "Electro Norte (ejemplo)",
      maestros: null,
      manoObra: null,
      costoEstimado: null,
      descripcion: "Revisión de focos LED del letrero; se cambiaron 2 focos.",
    },
    {
      id: "pi-3",
      tipos: ["limpieza"],
      partes: ["estructura", "letrero"],
      fechaInicio: hace(7, 2),
      fechaTermino: hace(7, 1),
      estado: "terminada",
      ejecutor: "maestros",
      proveedor: null,
      maestros: "Juan y Pedro (ejemplo)",
      manoObra: 90_000,
      costoEstimado: null,
      descripcion: "Limpieza con hidrolavadora de pilares y letrero.",
    },
    {
      id: "pi-4",
      tipos: ["porton"],
      partes: ["porton"],
      fechaInicio: hace(2),
      fechaTermino: hace(2),
      estado: "terminada",
      ejecutor: "maestros",
      proveedor: null,
      maestros: "Pedro (ejemplo)",
      manoObra: 60_000,
      costoEstimado: null,
      descripcion: "Lubricación de rieles y ajuste del motor del portón.",
    },
    {
      id: "pi-5",
      tipos: ["reparacion"],
      partes: ["porton"],
      fechaInicio: sumarDias(hoy, -6),
      fechaTermino: sumarDias(hoy, -4),
      estado: "programada",
      ejecutor: "proveedor",
      proveedor: "Portones Express (ejemplo)",
      maestros: null,
      manoObra: null,
      costoEstimado: null,
      descripcion: "Cambio de rueda del portón corredera (quedó programado y no se marcó como hecho).",
    },
    {
      id: "pi-6",
      tipos: ["reparacion"],
      partes: ["letrero"],
      fechaInicio: sumarDias(hoy, 20),
      fechaTermino: sumarDias(hoy, 21),
      estado: "programada",
      ejecutor: "proveedor",
      proveedor: "Letreros Andes (ejemplo)",
      maestros: null,
      manoObra: null,
      costoEstimado: 300_000,
      descripcion: "Cambio de acrílico trizado del letrero.",
    },
  ];

  const documentos: DocumentoPortico[] = [
    doc("pd-1", "pi-1", "cotizacion", "C-118", hace(15), 1_450_000, "Incluía anticorrosivo."),
    doc("pd-2", "pi-1", "factura", "F-2231", hace(14), 1_380_000, "Se negoció un descuento."),
    doc("pd-3", "pi-2", "factura", "F-0874", hace(11, 1), 180_000, ""),
    doc("pd-4", "pi-3", "boleta", "B-55120", hace(7, 2), 25_000, "Detergente y escobillas."),
    doc("pd-5", "pi-5", "cotizacion", "C-031", sumarDias(hoy, -15), 240_000, ""),
  ];

  const fotos: FotoPortico[] = [
    foto("pf-1", "pi-1", "antes", "Pilares con óxido"),
    foto("pf-2", "pi-1", "antes", "Pintura descascarada"),
    foto("pf-3", "pi-1", "despues", "Estructura pintada"),
    foto("pf-4", "pi-3", "antes", "Letrero sucio"),
    foto("pf-5", "pi-3", "despues", "Letrero limpio"),
  ];

  return { portico, intervenciones, documentos, fotos };
}

function doc(
  id: string,
  intervencionId: string,
  tipo: DocumentoPortico["tipo"],
  numero: string,
  fecha: string,
  monto: number,
  nota: string,
): DocumentoPortico {
  return { id, intervencionId, tipo, numero, fecha, monto, nota, archivoNombre: `${numero}.pdf`, archivoUrl: null };
}

function foto(id: string, intervencionId: string, momento: MomentoFoto, titulo: string): FotoPortico {
  return { id, intervencionId, momento, src: fotoEjemplo(titulo, momento), nombre: titulo };
}
