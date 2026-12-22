import { readableError } from './errors'
import { toOpenVote } from './mappers'

/** @returns {import('../../application/ports/vote').VoteRepository} */
export function createSupabaseVoteRepository(client) {
  const photoUrl = (path) => client.storage.from('player-photos').getPublicUrl(path).data.publicUrl

  return {
    // Las notas propias llegan con la RPC: el frontend nunca lee la tabla votes (anonimato, CLAUDE.md).
    async getMyOpenVotes() {
      const { data, error } = await client.rpc('get_my_open_votes')
      if (error) throw new Error(`No se pudo cargar la votación: ${error.message}`)
      return data.map((row) => toOpenVote(row, photoUrl))
    },

    async getNextVotingClose(now = new Date()) {
      const { data, error } = await client
        .from('matches')
        .select('voting_closes_at')
        .gt('voting_closes_at', now.toISOString())
        .order('voting_closes_at')
        .limit(1)
        .maybeSingle()
      if (error) throw new Error(`No se pudo cargar la votación: ${error.message}`)
      return data && new Date(data.voting_closes_at)
    },

    // Un solo insert: o entran todos los votos o ninguno (trigger votes_require_complete). Sin voter_id: lo pone la base
    // de datos (auth.uid()) y RLS (rls.can_vote) decide si vale.
    async castVotes({ matchId, votes }) {
      const rows = votes.map((v) => ({ match_id: matchId, rated_id: v.playerId, score: v.score }))
      const { error } = await client.from('votes').insert(rows)
      if (!error) return
      // 42501: RLS lo rechaza; con la pantalla al día, casi siempre porque la votación acaba de cerrarse.
      if (error.code === '42501') throw Object.assign(new Error('La votación de este partido ya está cerrada.'), { final: true })
      // final: reintentar nunca valdrá (ya votado, o P0001: falta algún compañero); la pantalla vuelve a cargar.
      throw Object.assign(readableError(error, 'No se pudieron guardar tus notas. Vuelve a intentarlo.'), {
        final: ['23505', 'P0001'].includes(error.code),
      })
    },
  }
}
