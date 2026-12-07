import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useUseCases } from '../use-cases-context'
import { authRedirectNotice } from '../auth-redirect'
import Icon from './Icon'
import Turnstile from './Turnstile'

// El fondo animado (y GSAP con él) llega después del formulario, que es lo que se pinta primero.
const StripeField = lazy(() => import('./StripeField'))

// El mínimo de Auth en la nube (y de supabase/config.toml). Solo al registrarse: hay cuentas de antes con 6 o 7.
const NEW_PASSWORD_MIN_LENGTH = 8
// El máximo de Auth (bcrypt): con más, Supabase responde un error genérico.
const PASSWORD_MAX_LENGTH = 72
const CAPTCHA_PENDING = 'Comprobando que no eres un robot. Espera un momento y vuelve a pulsar.'
const CAPTCHA_FAILED = 'No se pudo cargar la comprobación anti-robots. Recarga la página.'

export default function Login() {
  const { signInWithPassword, signUp, signInWithGoogle } = useUseCases()
  const [mode, setMode] = useState('signin') // 'signin' | 'signup'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState(null) // correo al que se envió el enlace de confirmación
  const [notice] = useState(() => authRedirectNotice(window.location))
  // Clave pública del widget de Cloudflare. Sin ella (local y tests) no hay captcha.
  const captchaSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY
  const [captchaToken, setCaptchaToken] = useState(null)
  const [captchaRound, setCaptchaRound] = useState(0)
  const handleCaptchaError = useCallback(() => setMessage(CAPTCHA_FAILED), [])

  // El código o el error del enlace ya no sirven: fuera de la URL (y del historial) para que no se reutilicen.
  useEffect(() => {
    if (notice) window.history.replaceState(null, '', window.location.pathname)
  }, [notice])

  async function handleSubmit(e) {
    e.preventDefault()
    if (captchaSiteKey && !captchaToken) {
      setMessage(CAPTCHA_PENDING)
      return
    }
    setBusy(true)
    setMessage('')
    const credentials = captchaSiteKey ? { email, password, captchaToken } : { email, password }
    // Los dos casos de uso devuelven ya el texto a mostrar (o null si todo fue bien).
    let text
    if (mode === 'signin') text = (await signInWithPassword(credentials)).error
    else {
      const result = await signUp(credentials)
      // Registro hecho a falta de confirmar: no es un error, va en su propia tarjeta.
      if (result.status === 'confirmation-required') setSentTo(email)
      else text = result.message
    }
    if (captchaSiteKey) {
      // El token ya está gastado: otro widget, otro token.
      setCaptchaToken(null)
      setCaptchaRound((round) => round + 1)
    }
    setBusy(false)
    setMessage(text ?? '')
  }

  async function handleGoogle() {
    const { error } = await signInWithGoogle()
    if (error) setMessage(error)
  }

  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden px-4 py-8">
      <Suspense fallback={null}>
        <StripeField />
      </Suspense>
      {sentTo ? (
        <section
          role="status"
          className="flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl bg-linear-to-r from-text/10 to-surface p-8 text-center shadow-2xl backdrop-blur-sm"
        >
          <span className="flex size-14 items-center justify-center rounded-full bg-accent text-on-accent">
            <Icon name="mail" className="size-7" />
          </span>
          <h1 className="type-title">Revisa tu correo</h1>
          <p className="type-body text-text-muted">
            Te hemos enviado un enlace a <span className="text-text wrap-break-word">{sentTo}</span>. Púlsalo para
            activar tu cuenta y después entra con tu contraseña.
          </p>
          <p className="type-small text-text-muted">¿No lo ves? Mira en spam.</p>
          <hr className="w-full border-line" />
          <button
            type="button"
            onClick={() => {
              setSentTo(null)
              setPassword('')
              setMode('signin')
            }}
            className="w-full rounded-full bg-accent px-5 py-3 text-sm font-bold text-on-accent transition hover:brightness-110"
          >
            Ir a entrar
          </button>
        </section>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl bg-linear-to-r from-text/10 to-surface p-8 shadow-2xl backdrop-blur-sm"
        >
          <img
            src="/pwa-192x192.png"
            alt="Escudo Springfield FS"
            width="48"
            height="48"
            className="size-12 rounded-full bg-text/20 shadow-lg"
          />
          <h1 className="type-title text-center">Springfield FS</h1>
          <div className="flex w-full flex-col gap-3">
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="Correo"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-text/10 px-5 py-3 text-sm placeholder:text-text-muted"
            />
            <input
              type="password"
              required
              minLength={mode === 'signup' ? NEW_PASSWORD_MIN_LENGTH : undefined}
              maxLength={mode === 'signup' ? PASSWORD_MAX_LENGTH : undefined}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-text/10 px-5 py-3 text-sm placeholder:text-text-muted"
            />
            {captchaSiteKey && (
              <Turnstile
                key={captchaRound}
                siteKey={captchaSiteKey}
                onToken={setCaptchaToken}
                onError={handleCaptchaError}
              />
            )}
            {notice && !message && (
              <p
                role={notice.tone === 'error' ? 'alert' : 'status'}
                className={`type-small ${notice.tone === 'error' ? 'text-danger' : 'text-text-muted'}`}
              >
                {notice.text}
              </p>
            )}
            {message && (
              <p role="alert" className="type-small text-danger">
                {message}
              </p>
            )}
          </div>
          <hr className="w-full border-line" />
          <div className="flex w-full flex-col gap-3">
            <button
              disabled={busy}
              className="w-full rounded-full bg-accent px-5 py-3 text-sm font-bold text-on-accent transition hover:brightness-110 disabled:opacity-50"
            >
              {mode === 'signin' ? 'Entrar' : 'Crear cuenta'}
            </button>
            <button
              type="button"
              onClick={handleGoogle}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-linear-to-b from-surface to-line px-5 py-3 text-sm font-medium shadow transition hover:brightness-110"
            >
              <img src="/google.svg" alt="" width="20" height="20" />
              Continuar con Google
            </button>
            <button
              type="button"
              onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
              className="type-small text-center text-text-muted underline hover:text-text"
            >
              {mode === 'signin' ? '¿No tienes cuenta? Regístrate' : '¿Ya tienes cuenta? Entra'}
            </button>
            {/* <a> y no <Link>: el login se pinta fuera del router en los tests, y es una página aparte. */}
            <p className="type-small flex justify-center gap-4 text-text-muted">
              <a href="/privacidad" className="underline hover:text-text">
                Privacidad
              </a>
              <a href="/terminos" className="underline hover:text-text">
                Términos
              </a>
            </p>
          </div>
        </form>
      )}
    </main>
  )
}
