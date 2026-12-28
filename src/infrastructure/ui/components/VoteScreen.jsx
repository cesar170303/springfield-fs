import { useEffect, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router'
import { formatScore, skipFirst } from '../../../domain/vote'
import { useAuth } from '../auth/auth-context'
import { formatShortDate } from '../format'
import { scoreText } from '../match-format'
import { useAsync } from '../use-async'
import { useUseCases } from '../use-cases-context'
import { gsap, SplitText, useMotion } from '../motion'
import LoadError from './admin/LoadError'
import StripeSweep from './StripeSweep'
import VoteCard from './VoteCard'
import PageTitle from './PageTitle'

const UNDO_MS = 5000
const NOTICE_MS = 2000 // lo justo para leerlo de un vistazo
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
const toBallot = (items) => ({
  matchId: items[0].vote.matchId,
  votes: items.map(({ vote, score }) => ({ playerId: vote.player.id, score })),
})
const matchLine = (m) => `${m.label} · Springfield ${scoreText(m)} ${m.opponent}`
const primary = 'min-h-12 rounded-md bg-accent px-4 type-body font-bold text-on-accent'

/**
 * Pantalla de votación (docs/SPEC.md §6): portada, una tarjeta por compañero pendiente, partido a partido, y al
 * final tus notas. Las notas se quedan aquí hasta tener las de todos; entonces, tras 5 s para deshacer la última, se
 * envían juntas. Si se sale antes, no se envía ninguna: quedan en un borrador en el dispositivo para seguir al volver.
 */
export default function VoteScreen() {
  const { getVoteSession, castVotes, saveVoteDraft } = useUseCases()
  const { user } = useAuth()
  // Del marco de la app (AppShell); sin marco (tests), no hay punto que actualizar.
  const { refreshPendingVotes } = useOutletContext() ?? {}
  const { data: matches, error, reload } = useAsync(() => getVoteSession(user.id))
  const [stage, setStage] = useState('cover') // cover → cards → saved; de «saved» se deduce «between» o «done»
  const [index, setIndex] = useState(0)
  const [queue, setQueue] = useState([])
  const [scored, setScored] = useState([]) // notas del partido en curso, aún sin enviar
  const [failure, setFailure] = useState(null) // error del último envío
  const [sent, setSent] = useState([])
  const [notice, setNotice] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const outbox = useRef(null) // { timer, items } durante la última cuenta atrás

  const say = (text) => setNotice({ text, at: Date.now() })

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(t)
  }, [notice])

  // La última nota se puede deshacer durante 5 s; el reloj solo corre mientras tanto.
  const last = scored.at(-1)
  const undoable = last !== undefined && now < last.deadline
  useEffect(() => {
    if (!undoable) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [undoable])

  function send(items) {
    outbox.current = null
    setFailure(null)
    castVotes(toBallot(items)).then(() => {
      setSent((s) => [...s, ...items])
      setStage('saved')
      refreshPendingVotes?.() // el punto de «Votar» se apaga en cuanto no falta nadie
    }, setFailure)
  }

  // Si se sale durante la última cuenta atrás, la votación ya está completa: se envía ya (SPEC §6).
  useEffect(
    () => () => {
      if (!outbox.current) return
      clearTimeout(outbox.current.timer)
      castVotes(toBallot(outbox.current.items)).catch(() => {})
      outbox.current = null
    },
    [castVotes],
  )

  function saveDraft(items) {
    const votes = items.map(({ vote, score }) => ({ playerId: vote.player.id, score }))
    saveVoteDraft({ userId: user.id, matchId: matches[index].matchId, votes })
  }

  function accept(score) {
    if (score === null) return say('Elige una nota con la barra antes de votar.')
    const accepted = Date.now()
    const items = [...scored, { vote: queue[0], score, deadline: accepted + UNDO_MS }]
    setNow(accepted) // el reloj solo corre con algo que deshacer: sin esto, la cuenta saldría desde la última vez
    setQueue(queue.slice(1))
    setScored(items)
    saveDraft(items)
    if (queue.length === 1) outbox.current = { items, timer: setTimeout(() => send(items), UNDO_MS) }
  }

  function skip() {
    const next = skipFirst(queue)
    if (!next) return say('Es el último que te falta: no se puede saltar.')
    setQueue(next)
  }

  function undo() {
    if (queue.length === 0 && !outbox.current) return // ya se está enviando
    clearTimeout(outbox.current?.timer)
    outbox.current = null
    setScored(scored.slice(0, -1))
    saveDraft(scored.slice(0, -1))
    setQueue([last.vote, ...queue])
  }

  function startMatch(i) {
    const { pending, draft } = matches[i]
    const byId = new Map(pending.map((vote) => [vote.player.id, vote]))
    setIndex(i)
    setQueue(pending.filter((vote) => !draft.some((d) => d.playerId === vote.player.id)))
    setScored(draft.map((d) => ({ vote: byId.get(d.playerId), score: d.score, deadline: 0 }))) // 0: ya no se deshacen
    setStage('cards')
  }

  // La votación cambió (cerrada, ya votada en otro móvil o con un compañero más): se empieza con lo que haya ahora.
  function restart() {
    setFailure(null)
    setIndex(0)
    setStage('cover')
    reload()
  }

  if (error) {
    return (
      <Page>
        <LoadError message="No se pudo cargar la votación." onRetry={reload} />
      </Page>
    )
  }
  if (!matches) {
    return (
      <Page>
        <p className="text-text-muted">Cargando…</p>
      </Page>
    )
  }
  if (matches.length === 0) {
    return (
      <Page>
        <PageTitle>Votar</PageTitle>
        <p className="text-text-muted">No tienes votaciones pendientes.</p>
        <Link to="/" className="type-small text-accent-text underline">
          Volver a la plantilla
        </Link>
      </Page>
    )
  }

  const match = matches[index]
  const phase = stage === 'saved' ? (index < matches.length - 1 ? 'between' : 'done') : stage

  if (phase === 'cover') {
    const [first, ...rest] = matches
    return (
      <Stage key="cover" title="Vota a tus compañeros" eyebrow="Votación abierta">
        <p data-reveal className="type-small text-text-muted">
          <span className="font-semibold text-text">{matchLine(first)}</span>
          <br />
          {plural(first.pending.length, 'compañero', 'compañeros')} · cierra el {formatShortDate(first.votingClosesAt)}
          {rest.length > 0 && (
            <>
              <br />
              Después, {rest.map((m) => `${m.label} (${m.pending.length})`).join(', ')}.
            </>
          )}
        </p>
        <p data-reveal className="type-small text-text-muted">
          {first.draft.length > 0 && (
            <>
              <span className="font-semibold text-text">
                Ya llevas {first.draft.length} de {first.pending.length}: sigues donde lo dejaste.
              </span>
              <br />
            </>
          )}
          Se envía cuando votas a todos. Si sales antes, tus notas te esperan solo en este dispositivo.
        </p>
        <button data-reveal type="button" onClick={() => startMatch(0)} className={primary}>
          {first.draft.length > 0 ? 'Continuar' : 'Empezar'}
        </button>
      </Stage>
    )
  }

  if (phase === 'between') {
    const next = matches[index + 1]
    return (
      <Stage key={`between-${index}`} title="Siguiente partido" eyebrow={`${match.label} hecha`} sweep={false}>
        <p data-reveal className="type-small text-text-muted">
          <span className="font-semibold text-text">{matchLine(next)}</span>
          <br />
          {plural(next.pending.length, 'compañero', 'compañeros')} · cierra el {formatShortDate(next.votingClosesAt)}
        </p>
        <button data-reveal type="button" onClick={() => startMatch(index + 1)} className={primary}>
          Seguir votando
        </button>
      </Stage>
    )
  }

  if (phase === 'done') {
    return (
      <Stage key="done" title="Has votado a todos">
        <p data-reveal className="type-small text-text-muted">
          Las medias se publican al cerrarse cada votación. Estas notas solo las ves tú.
        </p>
        {matches.map((m) => {
          const notes = [
            ...sent.filter((s) => s.vote.matchId === m.matchId).map((s) => [s.vote.player, s.score]),
            ...m.voted.map((v) => [v.player, v.myScore]),
          ]
          return (
            <section key={m.matchId} className="flex flex-col">
              <h2 className="type-label text-text-muted uppercase">
                {m.label} · {m.opponent} · medias el {formatShortDate(m.votingClosesAt)}
              </h2>
              {notes.map(([player, score]) => (
                <p
                  key={player.id}
                  data-reveal
                  className="flex items-baseline justify-between border-b border-line py-2"
                >
                  <span className="type-name uppercase">{player.name}</span>
                  <span className="type-name text-[1.75rem] text-accent-text tabular-nums">{formatScore(score)}</span>
                </p>
              ))}
            </section>
          )
        })}
        <Link data-reveal to="/" className={`${primary} grid place-items-center`}>
          Volver a la plantilla
        </Link>
      </Stage>
    )
  }

  const total = match.pending.length
  const done = total - queue.length

  return (
    <Page>
      <div className="flex flex-col gap-2">
        <div className="flex justify-between type-label text-text-muted">
          <span>
            <b className="text-text">{match.label}</b> · {match.opponent}
          </span>
          <span>
            {Math.min(done + 1, total)} de {total}
          </span>
        </div>
        <div aria-hidden="true" className="flex gap-1">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i < done ? 'bg-accent' : 'bg-line'}`} />
          ))}
        </div>
      </div>

      {queue.length > 0 ? (
        <div className="relative mt-6">
          {/* La pila: detrás asoman las dos siguientes, más pequeñas (la de más atrás, primero). */}
          {queue
            .slice(1, 3)
            .map((v, i) => ({ v, depth: i + 1 }))
            .reverse()
            .map(({ v, depth }) => (
              <div
                key={`${v.matchId}-${v.player.id}`}
                aria-hidden="true"
                className="absolute inset-0 origin-top rounded-3xl border border-line bg-surface"
                style={{
                  transform: `translateY(${-14 * depth}px) scale(${1 - 0.05 * depth})`,
                  opacity: 1 - 0.3 * depth,
                }}
              />
            ))}
          <VoteCard
            key={`${queue[0].matchId}-${queue[0].player.id}`}
            vote={queue[0]}
            matchLabel={match.label}
            opponent={match.opponent}
            canSkip={queue.length > 1}
            onAccept={accept}
            onSkip={skip}
          />
        </div>
      ) : failure ? (
        <div className="flex flex-col gap-4 py-16 text-center">
          <p role="alert">{failure.message}</p>
          <button type="button" onClick={failure.final ? restart : () => send(scored)} className={primary}>
            {failure.final ? 'Volver a cargar' : 'Reintentar'}
          </button>
        </div>
      ) : (
        <p className="py-16 text-center text-text-muted">
          Enviando tus notas…
          {undoable && (
            <>
              <br />
              Aún puedes deshacer la última.
            </>
          )}
        </p>
      )}

      {/* Mini pop-up sobre la foto, para verlo sin bajar. No recibe toques: no estorba al gesto ni a los botones. */}
      <p
        role="status"
        className="pointer-events-none fixed inset-x-4 top-[22dvh] z-20 mx-auto w-fit rounded-full bg-text px-4 py-3 text-center type-small font-bold text-bg shadow-2xl empty:opacity-0"
      >
        {notice?.text}
      </p>

      {undoable && (
        <div
          aria-live="polite"
          // Fijo justo encima de la barra flotante (que mide 5.5rem con su hueco), para que no lo tape.
          className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 mx-auto flex max-w-md items-center justify-between gap-3 rounded-lg border border-line bg-surface py-2 pr-2 pl-4 shadow-2xl"
        >
          <span className="type-small">
            Votado <b className="text-accent-text">{formatScore(last.score)}</b> a {last.vote.player.name}
          </span>
          <button type="button" onClick={undo} className="min-h-11 px-3 type-small font-bold text-accent-text">
            Deshacer ({Math.max(1, Math.ceil((last.deadline - now) / 1000))})
          </button>
        </div>
      )}
    </Page>
  )
}

// Mismo ancho y márgenes que las demás pantallas; la votación, en una columna estrecha alineada a la izquierda.
function Page({ children }) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col px-4 py-6">
      <div className="flex w-full max-w-md flex-col gap-4">{children}</div>
    </main>
  )
}

/**
 * Portada, cambio de partido y final: titular que entra letra a letra y lo demás (`data-reveal`) que sube después.
 * Con `sweep`, las rayitas barren el fondo al entrar. Empieza arriba a la izquierda, como las demás pantallas.
 */
function Stage({ title, eyebrow, sweep = true, children }) {
  const root = useRef(null)

  useMotion(() => {
    const split = SplitText.create(root.current.querySelector('[data-split]'), { type: 'words,chars' })
    gsap.from(split.chars, {
      yPercent: 110,
      autoAlpha: 0,
      stagger: 0.025,
      duration: 0.6,
      ease: 'power3.out',
      delay: 0.3,
    })
    gsap.from(root.current.querySelectorAll('[data-reveal]'), {
      y: 16,
      autoAlpha: 0,
      stagger: 0.07,
      duration: 0.45,
      ease: 'power2.out',
      delay: 0.8,
    })
  }, root)

  return (
    <main
      ref={root}
      className="relative mx-auto flex min-h-[calc(100dvh-9.5rem)] w-full max-w-5xl flex-col gap-4 px-4 py-6"
    >
      {sweep && <StripeSweep />}
      {eyebrow && (
        <span className="relative flex items-center gap-2 type-label font-semibold tracking-widest text-accent-text uppercase">
          <span aria-hidden="true" className="size-2 rounded-full bg-accent" />
          {eyebrow}
        </span>
      )}
      <h1 data-split className="relative type-display text-[3.75rem] leading-[0.95] uppercase">
        {title}
      </h1>
      <div className="relative flex w-full max-w-md flex-col gap-4">{children}</div>
    </main>
  )
}
