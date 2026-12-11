/// <reference types="vite/client" />
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Alert, RiskZone, ShelterWithServices } from '../types/domain';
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
  /** Ubicación real del usuario (GPS o última conocida). Si es null, no se muestra pin falso. */
  userLocation: Coordinates | null;
  onLocateUser?: () => void;
  locatingUser?: boolean;
  onSelectPin?: (pin: MapPin) => void;
  pickedLocation?: Coordinates | null;
  onPickLocation?: (coords: Coordinates) => void;
  className?: string;
}

const DEFAULT_CENTER: [number, number] = [-0.2532, -79.1754];
const USER_FOCUS_ZOOM = 16;
const ECUADOR_MAX_BOUNDS: L.LatLngBoundsExpression = [
  [-6.5, -93.0],
  [2.5, -74.0],
];

export function OfflineMap({
  shelters = [],
  alerts = [],
  riskZones = [],
  userLocation,
  onLocateUser,
  locatingUser = false,
  onSelectPin,
  pickedLocation,
  onPickLocation,
  className = 'w-full h-full min-h-[400px] bg-slate-900 z-0',
}: OfflineMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const dynamicLayerRef = useRef<L.LayerGroup | null>(null);
  const hasAutoCenteredRef = useRef(false);
  const pendingRecenterRef = useRef(false);
  const onPickRef = useRef(onPickLocation);
  onPickRef.current = onPickLocation;

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [tilesUnavailable, setTilesUnavailable] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setTilesUnavailable(false);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setTilesUnavailable(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initialCenter: [number, number] = pickedLocation
      ? [pickedLocation.lat, pickedLocation.lng]
      : userLocation
        ? [userLocation.lat, userLocation.lng]
        : DEFAULT_CENTER;

    if (userLocation && !pickedLocation) {
      hasAutoCenteredRef.current = true;
    }

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: userLocation || pickedLocation ? USER_FOCUS_ZOOM : 14,
      minZoom: 6,
      maxZoom: 19,
      maxBounds: ECUADOR_MAX_BOUNDS,
      maxBoundsViscosity: 0.85,
      zoomControl: false,
    });

    const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      crossOrigin: true,
    });

    tileLayer.on('tileerror', () => {
      if (!navigator.onLine) {
        setTilesUnavailable(true);
      }
    });

    tileLayer.on('tileload', () => {
      if (navigator.onLine) {
        setTilesUnavailable(false);
      }
    });

    tileLayer.addTo(map);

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

  // Centra y acerca automáticamente en cuanto el GPS real entrega la posición o al pulsar "Dónde estoy"
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !userLocation) return;

    if (pendingRecenterRef.current) {
      map.flyTo([userLocation.lat, userLocation.lng], Math.max(map.getZoom(), USER_FOCUS_ZOOM), {
        duration: 0.6,
      });
      pendingRecenterRef.current = false;
      hasAutoCenteredRef.current = true;
      return;
    }

    if (!hasAutoCenteredRef.current && !pickedLocation) {
      map.flyTo([userLocation.lat, userLocation.lng], USER_FOCUS_ZOOM, { duration: 0.6 });
      hasAutoCenteredRef.current = true;
    }
  }, [userLocation, pickedLocation]);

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
        radius: 8,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#2563eb',
        fillOpacity: 1,
      })
        .bindTooltip('Tu ubicación actual')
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
        .bindTooltip('Punto marcado')
        .addTo(layerGroup);
    }
  }, [shelters, alerts, riskZones, userLocation, pickedLocation, onSelectPin]);

  const handleWhereAmI = () => {
    const map = mapInstanceRef.current;
    if (map && userLocation) {
      map.flyTo([userLocation.lat, userLocation.lng], Math.max(map.getZoom(), USER_FOCUS_ZOOM), {
        duration: 0.6,
      });
    }
    pendingRecenterRef.current = true;
    onLocateUser?.();
  };

  const showOfflineOverlay = !isOnline || tilesUnavailable;

  return (
    <div className="relative h-full w-full">
      <div
        ref={mapContainerRef}
        className={className}
        style={
          showOfflineOverlay
            ? {
                backgroundColor: '#0f172a',
                backgroundImage:
                  'linear-gradient(to right, rgba(148, 163, 184, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
                backgroundSize: '32px 32px',
              }
            : undefined
        }
      />

      {showOfflineOverlay && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute top-3 left-3 z-[500] flex max-w-[calc(100%-9.5rem)] items-center gap-2 rounded-full bg-slate-900/90 px-3 py-1.5 text-[12px] font-bold text-amber-200 shadow-md ring-1 ring-amber-400/40"
        >
          <WifiOff size={14} className="shrink-0 text-amber-400" aria-hidden />
          <span className="truncate">Sin internet · GPS y puntos locales activos</span>
        </div>
      )}

      {(userLocation || onLocateUser) && (
        <button
          type="button"
          onClick={handleWhereAmI}
          disabled={locatingUser}
          aria-label="Centrar el mapa en mi ubicación actual"
          className="absolute top-3 right-3 z-[500] inline-flex min-h-11 items-center gap-2 rounded-full bg-superficie px-3.5 py-2 text-[14px] font-bold text-tinta shadow-md ring-1 ring-linea hover:bg-superficie-2 disabled:opacity-70"
        >
          <LocateFixed size={18} aria-hidden className="text-principal" />
          <span>{locatingUser ? 'Ubicando…' : 'Dónde estoy'}</span>
        </button>
      )}
    </div>
  );
}

export default OfflineMap;