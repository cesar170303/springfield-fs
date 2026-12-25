import { createAccountAdminUseCases } from '../application/use-cases/admin-accounts'
import { createMatchAdminUseCases } from '../application/use-cases/admin-matches'
import { createPlayerAdminUseCases } from '../application/use-cases/admin-players'
import { createRosterAdminUseCases } from '../application/use-cases/admin-roster'
import { createSeasonAdminUseCases } from '../application/use-cases/admin-seasons'
import { createFixturesUseCases } from '../application/use-cases/fixtures'
import { createAuthUseCases } from '../application/use-cases/auth'
import { createPushUseCases } from '../application/use-cases/push'
import { createPlayerUseCases } from '../application/use-cases/player'
import { createSquadUseCases } from '../application/use-cases/squad'
import { createVoteUseCases } from '../application/use-cases/vote'
import { createBrowserPushDevice } from './browser/push-device'
import { createBrowserVoteDraftStore } from './browser/vote-draft-store'
import { createAccessLog } from './observability/access-log'
import { sentry } from './observability/browser-sentry'
import { supabase, takeAuthTraceId } from './supabase/client'
import { createSupabaseAccountAdminRepository } from './supabase/account-admin-repository'
import { createSupabaseAuthGateway } from './supabase/auth-gateway'
import { createSupabaseFixturesRepository } from './supabase/fixtures-repository'
import { createSupabaseMatchAdminRepository } from './supabase/match-admin-repository'
import { createSupabasePlayerAdminRepository } from './supabase/player-admin-repository'
import { createSupabasePlayerRepository } from './supabase/player-repository'
import { createSupabasePushRepository } from './supabase/push-repository'
import { createSupabaseProfileRepository } from './supabase/profile-repository'
import { createSupabaseSeasonAdminRepository } from './supabase/season-admin-repository'
import { createSupabaseSquadRepository } from './supabase/squad-repository'
import { createSupabaseVoteRepository } from './supabase/vote-repository'

const squadRepository = createSupabaseSquadRepository(supabase)
const seasonAdminRepository = createSupabaseSeasonAdminRepository(supabase)
const playerAdminRepository = createSupabasePlayerAdminRepository(supabase)
const pushUseCases = createPushUseCases({
  pushDevice: createBrowserPushDevice({ navigator, window }),
  pushRepository: createSupabasePushRepository(supabase),
  vapidPublicKey: import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '',
})

const voteUseCases = createVoteUseCases({
  voteRepository: createSupabaseVoteRepository(supabase),
  voteDraftStore: createBrowserVoteDraftStore(localStorage),
})

// Raíz de composición: el único sitio donde se decide qué implementación real recibe cada caso de uso.
export const useCases = {
  ...createAuthUseCases({
    authGateway: createSupabaseAuthGateway(supabase, { takeTraceId: takeAuthTraceId }),
    profileRepository: createSupabaseProfileRepository(supabase),
    accessLog: createAccessLog({
      log: sentry.log,
      storage: sessionStorage,
      appVersion: import.meta.env.VITE_APP_VERSION,
    }),
    beforeSignOut() {
      voteUseCases.clearVoteDraft()
      return pushUseCases.disablePush()
    },
  }),
  ...pushUseCases,
  ...createSquadUseCases({ squadRepository }),
  ...createFixturesUseCases({ fixturesRepository: createSupabaseFixturesRepository(supabase) }),
  ...createPlayerUseCases({ squadRepository, playerRepository: createSupabasePlayerRepository(supabase) }),
  ...createSeasonAdminUseCases({ seasonAdminRepository }),
  ...createPlayerAdminUseCases({ playerAdminRepository }),
  ...createRosterAdminUseCases({ seasonAdminRepository, playerAdminRepository }),
  ...createMatchAdminUseCases({
    matchAdminRepository: createSupabaseMatchAdminRepository(supabase),
    seasonAdminRepository,
    playerAdminRepository,
  }),
  ...createAccountAdminUseCases({ accountAdminRepository: createSupabaseAccountAdminRepository(supabase) }),
  ...voteUseCases,
}
