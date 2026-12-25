// Aviso para quien vuelve a la app desde un enlace de Auth (confirmación de correo o Google) sin sesión.
// Con PKCE, el ?code= solo lo canjea el navegador que empezó el registro: si se confirma en otro, el correo
// queda confirmado pero allí no se abre sesión. Los errores llegan como error_code en la query o en el hash.
const EXPIRED = 'El enlace ha caducado o ya se usó. Entra con tu contraseña o vuelve a registrarte para recibir otro.'
const FAILED = 'No se pudo completar el acceso. Vuelve a intentarlo.'

export function authRedirectNotice({ search, hash }) {
  const query = new URLSearchParams(search)
  const fragment = new URLSearchParams(hash.replace(/^#/, ''))
  const param = (name) => query.get(name) ?? fragment.get(name)
  const errorCode = param('error_code') ?? param('error')
  if (errorCode !== null) {
    return { tone: 'error', text: errorCode === 'otp_expired' ? EXPIRED : FAILED, errorCode }
  }
  if (query.has('code')) {
    return { tone: 'info', text: 'Correo confirmado. Entra con tu contraseña.', errorCode: 'code_not_exchanged' }
  }
  return null
}
