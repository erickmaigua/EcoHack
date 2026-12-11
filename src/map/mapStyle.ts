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
  properties: { kind: FeatureKind; id: string; label: string } & Partial<PointStyle>;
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
    features.push(point(s.lat, s.lng, 'shelter', s.id, shelterLabel(s), shelterStyle(s)));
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

