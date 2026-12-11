// Vista 3D (satélite + relieve). Se carga con import() solo al elegirla.
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { LocateButton, MapTilerLogo } from './MapOverlays';
import type { MapPin } from './OfflineMap';
import {
  DEFAULT_CENTER,
  USER_FOCUS_ZOOM,
  ZONE_FILL_OPACITY,
  ZONE_LINE_WIDTH,
  buildFeatureCollection,
  type FeatureKind,
  SHELTER_FIGURES,
  SHELTER_STATUSES,
  shelterIconName,
  shelterSvg,
  type MapData,
} from './mapStyle';
import { REASONS, shouldAbandon, styleUrl, terrainUrl } from './mapTiler';

maplibregl.setWorkerUrl(workerUrl);

const LAYER_IDS = ['idirion-zones-fill', 'idirion-zones-line', 'idirion-points', 'idirion-shelters'];
const LOAD_TIMEOUT_MS = 20_000;

interface Props extends MapData {
  onLocateUser?: () => void;
  locatingUser?: boolean;
  onSelectPin?: (pin: MapPin) => void;
  onFail: (reason: string) => void;
}

/** Registra los íconos 3D de albergue (uno por estado) como imágenes del mapa. */
function addShelterImages(map: maplibregl.Map) {
  const [w, h] = [104, 116]; // el doble del tamaño en pantalla, para que se vea nítido
  for (const figure of SHELTER_FIGURES) for (const status of SHELTER_STATUSES) {
    const img = new Image(w, h);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const name = shelterIconName(status, figure);
      if (!map.hasImage(name)) map.addImage(name, ctx.getImageData(0, 0, w, h), { pixelRatio: 2 });
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(shelterSvg(status, w, h, figure))}`;
  }
}

function addDataLayers(map: maplibregl.Map) {
  addShelterImages(map);
  map.addSource('idirion', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  const isPoint: maplibregl.FilterSpecification = ['==', ['geometry-type'], 'Point'];
  const isArea: maplibregl.FilterSpecification = ['!=', ['geometry-type'], 'Point'];
  map.addLayer({
    id: LAYER_IDS[0]!,
    type: 'fill',
    source: 'idirion',
    filter: ['==', ['geometry-type'], 'Polygon'],
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ZONE_FILL_OPACITY },
  });
  map.addLayer({
    id: LAYER_IDS[1]!,
    type: 'line',
    source: 'idirion',
    filter: isArea,
    paint: { 'line-color': ['get', 'color'], 'line-width': ZONE_LINE_WIDTH },
  });
  map.addLayer({
    id: LAYER_IDS[2]!,
    type: 'circle',
    source: 'idirion',
    filter: ['all', isPoint, ['!=', ['get', 'kind'], 'shelter']],
    paint: {
      // MapLibre dibuja el borde por fuera del radio; Leaflet, centrado.
      'circle-radius': ['-', ['get', 'radius'], ['/', ['get', 'weight'], 2]],
      'circle-color': ['get', 'fillColor'],
      'circle-opacity': ['get', 'fillOpacity'],
      'circle-stroke-color': ['get', 'color'],
      'circle-stroke-width': ['get', 'weight'],
    },
  });
  map.addLayer({
    id: LAYER_IDS[3]!,
    type: 'symbol',
    source: 'idirion',
    filter: ['all', isPoint, ['==', ['get', 'kind'], 'shelter']],
    layout: {
      'icon-image': ['concat', 'albergue-', ['get', 'figure'], '-', ['get', 'status']],
      'icon-anchor': 'bottom',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-pitch-alignment': 'viewport',
    },
  });
}

export default function Map3D({
  shelters,
  alerts,
  riskZones,
  userLocation,
  onLocateUser,
  locatingUser = false,
  onSelectPin,
  onFail,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const centeredRef = useRef(!!userLocation);
  const pendingRecenterRef = useRef(false);
  const [ready, setReady] = useState(false);
  // Los manejadores del mapa se registran una vez y leen aquí los datos actuales.
  const latest = useRef({ shelters, alerts, riskZones, onSelectPin, onFail });
  latest.current = { shelters, alerts, riskZones, onSelectPin, onFail };

  useEffect(() => {
    if (!containerRef.current) return;
    let failures = 0;
    let failed = false;
    let loaded = false;
    const fail = (reason: string) => {
      if (failed) return;
      failed = true;
      latest.current.onFail(reason);
    };

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: styleUrl(),
        center: userLocation
          ? [userLocation.lng, userLocation.lat]
          : [DEFAULT_CENTER[1], DEFAULT_CENTER[0]],
        zoom: userLocation ? USER_FOCUS_ZOOM - 1 : 13,
        pitch: 60,
        bearing: -20,
        maxPitch: 75,
        attributionControl: false,
      });
    } catch {
      fail(REASONS.noWebgl);
      return;
    }
    mapRef.current = map;
    // A la izquierda: el botón SOS ocupa la esquina inferior derecha.
    map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-left');
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-left');
    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
      className: 'text-[#10231F]',
    });

    const timeout = window.setTimeout(() => fail(REASONS.load), LOAD_TIMEOUT_MS);

    map.on('error', (e) => {
      const status = (e.error as { status?: number } | undefined)?.status;
      failures += 1;
      // Antes de cargar, un fallo de red o del servidor deja el mapa en blanco.
      if (shouldAbandon(status, loaded ? failures : 4)) fail(REASONS.service);
    });
    map.on('sourcedata', (e) => {
      if (e.tile) failures = 0;
    });
    map.on('webglcontextlost', () => fail(REASONS.load));

    map.on('load', () => {
      loaded = true;
      window.clearTimeout(timeout);
      map.addSource('terrain', { type: 'raster-dem', url: terrainUrl() });
      map.setTerrain({ source: 'terrain', exaggeration: 1.3 });
      addDataLayers(map);
      setReady(true);
    });

    // Elemento superior bajo el dedo o el puntero.
    const featureAt = ({ x, y }: { x: number; y: number }) =>
      map.getLayer(LAYER_IDS[0]!)
        ? map.queryRenderedFeatures(
            [
              [x - 6, y - 6],
              [x + 6, y + 6],
            ],
            { layers: LAYER_IDS }
          )[0]
        : undefined;

    const showLabel = (lngLat: maplibregl.LngLat, label: string) =>
      popup.setLngLat(lngLat).setText(label).addTo(map);

    map.on('mousemove', (e) => {
      const feature = featureAt(e.point);
      map.getCanvas().style.cursor = feature ? 'pointer' : '';
      if (feature) showLabel(e.lngLat, String(feature.properties.label));
      else popup.remove();
    });

    map.on('click', (e) => {
      const feature = featureAt(e.point);
      if (!feature) return void popup.remove();
      const { kind, id, label } = feature.properties as {
        kind: FeatureKind;
        id: string;
        label: string;
      };
      showLabel(e.lngLat, label);
      if (kind === 'user') return;
      const source = {
        shelter: latest.current.shelters,
        alert: latest.current.alerts,
        risk_zone: latest.current.riskZones,
      }[kind];
      latest.current.onSelectPin?.({ type: kind, id, data: source.find((x) => x.id === id) });
    });

    return () => {
      window.clearTimeout(timeout);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const source = mapRef.current?.getSource('idirion') as maplibregl.GeoJSONSource | undefined;
    source?.setData(
      buildFeatureCollection({ shelters, alerts, riskZones, userLocation }) as Parameters<
        maplibregl.GeoJSONSource['setData']
      >[0]
    );
  }, [ready, shelters, alerts, riskZones, userLocation]);

  const flyTo = (lat: number, lng: number) => {
    const map = mapRef.current;
    map?.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), USER_FOCUS_ZOOM), duration: 600 });
  };

  useEffect(() => {
    if (!userLocation) return;
    if (pendingRecenterRef.current || !centeredRef.current) {
      flyTo(userLocation.lat, userLocation.lng);
      pendingRecenterRef.current = false;
      centeredRef.current = true;
    }
  }, [userLocation]);

  const handleWhereAmI = () => {
    if (userLocation) flyTo(userLocation.lat, userLocation.lng);
    if (onLocateUser) {
      pendingRecenterRef.current = true;
      onLocateUser();
    }
  };

  return (
    <div className="relative z-0 h-full w-full">
      <div ref={containerRef} className="h-full w-full bg-slate-900" />
      <MapTilerLogo className="bottom-12" />
      {(userLocation || onLocateUser) && (
        <LocateButton onClick={handleWhereAmI} busy={locatingUser} />
      )}
    </div>
  );
}

