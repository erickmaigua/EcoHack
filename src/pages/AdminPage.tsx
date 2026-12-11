import { BadgeCheck, Ban, Info, Megaphone, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import AlertModal from '../components/AlertModal'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import { timeAgo } from '../components/labels'
import { Button, Tag, inputCls } from '../components/ui'
import { useAdmin } from '../hooks/useAdmin'
import { useAuth } from '../hooks/useAuth'
import { useShelters } from '../hooks/useShelters'
import { isValidGeoJsonGeometry } from '../services/adminService'
import type { RiskZone, Severity } from '../types/domain'

const ACTIONS: Record<string, string> = {
  VERIFY_SHELTER: 'Verificó albergue',
  SUSPEND_SHELTER: 'Cerró albergue',
  PUBLISH_OFFICIAL_ALERT: 'Publicó alerta oficial',
  VERIFY_BRIGADIER: 'Reactivó brigadista',
  SUSPEND_BRIGADIER: 'Suspendió brigadista',
  CREATE_RISK_ZONE: 'Creó zona de riesgo',
  UPDATE_RISK_ZONE: 'Actualizó zona de riesgo',
  DELETE_RISK_ZONE: 'Eliminó zona de riesgo',
  verify_shelter: 'Verificó albergue',
  close_shelter: 'Cerró albergue',
  publish_official_alert: 'Publicó alerta oficial',
}
const LEVEL = { 1: 'Bajo', 2: 'Medio', 3: 'Alto' } as const

interface ZoneFormState {
  id?: string
  province: string
  canton: string
  zone_name: string
  hazard_type: string
  risk_level: Severity
  lat: string
  lng: string
  geojson_polygon: string
  reason: string
}

const EMPTY_ZONE_FORM: ZoneFormState = {
  province: 'Santo Domingo de los Tsáchilas',
  canton: 'Santo Domingo',
  zone_name: '',
  hazard_type: 'Inundación',
  risk_level: 2,
  lat: '',
  lng: '',
  geojson_polygon: '',
  reason: '',
}

/** Panel cerrado para role === 'admin' (RF-08). */
export default function AdminPage() {
  const { user, loading } = useAuth()
  const { shelters } = useShelters()
  const {
    auditLogs,
    riskZones,
    brigadiers,
    verifyOrSuspendShelter,
    verifyOrSuspendBrigadier,
    saveRiskZone,
    deleteRiskZone,
  } = useAdmin()
  const toast = useToast()
  const [official, setOfficial] = useState(false)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)

  const [zoneFormOpen, setZoneFormOpen] = useState(false)
  const [zoneForm, setZoneForm] = useState<ZoneFormState>(EMPTY_ZONE_FORM)
  const [zoneError, setZoneError] = useState('')
  const [deletingZoneId, setDeletingZoneId] = useState<string | null>(null)

  if (loading || !user) return null
  if (user.role !== 'admin') return <Navigate to="/" replace />

  const review = shelters
    .filter((s) => s.status !== 'closed')
    .sort((a, b) => Number(a.is_verified) - Number(b.is_verified))
  const sortedBrigadiers = [...brigadiers].sort(
    (a, b) => Number(a.brigadier_certified) - Number(b.brigadier_certified)
  )

  const act = async (id: string, action: 'verify' | 'close') => {
    const reason = (reasons[id] ?? '').trim()
    if (reason.length < 4) {
      return setErrors((e) => ({ ...e, [id]: 'Escribe el motivo (mínimo 4 caracteres); queda en la bitácora.' }))
    }
    setErrors((e) => ({ ...e, [id]: '' }))
    setBusy(id + action)
    try {
      await verifyOrSuspendShelter(id, action, reason)
      setReasons((r) => ({ ...r, [id]: '' }))
      toast(action === 'verify' ? 'Albergue verificado' : 'Albergue cerrado')
    } catch (err) {
      setErrors((e) => ({
        ...e,
        [id]: err instanceof Error ? err.message : 'No se pudo actualizar el albergue.',
      }))
    } finally {
      setBusy(null)
    }
  }

  const actBrigadier = async (id: string, action: 'verify' | 'suspend') => {
    const key = `b-${id}`
    const reason = (reasons[key] ?? '').trim()
    if (reason.length < 4) {
      return setErrors((e) => ({ ...e, [key]: 'Escribe el motivo (mínimo 4 caracteres); queda en la bitácora.' }))
    }
    setErrors((e) => ({ ...e, [key]: '' }))
    setBusy(key + action)
    try {
      await verifyOrSuspendBrigadier(id, action, reason)
      setReasons((r) => ({ ...r, [key]: '' }))
      toast(action === 'verify' ? 'Brigadista reactivado' : 'Brigadista suspendido')
    } catch (err) {
      setErrors((e) => ({
        ...e,
        [key]: err instanceof Error ? err.message : 'No se pudo actualizar el brigadista.',
      }))
    } finally {
      setBusy(null)
    }
  }

  const openNewZone = () => {
    setZoneForm(EMPTY_ZONE_FORM)
    setZoneError('')
    setZoneFormOpen(true)
  }

  const openEditZone = (zone: RiskZone) => {
    setZoneForm({
      id: zone.id,
      province: zone.province,
      canton: zone.canton,
      zone_name: zone.zone_name,
      hazard_type: zone.hazard_type,
      risk_level: zone.risk_level,
      lat: zone.lat != null ? String(zone.lat) : '',
      lng: zone.lng != null ? String(zone.lng) : '',
      geojson_polygon: zone.geojson_polygon ? JSON.stringify(zone.geojson_polygon, null, 2) : '',
      reason: '',
    })
    setZoneError('')
    setZoneFormOpen(true)
  }

  const submitZone = async () => {
    if (
      !zoneForm.zone_name.trim() ||
      !zoneForm.canton.trim() ||
      !zoneForm.province.trim() ||
      !zoneForm.hazard_type.trim()
    ) {
      return setZoneError('Completa provincia, cantón, nombre de zona y tipo de amenaza.')
    }
    const latEmpty = zoneForm.lat.trim() === ''
    const lngEmpty = zoneForm.lng.trim() === ''
    if (latEmpty !== lngEmpty) {
      return setZoneError('Si ingresas coordenadas, debes completar tanto latitud como longitud.')
    }
    const latNum = latEmpty ? null : Number(zoneForm.lat)
    const lngNum = lngEmpty ? null : Number(zoneForm.lng)
    if (
      (latNum !== null && (Number.isNaN(latNum) || latNum < -90 || latNum > 90)) ||
      (lngNum !== null && (Number.isNaN(lngNum) || lngNum < -180 || lngNum > 180))
    ) {
      return setZoneError('Ingresa coordenadas válidas (latitud entre -90 y 90, longitud entre -180 y 180).')
    }

    let parsedPolygon: unknown = null
    if (zoneForm.geojson_polygon.trim() !== '') {
      try {
        parsedPolygon = JSON.parse(zoneForm.geojson_polygon)
      } catch {
        return setZoneError('El polígono GeoJSON no tiene un formato JSON válido.')
      }
      if (!isValidGeoJsonGeometry(parsedPolygon)) {
        return setZoneError(
          'El GeoJSON debe ser un Polygon, MultiPolygon o Feature válido con anillos cerrados [lng, lat].'
        )
      }
    }

    if (parsedPolygon === null && (latNum === null || lngNum === null)) {
      return setZoneError(
        'Debes ingresar coordenadas (latitud y longitud) para ubicar el marcador o un polígono GeoJSON oficial.'
      )
    }

    setZoneError('')
    setBusy('save-zone')
    try {
      await saveRiskZone(
        {
          id: zoneForm.id,
          province: zoneForm.province,
          canton: zoneForm.canton,
          zone_name: zoneForm.zone_name,
          hazard_type: zoneForm.hazard_type,
          risk_level: zoneForm.risk_level,
          lat: latNum,
          lng: lngNum,
          geojson_polygon: parsedPolygon,
        },
        zoneForm.reason || undefined
      )
      toast(zoneForm.id ? 'Zona de riesgo actualizada' : 'Zona de riesgo creada')
      setZoneFormOpen(false)
      setZoneForm(EMPTY_ZONE_FORM)
    } catch (err) {
      setZoneError(err instanceof Error ? err.message : 'No se pudo guardar la zona.')
    } finally {
      setBusy(null)
    }
  }

  const confirmDeleteZone = async (zoneId: string) => {
    const key = `z-${zoneId}`
    const reason = (reasons[key] ?? '').trim()
    if (reason.length < 4) {
      return setErrors((e) => ({ ...e, [key]: 'Escribe el motivo; queda en la bitácora.' }))
    }
    setErrors((e) => ({ ...e, [key]: '' }))
    setBusy(key)
    try {
      await deleteRiskZone(zoneId, reason)
      setReasons((r) => ({ ...r, [key]: '' }))
      setDeletingZoneId(null)
      toast('Zona de riesgo eliminada')
    } catch (err) {
      setErrors((e) => ({
        ...e,
        [key]: err instanceof Error ? err.message : 'No se pudo eliminar la zona.',
      }))
    } finally {
      setBusy(null)
    }
  }

  const titleOf = (table: string, id: string) => {
    if (table === 'shelters') return shelters.find((s) => s.id === id)?.title ?? id.slice(0, 8)
    if (table === 'users') return brigadiers.find((b) => b.id === id)?.full_name ?? id.slice(0, 8)
    if (table === 'risk_zones') return riskZones.find((z) => z.id === id)?.zone_name ?? id.slice(0, 8)
    return id.slice(0, 8)
  }

  return (
    <div className="pb-28 lg:pb-10">
      <PageHeader
        title="Administración"
        aside={
          <Button variant="oficial" icon={Megaphone} onClick={() => setOfficial(true)} className="hidden sm:inline-flex">
            Emitir alerta oficial
          </Button>
        }
      >
        <Button variant="oficial" icon={Megaphone} onClick={() => setOfficial(true)} className="w-full sm:hidden">
          Emitir alerta oficial
        </Button>
      </PageHeader>

      <div className="mx-auto max-w-6xl px-4 pt-4 lg:px-6 lg:pt-6">
        <div className="flex items-start gap-3 rounded-card border border-principal/30 bg-superficie p-4 text-[14px] text-tinta-suave">
          <Info size={20} className="mt-0.5 shrink-0 text-principal" aria-hidden />
          <div className="space-y-1">
            <p className="font-bold text-tinta">¿Qué debes hacer en este panel?</p>
            <p>
              Los albergues con datos completos y ubicación válida se verifican automáticamente para no frenar la ayuda. Usa este panel para <strong className="text-tinta">auditar registros incompletos, cerrar espacios falsos o inseguros</strong>, gestionar brigadistas, actualizar zonas de riesgo y emitir alertas oficiales. Toda acción exige un motivo que queda grabado en la bitácora.
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-6 p-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:p-6">
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3" aria-labelledby="h-rev">
            <div>
              <h2 id="h-rev" className="display-tight text-[18px]">Auditoría de albergues</h2>
              <p className="text-[13px] text-tinta-suave">
                Verifica manualmente los que quedaron sin sello o cierra aquellos con información falsa, duplicada o sin condiciones seguras.
              </p>
            </div>
            {review.length === 0 ? (
              <p className="rounded-card bg-superficie p-4 text-[14px] text-tinta-suave">No hay albergues activos registrados.</p>
            ) : (
              review.map((s) => (
                <article key={s.id} className="rounded-card bg-superficie p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="display-tight mr-auto text-[16px]">{s.title}</h3>
                    {s.is_verified ? <Tag tone="ok" icon={BadgeCheck}>Verificado</Tag> : <Tag tone="alerta">Sin verificar</Tag>}
                  </div>
                  <p className="text-[14px] text-tinta-suave">
                    {s.address_reference}, {s.occupied_spots} de {s.total_capacity} ocupados
                  </p>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <label htmlFor={`r-${s.id}`} className="sr-only">Motivo para {s.title}</label>
                    <input
                      id={`r-${s.id}`}
                      className={`${inputCls} sm:flex-1`}
                      placeholder="Motivo obligatorio (ej. datos validados / reporte falso)"
                      value={reasons[s.id] ?? ''}
                      onChange={(e) => setReasons((r) => ({ ...r, [s.id]: e.target.value }))}
                      aria-invalid={!!errors[s.id]}
                    />
                    <div className="flex gap-2">
                      {!s.is_verified && (
                        <Button icon={BadgeCheck} onClick={() => act(s.id, 'verify')} busy={busy === s.id + 'verify'}>
                          Verificar
                        </Button>
                      )}
                      <Button variant="secondary" icon={Ban} onClick={() => act(s.id, 'close')} busy={busy === s.id + 'close'}>
                        Cerrar
                      </Button>
                    </div>
                  </div>
                  {errors[s.id] && <p className="mt-1.5 text-sm font-bold text-senal-texto">{errors[s.id]}</p>}
                </article>
              ))
            )}
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="h-brig">
            <div>
              <h2 id="h-brig" className="display-tight text-[18px]">Brigadistas registrados</h2>
              <p className="text-[13px] text-tinta-suave">
                Suspende temporalmente a un voluntario si incumple protocolos o reactívalo tras confirmar su credencial.
              </p>
            </div>
            {sortedBrigadiers.length === 0 ? (
              <p className="rounded-card bg-superficie p-4 text-[14px] text-tinta-suave">
                No hay brigadistas certificados o suspendidos para auditar.
              </p>
            ) : (
              sortedBrigadiers.map((b) => {
                const key = `b-${b.id}`
                return (
                  <article key={b.id} className="rounded-card bg-superficie p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="display-tight mr-auto text-[16px]">{b.full_name}</h3>
                      {b.brigadier_certified ? <Tag tone="ok" icon={BadgeCheck}>Certificado</Tag> : <Tag tone="alerta">Suspendido</Tag>}
                    </div>
                    <p className="text-[14px] text-tinta-suave">{b.email}{b.phone ? ` · ${b.phone}` : ''}</p>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <label htmlFor={`rb-${b.id}`} className="sr-only">Motivo para {b.full_name}</label>
                      <input
                        id={`rb-${b.id}`}
                        className={`${inputCls} sm:flex-1`}
                        placeholder="Motivo obligatorio (ej. credencial validada o suspensión)"
                        value={reasons[key] ?? ''}
                        onChange={(e) => setReasons((r) => ({ ...r, [key]: e.target.value }))}
                        aria-invalid={!!errors[key]}
                      />
                      <div className="flex gap-2">
                        {!b.brigadier_certified && (
                          <Button icon={BadgeCheck} onClick={() => actBrigadier(b.id, 'verify')} busy={busy === key + 'verify'}>
                            Reactivar
                          </Button>
                        )}
                        {b.brigadier_certified && (
                          <Button variant="secondary" icon={Ban} onClick={() => actBrigadier(b.id, 'suspend')} busy={busy === key + 'suspend'}>
                            Suspender
                          </Button>
                        )}
                      </div>
                    </div>
                    {errors[key] && <p className="mt-1.5 text-sm font-bold text-senal-texto">{errors[key]}</p>}
                  </article>
                )
              })
            )}
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="h-zonas">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h2 id="h-zonas" className="display-tight text-[18px]">Zonas de riesgo</h2>
                <p className="text-[13px] text-tinta-suave">
                  Puntos o polígonos visibles en el mapa ciudadano para advertir peligros locales.
                </p>
              </div>
              {!zoneFormOpen && (
                <Button variant="secondary" icon={Plus} onClick={openNewZone}>Nueva zona</Button>
              )}
            </div>

            {zoneFormOpen && (
              <div className="mb-3 flex flex-col gap-2.5 rounded-card bg-superficie p-4">
                <h3 className="display-tight text-[15px]">{zoneForm.id ? 'Editar zona de riesgo' : 'Registrar zona de riesgo'}</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className={inputCls} placeholder="Nombre de la zona" value={zoneForm.zone_name}
                    onChange={(e) => setZoneForm((f) => ({ ...f, zone_name: e.target.value }))} />
                  <input className={inputCls} placeholder="Tipo de amenaza (ej. Inundación)" value={zoneForm.hazard_type}
                    onChange={(e) => setZoneForm((f) => ({ ...f, hazard_type: e.target.value }))} />
                  <input className={inputCls} placeholder="Provincia" value={zoneForm.province}
                    onChange={(e) => setZoneForm((f) => ({ ...f, province: e.target.value }))} />
                  <input className={inputCls} placeholder="Cantón" value={zoneForm.canton}
                    onChange={(e) => setZoneForm((f) => ({ ...f, canton: e.target.value }))} />
                  <select className={inputCls} aria-label="Nivel de riesgo" value={zoneForm.risk_level}
                    onChange={(e) => setZoneForm((f) => ({ ...f, risk_level: Number(e.target.value) as Severity }))}>
                    <option value={1}>Nivel 1 — Riesgo bajo</option>
                    <option value={2}>Nivel 2 — Riesgo medio</option>
                    <option value={3}>Nivel 3 — Riesgo alto</option>
                  </select>
                  <input className={inputCls} placeholder="Motivo en bitácora (opcional)" value={zoneForm.reason}
                    onChange={(e) => setZoneForm((f) => ({ ...f, reason: e.target.value }))} />
                  <input className={inputCls} placeholder="Latitud (ej. -0.2532)" value={zoneForm.lat}
                    onChange={(e) => setZoneForm((f) => ({ ...f, lat: e.target.value }))} />
                  <input className={inputCls} placeholder="Longitud (ej. -79.1754)" value={zoneForm.lng}
                    onChange={(e) => setZoneForm((f) => ({ ...f, lng: e.target.value }))} />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="zone-geojson" className="text-[13px] font-bold text-tinta-suave">
                    Polígono GeoJSON oficial/validado (opcional si usas coordenadas de marcador)
                  </label>
                  <textarea
                    id="zone-geojson"
                    rows={4}
                    className={`${inputCls} font-mono text-[12px]`}
                    placeholder='{"type":"Polygon","coordinates":[[[-79.18,-0.25],[-79.17,-0.25],[-79.17,-0.26],[-79.18,-0.26],[-79.18,-0.25]]]}'
                    value={zoneForm.geojson_polygon}
                    onChange={(e) => setZoneForm((f) => ({ ...f, geojson_polygon: e.target.value }))}
                  />
                </div>

                {zoneError && <p className="text-sm font-bold text-senal-texto">{zoneError}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button onClick={submitZone} busy={busy === 'save-zone'}>Guardar zona</Button>
                  <Button variant="secondary" onClick={() => { setZoneFormOpen(false); setZoneError('') }}>Cancelar</Button>
                </div>
              </div>
            )}

            <ul className="divide-y divide-linea rounded-card bg-superficie">
              {riskZones.map((z) => {
                const delKey = `z-${z.id}`
                const isDeleting = deletingZoneId === z.id
                const hasGeometry = Boolean(z.geojson_polygon) || (typeof z.lat === 'number' && typeof z.lng === 'number')
                return (
                  <li key={z.id} className="flex flex-col gap-2 p-3.5">
                    <div className="flex items-center gap-3">
                      <span className={`grid size-8 shrink-0 place-items-center rounded-md display-tight text-[14px] ${z.risk_level === 3 ? 'bg-sev-3 text-white' : z.risk_level === 2 ? 'bg-sev-2 text-[#10231F]' : 'bg-sev-1 text-[#10231F]'}`}>{z.risk_level}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold">{z.zone_name}</p>
                        <p className="text-[14px] text-tinta-suave">
                          {z.hazard_type}, riesgo {LEVEL[z.risk_level].toLowerCase()}, {z.canton}
                          {!hasGeometry ? ' · Sin geometría en mapa' : z.geojson_polygon ? ' · Polígono oficial' : ' · Marcador en mapa'}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <Button variant="secondary" icon={Pencil} onClick={() => openEditZone(z)}>Editar</Button>
                        <Button variant="secondary" icon={Trash2} onClick={() => { setDeletingZoneId(isDeleting ? null : z.id); setErrors((e) => ({ ...e, [delKey]: '' })) }}>Eliminar</Button>
                      </div>
                    </div>

                    {isDeleting && (
                      <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                        <input className={`${inputCls} sm:flex-1`} placeholder="Motivo de eliminación" value={reasons[delKey] ?? ''}
                          onChange={(e) => setReasons((r) => ({ ...r, [delKey]: e.target.value }))} aria-invalid={!!errors[delKey]} />
                        <div className="flex gap-2">
                          <Button onClick={() => confirmDeleteZone(z.id)} busy={busy === delKey}>Confirmar</Button>
                          <Button variant="secondary" onClick={() => setDeletingZoneId(null)}>Cancelar</Button>
                        </div>
                      </div>
                    )}
                    {errors[delKey] && <p className="text-sm font-bold text-senal-texto">{errors[delKey]}</p>}
                  </li>
                )
              })}
            </ul>
          </section>

          <section aria-labelledby="h-log">
            <h2 id="h-log" className="display-tight mb-1 text-[18px]">Bitácora de auditoría</h2>
            <p className="mb-3 text-[13px] text-tinta-suave">Registro inmutable de todas las acciones realizadas por administradores.</p>
            <ol className="flex flex-col gap-2">
              {auditLogs.map((l) => (
                <li key={l.id} className="rounded-control bg-superficie p-3.5 text-[15px]">
                  <div className="flex flex-wrap gap-x-2">
                    <span className="font-bold">{ACTIONS[l.action] ?? l.action}</span>
                    <span className="text-tinta-suave">{titleOf(l.target_table, l.target_id)}</span>
                    <span className="ml-auto whitespace-nowrap text-[13px] text-tinta-suave">{timeAgo(l.created_at)}</span>
                  </div>
                  {l.reason && <p className="text-[14px] text-tinta-suave">{l.reason}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
      <AlertModal open={official} onClose={() => setOfficial(false)} onDone={toast} official />
    </div>
  )
}