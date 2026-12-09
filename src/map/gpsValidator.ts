export interface Coordinates {
  lat: number;
  lng: number;
}

export function getCurrentDeviceLocation(highAccuracy = true): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('El dispositivo no soporta geolocalización GPS.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      (err) => {
        reject(new Error(`No se pudo obtener el GPS: ${err.message}`));
      },
      {
        enableHighAccuracy: highAccuracy,
        timeout: 10_000,
        maximumAge: 60_000,
      }
    );
  });
}