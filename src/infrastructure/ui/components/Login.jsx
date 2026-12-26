import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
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
// Lo que pide Auth en la nube, comprobado antes de enviar para no gastar el código.
const LETTERS_AND_DIGITS = '(?=.*[A-Za-z])(?=.*[0-9]).*'
const PASSWORD_HINT = 'Al menos 8 caracteres, con letras y números.'
const SUBMIT_LABELS = { signin: 'Entrar', signup: 'Crear cuenta', recover: 'Enviar código', reset: 'Guardar y entrar' }
const fieldClass = 'w-full rounded-xl bg-text/10 px-5 py-3 text-sm placeholder:text-text-muted'
const linkClass = 'type-small text-center text-text-muted underline hover:text-text'
const CAPTCHA_PENDING = 'Comprobando que no eres un robot. Espera un momento y vuelve a pulsar.'
const CAPTCHA_FAILED = 'No se pudo cargar la comprobación anti-robots. Recarga la página.'

/** Fallo o aviso del acceso, con el código que el equipo busca en los logs (docs/security/registro-accesos.md). */
function Notice({ text, tone = 'error', helpCode }) {
  const isError = tone === 'error'
  return (
    <div role={isError ? 'alert' : 'status'} className="type-small flex flex-col gap-1">
      <p className={isError ? 'text-danger' : 'text-text-muted'}>{text}</p>
      {isError && helpCode && (
        <p className="text-text-muted">
          ¿No consigues entrar? Manda este código al equipo:{' '}
          <span className="whitespace-nowrap text-text select-all">{helpCode}</span>
        </p>
      )}
    </div>
  )
}

export default function Login() {
  const { signInWithPassword, signUp, signInWithGoogle, requestRecoveryCode, resetPassword, reportAccessFailure } =
    useUseCases()
  const [mode, setMode] = useState('signin') // 'signin' | 'signup' | 'recover' (pedir el código) | 'reset' (usarlo)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [failure, setFailure] = useState(null) // { text, helpCode }
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState(null) // correo al que se envió el enlace de confirmación
  const [notice] = useState(() => authRedirectNotice(window.location))
  const [noticeCode, setNoticeCode] = useState(null)
  // Clave pública del widget de Cloudflare. Sin ella (local y tests) no hay captcha.
  const captchaSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY
  const [captchaToken, setCaptchaToken] = useState(null)
  const [captchaRound, setCaptchaRound] = useState(0)
  const captchaCode = useRef(null)
  const handleCaptchaError = useCallback(() => {
    // Turnstile reintenta solo y avisa cada vez: con registrarlo una basta.
    captchaCode.current ??= reportAccessFailure({ stage: 'captcha', errorCode: 'captcha_unavailable' })
    setFailure({ text: CAPTCHA_FAILED, helpCode: captchaCode.current })
  }, [reportAccessFailure])

  // El código o el error del enlace ya no sirven: fuera de la URL (y del historial) para que no se reutilicen.
  useEffect(() => {
    if (!notice) return
    // oxlint-disable-next-line react/set-state-in-effect -- registrar es un efecto externo y el código sale de él
    setNoticeCode(reportAccessFailure({ stage: 'redirect', errorCode: notice.errorCode }))
    window.history.replaceState(null, '', window.location.pathname)
  }, [notice, reportAccessFailure])

  const recovery = mode === 'recover' || mode === 'reset'
  const newPassword = mode === 'signup' || mode === 'reset'
  // Usar el código no pasa por el captcha: ya lo pasó al pedirlo.
  const needsCaptcha = Boolean(captchaSiteKey) && mode !== 'reset'

  function changeMode(next) {
    setMode(next)
    setPassword('')
    setCode('')
    setFailure(null)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (needsCaptcha && !captchaToken) {
      setFailure({ text: CAPTCHA_PENDING })
      return
    }
    setBusy(true)
    setFailure(null)
    const captcha = needsCaptcha ? { captchaToken } : {}
    const credentials = { email, password, ...captcha }
    // Los casos de uso devuelven ya el texto a mostrar (o null si todo fue bien) y el código de ayuda.
    let text, helpCode
    if (mode === 'signin') {
      const result = await signInWithPassword(credentials)
      text = result.error
      helpCode = result.helpCode
    } else if (mode === 'recover') {
      const result = await requestRecoveryCode({ email, ...captcha })
      if (!result.error) changeMode('reset')
      text = result.error
      helpCode = result.helpCode
    } else if (mode === 'reset') {
      // Si sale bien, la sesión se abre y la app sustituye a esta pantalla.
      const result = await resetPassword({ email, code, password })
      text = result.error
      helpCode = result.helpCode
    } else {
      const result = await signUp(credentials)
      // Registro hecho a falta de confirmar: no es un error, va en su propia tarjeta.
      if (result.status === 'confirmation-required') setSentTo(email)
      else text = result.message
      helpCode = result.helpCode
    }
    if (needsCaptcha) {
      // El token ya está gastado: otro widget, otro token.
      setCaptchaToken(null)
      setCaptchaRound((round) => round + 1)
    }
    setBusy(false)
    setFailure(text ? { text, helpCode } : null)
  }

  async function handleGoogle() {
    const { error, helpCode } = await signInWithGoogle()
    if (error) setFailure({ text: error, helpCode })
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
          {recovery ? (
            <>
              <h1 className="type-title text-center">
                {mode === 'recover' ? 'Recuperar contraseña' : 'Revisa tu correo'}
              </h1>
              {mode === 'recover' ? (
                <p className="type-small text-center text-text-muted">Te enviaremos un código para poner una nueva.</p>
              ) : (
                <p className="type-small text-center text-text-muted">
                  Si <span className="text-text wrap-break-word">{email}</span> tiene cuenta, le ha llegado un código.
                  Mira también en spam.
                </p>
              )}
            </>
          ) : (
            <>
              <img
                src="/pwa-192x192.png"
                alt="Escudo Springfield FS"
                width="48"
                height="48"
                className="size-12 rounded-full bg-text/20 shadow-lg"
              />
              <h1 className="type-title text-center">Springfield FS</h1>
            </>
          )}
          <div className="flex w-full flex-col gap-3">
            {mode === 'reset' ? (
              // Con `key`, React crea un campo nuevo en vez de reutilizar el del correo, y `autoFocus` funciona.
              <input
                key="code"
                type="text"
                required
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6,10}"
                title="El código del correo, solo números"
                placeholder="Código"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className={`${fieldClass} text-center`}
              />
            ) : (
              <input
                key="email"
                type="email"
                required
                autoComplete="email"
                placeholder="Correo"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={fieldClass}
              />
            )}
            {mode !== 'recover' && (
              <input
                type="password"
                required
                minLength={newPassword ? NEW_PASSWORD_MIN_LENGTH : undefined}
                maxLength={newPassword ? PASSWORD_MAX_LENGTH : undefined}
                pattern={mode === 'reset' ? LETTERS_AND_DIGITS : undefined}
                title={mode === 'reset' ? PASSWORD_HINT : undefined}
                autoComplete={newPassword ? 'new-password' : 'current-password'}
                placeholder={mode === 'reset' ? 'Contraseña nueva' : 'Contraseña'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={fieldClass}
              />
            )}
            {mode === 'reset' && <p className="type-small text-text-muted">{PASSWORD_HINT}</p>}
            {mode === 'signin' && (
              <button
                type="button"
                onClick={() => changeMode('recover')}
                className="type-small self-end text-accent-text underline hover:text-text"
              >
                ¿Has olvidado tu contraseña?
              </button>
            )}
            {needsCaptcha && (
              <Turnstile
                key={captchaRound}
                siteKey={captchaSiteKey}
                onToken={setCaptchaToken}
                onError={handleCaptchaError}
              />
            )}
            {notice && !failure && <Notice text={notice.text} tone={notice.tone} helpCode={noticeCode} />}
            {failure && <Notice text={failure.text} helpCode={failure.helpCode} />}
          </div>
          <hr className="w-full border-line" />
          <div className="flex w-full flex-col gap-3">
            <button
              disabled={busy}
              className="w-full rounded-full bg-accent px-5 py-3 text-sm font-bold text-on-accent transition hover:brightness-110 disabled:opacity-50"
            >
              {SUBMIT_LABELS[mode]}
            </button>
            {mode === 'recover' && (
              <p className="type-small text-center text-text-muted">¿Tu correo es de Google? Entra sin contraseña.</p>
            )}
            {mode !== 'reset' && (
              <button
                type="button"
                onClick={handleGoogle}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-linear-to-b from-surface to-line px-5 py-3 text-sm font-medium shadow transition hover:brightness-110"
              >
                <img src="/google.svg" alt="" width="20" height="20" />
                Continuar con Google
              </button>
            )}
            {mode === 'reset' && (
              <button type="button" onClick={() => changeMode('recover')} className={linkClass}>
                Enviar otro código
              </button>
            )}
            {recovery ? (
              <button type="button" onClick={() => changeMode('signin')} className={linkClass}>
                Volver a entrar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
                className={linkClass}
              >
                {mode === 'signin' ? '¿No tienes cuenta? Regístrate' : '¿Ya tienes cuenta? Entra'}
              </button>
            )}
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
