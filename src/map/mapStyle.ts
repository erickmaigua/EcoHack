// Colores, textos y filtros de los datos del mapa. Los comparten Leaflet (OfflineMap)
// y la vista 3D (Map3D) para que ambos muestren lo mismo.
import type { Alert, RiskZone, ShelterWithServices } from '../types/domain';
import type { Coordinates } from './gpsValidator';

export const DEFAULT_CENTER: [number, number] = [-0.2532, -79.1754];
export const USER_FOCUS_ZOOM = 16;

/** Radio y borde como en Leaflet: el borde queda centrado sobre el radio. */
export interface PointStyle {
  radius: number;
  color: string;
  weight: number;
  fillColor: string;
  fillOpacity: number;
}

export const ZONE_FILL_OPACITY = 0.25;
export const ZONE_LINE_WIDTH = 2;

export const zoneColor = (level: RiskZone['risk_level']) =>
  level === 3 ? '#ef4444' : level === 2 ? '#f97316' : '#eab308';

export const zonePointStyle = (zone: RiskZone): PointStyle => ({
  radius: 10,
  color: '#1e293b',
  weight: 2,
  fillColor: zoneColor(zone.risk_level),
  fillOpacity: 0.9,
});

export const shelterStyle = (shelter: ShelterWithServices): PointStyle => ({
  radius: 10,
  color: '#ffffff',
  weight: 2,
  fillColor:
    shelter.status === 'open' ? '#22c55e' : shelter.status === 'full' ? '#f59e0b' : '#6b7280',
  fillOpacity: 0.95,
});

const SHELTER_ROOF = {
  open: ['#16a34a', '#166534'],
  full: ['#f59e0b', '#b45309'],
  closed: ['#9ca3af', '#4b5563'],
} as const;

export const SHELTER_STATUSES = ['open', 'full', 'closed'] as const;
export const SHELTER_FIGURES = [
  'house',
  'apartment',
  'community_center',
  'school',
  'university',
  'coliseum',
  'stadium',
] as const;
export type ShelterFigure = (typeof SHELTER_FIGURES)[number];

const figureOf = (type?: string | null): ShelterFigure =>
  (SHELTER_FIGURES as readonly string[]).includes(type ?? '') ? (type as ShelterFigure) : 'house';

export const shelterIconName = (status: string, type?: string | null) =>
  `albergue-${figureOf(type)}-${status in SHELTER_ROOF ? status : 'closed'}`;

const W = '#fff';
const WALL_L = '#f1dcb0';
const WALL_R = '#d9bf8a';
const WINDOW = '#8ec5e8';
const poly = (pts: string, fill: string, sw = 1.6) =>
  `<polygon points="${pts}" fill="${fill}" stroke="${W}" stroke-width="${sw}" stroke-linejoin="round"/>`;
/** Ventana en la pared izquierda (l) o derecha (r) de un bloque isométrico. */
const win = (side: 'l' | 'r', x: number, y: number) => {
  const k = side === 'l' ? 0.5 : -0.5;
  const y2 = y + k * 4;
  return `<polygon points="${x},${y} ${x + 4},${y2} ${x + 4},${y2 + 4} ${x},${y + 4}" fill="${WINDOW}"/>`;
};

/** Figura 3D isométrica según el tipo de inmueble; el color del techo indica el estado. */
function figureBody(type: ShelterFigure, a: string, b: string): string {
  switch (type) {
    case 'apartment':
      return (
        poly('12,22 12,43 26,50 26,29', WALL_L) +
        poly('26,29 26,50 40,43 40,22', WALL_R) +
        poly('12,22 26,15 40,22 26,29', a) +
        [31, 38, 45].map((y) => win('l', 15, y - 4) + win('r', 31, y - 4 - 2)).join('') +
        [31, 38, 45].map((y) => win('l', 20, y - 2) + win('r', 36, y - 6)).join('')
      );
    case 'community_center':
      return (
        poly('9,31 9,44 26,52 26,39', WALL_L) +
        poly('26,39 26,52 43,44 43,31', WALL_R) +
        poly('5,31 26,40 26,15', a) +
        poly('26,40 47,31 26,15', b) +
        `<path d="M26 3v11M22 7h8" stroke="${W}" stroke-width="2.6" stroke-linecap="round"/>` +
        poly('14,40 20,43 20,50 14,47', '#7c5a2b', 1.2)
      );
    case 'school':
      return (
        poly('6,31 6,43 26,52 26,40', WALL_L) +
        poly('26,40 26,52 46,43 46,31', WALL_R) +
        poly('6,31 26,22 46,31 26,40', a) +
        win('l', 10, 37) + win('l', 17, 40.5) + win('r', 31, 41.5) + win('r', 38, 38) +
        `<path d="M26 22V6" stroke="${W}" stroke-width="2" stroke-linecap="round"/>` +
        poly('26,6 37,9.5 26,13', b, 1)
      );
    case 'university':
      return (
        poly('6,32 6,44 26,53 26,41', WALL_L) +
        poly('26,41 26,53 46,44 46,32', WALL_R) +
        poly('6,32 26,23 46,32 26,41', a) +
        `<path d="M12 37v8M17 39.5v8M35 41v8M40 38.5v8" stroke="${W}" stroke-width="1.6" stroke-linecap="round"/>` +
        `<path d="M17 28a9 8 0 0 1 18 0z" fill="${b}" stroke="${W}" stroke-width="1.6" stroke-linejoin="round"/>` +
        `<path d="M26 19V12" stroke="${W}" stroke-width="2" stroke-linecap="round"/>`
      );
    case 'coliseum':
      return (
        `<ellipse cx="26" cy="43" rx="22" ry="10.5" fill="${WALL_R}" stroke="${W}" stroke-width="1.6"/>` +
        `<ellipse cx="26" cy="37" rx="22" ry="10.5" fill="${a}" stroke="${W}" stroke-width="1.6"/>` +
        `<ellipse cx="26" cy="37" rx="14.5" ry="6.5" fill="${b}"/>` +
        `<ellipse cx="26" cy="37" rx="8" ry="3.4" fill="${WALL_L}"/>`
      );
    case 'stadium':
      return (
        `<ellipse cx="26" cy="43" rx="22" ry="10.5" fill="${WALL_R}" stroke="${W}" stroke-width="1.6"/>` +
        `<ellipse cx="26" cy="37" rx="22" ry="10.5" fill="${a}" stroke="${W}" stroke-width="1.6"/>` +
        `<ellipse cx="26" cy="37" rx="15" ry="7" fill="#4ade80" stroke="${W}" stroke-width="1"/>` +
        `<path d="M26 30v14M16 37h20" stroke="${W}" stroke-width=".9" opacity=".9"/>` +
        `<path d="M6 32V14M46 32V14" stroke="${W}" stroke-width="2" stroke-linecap="round"/>` +
        `<rect x="3" y="9" width="7" height="5" rx="1" fill="#fde047" stroke="${W}" stroke-width="1"/>` +
        `<rect x="42" y="9" width="7" height="5" rx="1" fill="#fde047" stroke="${W}" stroke-width="1"/>`
      );
    default:
      return (
        poly('9,29 26,37.5 26,52 9,43.5', WALL_L) +
        poly('26,37.5 43,29 43,43.5 26,52', WALL_R) +
        poly('5,29 26,38.5 26,9', a) +
        poly('26,38.5 47,29 26,9', b) +
        `<polygon points="14,38 20,41 20,48 14,45" fill="#7c5a2b"/>` +
        `<polygon points="32,41 38,38 38,43 32,46" fill="${WINDOW}" stroke="${W}" stroke-width="1"/>`
      );
  }
}

export function shelterSvg(status: string, width = 52, height = 58, type?: string | null): string {
  const [a, b] = SHELTER_ROOF[status as keyof typeof SHELTER_ROOF] ?? SHELTER_ROOF.closed;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 52 58" aria-hidden="true">
    <ellipse cx="27" cy="53" rx="20" ry="5.5" fill="rgba(0,0,0,.30)"/>
    <ellipse cx="26" cy="51" rx="17" ry="5" fill="${a}" opacity=".35"/>
    ${figureBody(figureOf(type), a, b)}
  </svg>`;
}

export const alertStyle = (alert: Alert): PointStyle => {
  const isOfficial = alert.origin_type === 'official';
  return {
    radius: isOfficial ? 12 : 9,
    color: isOfficial ? '#fef08a' : '#000000',
    weight: 2,
    fillColor: alert.severity === 3 ? '#dc2626' : '#f97316',
    fillOpacity: 0.95,
  };
};

export const USER_STYLE: PointStyle = {
  radius: 8,
  color: '#ffffff',
  weight: 2.5,
  fillColor: '#2563eb',
  fillOpacity: 1,
};
export const USER_LABEL = 'Tu ubicación actual';

export const zoneLabel = (zone: RiskZone) => `${zone.zone_name} (${zone.hazard_type})`;
export const shelterLabel = (s: ShelterWithServices) =>
  `${s.title} (${s.occupied_spots}/${s.total_capacity})`;
export const alertLabel = (a: Alert) =>
  `${a.origin_type === 'official' ? '[OFICIAL] ' : ''}${a.message}`;

export const activeAlerts = (alerts: Alert[]) => alerts.filter((a) => a.status !== 'resolved');

export interface MapData {
  shelters: ShelterWithServices[];
  alerts: Alert[];
  riskZones: RiskZone[];
  userLocation: Coordinates | null;
}

export type FeatureKind = 'risk_zone' | 'shelter' | 'alert' | 'user';

interface Feature {
  type: 'Feature';
  geometry: { type: string; coordinates?: unknown; geometries?: unknown };
  properties: { kind: FeatureKind; id: string; label: string; status?: string; figure?: string } & Partial<PointStyle>;
}

/** Acepta Geometry, Feature o FeatureCollection, igual que L.geoJSON. */
function geometries(geojson: unknown): Feature['geometry'][] {
  if (!geojson || typeof geojson !== 'object') return [];
  const g = geojson as { type?: string; features?: unknown[]; geometry?: unknown };
  if (g.type === 'FeatureCollection') return (g.features ?? []).flatMap(geometries);
  if (g.type === 'Feature') return geometries(g.geometry);
  return g.type ? [g as Feature['geometry']] : [];
}

const point = (
  lat: number,
  lng: number,
  kind: FeatureKind,
  id: string,
  label: string,
  style: PointStyle
): Feature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lng, lat] },
  properties: { kind, id, label, ...style },
});

/** GeoJSON para la vista 3D, en el mismo orden de dibujo que Leaflet. */
export function buildFeatureCollection({ shelters, alerts, riskZones, userLocation }: MapData) {
  const features: Feature[] = [];

  for (const zone of riskZones) {
    if (zone.geojson_polygon) {
      for (const geometry of geometries(zone.geojson_polygon)) {
        features.push({
          type: 'Feature',
          geometry,
          properties: {
            kind: 'risk_zone',
            id: zone.id,
            label: zoneLabel(zone),
            color: zoneColor(zone.risk_level),
          },
        });
      }
    } else if (typeof zone.lat === 'number' && typeof zone.lng === 'number') {
      features.push(
        point(zone.lat, zone.lng, 'risk_zone', zone.id, zoneLabel(zone), zonePointStyle(zone))
      );
    }
  }
  for (const s of shelters) {
    const feature = point(s.lat, s.lng, 'shelter', s.id, shelterLabel(s), shelterStyle(s));
    feature.properties.status = s.status;
    feature.properties.figure = s.shelter_type ?? 'house';
    features.push(feature);
  }
  for (const a of activeAlerts(alerts)) {
    features.push(point(a.lat, a.lng, 'alert', a.id, alertLabel(a), alertStyle(a)));
  }
  if (userLocation) {
    features.push(
      point(userLocation.lat, userLocation.lng, 'user', 'user', USER_LABEL, USER_STYLE)
    );
  }

  return { type: 'FeatureCollection' as const, features };
}

