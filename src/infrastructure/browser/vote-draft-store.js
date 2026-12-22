const KEY = 'vote-draft'

/**
 * Borrador de la votación en el almacenamiento del navegador. Si no se puede usar (bloqueado o lleno), se vota igual,
 * solo que sin recordar las notas al salir.
 * @param {Storage} storage
 * @returns {import('../../application/ports/vote').VoteDraftStore}
 */
export function createBrowserVoteDraftStore(storage) {
  const attempt = (action) => {
    try {
      return action()
    } catch {
      return null
    }
  }
  return {
    load: () => attempt(() => JSON.parse(storage.getItem(KEY))),
    save: (draft) => void attempt(() => storage.setItem(KEY, JSON.stringify(draft))),
    clear: () => void attempt(() => storage.removeItem(KEY)),
  }
}
