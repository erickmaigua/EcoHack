import L from 'leaflet';
import { satelliteTileUrl, shouldAbandon } from './mapTiler';

/**
 * Capa híbrida de MapTiler para Leaflet. Pide cada tesela con fetch porque MapTiler
 * responde los errores (403, 429) con una imagen, que un <img> mostraría como válida.
 */
export function createSatelliteLayer(onFail: () => void): L.GridLayer {
  let failures = 0;
  let failed = false;
  const requests = new WeakMap<HTMLElement, AbortController>();

  const Layer = L.GridLayer.extend({
    createTile(coords: L.Coords, done: L.DoneCallback) {
      const img = document.createElement('img');
      img.alt = '';
      const controller = new AbortController();
      requests.set(img, controller);

      const report = (status?: number) => {
        failures += 1;
        if (!failed && shouldAbandon(status, failures)) {
          failed = true;
          onFail();
        }
      };

      fetch(satelliteTileUrl(coords.z, coords.x, coords.y), { signal: controller.signal })
        .then(async (res) => {
          if (!res.ok) {
            report(res.status);
            return done(new Error(`Tesela ${res.status}`), img);
          }
          const url = URL.createObjectURL(await res.blob());
          failures = 0;
          img.onload = () => {
            URL.revokeObjectURL(url);
            done(undefined, img);
          };
          img.src = url;
        })
        .catch((err: Error) => {
          if (controller.signal.aborted) return;
          report();
          done(err, img);
        });

      return img;
    },
  }) as new (options: L.GridLayerOptions) => L.GridLayer;

  const layer = new Layer({
    attribution:
      '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noreferrer">&copy; MapTiler</a> ' +
      '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">&copy; OpenStreetMap contributors</a>',
    maxZoom: 19,
  });
  layer.on('tileunload', (e) => requests.get((e as L.TileEvent).tile)?.abort());
  return layer;
}

