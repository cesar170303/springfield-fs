import { matchResult, teamInitials } from '../../../domain/fixtures'
import { formatMatchDay, toLocalTime } from '../match-format'
import Icon from './Icon'

const US = 'Springfield FS'
const RESULT = {
  win: { text: 'victoria', score: 'text-win', edge: 'border-l-win' },
  draw: { text: 'empate', score: 'text-text', edge: 'border-l-text' },
  loss: { text: 'derrota', score: 'text-danger', edge: 'border-l-danger' },
}

/** «Jornada 5» en liga; en copa y amistosos, su etiqueta («Copa J2»). */
const roundText = ({ label, round }) => (label === `J${round}` ? `Jornada ${round}` : label)

function statusText(fixture) {
  if (fixture.isFinished) return 'Finalizado'
  return fixture.date > new Date() ? 'Próximo' : 'Pendiente'
}

/**
 * Un partido del calendario. Los equipos van en el orden oficial (el local primero) y el resultado se dice también con
 * palabras en el nombre accesible: el color no es la única pista (WCAG 1.4.1).
 */
export default function FixtureCard({ fixture }) {
  const result = RESULT[matchResult(fixture)]
  const us = { name: US, goals: fixture.goalsFor, us: true }
  const rival = { name: fixture.opponent, goals: fixture.goalsAgainst, us: false }
  const [home, away] = fixture.isHome ? [us, rival] : [rival, us]
  const status = statusText(fixture)
  const label = result
    ? `${roundText(fixture)}: ${result.text}, ${home.name} ${home.goals}, ${away.name} ${away.goals}`
    : `${roundText(fixture)}: ${status.toLowerCase()}, ${home.name} contra ${away.name}`

  return (
    <article
      aria-label={label}
      className={`flex flex-col gap-4 rounded-lg border border-l-3 border-line bg-surface p-4 ${result?.edge ?? ''}`}
    >
      <div className="flex justify-between gap-2 type-label tracking-widest text-text-muted uppercase">
        <span>{roundText(fixture)}</span>
        <span className={fixture.isFinished ? undefined : 'text-accent-text'}>{status}</span>
      </div>
      <div aria-hidden="true" className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Team team={home} />
        {result ? (
          <span className={`type-number whitespace-nowrap ${result.score}`}>
            <span key={`home-${home.goals}`} data-count={home.goals}>
              {home.goals}
            </span>
            <span className="mx-0.5 text-text-muted">–</span>
            <span key={`away-${away.goals}`} data-count={away.goals}>
              {away.goals}
            </span>
          </span>
        ) : (
          <span className="type-name text-accent-text">VS</span>
        )}
        <Team team={away} end />
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 type-small text-text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Icon name="calendar" />
          {formatMatchDay(fixture.date)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Icon name="clock" />
          {toLocalTime(fixture.date)}
        </span>
        {fixture.venue && (
          <span className="inline-flex basis-full items-center gap-1.5">
            <Icon name="pin" />
            {fixture.venue}
          </span>
        )}
      </p>
    </article>
  )
}

function Team({ team, end = false }) {
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${end ? 'items-end text-right' : 'items-start'}`}>
      {team.us ? (
        <img src="/pwa-192x192.png" alt="" className="size-12 rounded-full" />
      ) : (
        <span className="grid size-12 place-items-center rounded-full border border-border type-name text-[1.125rem] text-text-muted">
          {teamInitials(team.name)}
        </span>
      )}
      <span
        className={`type-name text-[1.125rem] leading-tight break-words uppercase ${team.us ? 'text-text' : 'text-text-muted'}`}
      >
        {team.name}
      </span>
    </div>
  )
}
