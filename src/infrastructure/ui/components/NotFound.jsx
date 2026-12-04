import { Link } from 'react-router'
import PageTitle from './PageTitle'

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <PageTitle>Esta página no existe</PageTitle>
      <Link to="/" className="type-small text-accent-text underline">
        Ir a la plantilla
      </Link>
    </main>
  )
}
