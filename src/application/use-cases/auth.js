/**
 * @param {{ authGateway: import('../ports/auth').AuthGateway, profileRepository: import('../ports/auth').ProfileRepository,
 *   beforeSignOut?: () => Promise<unknown> }} deps `beforeSignOut` quita del dispositivo los avisos push y las notas a medias
 */
export function createAuthUseCases({ authGateway, profileRepository, beforeSignOut = async () => {} }) {
  return {
    getCurrentSession: () => authGateway.getSession(),
    watchSession: (listener) => authGateway.onSessionChange(listener),
    getProfile: (userId) => profileRepository.getById(userId),
    signInWithPassword: (credentials) => authGateway.signInWithPassword(credentials),
    signInWithGoogle: () => authGateway.signInWithGoogle(),

    async signOut() {
      // Sin esto, el siguiente que entre en el mismo móvil recibiría los avisos del anterior.
      await beforeSignOut().catch(() => {})
      await authGateway.signOut()
    },

    async signUp(credentials) {
      const { hasSession, error } = await authGateway.signUp(credentials)
      if (error) return { status: 'error', message: error }
      // Con la confirmación de correo activa, el registro no abre sesión todavía.
      if (!hasSession) return { status: 'confirmation-required', message: 'Revisa tu correo para confirmar la cuenta.' }
      return { status: 'signed-in', message: null }
    },
  }
}
