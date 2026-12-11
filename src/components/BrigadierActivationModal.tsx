import { Check, CircleCheck, CircleX, Info } from 'lucide-react'
import { useState } from 'react'
import quiz from '../data/brigadier_quiz.json'
import { useAlerts } from '../hooks/useAlerts'
import type { CapabilityInput, EquipmentCode, SkillCode } from '../types/domain'
import { EQUIPMENT, SKILLS } from './labels'
import Modal from './Modal'
import { Button, inputCls } from './ui'

interface Props {
  open: boolean
  onClose: () => void
  onDone?: (msg: string) => void
}

type Q = { id: string; question: string; options: string[]; correct_option: number; explanation?: string }
const QUESTIONS = quiz.questions as Q[]
const PASS: number = quiz.passing_score ?? 80

/** Activación de brigadista en 2 pasos (RF-04): micro-curso >= 80 % y declaración de habilidades y equipo. */
export default function BrigadierActivationModal({ open, onClose, onDone }: Props) {
  const { submitBrigadierCertification } = useAlerts()
  const [step, setStep] = useState<'quiz' | 'result' | 'caps'>('quiz')
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])
  const [picked, setPicked] = useState<number | null>(null)
  const [caps, setCaps] = useState<Record<string, { type: 'skill' | 'equipment'; detail: string }>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const correct = answers.filter((a, k) => a === QUESTIONS[k].correct_option).length
  const score = Math.round((correct / QUESTIONS.length) * 100)

  const reset = () => {
    setStep('quiz')
    setI(0)
    setAnswers([])
    setPicked(null)
    setCaps({})
    setError('')
  }

  const close = () => {
    onClose()
    reset()
  }

  const next = () => {
    if (picked === null) return setError('Elige una respuesta.')
    setError('')
    const a = [...answers, picked]
    setAnswers(a)
    setPicked(null)
    if (i + 1 < QUESTIONS.length) setI(i + 1)
    else setStep('result')
  }

  const toggleCap = (code: string, type: 'skill' | 'equipment') =>
    setCaps((c) => {
      const n = { ...c }
      if (n[code]) delete n[code]
      else n[code] = { type, detail: '' }
      return n
    })

  const submit = async () => {
    const list: CapabilityInput[] = Object.entries(caps).map(([code, v]) => ({
      capability_type: v.type,
      code: code as SkillCode | EquipmentCode,
      detail: v.detail.trim() || undefined,
    }))
    if (!list.some((c) => c.capability_type === 'skill')) {
      return setError('Marca al menos una habilidad.')
    }
    setError('')
    setBusy(true)
    try {
      await submitBrigadierCertification({ score, capabilities: list })
      onDone?.('Ya eres brigadista certificado')
      close()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo activar el modo brigadista. Intenta de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const passed = score >= PASS
  const q = QUESTIONS[i]

  const footer =
    step === 'quiz' ? (
      <Button className="w-full" onClick={next}>
        {i + 1 < QUESTIONS.length ? 'Siguiente pregunta' : 'Ver resultado'}
      </Button>
    ) : step === 'result' ? (
      passed ? (
        <Button className="w-full" onClick={() => setStep('caps')}>
          Continuar al paso 2
        </Button>
      ) : (
        <Button className="w-full" onClick={reset}>
          Intentar de nuevo
        </Button>
      )
    ) : (
      <Button variant="brigada" className="w-full" onClick={submit} busy={busy}>
        Activar modo brigadista
      </Button>
    )

  const capGroup = (title: string, items: Record<string, { label: string; icon: typeof Check }>, type: 'skill' | 'equipment') => (
    <fieldset>
      <legend className="mb-2 text-[15px] font-bold">{title}</legend>
      <div className="flex flex-col gap-2">
        {Object.entries(items).map(([code, { label, icon: Icon }]) => {
          const on = !!caps[code]
          return (
            <div key={code} className={`rounded-control border-2 bg-superficie ${on ? 'border-chaleco' : 'border-linea'}`}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggleCap(code, type)}
                className="flex min-h-12 w-full items-center gap-3 px-3 text-left"
              >
                <Icon size={18} aria-hidden className={on ? 'text-chaleco' : 'text-tinta-suave'} />
                <span className={`flex-1 ${on ? 'font-bold' : ''}`}>{label}</span>
                {on && <Check size={18} aria-hidden />}
              </button>
              {on && (
                <div className="px-3 pb-3">
                  <label htmlFor={`d-${code}`} className="sr-only">
                    Detalle de {label}
                  </label>
                  <input
                    id={`d-${code}`}
                    className={inputCls}
                    placeholder="Detalle opcional, por ejemplo: camioneta doble cabina"
                    value={caps[code].detail}
                    onChange={(e) => setCaps((c) => ({ ...c, [code]: { ...c[code], detail: e.target.value } }))}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </fieldset>
  )

  return (
    <Modal open={open} onClose={close} title="Activar modo brigadista" footer={footer}>
      <p className="mb-4 text-sm font-bold text-tinta-suave">
        Paso {step === 'caps' ? 2 : 1} de 2: {step === 'caps' ? 'tus habilidades y equipo' : 'capacitación rápida'}
      </p>

      {step === 'quiz' && (
        <div className="flex flex-col gap-4">
          <div className="flex gap-1" aria-hidden>
            {QUESTIONS.map((_, k) => (
              <span key={k} className={`h-1.5 flex-1 rounded-full ${k <= i ? 'bg-guadua' : 'bg-superficie-2'}`} />
            ))}
          </div>
          <p className="text-sm text-tinta-suave">
            Pregunta {i + 1} de {QUESTIONS.length}. Necesitas {PASS} % para aprobar.
          </p>
          <fieldset>
            <legend className="display-tight mb-3 text-[20px]">{q.question}</legend>
            <div className="flex flex-col gap-2" role="radiogroup">
              {q.options.map((o, k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={picked === k}
                  onClick={() => {
                    setPicked(k)
                    setError('')
                  }}
                  className={`min-h-12 rounded-control border-2 bg-superficie px-4 py-2.5 text-left ${picked === k ? 'border-principal font-bold' : 'border-linea'}`}
                >
                  {o}
                </button>
              ))}
            </div>
          </fieldset>
          {error && <p className="text-sm font-bold text-senal-texto">{error}</p>}
        </div>
      )}

      {step === 'result' && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-4 rounded-card bg-superficie p-4">
            <span className="display text-[44px] tabular-nums">{score}%</span>
            <p className="font-bold">
              {passed ? 'Aprobaste la capacitación.' : `Te faltó llegar a ${PASS} %. Repasa y vuelve a intentarlo.`}
            </p>
          </div>
          <ul className="flex flex-col gap-2">
            {QUESTIONS.map((qq, k) => {
              const ok = answers[k] === qq.correct_option
              return (
                <li key={qq.id} className="flex gap-2 text-[15px]">
                  {ok ? (
                    <CircleCheck size={20} className="shrink-0 text-ok-tinta" aria-label="Correcta" />
                  ) : (
                    <CircleX size={20} className="shrink-0 text-senal-texto" aria-label="Incorrecta" />
                  )}
                  <span>
                    {qq.question}
                    {!ok && (
                      <span className="block text-tinta-suave">
                        Respuesta: {qq.options[qq.correct_option]}
                        {qq.explanation && `. ${qq.explanation}`}
                      </span>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {step === 'caps' && (
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-2.5 rounded-card border border-chaleco/40 bg-superficie p-3.5 text-[14px] text-tinta-suave">
            <Info size={18} className="mt-0.5 shrink-0 text-chaleco" aria-hidden />
            <p>
              Al completar este paso tu perfil quedará <strong className="text-tinta">certificado automáticamente</strong> y podrás filtrar las alertas cercanas según tu preparación y equipo disponible.
            </p>
          </div>
          {capGroup('¿Qué sabes hacer?', SKILLS, 'skill')}
          {capGroup('¿Con qué equipo cuentas?', EQUIPMENT, 'equipment')}
          {error && <p className="text-sm font-bold text-senal-texto">{error}</p>}
        </div>
      )}
    </Modal>
  )
}