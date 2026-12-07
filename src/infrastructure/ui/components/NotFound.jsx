import { Link } from 'react-router'
import Icon from './Icon'
import { primaryButton, secondaryButton } from './admin/styles'

const button = 'inline-flex items-center gap-2'

/** Página 404 (diseño de referencia «not-found-2», rehecho con los tokens de la app). */
export default function NotFound() {
  return (
    <main className="flex min-h-[70dvh] w-full flex-col items-center justify-center gap-6 px-4 text-center">
      <div className="flex flex-col items-center">
        <h1>
          {/* El «404» se desvanece hacia abajo; el lector de pantalla oye la frase. */}
          <span aria-hidden="true" className="type-number block text-[9rem] leading-none mask-b-from-20% mask-b-to-80%">
            404
          </span>
          <span className="sr-only">Esta página no existe</span>
        </h1>
        <p className="type-body -mt-6 text-text-muted">
          La página que buscas
          <br />
          se ha movido o no existe.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Link to="/" className={`${primaryButton} ${button}`}>
          <Icon name="grid" />
          Ir al inicio
        </Link>
        <Link to="/partidos" className={`${secondaryButton} ${button}`}>
          <Icon name="calendar" />
          Ver partidos
        </Link>
      </div>
    </main>
  )
}
