import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createNonce, googleClientId, loadGoogleIdentity } from '../services/googleIdentity'
import { Button } from './ui'

interface Props {
  busy: boolean
  /** Devuelve false si el ingreso falla, para generar un nonce nuevo. */
  onCredential: (token: string, nonce: string) => Promise<boolean>
  /** Botón por redirección, si no hay Client ID o Google no carga. */
  fallback: ReactNode
}

export default function GoogleSignInButton({ busy, onCredential, fallback }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const handler = useRef(onCredential)
  handler.current = onCredential
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>(googleClientId ? 'loading' : 'unavailable')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!googleClientId) return
    let cancelled = false
    Promise.all([loadGoogleIdentity(), createNonce()])
      .then(([google, nonce]) => {
        const el = container.current
        if (cancelled || !el) return
        google.initialize({
          client_id: googleClientId!,
          nonce: nonce.hashed,
          callback: async ({ credential }) => {
            const ok = await handler.current(credential, nonce.raw)
            if (!ok) setAttempt((n) => n + 1)
          },
        })
        el.replaceChildren()
        google.renderButton(el, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          locale: 'es',
          width: Math.min(el.offsetWidth, 400),
        })
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('unavailable')
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  if (status === 'unavailable') return fallback

  return (
    <>
      {(busy || status === 'loading') && (
        <Button className="w-full" busy>Continuar con Google</Button>
      )}
      <div ref={container} className={`flex min-h-12 w-full items-center justify-center ${busy || status === 'loading' ? 'h-0 !min-h-0 overflow-hidden' : ''}`} />
    </>
  )
}
