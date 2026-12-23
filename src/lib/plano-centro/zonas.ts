/**
 * Plano del centro reutilizable: zonas rectangulares marcadas encima del plano simplificado.
 * Hoy lo usan los Jardines; mañana Recintos podrá agregar otra capa (por ejemplo, estacionamientos)
 * sin rehacer el plano. Reglas puras, sin pantalla.
 *
 * El dibujo de fondo (calles, sitios, bodegas y locales) es el mismo plano simplificado de Fachadas
 * (docs/diseno/fachadas/v2/plano/plano-bodetek-v2.svg), que se lee tal cual, sin cambiarlo.
 */

export const ANCHO_PLANO = 1594;
export const ALTO_PLANO = 945;

/**
 * Franja entre las construcciones y la calle Víctor Jara (vereda y jardines), que el plano simplificado de
 * Fachadas no tiene. Sale del plano completo (PLANO ACTUALIZADO DE BODETEK, abril 2025). Solo se dibuja en el
 * plano de Jardines: en ese plano la calle se dibuja más angosta, pegada al borde, para que la franja quepa.
 */
export const FRANJA_VICTOR_JARA = {
  calle: { x: 0, y: 50, ancho: 26, alto: 802 },
  franja: { x: 26, y: 50, ancho: 60, alto: 802 },
  /** Entrada N°26 (entre las bodegas 2A/2B y los locales). */
  entradaN26: { x: 80, y: 500 },
} as const;

/** Lo más chico que puede quedar una zona (en unidades del plano). */
export const LADO_MINIMO = 8;

export type RectPlano = { x: number; y: number; ancho: number; alto: number };

const redondear = (n: number) => Math.round(n * 10) / 10;

/** Rectángulo entre dos puntos (en cualquier dirección), dentro del plano. */
export function rectEntre(a: { x: number; y: number }, b: { x: number; y: number }): RectPlano {
  const x1 = limitar(Math.min(a.x, b.x), 0, ANCHO_PLANO);
  const y1 = limitar(Math.min(a.y, b.y), 0, ALTO_PLANO);
  const x2 = limitar(Math.max(a.x, b.x), 0, ANCHO_PLANO);
  const y2 = limitar(Math.max(a.y, b.y), 0, ALTO_PLANO);
  return { x: redondear(x1), y: redondear(y1), ancho: redondear(x2 - x1), alto: redondear(y2 - y1) };
}

/** Sirve como zona si no es una rayita (por ejemplo, un clic sin arrastrar). */
export function rectValido(r: RectPlano | null): r is RectPlano {
  return !!r && r.ancho >= LADO_MINIMO && r.alto >= LADO_MINIMO;
}

/** Mueve la zona sin que se salga del plano. */
export function moverRect(r: RectPlano, dx: number, dy: number): RectPlano {
  return {
    x: redondear(limitar(r.x + dx, 0, ANCHO_PLANO - r.ancho)),
    y: redondear(limitar(r.y + dy, 0, ALTO_PLANO - r.alto)),
    ancho: r.ancho,
    alto: r.alto,
  };
}

/** Cambia el tamaño arrastrando la esquina de abajo a la derecha (mínimo LADO_MINIMO). */
export function redimensionarRect(r: RectPlano, dx: number, dy: number): RectPlano {
  return {
    x: r.x,
    y: r.y,
    ancho: redondear(limitar(r.ancho + dx, LADO_MINIMO, ANCHO_PLANO - r.x)),
    alto: redondear(limitar(r.alto + dy, LADO_MINIMO, ALTO_PLANO - r.y)),
  };
}

export function centroRect(r: RectPlano): { x: number; y: number } {
  return { x: r.x + r.ancho / 2, y: r.y + r.alto / 2 };
}

function limitar(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), Math.max(min, max));
}

/** Las 2 franjas de "Área verde" del frente de Pérez Zujovic (como en el plano de abril 2025). */
export const JARDINES_INICIALES: { codigo: string; nombre: string; ubicacion: string; forma: RectPlano }[] = [
  {
    codigo: "J-01",
    nombre: "Área verde frente (lado Víctor Jara)",
    ubicacion: "Frente a Av. Pérez Zujovic, lado calle Víctor Jara",
    forma: { x: 74, y: 815, ancho: 760, alto: 34 },
  },
  {
    codigo: "J-02",
    nombre: "Área verde frente (lado Huasco)",
    ubicacion: "Frente a Av. Pérez Zujovic, lado calle Huasco",
    forma: { x: 960, y: 815, ancho: 524, alto: 34 },
  },
];
