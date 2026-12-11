// Tipos de inmueble y su capacidad máxima. Es la única definición en la app;
// el CHECK de supabase/migrations/20261211_tipo_de_inmueble.sql debe coincidir
// (lo verifica src/types/__tests__/shelterTypes.test.ts).
export const SHELTER_TYPES = {
  apartment: { label: 'Departamento', max: 6 },
  house: { label: 'Casa', max: 10 },
  community_center: { label: 'Iglesia o casa comunal', max: 150 },
  school: { label: 'Escuela o colegio', max: 500 },
  university: { label: 'Universidad', max: 10000 },
  coliseum: { label: 'Coliseo', max: 2000 },
  stadium: { label: 'Estadio', max: 10000 },
} as const;

export type ShelterType = keyof typeof SHELTER_TYPES;

export function isShelterType(value: unknown): value is ShelterType {
  return typeof value === 'string' && Object.hasOwn(SHELTER_TYPES, value);
}

/** Valida una capacidad numérica. Sin tipo elegido no se comprueba el máximo. */
export function capacityError(value: unknown, type?: ShelterType): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'La capacidad debe ser un número entero.';
  }
  if (value < 0) return 'La capacidad no puede ser negativa.';
  if (!Number.isInteger(value)) return 'La capacidad debe ser un número entero, sin decimales.';
  if (value < 1) return 'La capacidad debe ser de al menos 1 persona.';
  if (type && value > SHELTER_TYPES[type].max) {
    return `El máximo para ${SHELTER_TYPES[type].label.toLowerCase()} es de ${SHELTER_TYPES[type].max} personas.`;
  }
  return null;
}

/** Valida lo escrito en el formulario, antes de convertirlo a número. */
export function capacityTextError(raw: string, type?: ShelterType): string | null {
  const text = raw.trim();
  if (!text) return 'Indica cuántas personas caben.';
  if (/^[+-]?(\d+([.,]\d*)?|[.,]\d+)e[+-]?\d+$/i.test(text)) {
    return 'No uses notación científica (como 1e5). Escribe el número completo.';
  }
  if (/^-\d*[.,]?\d+$/.test(text)) return 'La capacidad no puede ser negativa.';
  if (/^(\d+[.,]\d*|[.,]\d+)$/.test(text)) {
    return 'La capacidad debe ser un número entero, sin decimales.';
  }
  if (!/^\d+$/.test(text)) return 'Escribe solo números, sin letras ni símbolos.';
  return capacityError(Number(text), type);
}
