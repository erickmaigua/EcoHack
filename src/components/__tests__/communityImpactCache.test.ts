import { describe, expect, it } from 'vitest'
import {
  createCommunityImpactSnapshot,
  isCommunityCertificateCode,
  readCommunityImpactSnapshot,
  writeCommunityImpactSnapshot,
  type CommunityImpactSnapshot,
} from '../communityImpactCache'

function createStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
  }
}

const now = '2026-12-11T18:00:00.000Z'
const event = {
  id: 'event-1',
  source_type: 'mission' as const,
  points: 50,
  description: 'Misión completada',
  created_at: now,
}

describe('copia local de solo lectura del impacto comunitario', () => {
  it('guarda y recupera los datos solo para el usuario correspondiente', () => {
    const storage = createStorage()
    const snapshot = createCommunityImpactSnapshot({
      userId: 'user-a', events: [event], level: 'Rescatista',
      lastCertificateCode: '123e4567-e89b-42d3-a456-426614174000', syncedAt: now,
    })

    expect(snapshot.totalPoints).toBe(50)
    expect(writeCommunityImpactSnapshot(snapshot, storage)).toBe(true)
    expect(readCommunityImpactSnapshot('user-a', storage)).toEqual(snapshot)
    expect(readCommunityImpactSnapshot('user-b', storage)).toBeNull()
  })

  it('rechaza una copia dañada y maneja fallos del almacenamiento', () => {
    const storage = createStorage()
    storage.setItem('idirion:community-impact:v1:user-a', '{mal json')
    expect(readCommunityImpactSnapshot('user-a', storage)).toBeNull()

    const failingStorage = {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('quota') },
    }
    expect(readCommunityImpactSnapshot('user-a', failingStorage)).toBeNull()
    expect(writeCommunityImpactSnapshot({
      version: 1, userId: 'user-a', totalPoints: 50, level: 'Rescatista',
      events: [event], lastCertificateCode: null, syncedAt: now,
    }, failingStorage)).toBe(false)
  })

  it('limita el historial reciente a 20 elementos y conserva el total completo', () => {
    const events = Array.from({ length: 24 }, (_, index) => ({
      ...event, id: `event-${index}`, points: 1,
    }))
    const snapshot = createCommunityImpactSnapshot({
      userId: 'user-a', events, level: 'Rescatista', lastCertificateCode: null, syncedAt: now,
    })

    expect(snapshot.events).toHaveLength(20)
    expect(snapshot.totalPoints).toBe(24)
  })

  it('acepta UUID válidos y rechaza formatos inválidos antes de consultar el servicio', () => {
    expect(isCommunityCertificateCode('123e4567-e89b-42d3-a456-426614174000')).toBe(true)
    expect(isCommunityCertificateCode('no-es-un-uuid')).toBe(false)
    expect(isCommunityCertificateCode('123e4567-e89b-02d3-a456-426614174000')).toBe(false)
  })

  it('descarta una copia guardada bajo la clave de otro usuario', () => {
    const storage = createStorage()
    const snapshot: CommunityImpactSnapshot = {
      version: 1, userId: 'user-b', totalPoints: 50, level: 'Rescatista',
      events: [event], lastCertificateCode: null, syncedAt: now,
    }
    storage.setItem('idirion:community-impact:v1:user-a', JSON.stringify(snapshot))
    expect(readCommunityImpactSnapshot('user-a', storage)).toBeNull()
  })
})

