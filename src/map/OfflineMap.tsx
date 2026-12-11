/// <reference types="vite/client" />
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { ShelterWithServices, Alert, RiskZone } from '../types/domain';
import type { Coordinates } from './gpsValidator';

export interface MapPin {
  type: 'shelter' | 'alert' | 'risk_zone';
  id: string;
  data?: ShelterWithServices | Alert | RiskZone;
}

export type SelectedMapPin = MapPin;

interface OfflineMapProps {
  shelters?: ShelterWithServices[];
  alerts?: Alert[];
  riskZones?: RiskZone[];
  userLocation: Coordinates | null;
  onSelectPin?: (pin: MapPin) => void;
  pickedLocation?: Coordinates | null;
  onPickLocation?: (coords: Coordinates) => void;
  className?: string;
}

const DEFAULT_CENTER: [number, number] = [-0.2532, -79.1754];

export function OfflineMap({
  shelters = [],
  alerts = [],
  riskZones = [],
  userLocation,
  onSelectPin,
  pickedLocation,
  onPickLocation,
  className = 'w-full h-full min-h-[400px] bg-slate-900 z-0',
}: OfflineMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const dynamicLayerRef = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPickLocation);
  onPickRef.current = onPickLocation;

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    if ('caches' in window) {
      void caches.delete('osm-map-tiles');
    }

    const initialCenter: [number, number] = pickedLocation
      ? [pickedLocation.lat, pickedLocation.lng]
      : userLocation
        ? [userLocation.lat, userLocation.lng]
        : DEFAULT_CENTER;

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: 14,
      zoomControl: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      crossOrigin: true,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      onPickRef.current?.({
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
    });

    dynamicLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = dynamicLayerRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    riskZones.forEach((zone) => {
      const color =
        zone.risk_level === 3 ? '#ef4444' : zone.risk_level === 2 ? '#f97316' : '#eab308';

      if (zone.geojson_polygon) {
        const geoLayer = L.geoJSON(
          zone.geojson_polygon as Parameters<typeof L.geoJSON>[0],
          {
            style: {
              color,
              weight: 2,
              fillOpacity: 0.25,
            },
          }
        );

        geoLayer.bindTooltip(`${zone.zone_name} (${zone.hazard_type})`);
        geoLayer.on('click', () =>
          onSelectPin?.({ type: 'risk_zone', id: zone.id, data: zone })
        );
        geoLayer.addTo(layerGroup);
      } else if (typeof zone.lat === 'number' && typeof zone.lng === 'number') {
        const zoneMarker = L.circleMarker([zone.lat, zone.lng], {
          radius: 10,
          color: '#1e293b',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.9,
        });

        zoneMarker.bindTooltip(`${zone.zone_name} (${zone.hazard_type})`);
        zoneMarker.on('click', () =>
          onSelectPin?.({ type: 'risk_zone', id: zone.id, data: zone })
        );
        zoneMarker.addTo(layerGroup);
      }
    });

    shelters.forEach((shelter) => {
      const color =
        shelter.status === 'open'
          ? '#22c55e'
          : shelter.status === 'full'
            ? '#f59e0b'
            : '#6b7280';

      const marker = L.circleMarker([shelter.lat, shelter.lng], {
        radius: 10,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      marker.bindTooltip(
        `${shelter.title} (${shelter.occupied_spots}/${shelter.total_capacity})`
      );
      marker.on('click', () =>
        onSelectPin?.({ type: 'shelter', id: shelter.id, data: shelter })
      );
      marker.addTo(layerGroup);
    });

    alerts
      .filter((a) => a.status !== 'resolved')
      .forEach((alert) => {
        const isOfficial = alert.origin_type === 'official';
        const marker = L.circleMarker([alert.lat, alert.lng], {
          radius: isOfficial ? 12 : 9,
          color: isOfficial ? '#fef08a' : '#000000',
          weight: 2,
          fillColor: alert.severity === 3 ? '#dc2626' : '#f97316',
          fillOpacity: 0.95,
        });

        marker.bindTooltip(`${isOfficial ? '[OFICIAL] ' : ''}${alert.message}`);
        marker.on('click', () =>
          onSelectPin?.({ type: 'alert', id: alert.id, data: alert })
        );
        marker.addTo(layerGroup);
      });

    if (userLocation) {
      L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: '#3b82f6',
        fillOpacity: 1,
      })
        .bindTooltip('Tu ubicación')
        .addTo(layerGroup);
    }

    if (pickedLocation) {
      L.circleMarker([pickedLocation.lat, pickedLocation.lng], {
        radius: 11,
        color: '#ffffff',
        weight: 3,
        fillColor: '#dc2626',
        fillOpacity: 1,
      })
        .bindTooltip('Punto marcado para el reporte')
        .addTo(layerGroup);
    }
  }, [shelters, alerts, riskZones, userLocation, pickedLocation, onSelectPin]);

  return <div ref={mapContainerRef} className={className} />;
}

export default OfflineMap;