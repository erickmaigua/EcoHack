import { House, Phone } from 'lucide-react'
import { useState } from 'react'
import GoogleSignInButton from '../components/GoogleSignInButton'
import { Button, Field, inputCls } from '../components/ui'
import { useAuth } from '../hooks/useAuth'

/** Ingreso con Google y onboarding obligatorio de fecha de nacimiento y teléfono (RF-01). */
export default function LoginPage() {
  const { user, loading, signInWithGoogle, signInWithGoogleToken, completeOnboarding } = useAuth()
  const [busy, setBusy] = useState(false)
  const [signingIn, setSigningIn] = useState(false)
  const [birth, setBirth] = useState('')
  const [phone, setPhone] = useState('')
  const [errors, setErrors] = useState<{ birth?: string; phone?: string }>({})
  const [authError, setAuthError] = useState<string | null>(null)
  const needsOnboarding = Boolean(user && !user.birth_date)

  const signIn = async () => {
    setAuthError(null)
    setSigningIn(true)
    try {
      await signInWithGoogle()
    } catch (err) {
      failSignIn(err)
    }
  }

  const failSignIn = (err: unknown) => {
    setAuthError(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.')
    setSigningIn(false)
  }

  // Aquí no hay recarga de página: `signingIn` sigue activo hasta que llega el perfil.
  const signInWithToken = async (token: string, nonce: string) => {
    setAuthError(null)
    setSigningIn(true)
    try {
      await signInWithGoogleToken(token, nonce)
      return true
    } catch (err) {
      failSignIn(err)
      return false
    }
  }

  const finish = async () => {
    const e: typeof errors = {}
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (!birth || birth > today) e.birth = 'Ingresa tu fecha de nacimiento.'
    if (phone.replace(/\D/g, '').length < 9) {
      e.phone = 'Ingresa un número de 9 o 10 dígitos, por ejemplo 0991234567.'
    }
    setErrors(e)
    if (Object.keys(e).length) return
    setAuthError(null)
    setBusy(true)
    try {
      await completeOnboarding({ birth_date: birth, phone: phone.trim() })
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo guardar tu registro.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-dvh flex-col bg-cabecera text-on-cabecera">
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-40" aria-hidden preserveAspectRatio="none" viewBox="0 0 400 800">
        {Array.from({ length: 16 }, (_, k) => (
          <path key={k} d={`M -20 ${k * 52} C 100 ${k * 52 - 30}, 220 ${k * 52 + 40}, 420 ${k * 52 - 10}`} fill="none" stroke="#2B5A51" strokeWidth="1.2" />
        ))}
      </svg>
      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-8 pt-[max(48px,env(safe-area-inset-top))]">
        <span className="mb-8 grid size-14 place-items-center rounded-card bg-guadua text-manglar"><House size={28} aria-hidden /></span>
        <h1 className="display text-[44px] text-balance">Minga</h1>
        <p className="mt-3 max-w-[32ch] text-[19px] text-on-cabecera/85">
          Encuentra albergue, ofrece tu casa o ayuda como brigadista. Funciona aunque se vaya la señal.
        </p>

        <div className="mt-auto rounded-sheet bg-fondo p-5 text-tinta">
          {!needsOnboarding ? (
            <>
              <GoogleSignInButton
                busy={signingIn}
                onCredential={signInWithToken}
                fallback={
              <Button className="w-full !bg-white !text-[#10231F] ring-1 ring-linea" onClick={signIn} busy={signingIn || loading}>
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
                Continuar con Google
              </Button>
                }
              />
              {authError && <p className="mt-3 text-center text-sm text-red-600">{authError}</p>}
              <p className="mt-3 text-center text-sm text-tinta-suave">Solo necesitas internet la primera vez.</p>
            </>
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="display text-[24px]">Hola, {user?.full_name.split(' ')[0]}</h2>
                <p className="text-tinta-suave">Dos datos más y listo. Los usamos para tu seguridad.</p>
              </div>
              <Field id="birth" label="Fecha de nacimiento" hint="Registrar albergues y ser brigadista requiere 18 años." error={errors.birth}>
                <input id="birth" type="date" className={inputCls} value={birth} onChange={(e) => setBirth(e.target.value)} aria-invalid={!!errors.birth} />
              </Field>
              <Field id="phone" label="Teléfono de contacto" hint="Para que te ubiquen en una emergencia." error={errors.phone}>
                <div className="relative">
                  <Phone size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-tinta-suave" aria-hidden />
                  <input id="phone" type="tel" inputMode="tel" autoComplete="tel" className={`${inputCls} pl-10`} value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone} placeholder="0991234567" />
                </div>
              </Field>
              {authError && <p className="text-sm text-red-600">{authError}</p>}
              <Button className="w-full" onClick={finish} busy={busy}>Entrar a Minga</Button>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}