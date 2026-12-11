/// <reference types="vite/client" />
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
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

    if (userLocation && !pickedLocation) {
      hasAutoCenteredRef.current = true;
    }

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: userLocation || pickedLocation ? USER_FOCUS_ZOOM : 14,
      zoomControl: false,
    });

    streetLayerRef.current = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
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
        .bindTooltip('Punto marcado para el reporte')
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
    if (onLocateUser) {
      pendingRecenterRef.current = true;
      onLocateUser();
    }
  };

  return (
    <div className="relative h-full w-full">
      <div ref={mapContainerRef} className={className} />
      {satellite && <MapTilerLogo />}
      {(userLocation || onLocateUser) && (
        <LocateButton onClick={handleWhereAmI} busy={locatingUser} />
      )}
    </div>
  );
}

export default OfflineMap;