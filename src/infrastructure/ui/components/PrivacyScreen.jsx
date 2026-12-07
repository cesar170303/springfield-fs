import { Link } from 'react-router'
import PageTitle from './PageTitle'

const CONTACT = 'springfieldfs.app@gmail.com'

const Mail = () => (
  <a href={`mailto:${CONTACT}`} className="text-accent-text underline">
    {CONTACT}
  </a>
)

function Section({ title, children }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="type-title">{title}</h2>
      <div className="type-body flex flex-col gap-2 text-text-muted">{children}</div>
    </section>
  )
}

/** Política de privacidad (RGPD). Pública: se ve con y sin sesión, y la enlaza el login. */
export default function PrivacyScreen() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6">
      <div className="flex flex-col gap-1">
        <PageTitle>Privacidad</PageTitle>
        <p className="type-small text-text-muted">Última actualización: 7 de diciembre de 2026</p>
      </div>

      <Section title="Quién es el responsable">
        <p>
          Springfield FS, equipo de fútbol sala de Torrejón de Ardoz. Contacto: <Mail />
        </p>
      </Section>

      <Section title="Qué datos guardamos">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>El correo y el nombre de tu cuenta (o los que da Google si entras con Google).</li>
          <li>Tu ficha de jugador: nombre, apodo, dorsal, posición y foto, si el staff la sube.</li>
          <li>
            Las estadísticas de los partidos y las notas que pones a tus compañeros. Las notas son anónimas: nadie, ni
            el staff desde la app, ve quién votó qué.
          </li>
          <li>Si activas los avisos, la dirección push de tu dispositivo.</li>
          <li>Si algo falla, un informe del error, sin tu IP ni los textos de la pantalla.</li>
        </ul>
      </Section>

      <Section title="Para qué y con qué base">
        <p>
          Para llevar las estadísticas y la valoración del equipo, por el interés legítimo del club y porque te das de
          alta tú. Los avisos, solo si los activas (consentimiento, que puedes retirar con la campana). Los informes de
          error, para que la app funcione bien (interés legítimo).
        </p>
      </Section>

      <Section title="Quién nos ayuda">
        <p>Estos servicios tratan los datos por encargo nuestro:</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Supabase: base de datos, cuentas y fotos (servidores en Fráncfort, UE).</li>
          <li>Vercel: aloja la web.</li>
          <li>Sentry: informes de errores (servidores en la UE).</li>
          <li>Cloudflare Turnstile: comprueba que no eres un bot al entrar o registrarte.</li>
          <li>Google: solo si eliges «Continuar con Google».</li>
        </ul>
      </Section>

      <Section title="Cookies">
        <p>
          No usamos cookies propias ni analítica. La sesión se guarda en tu navegador (almacenamiento local) y es
          necesaria para entrar.
        </p>
      </Section>

      <Section title="Cuánto tiempo">
        <p>
          Mientras estés en el equipo. Si pides la baja, borramos tu cuenta; las estadísticas de los partidos que
          jugaste pueden quedar en el histórico del club con tu apodo.
        </p>
      </Section>

      <Section title="Tus derechos">
        <p>
          Puedes pedir acceso, rectificación, supresión, oposición, limitación o portabilidad de tus datos escribiendo a{' '}
          <Mail />. Si crees que no te atendemos bien, puedes reclamar ante la Agencia Española de Protección de Datos
          (aepd.es).
        </p>
      </Section>

      <Link to="/" className="type-small self-start text-accent-text underline">
        ← Volver
      </Link>
    </main>
  )
}
