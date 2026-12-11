/// <reference types="vite/client" />
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Alert, RiskZone, ShelterWithServices } from '../types/domain';
import type { Coordinates } from './gpsValidator';
import { LocateButton, MapTilerLogo } from './MapOverlays';
import {
  DEFAULT_CENTER,
  USER_FOCUS_ZOOM,
  USER_LABEL,
  USER_STYLE,
  ZONE_FILL_OPACITY,
  ZONE_LINE_WIDTH,
  activeAlerts,
  alertLabel,
  alertStyle,
  shelterLabel,
  shelterStyle,
  zoneColor,
  zoneLabel,
  zonePointStyle,
} from './mapStyle';
import { createSatelliteLayer } from './satelliteLayer';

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
  /** Capa híbrida de MapTiler en lugar de OpenStreetMap. */
  satellite?: boolean;
  onSatelliteError?: () => void;
}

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
  satellite = false,
  onSatelliteError,
}: OfflineMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const dynamicLayerRef = useRef<L.LayerGroup | null>(null);
  const hasAutoCenteredRef = useRef(false);
  const pendingRecenterRef = useRef(false);
  const onPickRef = useRef(onPickLocation);
  onPickRef.current = onPickLocation;
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const onSatelliteErrorRef = useRef(onSatelliteError);
  onSatelliteErrorRef.current = onSatelliteError;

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

    streetLayerRef.current = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      crossOrigin: true,
    });

    streetLayerRef.current.on('tileerror', () => {
      if (!navigator.onLine) {
        setTilesUnavailable(true);
      }
    });

    streetLayerRef.current.on('tileload', () => {
      if (navigator.onLine) {
        setTilesUnavailable(false);
      }
    });

    streetLayerRef.current.addTo(map);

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
    const streets = streetLayerRef.current;
    if (!map || !streets || !satellite) return;

    const layer = createSatelliteLayer(() => onSatelliteErrorRef.current?.()).addTo(map);
    map.removeLayer(streets);
    return () => {
      // Si el mapa ya se desmontó, no hay nada que restaurar.
      if (mapInstanceRef.current !== map) return;
      map.removeLayer(layer);
      streets.addTo(map);
    };
  }, [satellite]);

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
      if (zone.geojson_polygon) {
        const geoLayer = L.geoJSON(
          zone.geojson_polygon as Parameters<typeof L.geoJSON>[0],
          {
            style: {
              color: zoneColor(zone.risk_level),
              weight: ZONE_LINE_WIDTH,
              fillOpacity: ZONE_FILL_OPACITY,
            },
          }
        );

        geoLayer.bindTooltip(zoneLabel(zone));
        geoLayer.on('click', () =>
          onSelectPin?.({ type: 'risk_zone', id: zone.id, data: zone })
        );
        geoLayer.addTo(layerGroup);
      } else if (typeof zone.lat === 'number' && typeof zone.lng === 'number') {
        const zoneMarker = L.circleMarker([zone.lat, zone.lng], zonePointStyle(zone));

        zoneMarker.bindTooltip(zoneLabel(zone));
        zoneMarker.on('click', () =>
          onSelectPin?.({ type: 'risk_zone', id: zone.id, data: zone })
        );
        zoneMarker.addTo(layerGroup);
      }
    });

    shelters.forEach((shelter) => {
      const marker = L.circleMarker([shelter.lat, shelter.lng], shelterStyle(shelter));

      marker.bindTooltip(shelterLabel(shelter));
      marker.on('click', () =>
        onSelectPin?.({ type: 'shelter', id: shelter.id, data: shelter })
      );
      marker.addTo(layerGroup);
    });

    activeAlerts(alerts).forEach((alert) => {
      const marker = L.circleMarker([alert.lat, alert.lng], alertStyle(alert));

      marker.bindTooltip(alertLabel(alert));
      marker.on('click', () =>
        onSelectPin?.({ type: 'alert', id: alert.id, data: alert })
      );
      marker.addTo(layerGroup);
    });

    if (userLocation) {
      L.circleMarker([userLocation.lat, userLocation.lng], USER_STYLE)
        .bindTooltip(USER_LABEL)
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

      {satellite && <MapTilerLogo />}
      {(userLocation || onLocateUser) && (
        <LocateButton onClick={handleWhereAmI} busy={locatingUser} />
      )}
    </div>
  );
}

export default OfflineMap;

