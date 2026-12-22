import { groupVoteMatches, isValidScore, restoreDraft } from '../../domain/vote'

/**
 * Casos de uso de la votación.
 * @param {{ voteRepository: import('../ports/vote').VoteRepository,
 *   voteDraftStore: import('../ports/vote').VoteDraftStore, random?: () => number }} deps
 */
export function createVoteUseCases({ voteRepository, voteDraftStore, random = Math.random }) {
  // Borrador de esta cuenta. El de otra que usó el mismo dispositivo no se lee nunca: sus notas son anónimas.
  function draftsOf(userId) {
    const draft = voteDraftStore.load()
    return draft && draft.userId === userId ? draft.matches : {}
  }

  return {
    /**
     * Partidos con algún compañero pendiente, del que cierra antes al último, con los pendientes barajados y, en `draft`,
     * las notas que esta cuenta dejó a medias. Olvida el borrador de los partidos que ya no puede votar.
     */
    async getVoteSession(userId) {
      const open = groupVoteMatches(await voteRepository.getMyOpenVotes(), random).filter((m) => m.pending.length > 0)
      const drafts = draftsOf(userId)
      const current = open.filter((m) => drafts[m.matchId])
      if (current.length < Object.keys(drafts).length) {
        const matches = Object.fromEntries(current.map((m) => [m.matchId, drafts[m.matchId]]))
        voteDraftStore.save({ userId, matches })
      }
      return open.map((m) => ({ ...m, draft: restoreDraft(m.pending, drafts[m.matchId]) }))
    },

    /** Guarda en este dispositivo las notas de un partido a medias, para seguir al volver. No envía nada. */
    saveVoteDraft({ userId, matchId, votes }) {
      voteDraftStore.save({ userId, matches: { ...draftsOf(userId), [matchId]: votes } })
    },

    clearVoteDraft: () => voteDraftStore.clear(),

    /** Cuándo se cierra la próxima votación abierta del equipo, puedas votar en ella o no; null si no hay ninguna. */
    getNextVotingClose: () => voteRepository.getNextVotingClose(),

    /**
     * Guarda la votación entera de un partido. Es definitiva: la cuenta atrás para deshacer la lleva la pantalla, antes
     * de llamar aquí. Que no falte nadie lo comprueba la base de datos.
     */
    async castVotes({ matchId, votes }) {
      if (!votes.every((v) => isValidScore(v.score))) throw new Error('Elige una nota de 1 a 10 antes de votar.')
      await voteRepository.castVotes({ matchId, votes })
      const draft = voteDraftStore.load()
      if (!draft) return
      const { [matchId]: _sent, ...matches } = draft.matches
      voteDraftStore.save({ ...draft, matches })
    },
  }
}
