import { Award, Check, CircleAlert, Download, Star } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from './ui'
import { supabase } from '../services/supabaseClient'
import type { Shelter } from '../types/domain'
import {
  createCommunityImpactSnapshot,
  isCommunityCertificateCode,
  readCommunityImpactSnapshot,
  writeCommunityImpactSnapshot,
  type CommunityImpactLevel,
} from './communityImpactCache'

type PointEvent = {
  id: string
  source_type: 'mission' | 'shelter' | 'stay'
  points: number
  description: string
  created_at: string
}

type StayReview = {
  id: string
  shelter_id: string
  people_count: number
  status: 'active' | 'checked_out'
  checked_out_at: string | null
  incident_status: 'pending' | 'no_incident' | 'incident_reported'
}

type Props = { userId: string; isCertified: boolean; shelters: Shelter[] }

export default function CommunityImpact({ userId, isCertified, shelters }: Props) {
  const [initialSnapshot] = useState(() => readCommunityImpactSnapshot(userId))
  const lastCertificateCodeRef = useRef<string | null>(initialSnapshot?.lastCertificateCode ?? null)
  const refreshRequestRef = useRef(0)
  const [dataUserId, setDataUserId] = useState(userId)
  const [events, setEvents] = useState<PointEvent[]>(() => initialSnapshot?.events ?? [])
  const [points, setPoints] = useState(() => initialSnapshot?.totalPoints ?? 0)
  const [cachedLevel, setCachedLevel] = useState<CommunityImpactLevel | null>(() => initialSnapshot?.level ?? null)
  const [stays, setStays] = useState<StayReview[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [hasImpactData, setHasImpactData] = useState(Boolean(initialSnapshot))
  const [isStale, setIsStale] = useState(Boolean(initialSnapshot))
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => initialSnapshot?.syncedAt ?? null)
  const [lastCertificateCode, setLastCertificateCode] = useState<string | null>(() => initialSnapshot?.lastCertificateCode ?? null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [consent, setConsent] = useState(false)
  const [issuing, setIssuing] = useState(false)
  const [certificateError, setCertificateError] = useState('')

  const shelterIds = shelters.map((s) => s.id).sort().join(',')

  useEffect(() => {
    const cached = readCommunityImpactSnapshot(userId)
    setDataUserId(userId)
    setEvents(cached?.events ?? [])
    setPoints(cached?.totalPoints ?? 0)
    setCachedLevel(cached?.level ?? null)
    setHasImpactData(Boolean(cached))
    setIsStale(Boolean(cached))
    setLastSyncedAt(cached?.syncedAt ?? null)
    setLastCertificateCode(cached?.lastCertificateCode ?? null)
    lastCertificateCodeRef.current = cached?.lastCertificateCode ?? null
    setStays([])
  }, [userId])

  useEffect(() => () => { refreshRequestRef.current += 1 }, [])

  const visibleForUser = dataUserId === userId
  const visibleEvents = visibleForUser ? events : []
  const visibleStays = visibleForUser ? stays : []
  const visiblePoints = visibleForUser ? points : 0
  const visibleHasImpactData = visibleForUser && hasImpactData
  const visibleLoading = loading || !visibleForUser

  const refresh = useCallback(async () => {
    const requestId = ++refreshRequestRef.current
    setError('')
    setLoading(true)
    try {
      const [pointsResult, staysResult] = await Promise.all([
        supabase.from('community_point_events')
          .select('id,source_type,points,description,created_at')
          .eq('user_id', userId).order('created_at', { ascending: false }),
        shelterIds
          ? supabase.from('shelter_stays')
            .select('id,shelter_id,people_count,status,checked_out_at,incident_status')
            .in('shelter_id', shelterIds.split(','))
            .eq('status', 'checked_out').eq('incident_status', 'pending')
          : Promise.resolve({ data: [], error: null }),
      ])
      if (requestId !== refreshRequestRef.current) return
      if (pointsResult.error) {
        setError(readCommunityImpactSnapshot(userId)
          ? 'No pudimos actualizar tus puntos. Se conserva la última información guardada en este dispositivo.'
          : 'No pudimos cargar tus puntos. Conéctate a internet e inténtalo de nuevo.')
        setIsStale(true)
        return
      }
      const nextEvents = (pointsResult.data ?? []) as PointEvent[]
      const nextStays = (staysResult.data ?? []) as StayReview[]
      const nextLevel: CommunityImpactLevel = deriveCommunityImpactLevel(nextEvents, isCertified)
      const syncedAt = new Date().toISOString()
      const lastCode = readCommunityImpactSnapshot(userId)?.lastCertificateCode ?? lastCertificateCodeRef.current
      const snapshot = createCommunityImpactSnapshot({
        userId,
        events: nextEvents,
        level: nextLevel,
        lastCertificateCode: lastCode,
        syncedAt,
      })
      writeCommunityImpactSnapshot(snapshot)
      setDataUserId(userId)
      setEvents(nextEvents)
      setPoints(snapshot.totalPoints)
      setCachedLevel(nextLevel)
      setHasImpactData(true)
      setIsStale(false)
      setLastSyncedAt(syncedAt)
      setLastCertificateCode(lastCode)
      lastCertificateCodeRef.current = lastCode
      if (!staysResult.error) setStays(nextStays)
      setError(staysResult.error ? 'Tus puntos están al día, pero no pudimos revisar las estadías pendientes.' : '')
    } catch {
      if (requestId !== refreshRequestRef.current) return
      setError(readCommunityImpactSnapshot(userId)
        ? 'No pudimos actualizar tus puntos. Se conserva la última información guardada en este dispositivo.'
        : 'No pudimos cargar tus puntos. Conéctate a internet e inténtalo de nuevo.')
      setIsStale(true)
    } finally {
      if (requestId === refreshRequestRef.current) setLoading(false)
    }
  }, [userId, shelterIds, isCertified])

  useEffect(() => { void refresh() }, [refresh])

  const level = useMemo(() => {
    if (isStale && cachedLevel) return cachedLevel
    return deriveCommunityImpactLevel(visibleEvents, isCertified)
  }, [isStale, cachedLevel, visibleEvents, isCertified])

  const reviewStay = async (stayId: string, outcome: 'no_incident' | 'incident_reported') => {
    setBusyId(stayId)
    try {
      const result = await supabase.rpc('confirm_shelter_stay_outcome', {
        p_stay_id: stayId,
        p_outcome: outcome,
      })
      if (result.error) {
        setError('No se pudo guardar la confirmación. Revisa tu conexión e inténtalo de nuevo.')
        return
      }
      await refresh()
    } catch {
      setError('No se pudo confirmar la estadía. Intenta de nuevo cuando tengas internet.')
    } finally {
      setBusyId(null)
    }
  }

  const downloadCertificate = async () => {
    setCertificateError('')
    setIssuing(true)
    try {
      const { data, error: issueError } = await supabase.rpc('issue_community_certificate', {
        p_public_name_consent: consent,
      })
      const certificate = Array.isArray(data) ? data[0] : data
      if (issueError || !certificate) {
        setCertificateError('No se pudo emitir el certificado. Revisa tu conexión e inténtalo de nuevo.')
        return
      }
      const certificateCode = String(certificate.certificate_code ?? '')
      if (!isCommunityCertificateCode(certificateCode)) {
        setCertificateError('No pudimos validar el código del certificado. Inténtalo de nuevo más tarde.')
        return
      }
      setLastCertificateCode(certificateCode)
      lastCertificateCodeRef.current = certificateCode
      const cached = readCommunityImpactSnapshot(userId)
      if (cached) {
        writeCommunityImpactSnapshot({ ...cached, lastCertificateCode: certificateCode })
      } else if (visibleHasImpactData && lastSyncedAt) {
        writeCommunityImpactSnapshot(createCommunityImpactSnapshot({
          userId,
          events: visibleEvents,
          level,
          lastCertificateCode: certificateCode,
          syncedAt: lastSyncedAt,
        }))
      }
      const verifyUrl = `${window.location.origin}/verificar-certificado/${certificateCode}`
      const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      })[char]!)
      const safeVerifyUrl = escapeHtml(verifyUrl)
      const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Certificado Idirion</title><style>@page{size:landscape;margin:14mm}body{margin:0;background:#e7f0ed;color:#10231f;font:16px Arial,sans-serif}.sheet{box-sizing:border-box;max-width:1000px;min-height:680px;margin:32px auto;padding:64px;border:8px double #e9ab31;background:white;text-align:center;display:flex;flex-direction:column;justify-content:center}.brand{color:#08765e;font-size:20px;font-weight:bold;letter-spacing:3px}.title{margin:32px 0 12px;font-size:36px}.name{font-size:32px;font-weight:bold;color:#08765e}.level{margin:24px;font-size:22px}.meta{margin-top:28px;color:#405650}.code{font-family:monospace;overflow-wrap:anywhere}a{color:#08765e}@media print{body{background:white}.sheet{margin:0 auto;min-height:180mm;padding:30px;box-shadow:none}}</style></head><body><main class="sheet"><div class="brand">IDIRION · MINGA</div><h1 class="title">Certificado Cívico de Participación</h1><p>Se reconoce la contribución comunitaria verificada de</p><p class="name">${escapeHtml(certificate.recipient_name)}</p><p class="level">${escapeHtml(certificate.community_level)}</p><p>Puntos verificados: <strong>${Number(certificate.total_points)}</strong></p><div class="meta"><p>Emitido: ${escapeHtml(new Date(certificate.issued_at).toLocaleDateString('es-EC'))}</p><p>Código: <span class="code">${escapeHtml(certificate.certificate_code)}</span></p><p>Validar certificado: <a href="${safeVerifyUrl}">${safeVerifyUrl}</a></p><p>Constancia emitida por Idirion; no sustituye acreditaciones oficiales. Puedes imprimir o guardar esta página como PDF.</p></div></main></body></html>`
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `certificado-idirion-${certificate.certificate_code}.html`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setCertificateError('No se pudo emitir el certificado. Intenta de nuevo cuando tengas internet.')
    } finally {
      setIssuing(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-card bg-superficie p-5 lg:col-span-2" aria-labelledby="community-impact-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="community-impact-title" className="display-tight flex items-center gap-2 text-[20px]">
            <Award size={20} aria-hidden /> Impacto comunitario verificado
          </h2>
          <p className="mt-1 text-[14px] text-tinta-suave">Los puntos se acreditan automáticamente al completar acciones verificadas.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-guadua px-3 py-1 text-[14px] font-semibold text-manglar">
          <Star size={15} aria-hidden />{visibleLoading && !visibleHasImpactData ? 'Cargando puntos…' : visibleHasImpactData ? `${visiblePoints} puntos` : 'Puntos no disponibles'}
        </span>
      </div>

      {isStale && lastSyncedAt && visibleForUser && (
        <p role="status" aria-live="polite" className="rounded-control bg-superficie-2 px-3 py-2 text-[13px] text-tinta-suave">
          Mostrando la última información guardada en este dispositivo · sincronizada el{' '}
          {new Date(lastSyncedAt).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' })}.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <article className="rounded-control bg-superficie-2 p-4">
          <p className="text-[13px] text-tinta-suave">Nivel actual</p>
          <p className="mt-1 display-tight text-[17px]">{level}</p>
          <p className="mt-1 text-[13px] text-tinta-suave">Tu nivel refleja tu certificación y las contribuciones verificadas que has realizado.</p>
        </article>
        <article className="rounded-control bg-superficie-2 p-4">
          <p className="text-[13px] text-tinta-suave">Reglas de puntaje</p>
          <p className="mt-1 text-[14px]">Misión con novedad: +50 media / +100 alta. Albergue verificado activo: +40. Familia atendida y salida sin incidentes: +40.</p>
        </article>
      </div>

      <p className="text-[13px] text-tinta-suave">
        Las salidas registradas sin conexión aparecerán aquí después de sincronizarse. Para confirmar el resultado de una estadía necesitas conexión a internet.
      </p>

      {visibleStays.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="display-tight text-[16px]">Confirmar estadías finalizadas</h3>
          <p className="text-[13px] text-tinta-suave">El anfitrión confirma el resultado. Solo “Sin incidentes” suma 40 puntos.</p>
          {visibleStays.map((stay) => (
            <article key={stay.id} className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-linea p-3">
              <p className="text-[14px]">Estadía finalizada · {stay.people_count} {stay.people_count === 1 ? 'persona' : 'personas'}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={Check} disabled={busyId === stay.id} onClick={() => void reviewStay(stay.id, 'no_incident')}>
                  Sin incidentes
                </Button>
                <Button variant="ghost" icon={CircleAlert} disabled={busyId === stay.id} onClick={() => void reviewStay(stay.id, 'incident_reported')}>
                  Reportar incidencia
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {error && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-senal/10 p-3 text-[14px] text-senal">
          <p>{error}</p>
          <Button variant="ghost" disabled={loading} onClick={() => void refresh()}>Reintentar</Button>
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-linea pt-4">
        <h3 className="display-tight text-[16px]">Historial de puntos</h3>
        {visibleLoading && !visibleHasImpactData ? <p className="text-[14px] text-tinta-suave">Consultando tu historial…</p> : visibleEvents.length ? (
          <ul className="flex flex-col gap-2">
            {visibleEvents.map((event) => (
              <li key={event.id} className="flex items-center justify-between gap-3 text-[14px]">
                <span>{event.description}</span><strong className="shrink-0">+{event.points}</strong>
              </li>
            ))}
          </ul>
        ) : visibleHasImpactData ? <p className="text-[14px] text-tinta-suave">Aún no tienes puntos registrados por acciones verificadas.</p>
          : <p className="text-[14px] text-tinta-suave">Tu historial aparecerá cuando podamos conectarnos para consultarlo.</p>}
      </div>

      <div className="rounded-control border border-linea p-4 text-[14px] text-tinta-suave">
        <h3 className="display-tight mb-2 text-[16px] text-tinta">Certificado cívico verificable</h3>
        <p>Descarga una constancia HTML que puedes imprimir o guardar como PDF. El enlace incluido permite validar el código. Tu nombre se mostrará a quien tenga ese enlace.</p>
        <label className="mt-3 flex items-start gap-2 text-[14px] text-tinta">
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1" />
          Autorizo que mi nombre, nivel y puntos aparezcan al validar públicamente este certificado.
        </label>
        <Button className="mt-3" variant="secondary" icon={Download} disabled={!consent || visiblePoints <= 0 || isStale || loading} busy={issuing} onClick={() => void downloadCertificate()}>
          Descargar certificado
        </Button>
        {visibleForUser && lastCertificateCode && isCommunityCertificateCode(lastCertificateCode) && (
          <p className="mt-2 text-[14px]">
            <a className="underline" href={`/verificar-certificado/${lastCertificateCode}`} target="_blank" rel="noreferrer">
              Verificar mi último certificado
            </a>
          </p>
        )}
        {certificateError && <p role="alert" className="mt-2 text-senal-texto">{certificateError}</p>}
        <div className="mt-4 border-t border-linea pt-3">
          <h3 className="display-tight text-[16px] text-tinta">Beneficios con comercios aliados</h3>
          <p className="mt-1">El canje se habilitará cuando se registren aliados y se aprueben sus beneficios y condiciones. No hay comercios ni premios configurados todavía.</p>
        </div>
      </div>
    </section>
  )
}

export function CommunityCertificateVerifier() {
  const { code = '' } = useParams()
  const [result, setResult] = useState<{ recipient_name: string; community_level: string; total_points: number; issued_at: string } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    setResult(null)
    if (!isCommunityCertificateCode(code)) {
      setLoading(false)
      return () => { active = false }
    }
    supabase.rpc('verify_community_certificate', { p_code: code }).then(
      ({ data, error }) => {
        if (!active) return
        const record = Array.isArray(data) ? data[0] : data
        setResult(!error && record ? record : null)
        setLoading(false)
      },
      () => { if (active) { setResult(null); setLoading(false) } },
    )
    return () => { active = false }
  }, [code])

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 p-6">
      <h1 className="display-tight text-3xl">Validación de certificado Idirion</h1>
      {loading ? <p>Verificando código…</p> : result ? (
        <section className="rounded-card bg-superficie p-5">
          <p className="mb-2 font-bold text-ok-tinta">Certificado válido</p>
          <p>Nombre: {result.recipient_name}</p>
          <p>Nivel: {result.community_level}</p>
          <p>Puntos verificados al emitir: {result.total_points}</p>
          <p>Fecha: {new Date(result.issued_at).toLocaleDateString('es-EC')}</p>
        </section>
      ) : <p role="status" className="rounded-card bg-superficie p-5">No se encontró un certificado válido para este código.</p>}
    </main>
  )
}

function deriveCommunityImpactLevel(events: PointEvent[], isCertified: boolean): CommunityImpactLevel {
  const missionEarned = events.some((event) => event.source_type === 'mission')
  const hostEarned = events.some((event) => event.source_type === 'shelter' || event.source_type === 'stay')
  if (missionEarned && hostEarned) return 'Referente Comunitario Minga'
  if (missionEarned) return 'Rescatista'
  if (hostEarned) return 'Anfitrión Destacado'
  if (isCertified) return 'Voluntario Activo'
  return 'Participación ciudadana'
}


