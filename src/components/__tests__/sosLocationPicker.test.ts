import { describe, expect, it } from 'vitest'
import {
  createInitialLocationPickerState,
  pickMapLocation,
  resolveEffectiveCoordinates,
  switchLocationMode,
  validateLocationSelection,
} from '../sosLocationPicker'

describe('Selector de ubicación en SOS (GPS vs Elegir en mapa)', () => {
  const gpsCoords = { lat: -0.2532, lng: -79.1754 }
  const pickedMapCoords = { lat: -0.2491, lng: -79.1682 }

  it('inicia en modo GPS sin punto marcado en el mapa y resuelve las coordenadas GPS', () => {
    const initial = createInitialLocationPickerState()
    expect(initial.mode).toBe('gps')
    expect(initial.pickedCoords).toBeNull()
    expect(validateLocationSelection(initial)).toBeUndefined()
    expect(resolveEffectiveCoordinates(initial, gpsCoords)).toEqual(gpsCoords)
  })

  it('al cambiar a "Elegir en mapa", NO marca automáticamente el GPS y bloquea el envío hasta tocar un punto', () => {
    const initial = createInitialLocationPickerState()
    const mapMode = switchLocationMode(initial, 'map')

    expect(mapMode.mode).toBe('map')
    expect(mapMode.pickedCoords).toBeNull()
    expect(resolveEffectiveCoordinates(mapMode, gpsCoords)).toBeNull()
    expect(validateLocationSelection(mapMode)).toBe('Toca el punto exacto de la emergencia en el mapa.')
  })

  it('permite enviar y usa el punto seleccionado una vez que la persona toca el mapa', () => {
    const mapMode = switchLocationMode(createInitialLocationPickerState(), 'map')
    const afterPick = pickMapLocation(mapMode, pickedMapCoords)

    expect(afterPick.pickedCoords).toEqual(pickedMapCoords)
    expect(validateLocationSelection(afterPick)).toBeUndefined()
    expect(resolveEffectiveCoordinates(afterPick, gpsCoords)).toEqual(pickedMapCoords)
  })

  it('limpia el punto marcado si regresa a "Usar mi GPS" y vuelve a exigir selección si regresa al mapa', () => {
    const picked = pickMapLocation(
      switchLocationMode(createInitialLocationPickerState(), 'map'),
      pickedMapCoords,
    )
    const backToGps = switchLocationMode(picked, 'gps')
    expect(backToGps.pickedCoords).toBeNull()
    expect(resolveEffectiveCoordinates(backToGps, gpsCoords)).toEqual(gpsCoords)

    const backToMap = switchLocationMode(backToGps, 'map')
    expect(backToMap.pickedCoords).toBeNull()
    expect(validateLocationSelection(backToMap)).toBeDefined()
  })
})