import type { Coordinates } from '../map/gpsValidator'

export type LocationMode = 'gps' | 'map'

export interface LocationPickerState {
  mode: LocationMode
  pickedCoords: Coordinates | null
}

export function createInitialLocationPickerState(): LocationPickerState {
  return { mode: 'gps', pickedCoords: null }
}

/** Al cambiar a modo mapa, mantiene el punto sin seleccionar hasta que la persona toque el mapa. */
export function switchLocationMode(
  state: LocationPickerState,
  nextMode: LocationMode,
): LocationPickerState {
  if (state.mode === nextMode) return state
  return {
    mode: nextMode,
    pickedCoords: nextMode === 'map' ? state.pickedCoords : null,
  }
}

export function pickMapLocation(
  state: LocationPickerState,
  coords: Coordinates,
): LocationPickerState {
  return { ...state, pickedCoords: coords }
}

export function validateLocationSelection(state: LocationPickerState): string | undefined {
  if (state.mode === 'map' && !state.pickedCoords) {
    return 'Toca el punto exacto de la emergencia en el mapa.'
  }
  return undefined
}

export function resolveEffectiveCoordinates(
  state: LocationPickerState,
  gpsCoords: Coordinates,
): Coordinates | null {
  if (state.mode === 'map') {
    return state.pickedCoords
  }
  return gpsCoords
}