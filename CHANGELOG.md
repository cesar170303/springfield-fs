# Changelog

Registro de lo que se hace en cada feature y de los fallos detectados. Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

**Versionado (SemVer 0.x):** feature nueva → sube MINOR (`0.4.0`); arreglo o ajuste pequeño → sube PATCH (`0.3.1`). Pasará a `1.0.0` al publicar en Vercel. La versión vive en `package.json` y debe coincidir con la última entrada de este archivo.

## Fallos conocidos

Fallos detectados que aún no están resueltos. Al arreglarlos, pasa la línea a «Corregido» de la versión correspondiente.

Ninguno.

## [0.37.1] - 2027-01-01

### Corregido
- **Cambiar la contraseña desde una sesión abierta exige la actual** (`require_current_password`): con un móvil desbloqueado o una sesión robada se podía poner otra llamando directamente a Supabase. Recuperarla con el código del correo sigue sin pedirla. Test end-to-end en `e2e/recuperar.spec.js`.

Sin migración. Activado en la nube el 2027-01-01 (`docs/security/2026-12-hardening.md`, Fase 3, paso 3).

## [0.37.0] - 2026-12-28

### Añadido
- **Nueva barra de la nota** en la votación (`ScoreBar`): más grande, con la nota encima, los números debajo y una cola de píxeles azules. Al llegar al 10, los píxeles llenan la barra y salen ondas y chispas. Con «reducir movimiento», quieta.
- El botón dice lo que vas a votar: «Aceptar un 7,5».
- Los avisos «Elige una nota…» y «Es el último que te falta…» salen en un mini pop-up sobre la tarjeta, durante 2 segundos. Antes quedaban abajo del todo y no se veían.

### Corregido
- Al ajustar la nota (de 3 a 4, por ejemplo) se podía arrastrar la tarjeta y votar sin querer: la barra solo medía 16 px de alto. Ahora toda la zona de la nota mueve la nota y nunca la tarjeta.
- Al deslizar la tarjeta a la derecha sin nota, en el móvil se encogía toda la pantalla hasta volver a tocarla: la tarjeta ensanchaba la página.

Sin migración ni dependencias nuevas.

## [0.36.0] - 2026-12-26

### Añadido
- **Recuperar la contraseña:** «¿Has olvidado tu contraseña?» en el login envía un código por correo; con él se pone una nueva y se entra. Vale desde cualquier navegador y una sola vez, y al cambiarla se cierran las demás sesiones. El aviso no dice si el correo tiene cuenta.
- Test end-to-end del recorrido, con el correo real del Supabase local (`e2e/recuperar.spec.js`).

Sin migración. Antes de publicar hay que cambiar en Supabase el correo «Reset password» (`docs/security/2026-12-hardening.md`, Fase 3).

## [0.35.3] - 2026-12-26

### Corregido
- **La CSP ya bloquea** (`vercel.json`): estaba en modo prueba y solo avisaba. Ahora el navegador no carga scripts, imágenes ni conexiones de sitios que no estén en la lista.
- El panel de admin ya no intenta usar `eval` al abrirse (`zod` en modo `jitless`): la CSP lo impedía y dejaba un aviso en la consola.

Sin migración.

## [0.35.2] - 2026-12-26

### Añadido
- **Guía de respuesta** (`docs/security/respuesta-ataques.md`): qué hacer con cada aviso del vigilante, cómo cortar una cuenta y devolverle el acceso, y qué revisar después. Sus comandos SQL se han probado en local con un simulacro.

### Cambiado
- **Captcha activo en producción** (Cloudflare Turnstile): Supabase rechaza entrar con contraseña o registrarse sin él. Google no cambia.

Sin cambios en el código de la app ni migración.

## [0.35.1] - 2026-12-25

### Corregido
- **P1 falsa del vigilante:** contaba como acceso correcto la comprobación previa del navegador (`OPTIONS`), así que varios fallos seguidos parecían una contraseña acertada. Ahora solo cuenta peticiones `POST`.

Sin migración. `watch-abuse` ya está desplegada de nuevo.

## [0.35.0] - 2026-12-25

### Añadido
- **Vigilante de accesos:** cada 5 minutos, la Edge Function `watch-abuse` lee los logs de Supabase, busca comportamientos anómalos y avisa por Sentry con prioridad P1, P2 o P3 (`docs/security/vigilante.md`). Un mismo ataque avisa una vez por hora, un aviso que no sale se reintenta y, si el propio vigilante falla o deja de correr, también avisa.
- **Aviso al dar permisos de admin**, aunque se den por SQL.
- La privacidad explica que, ante un posible ataque, se guarda la IP 30 días.

Migración nueva: `20261225120000_security_events`, aplicada en la nube el 2026-12-25, con la función ya desplegada.

## [0.34.0] - 2026-12-25

### Añadido
- **Código de ayuda en el login:** cuando falla un acceso, el aviso trae un código corto para mandárselo al equipo, que encuentra con él ese intento exacto (`docs/security/registro-accesos.md`).
- **Registro estructurado de accesos:** entrar, registrarse, volver de Google o de un enlace y los fallos del captcha mandan a Sentry un evento con motivo, `trace_id` y `correlation_id`, sin correo ni contraseña. La privacidad lo explica.
- **Trazas:** cada petición a Supabase lleva su `traceparent` y aparece en sus logs con ese `trace_id`.

### Corregido
- **El login ya no da pistas:** cuenta inexistente, sin confirmar o bloqueada y contraseña mala dan el mismo aviso.
- **Sentry guardaba la IP** desde la 0.23.0: la versión 11 ignora `sendDefaultPii` y recoge más datos por defecto. Ahora `dataCollection` lo cierra, como promete la página de privacidad.

Sin migración.

## [0.33.0] - 2026-12-22

### Añadido
- **Una votación a medias se puede seguir:** las notas aceptadas se quedan en el dispositivo y, al volver a «Votar», la portada dice cuántas llevas y «Continuar» sigue por quien falta. Antes se perdían y había que empezar de cero. A la base de datos siguen llegando solo todas juntas. El borrador es de una sola cuenta y se borra al enviar la votación, al cerrar sesión o, si la votación ya no está abierta, al volver a abrir la app. La privacidad lo explica.

## [0.32.0] - 2026-12-22

### Añadido
- **Cuenta atrás de la votación en la Plantilla:** el aviso «Votación abierta» dice cuánto queda («Quedan 2 días y 5 h»). Con menos de 24 h pasa a fondo oscuro, con el borde y el tiempo en rojo. Ahora lo ve todo el equipo: a quien no tiene a nadie por votar le sale solo el tiempo, sin enlace. Se actualiza cada minuto y desaparece al cerrarse. Sin migración: la fecha de cierre se lee de `matches`.

### Corregido
- El aviso decía «Te faltan 1 compañero»; ahora, «Te falta 1 compañero».

## [0.31.1] - 2026-12-22

### Corregido
- **CI de los PR de Dependabot:** los tests sustituyen siempre `window.matchMedia` (desde la 31.1, jsdom trae el suyo y los tests empezaban a animar). `github/codeql-action` pasa a 4.39.6 en sus dos pasos, y Dependabot los sube juntos: con versiones distintas, CodeQL falla.

## [0.31.0] - 2026-12-22

### Cambiado
- **La votación se guarda completa o no se guarda:** las notas de un partido se envían todas juntas al votar al último compañero (tras los 5 s para deshacer, sin botón de confirmar). Quien sale antes no deja ninguna nota guardada y la portada lo avisa; así nadie vota solo a unos pocos. Si falla el envío, las notas se conservan y se puede reintentar. La base de datos también lo exige: migración `20261222120000_complete_vote` (trigger `votes_require_complete`, test `23_complete_vote`). En la nube se aplica **después** de publicar esta versión: la app anterior envía los votos de uno en uno y se rechazarían.

## [0.30.0] - 2026-12-19

### Cambiado
- **La gráfica «Partido a partido» de la ficha es de barras** (antes, tres líneas que casi se pisaban): una por partido, con la jornada arriba y la nota debajo, del color de su nota (azul desde 8, verde desde 6, amarillo desde 5, naranja desde 4 y rojo por debajo) y con su media en una línea discontinua. Los cortes los eligió el propietario sobre una maqueta; el naranja (`--color-orange`) es un color nuevo, solo para esto. La media del equipo y la acumulada siguen en los datos de cada partido y en la tabla.
- **Los datos de un partido se quedan a la vista al tocar su barra** en el móvil (antes se iban al levantar el dedo); otro toque en la misma barra, o fuera de la gráfica, los quita.

## [0.29.0] - 2026-12-13

### Cambiado
- **La votación dura 3 días** (antes 7) y siempre cuenta desde que el admin termina el partido, se jugara cuando se jugara; corregir la fecha del partido ya no mueve el cierre. Migración `20261213120000_three_day_voting`: nuevo trigger `set_voting_closes_at` y recorte a 3 días de las votaciones abiertas (las que ya los habían pasado se cierran al aplicarla). «Terminar partido» avisa de la fecha nueva. El cierre anticipado no cambia.

## [0.28.0] - 2026-12-08

### Añadido
- **Cierre anticipado de la votación:** en cuanto todos los votantes de la temporada (plantilla no archivada con cuenta y viewers elegidos) han votado a todos los que jugaron, la votación del partido se cierra en ese momento y salen las medias, el MVP y el aviso «Votación cerrada». Si falta alguno, cierra en su fecha. Trigger `votes_close_when_complete` (migración `20261208130000_early_close`, test `21_early_close`). El seed deja a un votante sin votar J5 para que siga abierta.

## [0.27.1] - 2026-12-08

### Corregido
- **Pantalla negra tras un despliegue:** con la app abierta durante un despliegue nuevo, abrir una pantalla que aún no se había cargado (p. ej. «Partidos») pedía su archivo con el nombre antiguo, que ya no existe, y la app se quedaba en negro hasta pulsar F5. Ahora la página se recarga sola una vez (`vite:preloadError`, `browser/stale-chunk-reload.js`); si vuelve a fallar en menos de 10 s, no insiste, para no entrar en bucle. Visto en la primera preview de Vercel.

## [0.27.0] - 2026-12-08

### Añadido
- **Partidos cargados tarde con votación:** la temporada ya empezó, así que los partidos jugados se cargarán después de desplegar. Si un partido se termina cuando ya pasaron 7 días desde su fecha, la votación dura 7 días desde que se termina (antes no había votación). La fecha de cierre la guarda la base de datos (`matches.voting_closes_at`, migración `20261208120000_late_voting`, test `20_late_voting`) y la usan la votación, las medias, los avisos push y la ficha. «Terminar partido» siempre abre la votación.

## [0.26.2] - 2026-12-07

### Cambiado
- **El login carga antes:** cada pantalla con sesión (plantilla, ficha, partidos, rankings, votación), la privacidad, los términos y el fondo animado del login van en su propio archivo (`React.lazy`), y GSAP con ellos. El JS inicial baja de 235 a 153 KB comprimidos, y el LCP en 4G lenta con CPU ×4, de 3,0 s a 2,45 s.

## [0.26.1] - 2026-12-07

### Cambiado
- **Primera carga más ligera:** Sentry va en su propio archivo y se descarga cuando la página ya ha cargado (`lazy-sentry.js`); los errores de React de antes se guardan en cola y se envían al llegar. El JS inicial baja de unos 380 KB a 228 KB comprimidos, y el LCP en 4G lenta con CPU ×4, de 3,9 s a 3,0 s. Sin `VITE_SENTRY_DSN`, Sentry no se descarga nunca.

## [0.26.0] - 2026-12-07

Lista de lanzamiento antes de Vercel.

### Añadido
- **Términos** (`/terminos`), públicos como la privacidad y enlazados desde el login. Las dos páginas comparten marco (`LegalPage`).
- **Página 404 nueva** (diseño de referencia «not-found-2», rehecho en JS con los tokens): «404» enorme que se desvanece, texto y dos botones, «Ir al inicio» y «Ver partidos».
- **Metas y previsualización:** título y descripción para buscadores, Open Graph y tarjeta de X con `og-image.jpg` (1200×630). La URL de la imagen sale del dominio de producción de Vercel (`VERCEL_PROJECT_PRODUCTION_URL`) o de `VITE_SITE_URL`.
- **robots.txt y sitemap.xml** generados en el build (`scripts/seo-files.mjs`): Google solo ve el inicio, la privacidad y los términos; lo que pide sesión queda fuera.
- **Vercel Web Analytics** (`@vercel/analytics`), solo en Vercel: cuenta visitas sin cookies ni IP, así que sigue sin hacer falta banner. La privacidad lo dice.

### Cambiado
- El escudo del login usa el icono de 192 px (14 KB) en lugar del de 512 (70 KB).

## [0.25.0] - 2026-12-07

### Añadido
- **Página de privacidad** (`/privacidad`, RGPD), enlazada desde el login y visible con o sin sesión: responsable y correo del equipo, qué datos se guardan y para qué, servicios que los tratan (Supabase en Fráncfort, Vercel, Sentry en la UE, Cloudflare Turnstile, Google), sin cookies propias, cuánto tiempo y derechos (con la AEPD).

## [0.24.7] - 2026-12-07

### Corregido
- Votación: si un voto no se puede guardar porque ya existía (votaste a ese compañero desde otro dispositivo) o porque la votación acaba de cerrarse, lo avisa y la tarjeta ya no vuelve a la fila. Si falla por otra cosa (sin conexión), vuelve como antes para reintentarlo.

## [0.24.6] - 2026-12-07

### Corregido
- Sin red, la app ya abre con su letra (Archivo) y el icono de Google: el service worker precarga también las fuentes `woff2` y los `svg` (la fuente vietnamita no, porque ningún texto la usa).

## [0.24.5] - 2026-12-07

> Del 0.23.1 al 0.24.5 es el hardening de seguridad: se hizo a la vez que Sentry (0.23.0) y en su rama se llamaba 0.21.3–0.22.5 (los commits llevan esos números). Se renumeró al juntarlas.

### Corregido
- Login: un fallo del servidor de Supabase (por ejemplo, que el correo de confirmación no se pueda enviar) ya no dice «Sin conexión», sino «El servidor no ha podido completarlo». «Sin conexión» queda solo para cuando de verdad no hay red.

## [0.24.4] - 2026-12-07

### Cambiado
- Login: al registrarse con correo, el «revisa tu correo» ya no sale en rojo como un error. La tarjeta cambia por un aviso con un sobre azul, el correo al que se envió el enlace, una pista para mirar en spam y el botón «Ir a entrar». Los errores de verdad siguen en rojo.

## [0.24.3] - 2026-12-06

### Corregido
- Al registrarse, el campo de contraseña no deja pasar de 72 caracteres, el máximo de Supabase Auth. Con más, Supabase rechazaba el registro y la app solo decía «No se pudo completar».

## [0.24.2] - 2026-12-06

### Seguridad
- **Hardening, fase 5 (cabeceras y dependencias)** (`docs/security/2026-12-hardening.md`): el CI falla si una dependencia que llega al navegador tiene una vulnerabilidad conocida alta o crítica (`npm audit --audit-level=high --omit=dev`). La CSP pasa a modo prueba (Report-Only) para la primera preview de Vercel: así se ve en la consola qué bloquearía sin romper el login, el captcha ni los avisos; `X-Frame-Options: DENY` sigue impidiendo que metan la app en un iframe.

## [0.24.1] - 2026-12-06

### Seguridad
- **Hardening, fase 4 (datos que entran)** (`docs/security/2026-12-hardening.md`, migración `20261206130000_text_limits`): la base de datos rechaza textos vacíos o demasiado largos en fichas (nombre y apellidos 60, apodo 30, correo 254), rival (80), competición (60) y temporada (20), aunque se llame a la API sin pasar por el panel. El nombre que llega al registrarse se recorta a 100. Los formularios del panel tienen esos mismos límites y, con zod, avisan en español antes de enviar (un texto solo de espacios ya no se guarda). Test de que un apodo con HTML se enseña como texto.

## [0.24.0] - 2026-12-06

### Seguridad
- **Hardening, fase 3 (sesión y abuso)** (`docs/security/2026-12-hardening.md`):
  - **PKCE:** el login con Google y los enlaces de correo vuelven con un código de un solo uso, no con los tokens en la URL. Si alguien confirma el correo en otro navegador, el login le dice «Correo confirmado. Entra con tu contraseña»; un enlace caducado también se explica. El código o el error se borran de la URL.
  - **Cloudflare Turnstile** en registro y entrar con contraseña (no afecta a Google): casi siempre invisible; cada token sirve para un intento. Se activa con `VITE_TURNSTILE_SITE_KEY`; sin ella (local y tests) no hay captcha. CSP con `challenges.cloudflare.com` en `script-src` y `frame-src`.

### Corregido
- Acceso: los errores de Auth ya no salen en inglés. Cada uno tiene su frase (credenciales, correo sin confirmar, demasiados intentos, captcha, sin conexión) y el resto, una genérica; el registro no confirma si un correo ya existe.

## [0.23.2] - 2026-12-06

### Seguridad
- **Hardening, fase 2 (permisos de la base de datos)** (`docs/security/2026-12-hardening.md`, migración `20261206120000_least_privilege`): sin sesión (`anon`) no hay ningún permiso en `public`, y las tablas y funciones que se creen después nacen cerradas. Las cuentas solo tienen las operaciones que usa alguna política: nadie crea ni borra perfiles desde la API ni edita votantes. Permisos por columna: al votar solo se mandan partido, compañero y nota (`voter_id` lo pone la base de datos), el superadmin solo cambia el rol de un perfil y `added_by` no se puede falsear. Las funciones de trigger de `public` ya no se pueden llamar como RPC. Las competiciones del panel mandan solo nombre y tipo. Revisión adversarial contra el Supabase local: ningún ataque funcionó.

## [0.23.1] - 2026-12-06

### Seguridad
- **Hardening, fase 1 (claves y secretos)** (`docs/security/2026-12-hardening.md`): el CI pasa gitleaks a los commits de cada PR y de cada push a `main` (job `secrets`, acción fijada por SHA). Todo el historial revisado con gitleaks: sin fugas. El build no lleva ninguna clave secreta. `.env.example` pide la clave publishable (`sb_publishable_…`): las legacy dejan de funcionar a final de 2026.

## [0.23.0] - 2026-12-07

### Añadido
- **Monitorización de errores con Sentry** (`@sentry/react`, `src/infrastructure/observability/sentry.js`): errores de JavaScript y de render de React 19 (`reactErrorHandler` en `createRoot`), rendimiento (20 % de las visitas en producción) y la grabación de la sesión solo cuando hay un error, con todo el texto enmascarado y los medios bloqueados (la votación es anónima). Sin IP ni cookies (`sendDefaultPii: false`). Se activa con `VITE_SENTRY_DSN` en `.env`; vacío, Sentry no arranca (tests, CI). En `vite dev` envía por `/tunnel`, un proxy de Vite (`scripts/sentry-tunnel.mjs`) que esquiva los bloqueadores de anuncios, con `debug` en la consola. La CSP de `vercel.json` admite el host de ingesta de Sentry y el worker `blob:` del replay.

## [0.22.0] - 2026-12-06

### Añadido
- **Test end-to-end** con Playwright (`npm run test:e2e`, carpeta `e2e/`): un navegador real recorre la app entera contra el Supabase local. El staff entra (y un login con contraseña mala se rechaza), consulta Plantilla, ficha, Partidos y Rankings, crea un partido, hace la convocatoria, apunta los goles y lo termina; después un jugador entra, ve el aviso de «Votar», vota a sus dos compañeros y se queda sin pendientes. Usa el Chrome instalado (no descarga navegadores) y las claves de `supabase status`; las cuentas de prueba las prepara `e2e/global-setup.js` y solo existen en el Docker local. En el CI corre en un job propio (`e2e`), con un Supabase local recién levantado; si falla, deja el informe y la traza como artefacto.

### Corregido
- `supabase/seed.sql`: las cuentas de prueba tenían fechas y tokens en `NULL`, y Auth no podía leerlas («Database error finding users» al listarlas o cambiarles la contraseña, también en Studio).

## [0.21.3] - 2026-12-06

### Cambiado
- **Escudo nuevo sin personajes** (`public/escudo-hd.png`): el anterior tenía un personaje de una serie con derechos de autor. El nuevo mantiene el mismo escudo con un dónut en el centro, encajado en 1024×1024 sobre fondo negro. Iconos de la PWA y favicon regenerados con `npm run icons`.

## [0.21.2] - 2026-12-06

### Seguridad
- **Cabeceras de seguridad en Vercel** (`vercel.json`): CSP estricta (scripts, estilos y fuentes solo de la propia app; datos e imágenes solo de nuestro Supabase; sin `iframe` de otras webs), HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (sin cámara, micrófono, ubicación, pagos ni USB) y `Cross-Origin-Opener-Policy`. Probadas en local con el build y el Supabase local: todas las pantallas, el panel de admin y la subida de fotos, sin ninguna violación de la CSP. Falta comprobarlas en la preview de Vercel (login con Google y avisos push).

## [0.21.1] - 2026-12-05

Pentest local antes de publicar en Vercel (`docs/security/2026-12-pentest.md`): 62 ataques contra la API con cada rol, un fallo corregido.

**Migración nueva:** `20261205120000_push_endpoint_hosts`. Probada en local con pgTAP (`17_push_endpoint`) y aplicada en la nube con el MCP de Supabase (2026-12-05).

### Corregido
- **Avisos push hacia cualquier dirección (SSRF):** cualquier registrado podía guardar una suscripción con una URL cualquiera (también `http` o una IP privada, insertando directamente en la tabla), y la función `send-push` le habría hecho peticiones. Ahora solo se aceptan los servicios push de Chrome, Firefox, Safari y Edge, y solo a través de `save_push_subscription`.

## [0.21.0] - 2026-12-05

**Migración nueva:** `20261204130000_captain` (columna `player_seasons.is_captain` y `get_squad_stats` devuelve `is_captain`). Probada en local con pgTAP (`16_captain`) y aplicada en la nube el 2026-12-05 con el MCP de Supabase.

### Añadido
- **Capitán:** en el panel, «Plantilla y dorsales» → «Editar» tiene la casilla «Capitán» (puede haber más de uno) y la lista lo indica. En las tarjetas de jugador de la Plantilla, el capitán lleva una «C». Al copiar la plantilla de la temporada anterior, el capitán no se copia.

## [0.20.0] - 2026-12-05

### Añadido
- **Plantilla en tarjetas de jugador:** al entrar, toda la plantilla en tarjetas con foto, dorsal, apodo, nombre completo, posición, sello con la valoración media y PJ · G · A · MVP. Se filtran por posición (con cuántos hay en cada una), entran una tras otra y llevan a la ficha.
- Las vistas de la plantilla pasan a ser pestañas: **Jugadores · Líderes · Lista** (antes, el botón «Mostrar como lista»).

## [0.19.1] - 2026-12-05

Ajustes de la revisión del PR de «Partidos».

### Corregido
- Las pestañas Todos/Jugados/Próximos están siempre a la vista (el recuento aparece al cargar): el titular ya no salta al cambiar de temporada. Y miden 44 px de alto, como el resto de botones.
- Un pabellón de más de 120 caracteres se explica con su frase, en vez del error genérico.
- Test nuevo: al editar un partido fuera de casa se conservan «Visitante» y su pabellón.

## [0.19.0] - 2026-12-04

Pantalla **«Partidos»**: calendario y resultados (`docs/SPEC.md` §8). **Migración nueva:** `20261204120000_match_venue` (`venue` e `is_home` en `matches`), probada en local con pgTAP y aplicada en la nube el 2026-12-04 con el MCP de Supabase (sin avisos de seguridad nuevos).

### Añadido
- **Partidos** (`/partidos`), en la barra entre Plantilla y Rankings: todos los partidos de la temporada en tarjetas, con pestañas Todos, Jugados y Próximos y su recuento.
  - Cada tarjeta: jornada, estado, los dos equipos (el local primero), el marcador o «VS», fecha, hora y pabellón.
  - Marcador en verde si ganamos, rojo si perdemos y blanco si empatamos; el lector de pantalla lo dice con palabras.
- **Panel de admin:** el partido tiene «Local o visitante» y «Pabellón (opcional)».
- Color nuevo `win` (solo para las victorias) e iconos de reloj y ubicación.

### Corregido
- Los titulares solo saltan de línea entre palabras: antes, uno largo podía partirse a mitad de palabra.

## [0.18.1] - 2026-12-04

### Corregido
- **Misma entrada en todas las pantallas:** el titular entra letra a letra en Plantilla, Votar, Rankings, el panel de admin y «Esta página no existe» (antes solo en Rankings y la ficha). Una sola pieza, `PageTitle`.
- **Votar** ya no va en una columna estrecha en mitad de la pantalla: usa el mismo ancho y márgenes que las demás, con las tarjetas en una columna a la izquierda, y la portada y el final empiezan arriba (antes, pegados abajo).

## [0.18.0] - 2026-12-03

Paso 8 de la spec, las notificaciones push (§8). **Migración nueva:** `20261203120000_save_push_subscription` (RPC `save_push_subscription`). Aplicada en la nube el 2026-12-03 con el MCP de Supabase, junto con las dos de push anteriores (`20261119120000` y `20261119140000`); el analizador de seguridad no da avisos nuevos. Falta, para que lleguen los avisos: los secretos de Vault y VAPID y desplegar la Edge Function (`docs/SPEC.md` §9, paso 5), con una preview de Vercel para probar en móviles.

### Añadido
- **Campana «Avisos»** junto a «Salir»: activa o desactiva los avisos en este dispositivo.
  - En iPhone y iPad sin la app instalada, explica cómo añadirla a la pantalla de inicio (Safari solo da avisos a la app instalada).
  - Si el usuario bloqueó los avisos, explica que se reactivan en los ajustes del navegador.
  - En un navegador sin Web Push no aparece.
  - El mensaje de confirmación flota bajo la fila de arriba, cabe en un móvil de 320 px y se va solo a los 5 s.
- **Service worker:** enseña cada aviso (`public/push-sw.js`) y, al pulsarlo, abre «Votar» (votación abierta y queda 1 día) o el inicio (MVP).
- **Cerrar sesión quita los avisos del dispositivo**, para que no le lleguen al siguiente que entre en ese móvil.
- RPC `save_push_subscription` con su test pgTAP (`14_push_subscribe`): si en el mismo móvil entra otra cuenta, el dispositivo pasa a ser suyo. Solo acepta direcciones `https`.
- `node scripts/dev-local.mjs --pwa` (configuración `pwa-supabase-local`, puerto 5176): build + `vite preview` contra el Supabase local, para probar la PWA y los avisos.
- Variable `VITE_VAPID_PUBLIC_KEY` (clave pública VAPID, en `.env.example`).

### Corregido
- **Edge Function `send-push`:** comparaba la clave con `SUPABASE_SERVICE_ROLE_KEY`, pero la tarea programada envía la clave secreta nueva (`sb_secret_…`), que Supabase da en `SUPABASE_SECRET_KEYS`: habría respondido 401 a todo. Ahora usa la nueva (y la antigua si no hay otra, que deja de funcionar a finales de 2026).

### Probado
- En local, con Chrome real: suscripción con Google (FCM), los tres avisos (votación abierta, queda 1 día y MVP), que no se repiten, desactivar, cerrar sesión y borrado de una suscripción caducada (410). Edge, Firefox y los móviles quedan para la prueba manual y la preview del paso 9.

## [0.17.0] - 2026-12-01

Paso 7 de la spec, los rankings (§8). **Migración nueva:** `20261201120000_rankings` (RPC `get_rankings`), aplicada en la nube el 2026-12-01 con el MCP de Supabase.

### Añadido
- **Rankings** (`/rankings`, nueva sección de la barra entre Plantilla y Votar):
  - Histórico del club por defecto, o una temporada, y la competición, con chips de un toque.
  - Siete clasificaciones: Goleadores, Asistencias, Goles + asistencias, Mejor valorado, MVPs, Partidos jugados y Tarjetas.
  - El líder, protagonista: foto grande, apodo y cifra en grande, y un «1» enorme de fondo. Debajo, hasta el 5.º, y «Ver todos» para el resto. Los empatados comparten puesto.
  - Mejor valorado pide nota en al menos un tercio de los partidos con votación cerrada del equipo.
  - Los exjugadores salen en su puesto, marcados.
- RPC `get_rankings(p_season_id, p_competition_id)` con su test pgTAP (`13_rankings`).

### Cambiado
- **Plantilla:** la temporada y la competición también se eligen con chips de un toque, como en Rankings (antes, desplegables). Más separación entre la fila de temporadas y la de competiciones, para que se lean como dos grupos.

## [0.16.4] - 2026-11-29

Tests más fiables. Sin cambios en la app.

### Corregido
- **Tests intermitentes del panel de admin** (12, en 8 archivos):
  - Qué comprobaban: que se había pedido algo (la convocatoria, los goles o la lista que se recarga tras guardar) justo después de ver la pantalla o su aviso.
  - Por qué fallaban: esa petición sale de un `useEffect`, que React puede ejecutar algo más tarde si el PC va cargado. Entonces el test fallaba aunque la app estuviera bien; le pasó al hook de cierre con `MatchEditor`.
  - Ahora esperan a la petición (`vi.waitFor`) o a un dato que solo aparece cuando ya ha llegado.

## [0.16.3] - 2026-11-29

Arreglo del formulario de acceso. Sin migraciones: no hace falta aplicar nada en la nube.

### Corregido
- Registro: el formulario deja pasar contraseñas de 6 o 7 caracteres (`minLength={6}` en `Login.jsx`), pero la nube pide 8 y rechaza el alta con el mensaje de Supabase en inglés. En local no se ve, porque la CLI pide 6. Ahora:
  - al crear una cuenta, el navegador pide 8 caracteres antes de enviar; al entrar no hay límite, para que las cuentas antiguas de 6 o 7 sigan entrando;
  - si Supabase rechaza la contraseña por débil, el aviso sale en español;
  - en local, `supabase/config.toml` pide también 8 (hay que reiniciar Supabase local para que lo aplique).

## [0.16.2] - 2026-11-29

Cadena de suministro del CI. Sin cambios en la app ni migraciones nuevas.

### Seguridad
- **Actions fijadas por SHA:** `ci.yml` y `codeql.yml` usan el commit de cada release (`actions/checkout` v7.0.1, `actions/setup-node` v7.1.0 y `github/codeql-action` v4.39.5) en vez de un tag, que se puede mover. Con el comentario `# vX.Y.Z`, Dependabot las sigue subiendo.
- **Dependabot espera 7 días** (`cooldown`, en `npm` y `github-actions`): una versión recién publicada, que podría ser maliciosa, no se propone hasta pasada una semana. Las actualizaciones de seguridad no esperan.

## [0.16.1] - 2026-11-29

Revisión de seguridad de la pila local de Supabase (Docker) y del CI. Sin migraciones nuevas: no hace falta aplicar nada en la nube. El detalle y los pasos para cada PC están en `docs/security/2026-11-auditoria.md` («Entorno local con Docker»).

### Seguridad
- **Supabase local con menos superficie** (`supabase/config.toml`):
  - Se apaga `analytics`: en Windows solo funciona exponiendo el daemon de Docker en el puerto 2375 sin TLS, y en Linux y macOS mete el socket de Docker en un contenedor. Las páginas de logs de Studio dejan de funcionar en local.
  - Se apagan también `realtime`, el protocolo S3 y los buckets vectoriales, que la app no usa.
  - Studio ya no recibe `OPENAI_API_KEY`.
- **Pasos para cada PC:** la CLI publica todos los puertos en `0.0.0.0`, con claves por defecto y Studio sin contraseña, y con Docker Desktop no se puede limitar a `127.0.0.1`. La auditoría, enlazada desde el README, explica:
  - cómo cerrarlo en el firewall de Windows;
  - qué versiones mínimas hacen falta (Docker Desktop 4.98.0 y WSL 3.0.3);
  - qué ajuste de Docker Desktop no hay que activar.
- **CI con permisos mínimos:** `permissions: contents: read`, y `actions/checkout` ya no guarda el token (`persist-credentials: false`), porque `npm ci` ejecuta scripts de dependencias de terceros.

## [0.16.0] - 2026-11-28

Paso 6 de la spec, la votación (§6). **Migración nueva:** `20261127120000_my_open_votes` (RPC `get_my_open_votes`), aplicada en la nube el 2026-11-28 con el MCP de Supabase.

### Añadido
- **Pantalla de votación** (`/votar`): portada con rayitas que barren la pantalla y el titular letra a letra; una tarjeta por compañero pendiente en orden aleatorio, con la foto a sangre (sin foto, el dorsal enorme), el apodo, una franja con sus datos del partido (minutos y, si los hay, goles y asistencias; al portero, encajados) y la barra de la nota, que empieza sin nota y la escribe con coma. Se vota con «Aceptar nota» o deslizando a la derecha y se salta con «Saltar por ahora» o deslizando a la izquierda (no al último); al arrastrar, la tarjeta se inclina y enseña «Votar 7,5» o «Saltar», y detrás asoman las dos siguientes. Cada voto tiene 5 s para deshacerse antes de enviarse; si se sale en plena cuenta atrás, se envía en ese momento. Varios partidos abiertos se votan uno tras otro, del que cierra antes al último. Al final, «Has votado a todos» con tus notas, que solo ves tú, y cuándo se publican las medias. Con «reducir movimiento», nada vuela.
- **Entrada:** «Votar» en la barra inferior, con un punto azul mientras te falte alguien (se apaga en cuanto la base de datos confirma tu último voto, sin salir de la votación), y en la plantilla el aviso «Votación abierta · Te faltan N compañeros».
- **RPC `get_my_open_votes`** (`security invoker`): a quién puede votar la cuenta en los partidos abiertos, con sus datos del partido y la nota propia; usa la misma regla que el voto (`rls.can_vote`) y nunca da notas de otros.

### Cambiado
- La votación usa los colores de la app (la paleta Donut se descartó tras compararla en una maqueta); se borran los tokens `vote-*`.
- `scripts/dev-local.mjs` usa el puerto que le asigna la vista previa si el 5175 está ocupado.

## [0.15.0] - 2026-11-27

Paso 5 de la spec, panel de admin: desempate de MVP y usuarios (fase 4 de 4; con ella, el panel queda completo). Sin migraciones nuevas: no hace falta aplicar nada en la nube.

**Nota de seguridad:** que ni la propia cuenta ni la de otro superadmin se puedan cambiar lo aplica la interfaz. RLS deja al superadmin editar cualquier perfil (también el suyo); blindarlo en la base de datos pediría una migración.

### Añadido
- **Desempate de MVP**: con la votación cerrada y empate en la mejor media, el editor del partido enseña arriba a los empatados con su media («8,3») para elegir al MVP, y se puede cambiar después. La lista de partidos marca «Empate de MVP» y el inicio del panel avisa de los empates sin resolver. Con la votación abierta no aparece nada: la base de datos solo da empates de partidos ya cerrados. La plantilla cuenta el MVP elegido (vía `get_season_mvps`).
- **Usuarios y roles** (`/admin/usuarios`), solo para el superadmin: cada cuenta con su correo, su rol en una pastilla de color (Superadmin y Admin en azul, Jugador y Viewer en gris) y su ficha con el icono de camiseta; «Hacer admin» (azul) y «Quitar admin» (rojo) con confirmación (al quitarlo, vuelve a jugador si tiene ficha y a viewer si no). Ni la propia cuenta ni la de otro superadmin tienen botones. Un admin no ve la sección y en `/admin/usuarios` lee «Esta página no existe». El rol y la cuenta llegan al panel desde `App`, como el rol a la barra.

## [0.14.0] - 2026-11-26

Paso 5 de la spec, panel de admin: partidos (fase 3 de 4; plan en `tasks/plan.md`, spec §12). Sin migraciones nuevas: no hace falta aplicar nada en la nube.

### Añadido
- **Partidos** (`/admin/partidos?temporada=`): lista de la temporada con etiqueta (`J5`, `Copa J2`), fecha, rival, estado (por jugar, por terminar, votación abierta hasta el…, votación cerrada) y resultado; en los partidos por jugar, en su lugar, «Hacer convocatoria» o cuántos convocados tiene. Alta con la jornada siguiente propuesta y editor con «Datos del partido» (competición, jornada, rival, fecha, hora y resultado). La fecha se elige en un calendario que se abre al tocar el campo, con los atajos «Hoy» y «Próximo domingo»; la hora, en una lista cada 15 minutos que propone la del último partido. Un partido que aún no se ha jugado no puede tener resultado: los goles se desactivan y se explica. «Borrar partido», con confirmación, solo si no está terminado. Una jornada repetida y lo que impidan los triggers se explican con su frase. Tarjeta «Partidos», la primera del inicio del panel.
- **Convocatoria, minutos y tarjetas**, en el editor del partido: de la plantilla, quién va convocado, sus minutos (0-40) y su amarilla o roja, con el recuento («7 de 8»). Se guarda en el orden que no pierde datos (primero los convocados, luego los que salen) y, como «Datos del partido», al guardar vuelve a la lista de partidos, que lo anuncia; si algo falla, se queda en el partido con el error a la vista. Quien tiene goles o penaltis apuntados no se puede quitar, y se explica antes de guardar; lo que rechace la base de datos (un jugador con votos) llega con su frase y la lista vuelve a lo guardado.
- **Goles y penaltis fallados**, en el editor del partido y pensados para el móvil: sin desplegables, con botones grandes paso a paso («+ Gol»: quién marcó y quién asistió, dos toques; un penalti se guarda al tocarlo; «+ Penalti fallado»: quién y tipo). Goleador y asistente solo entre los convocados con minutos (el asistente nunca es el goleador y en un penalti no hay asistencia), con el recuento «3 de 4 con goleador». El marcador manda: avisa de los goles que faltan por asignar sin bloquear y, con todos apuntados, no ofrece más. Penaltis fallados con jugador y tipo. Borrar un gol o un penalti pide confirmación; lo que rechace la base de datos llega con su frase.
- **Terminar y reabrir el partido**: el bloque «Terminar partido» explica lo que falta (resultado, que ya se haya jugado, alguien con minutos), avisa de los goles sin goleador sin bloquear y de hasta cuándo estará abierta la votación (o de que ya no habrá, si pasaron 7 días); con confirmación, termina y abre la votación. Terminado, «Reabrir partido» con confirmación (con votos lo impide la base de datos, con su frase). En el inicio del panel, el aviso «N partidos por terminar».

## [0.13.0] - 2026-11-26

Paso 5 de la spec, panel de admin: jugadores, fotos, plantilla y votantes (fase 2 de 4; plan en `tasks/plan.md`, spec §12). Sin migraciones nuevas: no hace falta aplicar nada en la nube.

### Añadido
- **Fichas de jugadores** (`/admin/jugadores`): activas y archivadas aparte, con posición, correo (de `get_player_emails`, nunca de `players`), estado y si tienen cuenta. Alta y edición en su propia pantalla; archivar con confirmación en el sitio (`ConfirmButton`) y recuperar. Un correo repetido se explica.
- **Fotos de los jugadores**, en la ficha: la app recorta el centro en cuadrado y la reduce a 512 × 512 en webp (jpeg si el navegador no sabe webp), con vista previa antes de subirla. Se cambia (la vieja se borra del almacén) y se quita, con confirmación. Si algo falla a medias, la ficha nunca apunta a un archivo que no existe.
- **Plantilla y dorsales** (`/admin/plantilla?temporada=`): añadir fichas no archivadas con su dorsal (1-99), cambiarlo y quitar con confirmación; un dorsal repetido o quitar a un convocado se explican con la frase de la base de datos. Con la plantilla vacía, «Copiar la plantilla de…» trae la anterior (sin archivados, con sus dorsales) en una sola petición.
- **Votantes de la temporada** (`/admin/votantes?temporada=`): los viewers, cada uno con un interruptor «vota en 2026/27» (`season_voters`). La plantilla vota siempre y no sale en la lista. El interruptor se maneja con teclado y no pierde el foco mientras guarda.

### Cambiado
- **Inicio del panel en tarjetas con icono** (dos columnas en el móvil y tres en escritorio), en lugar de una lista de texto. «Nueva ficha» ya no queda pegado al título cuando baja de línea.

## [0.12.0] - 2026-11-23

Paso 5 de la spec, panel de admin: cimientos, temporadas y competiciones (fase 1 de 4; plan en `tasks/plan.md`, spec §12).

### Añadido
- **Ruta `/admin`**, solo para el staff (a los demás, «Esta página no existe»), y botón «Admin» en la barra. El código del panel se descarga al entrar; si falla, se avisa. Inicio del panel con selector de temporada.
- **Temporadas y competiciones** (`/admin/temporadas`): crear, editar, borrar (con confirmación y solo sin partidos) y marcar la temporada actual, con cada error en una frase (`readableError`).
- **Integridad de los votos** (migración `20261123172150`, con su test pgTAP): un partido o un jugador con votos no se borra, y el MVP a mano solo desempata. RPC `get_mvp_ties` y `set_current_season`. **Aplicada en la nube el 2026-11-24.**

### Corregido
- **Un admin que juega podía votarse a sí mismo**, y el staff elegir como votante a cualquier cuenta. Ahora la cuenta de una ficha no se cambia desde la app y solo se elige a viewers.
- Pulsar en la barra la sección en la que ya estás dejaba la plantilla en «Cargando…».

### Cambiado
- Los selectores de temporada y competición miden 44 px de alto.
- Lo que recibe el foco del teclado ya no queda detrás de la barra flotante (WCAG 2.4.11).
- `react-router` pasa a la 8.5.2 (PR de Dependabot); la navegación, comprobada.
- Fuera de «Fallos conocidos» el aviso del bundle de más de 500 kB: ya no sale (266 kB).
- Si la temporada de la URL ya no existe, la plantilla, la ficha y el panel abren por la inicial; y sin filtro si la que no existe es la competición.

## [0.11.2] - 2026-11-23

Mismo color para lo destacado en la plantilla y en la ficha, decidido por el propietario.

### Cambiado
- **Lo destacado va siempre en azul** (`accent`): la pastilla del líder de la plantilla pasa de amarillo a azul, como la cifra destacada de la ficha. El amarillo queda solo para las tarjetas amarillas y la votación.
- **Dorsales de la lista:** pastilla azul redondeada con número blanco, como la del líder, en lugar del recuadro amarillo.

### Eliminado
- Tokens `highlight` y `on-highlight`, que se quedan sin uso.

## [0.11.1] - 2026-11-23

Corrige la PWA sin red: el service worker precargaba solo los iconos.

### Corregido
- **Precarga vacía del service worker** (desde la 0.5.3): `dist/sw.js` no incluía `index.html`, el JS ni el CSS, así que la app no abría sin conexión. El `override` de `minimatch` 11 rompía `glob` 11.1.0, que pide la 10, y `glob` no encontraba ningún archivo. Ahora se fuerza `glob` 14.0.6, que ya pide `minimatch` ^11.0.5 (sin versiones de la 10 parcheadas para GHSA-g3hv-75wg-m249) y cierra además la alerta GHSA-3g3m-2fjr-6pw4 de `glob`.

### Añadido
- **El build falla** si la precarga no lleva `index.html`, JS y CSS (`scripts/require-app-shell.mjs`, en `workbox.manifestTransforms`): lo vigilan el CI, el hook `Stop` y Vercel.

## [0.11.0] - 2026-11-22

Paso 4 de la spec: la ficha del jugador, sobre la maqueta aprobada por el propietario (docs/SPEC.md §7).

### Añadido
- **Ficha del jugador** en `/jugador/:id` (`PlayerScreen`), con la temporada y la competición de la URL:
  - cabecera con foto (o iniciales), apodo, nombre real y dorsal, posición y estado, y el dorsal de fondo;
  - **medidor de media luna** con la valoración media (`RatingGauge`);
  - **seis cifras** de la temporada con su detalle (`PlayerStatCards`); al portero, goles encajados y porterías a cero;
  - **gráfica «Partido a partido»** en SVG propio (`RatingChart`): nota, media acumulada y media del equipo, con los datos de cada partido al pasar el ratón o el dedo y «Ver como tabla»;
  - **últimos partidos** (`MatchLog`) con «Ver todos los partidos» y, si la votación sigue abierta, hasta cuándo.
- **Movimiento de la ficha:** el apodo entra letra a letra (SplitText) y cada bloque sube al aparecer (ScrollTrigger), con las cifras rodando, el medidor llenándose y la gráfica dibujándose. Con «reducir movimiento», todo quieto.
- **RPC `get_player_match_log`** (migración `20261122120000`, con su test pgTAP): los partidos del jugador con minutos, goles, asistencias y, solo con la votación cerrada, nota y MVP. **Pendiente de aplicar en la nube.**
- Capas nuevas: dominio `src/domain/player.js`, port y caso de uso `getPlayerSheet`, repositorio `player-repository.js` y mappers `toRatingPoint` y `toMatchLogEntry`.

### Cambiado
- `toSquadPlayer` trae también nombre completo, estado, convocatorias, minutos, goles de penalti, partidos valorados y porterías a cero.
- Los filtros de temporada y competición se comparten entre la plantilla y la ficha (`useSeasonFilters` y `SeasonFilters`).
- `countUp` (cifras que ruedan) pasa a `motion.js` y lo usan la plantilla y la ficha.
- `CardsCount` tiene un tamaño grande para la ficha.
- Spec: §7 «Ficha del jugador y su gráfica» y la RPC nueva en §9.

## [0.10.1] - 2026-11-22

Ajuste de la barra inferior, decidido por el propietario.

### Cambiado
- **«Salir» sale de la barra** y pasa arriba a la derecha, en el marco común (`AppShell`), con icono: aparece en todas las pantallas con sesión.
- **Barra inferior:** en el móvil, solo la sección actual lleva texto (pastilla blanca); el resto, solo icono con su nombre para el lector de pantalla. Desde `md`, todas con icono y texto. Se genera desde una lista de secciones (ruta, nombre e icono), preparada para Votar, Rankings y Admin: con 5 botones mide 313 px a 360 px de ancho.
- Iconos de línea en un componente común (`Icon`).

## [0.10.0] - 2026-11-22

Navegación entre pantallas, el primer trozo del paso 4 (ADR-0004).

### Añadido
- **React Router 7** (`react-router`): la plantilla vive en `/` y la ficha en `/jugador/:id`; una dirección desconocida enseña «Esta página no existe». El «atrás» del navegador y del móvil vuelve a la pantalla anterior.
- **Barra inferior flotante** (`BottomNav`): píldora de cristal centrada, con iconos; «Plantilla» marcada como página actual en una pastilla blanca, y «Salir». Deja hueco para el notch y, a 360 px, no provoca scroll horizontal.
- Los apodos de las tarjetas de líderes y de la lista son enlaces a la ficha (`PlayerLink`).
- Ficha del jugador provisional (`PlayerScreen`), con enlace «‹ Plantilla»; su diseño está pendiente de aprobar.
- `vercel.json`: cualquier ruta sirve `index.html`, para poder recargar una ficha en Vercel.

### Cambiado
- La temporada y la competición de la plantilla se guardan en la URL (`?temporada=&competicion=`): al volver de una ficha se mantienen.
- «Salir» pasa de la cabecera de la plantilla a la barra inferior.
- Spec: §5 «Navegación» y paso 4 con la gráfica en SVG propio, en lugar de Recharts o Chart.js.

## [0.9.0] - 2026-11-21

Paso 3 de la spec: la pantalla de la plantilla con estadísticas, que sustituye al saludo provisional tras iniciar sesión.

### Añadido
- Pantalla de la plantilla (`SquadScreen`, docs/SPEC.md §5), con selector de temporada (empieza por la actual) y de competición:
  - **tarjetas de líderes** (vista inicial): Goleadores, Asistencias, Goles + asistencias, Valoración media, MVPs y Tarjetas, con el top 3 de cada una y el primero en una pastilla amarilla (token nuevo `highlight`); las cifras ruedan hasta su valor (quietas con «reducir movimiento»);
  - **lista** (botón «Mostrar como lista»): dorsal (en recuadro amarillo `highlight`), foto y apodo, agrupada por posición y por dorsal; al ordenar por goles, asistencias, valoración, MVPs, partidos o tarjetas, lista única de mayor a menor. Al portero, la columna de goles enseña los encajados.
- Capas nuevas (Clean Architecture):
  - dominio `src/domain/squad.js`: nombre (apodo o nombre), orden, grupos por posición y top 3;
  - port `src/application/ports/squad.js` y caso de uso `createSquadUseCases` (`getSquadFilters`, `getSquadStats`);
  - repositorio `src/infrastructure/supabase/squad-repository.js` (RPC `get_squad_stats`, temporadas, competiciones y URL pública de las fotos).
- Tests de cada capa: dominio, caso de uso, repositorio y pantalla.

### Cambiado
- `App.jsx`: con sesión iniciada se ve la plantilla (con «Salir»), en lugar de la pantalla provisional de saludo.
- Spec §5: nueva sección «Pantalla de la plantilla» con lo decidido sobre la maqueta.

## [0.8.0] - 2026-11-21

El formulario del login pasa a una tarjeta de cristal centrada sobre el fondo de rayitas.

### Cambiado
- `Login.jsx`: tarjeta centrada con escudo, título, campos redondeados, separador y botones en píldora; el mensaje de error va bajo los campos. Solo tokens de `src/index.css`.

### Añadido
- Icono de Google en «Continuar con Google» (`public/google.svg`, decorativo).

## [0.7.0] - 2026-11-21

Primera animación: el login estrena un fondo de rayitas que fluyen, al estilo de DeepBook. Queda lista la base para las demás animaciones.

### Añadido
- GSAP (`gsap` y `@gsap/react`) para la animación. La decisión, con las alternativas y lo que pesa, está en `docs/adr/0003-animacion-con-gsap.md`.
- `useMotion` (`src/infrastructure/ui/motion.js`): el único punto de entrada a GSAP.
  - Solo anima si el dispositivo no pide reducir movimiento.
  - Limpia las animaciones al salir de la pantalla.
- Fondo animado del login (`StripeField`), dibujado en `<canvas>` con los colores de los tokens:
  - rayitas verticales grises que suben por curvas paralelas, con destellos azules sueltos;
  - un botón para pausarlo y reanudarlo (WCAG 2.2.2);
  - con «reducir movimiento», quieto y sin botón;
  - decorativo: el lector de pantalla no lo anuncia.
- Tests:
  - `StripeField.test.jsx` comprueba que se redibuja en cada fotograma, que el botón lo pausa y lo reanuda, que con «reducir movimiento» se dibuja una sola vez, que deja de dibujar al salir y que el lector de pantalla no lo anuncia;
  - `src/test/setup.js` añade un `matchMedia` falso y un contexto de canvas falso, porque jsdom no trae ninguno de los dos.

### Cambiado
- Login: una cabecera con el fondo animado detrás del escudo y el título; el formulario va debajo, sobre negro, para que ninguna rayita quede detrás del texto pequeño.
- Spec (§11), `CLAUDE.md` y la skill `frontend-workflow`: la animación de entrada es el campo de rayitas, todas las animaciones pasan por `useMotion` y lo que se mueva más de 5 s lleva botón de pausa (WCAG 2.2.2).

## [0.6.0] - 2026-11-21

El sistema de diseño llega al código: colores, fuente y estilos de texto propios, y el login y el inicio con la dirección visual nueva.

### Añadido
- Tokens del sistema de diseño en `src/index.css` (`@theme` de Tailwind 4), tal como los describe la §11 de la spec:
  - base en negro, blanco y azul eléctrico, más los `vote-*` de la votación;
  - la paleta por defecto de Tailwind se borra, así que un color suelto (`yellow-400`) ya no genera nada.
- Fuente Archivo alojada en la propia app (`@fontsource-variable/archivo`), con sus anchos del 62 % al 125 %.
- Estilos de texto como clases: `type-display`, `type-number`, `type-name`, `type-title`, `type-body`, `type-label` y `type-small`.
- Anillo de foco único para toda la app: azul, de 2 px y separado 2 px del control.
- Configuración `dev-sin-supabase` en `.claude/launch.json`: arranca la app sin `.env`, con los valores falsos de los tests, para revisar pantallas.
- Skill `frontend-workflow` (`.claude/skills/frontend-workflow/`): la ruta de trabajo del frontend (en qué paso estamos, qué skill usar en cada etapa y dónde parar a preguntar) y las reglas del sistema de diseño, para que el agente no se desvíe.

### Corregido
- Contraste insuficiente en el login: el borde de los botones secundarios (2,7:1) y el contorno de los campos (1,2:1) no llegaban al 3:1. Ahora tienen borde en `border` (4,5:1).

### Cambiado
- Login e inicio con la dirección visual nueva: título en Archivo estrecha, botón principal azul, campos con borde, enlace en azul claro y saludo que parte los correos largos.
- `CLAUDE.md`: el frontend sigue `frontend-workflow`; la dirección visual queda decidida (negro, blanco y azul eléctrico; Donut solo en la votación; Archivo; animación con GSAP); `figma:*` se permite para diseño cuando haya un plan con escritura.
- Spec: pantalla de votación decidida con un prototipo (§6: tarjeta por compañero en orden aleatorio, nota de 1 a 10 que empieza vacía, deslizar a la derecha para votar y a la izquierda para saltar, 5 s para deshacer y datos del partido junto al apodo) y nueva §11, «Diseño visual» (colores, tipografía, movimiento y motivo).

## [0.5.3] - 2026-11-20

Corrige la alerta de Dependabot #2 (seguridad de dependencias de desarrollo).

### Corregido
- `minimatch` 10.2.6 con DoS por amplificación de patrones (GHSA-g3hv-75wg-m249 / CVE-2026-118764). Afectaba solo al build (vía `vite-plugin-pwa` → `workbox-build` → `glob`). Se fuerza `minimatch` 11.0.9 con `overrides` en `package.json`.

## [0.5.2] - 2026-11-19

Menos superficie expuesta en la API, a raíz del analizador de seguridad de Supabase en la nube.

### Cambiado
- `app_role`, `is_staff`, `is_superadmin` y `can_vote` pasan del esquema `public` al esquema `rls`: siguen funcionando para las políticas, pero ya no se pueden llamar por la API.
- `pg_net` se reinstala en el esquema `extensions` en lugar de `public`.
- Tests: `08_hardening` comprueba qué funciones quedan en la API y `09_notifications` dónde vive `pg_net`.

## [0.5.1] - 2026-11-19

Escudo en alta resolución e iconos de la PWA.

### Corregido
- **PWA no instalable:** faltaban iconos de 192 y 512 px. Ahora se generan desde `public/escudo-hd.png` (1024×1024) con `npm run icons`: 64, 192, 512, maskable, iPhone (180) y favicon, con fondo negro.
- El escudo del login y de la pantalla de inicio se veía borroso en móviles; ahora usa el de 512 px.

### Cambiado
- Spec: nombres reales de las competiciones (Primera División Liga Local y Copa); pabellón y local/visitante, decidido no añadirlos por ahora.

## [0.5.0] - 2026-11-19

Backend de las notificaciones push de la votación (falta que la PWA pida permiso y guarde la suscripción).

### Añadido
- Tres avisos por partido, cada uno una sola vez: **votación abierta** (a los votantes de la temporada), **queda 1 día** (solo a quien le falta algún compañero) y **MVP del partido** al cerrarse (a todos los registrados con notificaciones).
- `claim_pending_notifications()`: calcula los avisos pendientes y los marca como enviados en el mismo paso. Solo la puede llamar el servidor.
- Edge Function `send-push` (Web Push con VAPID): envía los avisos y borra las suscripciones caducadas.
- Tarea `pg_cron` cada 15 minutos que llama a la función; la URL y la clave se leen de Vault.
- Tests: `09_notifications` (pgTAP) y `deliver.test.ts` (Vitest).

## [0.4.1] - 2026-11-18

Auditoría de seguridad del backend y corrección de los hallazgos elegidos (`docs/security/2026-11-auditoria.md`).

### Corregido
- Cualquier usuario registrado podía leer el correo de todos los jugadores. Ahora solo el staff, con `get_player_emails()`.
- Una cuenta con el correo **sin confirmar** se quedaba con la ficha del jugador y el rol `player`. Ahora la ficha solo se vincula al confirmar el correo.
- El admin no podía cambiar ni borrar fotos de jugadores (faltaba la política de lectura en Storage).
- Borrar la cuenta de alguien que había votado cambiaba medias y MVP ya cerrados. Ahora no se puede borrar.
- Permisos sobrantes: la API ya no tiene `TRUNCATE`, `TRIGGER` ni `REFERENCES`; las funciones auxiliares no las ejecutan anónimos; eliminada `current_player_id`.

### Cambiado
- Spec: fotos públicas por URL por decisión expresa; confirmación de correo obligatoria en la nube.

## [0.4.0] - 2026-11-18

El backend gana una red de seguridad: Supabase en local, 90 tests SQL que se ejecutan con un comando (también en CI) y dos reglas nuevas de votación.

### Añadido
- Supabase local con la CLI y Docker (ADR-0002): `npm run db:start`, `db:reset`, `db:test` y `db:stop`.
- Tests pgTAP en `supabase/tests/database/`: roles, vínculo ficha↔cuenta, validaciones, votación, anonimato, estadísticas y fotos.
- Job `database` en CI que arranca Supabase y ejecuta los tests SQL.
- **Viewers votantes:** el staff elige por temporada qué viewers pueden votar (tabla `season_voters`). Su voto pesa igual y es anónimo.

### Cambiado
- **Voto definitivo:** un voto emitido ya no se puede cambiar ni borrar (antes se podía cambiar mientras la votación estaba abierta).
- `votes.voter_id` pasa a ser la cuenta del votante (`profiles.id`) en lugar de su ficha, para que voten los viewers elegidos.
- `seed.sql` crea cuentas sin contraseña para sus jugadores ficticios.

## [0.3.0] - 2026-11-16

Se añaden tests, integración continua y se reorganiza el frontend en Clean Architecture para que cada feature futura sea más fácil de probar y mantener.

### Añadido
- Tests con Vitest + React Testing Library, con cobertura mínima exigida.
- CI en GitHub Actions (lint, tests con cobertura y build en cada PR y en `main`).
- Hooks de Claude: formateo con Prettier tras cada edición y comprobación final de lint + tests + build.
- ADR-0001 con la decisión de Clean Architecture (`docs/adr/`).
- Capas `domain`, `application` e `infrastructure`; ports y casos de uso de autenticación.
- Regla de dependencia entre capas vigilada por oxlint.

### Cambiado
- Supabase y la UI migrados a `infrastructure/`; documentación actualizada.

## [0.2.0] - 2026-11-14

Paso 2 del SPEC: ya se puede iniciar sesión y la app sabe qué rol tiene cada usuario.

### Añadido
- Cliente de Supabase y variables de entorno (`.env.example`).
- Login con email y con Google.
- Contexto de sesión con el rol del usuario (`profiles.role`).

## [0.1.0] - 2026-11-14

Proyecto base.

### Añadido
- Vite + React + Tailwind CSS 4 + PWA (`vite-plugin-pwa`).
- Backend en Supabase: esquema inicial con RLS y datos de prueba (`seed.sql`, solo desarrollo).
