import { Link } from 'react-router'
import LegalPage, { ContactEmail, Section } from './LegalPage'

/** Términos y condiciones de uso. */
export default function TermsScreen() {
  return (
    <LegalPage title="Términos">
      <Section title="Qué es esta app">
        <p>
          Springfield FS es la app del equipo de fútbol sala de Torrejón de Ardoz para registrar y consultar las
          estadísticas de sus jugadores y votar la actuación de cada partido. Es gratuita y no tiene publicidad.
        </p>
      </Section>

      <Section title="Quién puede usarla">
        <p>
          Jugadores, staff y personas que el equipo invite. Para ver las estadísticas hace falta una cuenta. El staff
          decide quién está en la plantilla y quién puede votar, y puede quitar el acceso a quien no cumpla estas
          normas.
        </p>
      </Section>

      <Section title="Tu cuenta">
        <p>
          Eres responsable de tu contraseña y de lo que se haga con tu cuenta. Usa un correo tuyo y no compartas la
          cuenta. Si crees que alguien ha entrado con ella, cambia la contraseña y avísanos.
        </p>
      </Section>

      <Section title="Las votaciones">
        <p>
          Cada jugador vota a sus compañeros después de cada partido, con notas de 1 a 10. El voto es anónimo y
          definitivo. Vota con deportividad: la nota es para valorar el partido, no a la persona.
        </p>
      </Section>

      <Section title="Lo que no está permitido">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Intentar ver los votos de otros o saltarse los permisos de tu rol.</li>
          <li>Subir contenido ofensivo, falso o que no sea tuyo (fotos, apodos, nombres de rivales).</li>
          <li>Usar bots o programas para registrarse, votar o cargar la app.</li>
        </ul>
      </Section>

      <Section title="Sin garantías">
        <p>
          La llevan voluntarios del equipo. Hacemos lo posible para que funcione y los datos sean correctos, pero puede
          haber fallos o cortes, y las estadísticas no son oficiales de ninguna federación.
        </p>
      </Section>

      <Section title="Tus datos">
        <p>
          Cómo tratamos tus datos está en la{' '}
          <Link to="/privacidad" className="text-accent-text underline">
            política de privacidad
          </Link>
          .
        </p>
      </Section>

      <Section title="Cambios y contacto">
        <p>
          Si cambian estos términos, actualizaremos la fecha de arriba. Para cualquier duda o para darte de baja,
          escribe a <ContactEmail />.
        </p>
      </Section>
    </LegalPage>
  )
}
