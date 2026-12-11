// Acceso a MapTiler y motivos para volver al mapa base.
// No guardar estas respuestas en caché: los términos de MapTiler no lo permiten.
export type MapMode = 'map' | 'satellite' | '3d';

const API = 'https://api.maptiler.com';
const key = () => (import.meta.env.VITE_MAPTILER_KEY ?? '').trim();
const withKey = (path: string, k = key()) => `${API}${path}?key=${encodeURIComponent(k)}`;

export const styleUrl = () => withKey('/maps/hybrid-v4/style.json');
export const terrainUrl = () => withKey('/tiles/terrain-rgb-v2/tiles.json');
/** Plantilla de teselas ráster de 256 px para Leaflet. */
export const satelliteTileUrl = (z: number, x: number, y: number) =>
  withKey(`/maps/hybrid-v4/256/${z}/${x}/${y}.jpg`);

export const REASONS = {
  noKey: 'Falta la clave de MapTiler. Se muestra el mapa normal.',
  offline: 'Sin internet. Se muestra el mapa normal.',
  noWebgl: 'Este equipo no admite la vista 3D (WebGL). Se muestra el mapa normal.',
  service: 'MapTiler no responde o rechazó la clave. Se muestra el mapa normal.',
  load: 'No se pudo cargar la vista 3D. Se muestra el mapa normal.',
};

export function hasWebGL(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

interface Env {
  key?: string;
  online?: boolean;
  webgl?: () => boolean;
  fetch?: typeof fetch;
}

/** Comprueba antes de cambiar de modo. Devuelve el aviso a mostrar, o null si se puede usar. */
export async function unavailableReason(
  mode: Exclude<MapMode, 'map'>,
  env: Env = {}
): Promise<string | null> {
  const k = env.key ?? key();
  if (!k) return REASONS.noKey;
  if (!(env.online ?? navigator.onLine)) return REASONS.offline;
  if (mode === '3d' && !(env.webgl ?? hasWebGL)()) return REASONS.noWebgl;

  const path = mode === '3d' ? '/maps/hybrid-v4/style.json' : '/maps/hybrid-v4/256/0/0/0.jpg';
  try {
    const res = await (env.fetch ?? fetch)(withKey(path, k), {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? null : REASONS.service;
  } catch {
    return REASONS.service;
  }
}

/**
 * Decide si un fallo durante el uso obliga a volver al mapa base.
 * Clave rechazada o cuota agotada: de inmediato. Red o servidor: tras varios seguidos.
 * Un 404 es solo una tesela sin datos.
 */
export function shouldAbandon(status: number | undefined, consecutive: number): boolean {
  if (status === 401 || status === 403 || status === 429) return true;
  if (status !== undefined && status > 0 && status < 500) return false;
  return consecutive >= 4;
}

