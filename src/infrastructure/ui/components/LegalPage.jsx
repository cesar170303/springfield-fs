import { Link } from 'react-router'
import PageTitle from './PageTitle'

const CONTACT = 'springfieldfs.app@gmail.com'

export function ContactEmail() {
  return (
    <a href={`mailto:${CONTACT}`} className="text-accent-text underline">
      {CONTACT}
    </a>
  )
}

export function Section({ title, children }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="type-title">{title}</h2>
      <div className="type-body flex flex-col gap-2 text-text-muted">{children}</div>
    </section>
  )
}

/** Marco de las páginas legales (privacidad, términos): públicas, se ven con y sin sesión. */
export default function LegalPage({ title, children }) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-col gap-1">
        <PageTitle>{title}</PageTitle>
        <p className="type-small text-text-muted">Última actualización: 22 de diciembre de 2026</p>
      </div>
      {children}
      <Link to="/" className="type-small self-start text-accent-text underline">
        ← Volver
      </Link>
    </main>
  )
}
