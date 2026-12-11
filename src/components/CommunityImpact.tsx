import { Award, Check, CircleAlert, Download, Star } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from './ui'
import { supabase } from '../services/supabaseClient'
import type { Shelter } from '../types/domain'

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
  const [events, setEvents] = useState<PointEvent[]>([])
  const [stays, setStays] = useState<StayReview[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [consent, setConsent] = useState(false)
  const [issuing, setIssuing] = useState(false)
  const [certificateError, setCertificateError] = useState('')

  const shelterIds = shelters.map((s) => s.id).sort().join(',')
  const refresh = useCallback(async () => {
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
      if (pointsResult.error || staysResult.error) {
        setError('No se pudo cargar el impacto. Si no hay conexión, vuelve a intentar cuando estés en línea; si persiste, verifica la migración de Supabase.')
        return
      }
      setEvents((pointsResult.data ?? []) as PointEvent[])
      setStays((staysResult.data ?? []) as StayReview[])
    } catch {
      setError('No se pudo conectar para consultar los puntos verificados. Intenta de nuevo cuando tengas internet.')
    } finally {
      setLoading(false)
    }
  }, [userId, shelterIds])

  useEffect(() => { void refresh() }, [refresh])

  const points = events.reduce((sum, event) => sum + event.points, 0)
  const missionEarned = events.some((event) => event.source_type === 'mission')
  const hostEarned = events.some((event) => event.source_type === 'shelter' || event.source_type === 'stay')
  const level = useMemo(() => {
    if (missionEarned && hostEarned) return 'Referente Comunitario Minga'
    if (missionEarned) return 'Rescatista'
    if (hostEarned) return 'Anfitrión Destacado'
    if (isCertified) return 'Voluntario Activo'
    return 'Participación ciudadana'
  }, [missionEarned, hostEarned, isCertified])

  const reviewStay = async (stayId: string, outcome: 'no_incident' | 'incident_reported') => {
    setBusyId(stayId)
    try {
      const result = await supabase.rpc('confirm_shelter_stay_outcome', {
        p_stay_id: stayId,
        p_outcome: outcome,
      })
      if (result.error) {
        setError(result.error.message || 'No se pudo confirmar el resultado de la estadía.')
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
        setCertificateError(issueError?.message || 'No se pudo emitir el certificado.')
        return
      }
      const verifyUrl = `${window.location.origin}/verificar-certificado/${certificate.certificate_code}`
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
          <p className="mt-1 text-[14px] text-tinta-suave">Los puntos se registran una sola vez desde Supabase al cumplir cada acción.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-guadua px-3 py-1 text-[14px] font-semibold text-manglar">
          <Star size={15} aria-hidden />{loading ? 'Cargando puntos…' : `${points} puntos`}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <article className="rounded-control bg-superficie-2 p-4">
          <p className="text-[13px] text-tinta-suave">Nivel actual</p>
          <p className="mt-1 display-tight text-[17px]">{level}</p>
          <p className="mt-1 text-[13px] text-tinta-suave">Se determina por certificación y aportes registrados, sin metas de puntos inventadas.</p>
        </article>
        <article className="rounded-control bg-superficie-2 p-4">
          <p className="text-[13px] text-tinta-suave">Reglas de puntaje</p>
          <p className="mt-1 text-[14px]">Misión con novedad: +50 media / +100 alta. Albergue verificado activo: +40. Familia atendida y salida sin incidentes: +40.</p>
        </article>
      </div>

      {stays.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="display-tight text-[16px]">Confirmar estadías finalizadas</h3>
          <p className="text-[13px] text-tinta-suave">El anfitrión confirma el resultado. Solo “Sin incidentes” suma 40 puntos.</p>
          {stays.map((stay) => (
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
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-senal/10 p-3 text-[14px] text-senal">
          <p>{error}</p>
          <Button variant="ghost" disabled={loading} onClick={() => void refresh()}>Reintentar</Button>
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-linea pt-4">
        <h3 className="display-tight text-[16px]">Historial de puntos</h3>
        {loading ? <p className="text-[14px] text-tinta-suave">Consultando historial verificado…</p> : events.length ? (
          <ul className="flex flex-col gap-2">
            {events.map((event) => (
              <li key={event.id} className="flex items-center justify-between gap-3 text-[14px]">
                <span>{event.description}</span><strong className="shrink-0">+{event.points}</strong>
              </li>
            ))}
          </ul>
        ) : <p className="text-[14px] text-tinta-suave">Aún no hay aportes que cumplan las reglas de puntaje.</p>}
      </div>

      <div className="rounded-control border border-linea p-4 text-[14px] text-tinta-suave">
        <h3 className="display-tight mb-2 text-[16px] text-tinta">Certificado cívico verificable</h3>
        <p>Descarga una constancia HTML que puedes imprimir o guardar como PDF. El enlace incluido permite validar el código. Tu nombre se mostrará a quien tenga ese enlace.</p>
        <label className="mt-3 flex items-start gap-2 text-[14px] text-tinta">
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1" />
          Autorizo que mi nombre, nivel y puntos aparezcan al validar públicamente este certificado.
        </label>
        <Button className="mt-3" variant="secondary" icon={Download} disabled={!consent || points <= 0} busy={issuing} onClick={() => void downloadCertificate()}>
          Descargar certificado
        </Button>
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
    supabase.rpc('verify_community_certificate', { p_code: code })
      .then(({ data, error }) => {
        if (!active) return
        const record = Array.isArray(data) ? data[0] : data
        setResult(!error && record ? record : null)
        setLoading(false)
      })
      .catch(() => { if (active) { setResult(null); setLoading(false) } })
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

