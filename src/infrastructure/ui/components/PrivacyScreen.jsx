import LegalPage, { ContactEmail, Section } from './LegalPage'

/** Política de privacidad (RGPD). Pública: se ve con y sin sesión, y la enlaza el login. */
export default function PrivacyScreen() {
  return (
    <LegalPage title="Privacidad">
      <Section title="Quién es el responsable">
        <p>
          Springfield FS, equipo de fútbol sala de Torrejón de Ardoz. Contacto: <ContactEmail />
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
          <li>
            Cada vez que entras, te registras o no lo consigues: la fecha, el método, el motivo del fallo y un código
            para poder ayudarte. Sin tu correo ni tu contraseña.
          </li>
          <li>
            Si detectamos un posible ataque (por ejemplo, muchos intentos fallidos seguidos), la dirección IP desde la
            que llega.
          </li>
        </ul>
      </Section>

      <Section title="Para qué y con qué base">
        <p>
          Para llevar las estadísticas y la valoración del equipo, por el interés legítimo del club y porque te das de
          alta tú. Los avisos, solo si los activas (consentimiento, que puedes retirar con la campana). Los informes de
          error y el registro de accesos, para que la app funcione bien, ayudarte a entrar y detectar abusos (interés
          legítimo).
        </p>
      </Section>

      <Section title="Quién nos ayuda">
        <p>Estos servicios tratan los datos por encargo nuestro:</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Supabase: base de datos, cuentas y fotos (servidores en Fráncfort, UE).</li>
          <li>Vercel: aloja la web y cuenta las visitas de forma anónima, sin cookies (Web Analytics).</li>
          <li>Sentry: informes de errores y registro de accesos (servidores en la UE).</li>
          <li>Cloudflare Turnstile: comprueba que no eres un bot al entrar o registrarte.</li>
          <li>Google: solo si eliges «Continuar con Google».</li>
        </ul>
      </Section>

      <Section title="Cookies">
        <p>
          No usamos cookies. Las visitas se cuentan sin cookies y sin guardar tu IP, así que no hace falta pedirte
          permiso. La sesión se guarda en tu navegador (almacenamiento local) y es necesaria para entrar. Si dejas una
          votación a medias, tus notas también se quedan solo en tu navegador hasta que las envías o cierras sesión.
        </p>
      </Section>

      <Section title="Cuánto tiempo">
        <p>
          Mientras estés en el equipo. Si pides la baja, borramos tu cuenta; las estadísticas de los partidos que
          jugaste pueden quedar en el histórico del club con tu apodo. Los avisos de seguridad, con su IP, se borran a
          los 30 días.
        </p>
      </Section>

      <Section title="Tus derechos">
        <p>
          Puedes pedir acceso, rectificación, supresión, oposición, limitación o portabilidad de tus datos escribiendo a{' '}
          <ContactEmail />. Si crees que no te atendemos bien, puedes reclamar ante la Agencia Española de Protección de
          Datos (aepd.es).
        </p>
      </Section>
    </LegalPage>
  )
}
