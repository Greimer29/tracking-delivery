import { useCallback, useEffect, useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { apiFetch, setSession, unwrapSerializedBody } from '../lib/api'

const WOLF_SRC = '/assets/lobo-wolf.png'

function IconMail(props) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden {...props}>
      <path
        fill="currentColor"
        d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"
      />
    </svg>
  )
}

function IconLock(props) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden {...props}>
      <path
        fill="currentColor"
        d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"
      />
    </svg>
  )
}

function IconPerson(props) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden {...props}>
      <path
        fill="currentColor"
        d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"
      />
    </svg>
  )
}

function IconEye(props) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden {...props}>
      <path
        fill="currentColor"
        d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"
      />
    </svg>
  )
}

function IconEyeOff(props) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden {...props}>
      <path
        fill="currentColor"
        d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78 3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z"
      />
    </svg>
  )
}

export default function LoginPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const formId = useId()

  const [mode, setMode] = useState(() => (searchParams.get('mode') === 'signup' ? 'signup' : 'login'))

  useEffect(() => {
    const wantsSignup = searchParams.get('mode') === 'signup'
    setMode(wantsSignup ? 'signup' : 'login')
  }, [searchParams])

  const setModeAndUrl = useCallback(
    (next) => {
      setMode(next)
      if (next === 'signup') {
        setSearchParams({ mode: 'signup' }, { replace: true })
      } else {
        setSearchParams({}, { replace: true })
      }
    },
    [setSearchParams]
  )

  /** Transición suave al alternar login ↔ registro (View Transitions cuando el navegador lo permite). */
  const goToMode = useCallback(
    (next) => {
      const run = () => {
        flushSync(() => {
          setModeAndUrl(next)
        })
      }
      const reduceMotion =
        typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (
        !reduceMotion &&
        typeof document !== 'undefined' &&
        typeof document.startViewTransition === 'function'
      ) {
        document.startViewTransition(run)
      } else {
        run()
      }
    },
    [setModeAndUrl]
  )

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [signupEmail, setSignupEmail] = useState('')
  const [signupPassword, setSignupPassword] = useState('')
  const [signupPasswordConfirm, setSignupPasswordConfirm] = useState('')
  const [showSignupPw, setShowSignupPw] = useState(false)
  const [showSignupPw2, setShowSignupPw2] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [forgotHint, setForgotHint] = useState(false)

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    try {
      const raw = await apiFetch('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      const payload = unwrapSerializedBody(raw)
      const token = payload?.token
      const user = payload?.user
      if (token) {
        setSession(token, user ?? null)
        navigate('/pedidos', { replace: true })
      } else {
        setError(payload?.message ?? 'Respuesta sin token')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión')
    } finally {
      setLoading(false)
    }
  }

  async function handleSignup(e) {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ').trim() || null
    try {
      const body = {
        fullName,
        email: signupEmail,
        password: signupPassword,
        passwordConfirmation: signupPasswordConfirm,
      }
      const raw = await apiFetch('/api/v1/auth/signup', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      const payload = unwrapSerializedBody(raw)
      setSuccess(
        payload?.message ||
          'Solicitud enviada. Tu registro será habilitado cuando un administrador lo apruebe.'
      )
      setTimeout(() => {
        goToMode('login')
        setSignupEmail('')
        setSignupPassword('')
        setSignupPasswordConfirm('')
        setFirstName('')
        setLastName('')
      }, 1800)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al registrar usuario')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="lobo-auth">
      <header className="lobo-auth-header">
        <span className="lobo-auth-brand">Logo<span className="lobo-auth-title-dot">.</span>Go</span>
      </header>

      <main className="lobo-auth-main">
        <div className={`lobo-auth-shell lobo-auth-shell--${mode}`}>
          <section className="lobo-auth-panel lobo-auth-panel--visual" aria-hidden="true">
            <div className="lobo-auth-visual">
              <img src={WOLF_SRC} alt="" className="lobo-auth-visual-img" decoding="async" />
              <div className="lobo-auth-visual-scrim" />
            </div>
          </section>

          <section className="lobo-auth-panel lobo-auth-panel--form" aria-labelledby={`${formId}-title`}>
            <div
              className={`lobo-auth-form-anim ${mode === 'signup' ? 'lobo-auth-form-anim--signup' : 'lobo-auth-form-anim--login'}`}
              key={mode}
            >
            {mode === 'login' ? (
              <form className="lobo-auth-form" onSubmit={handleLogin} noValidate>
                <h1 id={`${formId}-title`} className="lobo-auth-title">
                  Iniciar sesión<span className="lobo-auth-title-dot">.</span>
                </h1>
                <p className="lobo-auth-sub">Accede al panel de operación con tu cuenta.</p>

                <div className="lobo-field">
                  <label htmlFor={`${formId}-email`}>Correo</label>
                  <div className="lobo-input-wrap">
                    <input
                      id={`${formId}-email`}
                      type="email"
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      placeholder="correo@empresa.com"
                    />
                    <span className="lobo-input-icon">
                      <IconMail />
                    </span>
                  </div>
                </div>

                <div className="lobo-field">
                  <label htmlFor={`${formId}-password`}>Contraseña</label>
                  <div className="lobo-input-wrap">
                    <input
                      id={`${formId}-password`}
                      type={showLoginPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      placeholder="••••••••"
                    />
                    <span className="lobo-input-icon">
                      <IconLock />
                    </span>
                    <button
                      type="button"
                      className="lobo-input-toggle"
                      onClick={() => setShowLoginPassword((v) => !v)}
                      aria-label={showLoginPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showLoginPassword ? <IconEyeOff /> : <IconEye />}
                    </button>
                  </div>
                </div>

                <div className="lobo-auth-row-between">
                  <button
                    type="button"
                    className="lobo-link"
                    onClick={() => {
                      setForgotHint((v) => !v)
                      setError('')
                    }}
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                {forgotHint ? (
                  <p className="lobo-auth-hint" role="status">
                    Para recuperar el acceso, contacta a un administrador de tu organización.
                  </p>
                ) : null}

                {error ? (
                  <p className="lobo-auth-error" role="alert">
                    {error}
                  </p>
                ) : null}

                <button type="submit" className="lobo-btn lobo-btn-primary" disabled={loading}>
                  {loading ? 'Entrando…' : 'Entrar'}
                </button>

                <p className="lobo-auth-footer-text">
                  ¿No tienes cuenta?{' '}
                  <button
                    type="button"
                    className="lobo-link lobo-link-strong"
                    onClick={() => {
                      setError('')
                      setForgotHint(false)
                      goToMode('signup')
                    }}
                  >
                    Registrarse
                  </button>
                </p>
              </form>
            ) : (
              <form className="lobo-auth-form" onSubmit={handleSignup} noValidate>
                <h1 id={`${formId}-title`} className="lobo-auth-title">
                  Crear cuenta<span className="lobo-auth-title-dot">.</span>
                </h1>
                <p className="lobo-auth-sub">Tu solicitud queda pendiente hasta aprobación de un administrador.</p>

                <div className="lobo-field-row">
                  <div className="lobo-field">
                    <label htmlFor={`${formId}-fn`}>Nombre</label>
                    <div className="lobo-input-wrap">
                      <input
                        id={`${formId}-fn`}
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        autoComplete="given-name"
                        placeholder="Nombre"
                      />
                      <span className="lobo-input-icon">
                        <IconPerson />
                      </span>
                    </div>
                  </div>
                  <div className="lobo-field">
                    <label htmlFor={`${formId}-ln`}>Apellido</label>
                    <div className="lobo-input-wrap">
                      <input
                        id={`${formId}-ln`}
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        autoComplete="family-name"
                        placeholder="Apellido"
                      />
                      <span className="lobo-input-icon">
                        <IconPerson />
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lobo-field">
                  <label htmlFor={`${formId}-semail`}>Email</label>
                  <div className="lobo-input-wrap">
                    <input
                      id={`${formId}-semail`}
                      type="email"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      autoComplete="email"
                      required
                      placeholder="correo@empresa.com"
                    />
                    <span className="lobo-input-icon">
                      <IconMail />
                    </span>
                  </div>
                </div>

                <div className="lobo-field">
                  <label htmlFor={`${formId}-spw`}>Contraseña</label>
                  <div className="lobo-input-wrap">
                    <input
                      id={`${formId}-spw`}
                      type={showSignupPw ? 'text' : 'password'}
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      placeholder="Mínimo 8 caracteres"
                    />
                    <span className="lobo-input-icon">
                      <IconLock />
                    </span>
                    <button
                      type="button"
                      className="lobo-input-toggle"
                      onClick={() => setShowSignupPw((v) => !v)}
                      aria-label={showSignupPw ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showSignupPw ? <IconEyeOff /> : <IconEye />}
                    </button>
                  </div>
                </div>

                <div className="lobo-field">
                  <label htmlFor={`${formId}-spw2`}>Confirmar contraseña</label>
                  <div className="lobo-input-wrap">
                    <input
                      id={`${formId}-spw2`}
                      type={showSignupPw2 ? 'text' : 'password'}
                      value={signupPasswordConfirm}
                      onChange={(e) => setSignupPasswordConfirm(e.target.value)}
                      autoComplete="new-password"
                      required
                      placeholder="Repite la contraseña"
                    />
                    <span className="lobo-input-icon">
                      <IconLock />
                    </span>
                    <button
                      type="button"
                      className="lobo-input-toggle"
                      onClick={() => setShowSignupPw2((v) => !v)}
                      aria-label={showSignupPw2 ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showSignupPw2 ? <IconEyeOff /> : <IconEye />}
                    </button>
                  </div>
                </div>

                {error ? (
                  <p className="lobo-auth-error" role="alert">
                    {error}
                  </p>
                ) : null}
                {success ? (
                  <p className="lobo-auth-success" role="status">
                    {success}
                  </p>
                ) : null}

                <button type="submit" className="lobo-btn lobo-btn-primary" disabled={loading}>
                  {loading ? 'Enviando…' : 'Crear cuenta'}
                </button>

                <p className="lobo-auth-footer-text">
                  ¿Ya tienes cuenta?{' '}
                  <button
                    type="button"
                    className="lobo-link lobo-link-strong"
                    onClick={() => {
                      setError('')
                      setSuccess('')
                      goToMode('login')
                    }}
                  >
                    Iniciar sesión
                  </button>
                </p>
              </form>
            )}
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
