import { House, LifeBuoy, MapPin, Phone, ShieldAlert, WifiOff, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import GoogleSignInButton from '../components/GoogleSignInButton'
import { Button, Field, inputCls } from '../components/ui'
import { useAuth } from '../hooks/useAuth'

/* Paleta del login: cambia estos tres valores para recolorear toda la pantalla. */
const FONDO = '#0F6B4F'
const CREMA = '#FFF3DA'
const SOL = '#FFC93C'

/** Celular ecuatoriano: 09 + 8 dígitos. Convencional: 0 + código de provincia (2-7) + 7 dígitos. Solo números. */
const TELEFONO_EC = /^(09\d{8}|0[2-7]\d{7})$/

const BENEFICIOS: { icon: LucideIcon; titulo: string; texto: string }[] = [
  { icon: MapPin, titulo: 'Encuentra albergue', texto: 'Los más cercanos y con cupo disponible.' },
  { icon: House, titulo: 'Ofrece tu casa', texto: 'Registra un espacio seguro para tus vecinos.' },
  { icon: LifeBuoy, titulo: 'Ayuda como brigadista', texto: 'Atiende alertas cerca de ti con el COE.' },
]

/** Foto del kit de emergencia dentro de un cuadro (public/login/kit.webp). Si falta el archivo, no se muestra. */
function Escenario({ className = '' }: { className?: string }) {
  const [ok, setOk] = useState(true)
  if (!ok) return null
  return (
    <div className={`overflow-hidden rounded-sheet shadow-2xl shadow-[#03241a]/50 ring-1 ring-white/20 ${className}`} aria-hidden>
      <img
        src="/login/kit.webp"
        alt=""
        draggable={false}
        onError={() => setOk(false)}
        className="size-full object-cover"
      />
    </div>
  )
}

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
    if (!TELEFONO_EC.test(phone)) {
      e.phone = 'Ingresa un número de Ecuador válido: celular 09XXXXXXXX (10 dígitos) o fijo con código de provincia, por ejemplo 022345678.'
    }
    setErrors(e)
    if (Object.keys(e).length) return
    setAuthError(null)
    setBusy(true)
    try {
      await completeOnboarding({ birth_date: birth, phone })
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo guardar tu registro.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden text-[var(--crema)]" style={{ background: FONDO, ['--crema' as string]: CREMA }}>
      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-8 pt-[max(24px,env(safe-area-inset-top))] lg:max-w-6xl lg:flex-row lg:items-center lg:gap-14 lg:px-10 lg:py-6">
        <section className="lg:flex-1">
          <img src="/favicon.svg" alt="" aria-hidden className="mb-4 size-14 lg:size-16" />
          <h1 className="display -ml-1 text-[clamp(48px,18vw,92px)] leading-[.85] tracking-[-0.03em] lg:text-[124px]">Idirion</h1>
          <p className="mt-4 max-w-[28ch] text-[20px] font-bold leading-snug lg:text-[26px]">
            Encuentra albergue, ofrece tu casa o ayuda como brigadista.
          </p>
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-[14px] font-bold">
            <WifiOff size={15} aria-hidden />
            Funciona aunque se vaya la señal
          </p>
          <Escenario className="mt-6 aspect-[16/9] w-full lg:mt-6 lg:h-52 lg:w-auto max-lg:[@media(max-height:700px)]:hidden" />
          <ul className="mt-6 grid grid-cols-3 gap-2 text-center lg:grid-cols-1 lg:gap-4 lg:text-left">
            {BENEFICIOS.map(({ icon: Icono, titulo, texto }) => (
              <li key={titulo} className="flex flex-col items-center gap-2 lg:flex-row lg:items-start lg:gap-3.5">
                <Icono size={22} className="mt-0.5 shrink-0" style={{ color: SOL }} aria-hidden />
                <span>
                  <span className="block text-[14px] font-bold leading-tight lg:text-[18px]">{titulo}</span>
                  <span className="mt-0.5 hidden text-[15px] opacity-85 lg:block">{texto}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-auto w-full pt-6 lg:mt-0 lg:w-[26rem] lg:shrink-0 lg:pt-0">
          <div className="rounded-sheet bg-superficie p-5 text-tinta shadow-2xl shadow-[#071a6b]/40 lg:p-7">
            {!needsOnboarding ? (
              <>
                <h2 className="display-tight text-[22px]">Entra a Idirion</h2>
                <p className="mt-1 text-tinta-suave">Usa tu cuenta de Google para empezar.</p>
                <div className="mt-4">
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
                </div>
                {authError && <p role="alert" className="mt-3 text-center text-sm font-bold text-senal-texto">{authError}</p>}
                <p className="mt-4 text-center text-sm text-tinta-suave">Solo necesitas internet la primera vez.</p>
                <p className="mt-3 flex items-center justify-center gap-2 border-t border-linea pt-3 text-center text-sm text-tinta-suave">
                  <ShieldAlert size={16} className="shrink-0 text-senal-texto" aria-hidden />
                  Si hay peligro para la vida, llama al 911.
                </p>
                <p className="mt-3 text-center text-xs">
                  <a className="text-tinta-suave underline" href="/privacidad.html">Política de privacidad</a>
                </p>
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
                    <input id="phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} pattern="[0-9]*" className={`${inputCls} pl-10`} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} aria-invalid={!!errors.phone} placeholder="0991234567" />
                  </div>
                </Field>
                {authError && <p role="alert" className="text-sm font-bold text-senal-texto">{authError}</p>}
                <Button className="w-full" onClick={finish} busy={busy}>Entrar a Idirion</Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
