export type CommunityImpactEvent = {
  id: string
  source_type: 'mission' | 'shelter' | 'stay'
  points: number
  description: string
  created_at: string
}

export type CommunityImpactLevel =
  | 'Referente Comunitario Minga'
  | 'Rescatista'
  | 'Anfitrión Destacado'
  | 'Voluntario Activo'
  | 'Participación ciudadana'

export type CommunityImpactSnapshot = {
  version: 1
  userId: string
  totalPoints: number
  level: CommunityImpactLevel
  events: CommunityImpactEvent[]
  lastCertificateCode: string | null
  syncedAt: string
}

type SnapshotStorage = Pick<Storage, 'getItem' | 'setItem'>
type SnapshotInput = Omit<CommunityImpactSnapshot, 'version' | 'totalPoints' | 'events'> & {
  events: CommunityImpactEvent[]
}

const MAX_RECENT_EVENTS = 20
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const LEVELS = new Set<CommunityImpactLevel>([
  'Referente Comunitario Minga',
  'Rescatista',
  'Anfitrión Destacado',
  'Voluntario Activo',
  'Participación ciudadana',
])

export function isCommunityCertificateCode(value: string): boolean {
  return UUID_PATTERN.test(value)
}

export function createCommunityImpactSnapshot(input: SnapshotInput): CommunityImpactSnapshot {
  return {
    version: 1,
    userId: input.userId,
    totalPoints: input.events.reduce((total, event) => total + event.points, 0),
    level: input.level,
    events: input.events.slice(0, MAX_RECENT_EVENTS),
    lastCertificateCode: input.lastCertificateCode,
    syncedAt: input.syncedAt,
  }
}

function storageKey(userId: string): string {
  return `idirion:community-impact:v1:${userId}`
}

function browserStorage(): SnapshotStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function isEvent(value: unknown): value is CommunityImpactEvent {
  if (!value || typeof value !== 'object') return false
  const event = value as Record<string, unknown>
  return typeof event.id === 'string'
    && (event.source_type === 'mission' || event.source_type === 'shelter' || event.source_type === 'stay')
    && Number.isSafeInteger(event.points) && Number(event.points) >= 0
    && typeof event.description === 'string'
    && typeof event.created_at === 'string' && Number.isFinite(Date.parse(event.created_at))
}

function isSnapshot(value: unknown, userId: string): value is CommunityImpactSnapshot {
  if (!value || typeof value !== 'object') return false
  const snapshot = value as Record<string, unknown>
  return snapshot.version === 1
    && snapshot.userId === userId
    && Number.isSafeInteger(snapshot.totalPoints) && Number(snapshot.totalPoints) >= 0
    && typeof snapshot.level === 'string' && LEVELS.has(snapshot.level as CommunityImpactLevel)
    && Array.isArray(snapshot.events) && snapshot.events.length <= MAX_RECENT_EVENTS
    && snapshot.events.every(isEvent)
    && (snapshot.lastCertificateCode === null
      || (typeof snapshot.lastCertificateCode === 'string' && isCommunityCertificateCode(snapshot.lastCertificateCode)))
    && typeof snapshot.syncedAt === 'string' && Number.isFinite(Date.parse(snapshot.syncedAt))
}

/** Reads display-only data scoped to the signed-in user. It never grants points. */
export function readCommunityImpactSnapshot(
  userId: string,
  storage: SnapshotStorage | null = browserStorage(),
): CommunityImpactSnapshot | null {
  if (!userId || !storage) return null
  try {
    const raw = storage.getItem(storageKey(userId))
    if (!raw) return null
    const value: unknown = JSON.parse(raw)
    return isSnapshot(value, userId) ? value : null
  } catch {
    return null
  }
}

/** Saves a read-only snapshot. Storage failures do not interrupt the profile. */
export function writeCommunityImpactSnapshot(
  snapshot: CommunityImpactSnapshot,
  storage: SnapshotStorage | null = browserStorage(),
): boolean {
  if (!storage || !isSnapshot(snapshot, snapshot.userId)) return false
  try {
    storage.setItem(storageKey(snapshot.userId), JSON.stringify(snapshot))
    return true
  } catch {
    return false
  }
}

