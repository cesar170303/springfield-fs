# Hardening antes de Vercel (2026-12)

Programa de 20 puntos en cinco fases. La auditoría inicial (Fase 0) está en la conversación del 2026-12-06; aquí queda lo que se ha hecho y cómo se ha comprobado. Al cerrar, la tabla final.

## Fase 1 — Claves y secretos (#1–#3)

### #1 Ocultar API keys
- Variables `VITE_*` (acaban en el bundle): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_VAPID_PUBLIC_KEY`. Las tres son públicas por diseño.
- Búsqueda de `service_role`, `sb_secret_`, `PRIVATE KEY` y JWT en `src/`, `public/`, `index.html`, `vercel.json` y `.github/`: sin resultados.
- Build real (con el `.env` de desarrollo, a una carpeta temporal) escaneado con un script que busca `sb_secret_`, claves privadas, `service_role` y JWT (decodifica su `role` sin mostrar el valor). Antes se comprobó que detecta un `sb_secret_` y un JWT `service_role` falsos. Resultado: sin secretos; el bundle lleva la URL del proyecto y una clave `sb_publishable_`.

### #2 Eliminar secretos de Git
- Solo `.env.example` está versionado; `.gitignore` cubre `.env*`.
- gitleaks 8.30.1 (imagen Docker oficial) sobre todo el historial (`--all`, 96 commits): sin fugas. Antes se comprobó que detecta un token falso en un repo temporal.
- CI: job `secrets` con `gitleaks/gitleaks-action` v3.0.0 fijada por SHA; revisa los commits de cada PR y de cada push a `main`.
- GitHub: secret scanning, push protection y Dependabot security updates activos (API, 2026-12-06).

### #3 Clave pública para la base de datos
- El frontend usa la clave publishable (`sb_publishable_…`) en `VITE_SUPABASE_ANON_KEY`. La secret solo vive en los secrets de la Edge Function `send-push` y en Vault.
- Las claves legacy (`anon` y `service_role`, JWT) dejan de funcionar a final de 2026. Pendiente: poner la publishable en Vercel y, cuando nada use las legacy, desactivarlas en el Dashboard (reversible).
- Este punto se da por cerrado cuando acabe la Fase 2 (permisos de la base de datos).

## Fase 2 — Base de datos y autorización (#4–#8)

Migración `20261206120000_least_privilege` (0.21.4) y test `18_least_privilege.test.sql`, visto en rojo (15 de 18) antes de la migración. RLS sigue siendo la barrera principal; los permisos (`grant`) son la segunda: Postgres los mira antes que las políticas y, si faltan, responde `42501` sin llegar a RLS ni a los triggers.

### #4 RLS
- Las 12 tablas de `public` tienen RLS y políticas `to authenticated` (nube, 2026-12-06). Sin vistas.
- `validate_goal`, `validate_match_score` y `validate_squad_player` (funciones de trigger) ya no las ejecuta nadie desde la API; los triggers se siguen disparando igual.
- Avisos 0029 del advisor («un usuario con sesión puede ejecutar una función `security definer`»): son las 8 RPC del API que lo necesitan a propósito, cada una con `search_path=''` y `auth.uid()` dentro:
  - `get_squad_stats`, `get_player_rating_timeline`, `get_season_mvps`, `get_player_match_log`, `get_mvp_ties` y `get_rankings`: calculan totales y medias leyendo votos que el usuario no puede leer; solo devuelven medias de votaciones cerradas, nunca votos sueltos.
  - `get_player_emails`: solo responde al staff (lo comprueba dentro).
  - `save_push_subscription`: guarda el dispositivo del propio usuario y valida el endpoint; es la única vía de escritura de `push_subscriptions`.

### #7 Quién puede hacer qué

| Tabla | Sin sesión | Con sesión (lectura) | Escritura |
|---|---|---|---|
| `seasons`, `competitions`, `matches`, `player_seasons`, `match_squad`, `goals`, `missed_penalties` | nada | todos | staff |
| `players` | nada | todos, sin `email` (el staff, con `get_player_emails`) | staff; `user_id` nadie (se vincula por correo confirmado) |
| `profiles` | nada | el suyo; el staff, todos | solo el superadmin, y solo la columna `role`; los crea `handle_new_user` |
| `season_voters` | nada | el staff y el propio viewer | staff: alta (`season_id`, `user_id`) y baja; nunca edición |
| `votes` | nada | solo los propios | votar (`match_id`, `rated_id`, `score`) si `rls.can_vote`; ni cambiar ni borrar |
| `push_subscriptions` | nada | los propios | borrar los propios; alta solo con `save_push_subscription` |

- `anon`: sin permisos en tablas ni secuencias de `public`.
- `alter default privileges` (forma de la [doc de Supabase](https://supabase.com/docs/guides/api/securing-your-api)): lo que cree `postgres` en `public` nace sin permisos para `anon`, y ninguna función nueva de `postgres` (en cualquier esquema) es ejecutable por `PUBLIC`. Ese último va sin `in schema` porque los defaults por esquema se suman a los globales y no pueden quitar uno. Consecuencia: una función nueva en `rls` o `private` necesita su `grant` explícito (ya se hacía así); en `public`, `authenticated` lo recibe por el default de Supabase.

### #8 Campos que no se pueden manipular
- Permisos por columna en `votes` (`voter_id` y `created_at` los pone la BD), `profiles` (solo `role` se actualiza) y `season_voters` (`added_by` lo pone la BD).
- Cliente: `createCompetition` y `updateCompetition` mandan solo `name` y `type` (test del repositorio).

### Revisión adversarial (Supabase local, API REST)
Como jugador con cuenta vinculada, como superadmin y sin sesión, 19 intentos: leer votos (322 en el seed), votar en nombre de otro, llamar a funciones privadas, subirse a superadmin, crear un perfil, añadirse como votante, vincularse otra ficha, cambiar el correo de otro perfil, apuntarse o borrar goles, cambiar minutos, resultado o MVP. **Ninguno funcionó**: `401`/`403` con `42501`, o 0 filas por RLS; los datos, comparados antes y después, sin cambios. El gol inventado lo para antes un trigger (`P0001`); que un no-staff no inserta goles ya lo cubre pgTAP.

La app contra el Supabase local: registro, plantilla, votar, crear y editar competición, añadir y quitar votante y hacer admin, sin errores nuevos.

### En la nube (2026-12-06)
- Migración aplicada con el MCP de Supabase. Comprobado con consultas de catálogo: `anon` sin permisos en ningún objeto de `public`; las columnas de `profiles`, `votes` y `season_voters` como en la tabla; ninguna función de trigger de `public` ejecutable; los defaults de funciones de `postgres` ya no dan `EXECUTE` a `PUBLIC` ni a `anon`.
- Advisors de seguridad: los mismos de antes y ninguno nuevo. Son los 8 × 0029 justificados arriba y la protección de contraseñas filtradas (solo en el plan Pro).

## Fase 3 — Sesión, contraseñas y abuso (#9–#12)

### #9 Sesión
- La sesión vive en `localStorage` (sin cookies propias). Lo compensan la CSP estricta, que no haya HTML de usuario (`dangerouslySetInnerHTML`: 0) y el cierre de sesión que también quita los avisos.
- **PKCE** (`client.js`, `flowType: 'pkce'`, [doc](https://supabase.com/docs/guides/auth/sessions/pkce-flow)): Google y los enlaces de correo vuelven con `?code=`, de un solo uso y 5 minutos, que solo canjea el navegador que empezó. Antes (`implicit`) los tokens venían en la URL. Test: `client.test.js`.
- Confirmar el correo en otro navegador deja el correo confirmado pero sin sesión allí: el login dice «Correo confirmado. Entra con tu contraseña». Un enlace caducado (`otp_expired`) u otro error también se explican, y el código o el error se borran de la URL (`ui/auth-redirect.js`; tests en `auth-redirect.test.js` y `Login.test.jsx`). Probado en el navegador con un `?code=` falso.

### #10 y #11 Contraseñas y errores
- Sin contraseñas propias: las guarda Supabase Auth (bcrypt). Mínimo de 8 al registrarse (`Login.jsx` y Dashboard).
- `auth-gateway.js` traduce por `error.code` ([códigos](https://supabase.com/docs/guides/auth/debugging/error-codes)): credenciales, correo sin confirmar, contraseña débil, demasiados intentos, captcha y sin conexión. El resto, frase genérica: nunca el texto de Supabase. El registro con un correo que ya existe no lo confirma. Tests en `auth-gateway.test.js`.

### #12 Bots: Cloudflare Turnstile
- Registro y entrar con contraseña mandan `options.captchaToken` ([doc](https://supabase.com/docs/guides/auth/auth-captcha)). Google no lo necesita.
- Script oficial con render explícito, cargado solo en el login (`browser/turnstile.js`), sin paquete npm. Widget `appearance: 'interaction-only'`: solo se ve si Cloudflare necesita que la persona pulse. Cada token vale para un intento; después se pide otro.
- `VITE_TURNSTILE_SITE_KEY` (pública). Sin ella no hay captcha (local y tests). CSP: `challenges.cloudflare.com` en `script-src` y `frame-src` ([doc](https://developers.cloudflare.com/turnstile/reference/content-security-policy/)).
- Probado en el navegador con la clave de prueba de Cloudflare (`turnstile-prueba` en `.claude/launch.json`, puerto 5177) contra el Supabase local, que no exige captcha.

### Pasos de Dashboard (los hace el propietario)
**Captcha activo desde el 2026-12-26** (pasos 1, 2 y 8, este solo en Production): sin token, Supabase responde `captcha_failed`; desde el login publicado, el intento llega a comprobar la contraseña. En las previews no se puede entrar con contraseña.

**Orden importante si hay que repetirlo:** activa el captcha en Supabase el mismo día que la app desplegada tenga `VITE_TURNSTILE_SITE_KEY`. Si Supabase lo exige y la app no manda token, nadie puede entrar con contraseña ni registrarse.

1. **Cloudflare** (cuenta gratuita) → Turnstile → *Add widget*: modo *Managed*, hostnames = el dominio de Vercel. Guarda la *site key* y la *secret key*.
2. **Supabase → Authentication → Attack Protection** (en la doc, «Bot and Abuse Protection»; ruta `/dashboard/project/_/auth/protection`) → *Enable CAPTCHA protection* → proveedor *Turnstile* → pega la *secret key*.
3. **Authentication → Sign In / Providers → Email:** «Confirm email» activado, «Secure email change» activado, *Minimum password length* 8, *Password requirements* «Letters and digits».
   **Activo desde el 2027-01-01 (0.37.1):** «Require current password when updating» ([doc](https://supabase.com/docs/guides/auth/password-security#require-current-password-when-changing-password)), igual que `require_current_password` en `supabase/config.toml`. Sin ella, quien tenga una sesión abierta puede poner otra contraseña sin saber la actual. No afecta a recuperarla con el código (probado en local, `e2e/recuperar.spec.js`, y por el propietario en producción).
4. **Authentication → Emails → SMTP Settings:** SMTP propio (Resend o Brevo con dominio; sin dominio, una cuenta Gmail del equipo con contraseña de aplicación). Con el SMTP de Supabase solo salen unos pocos correos por hora.
5. **Authentication → Rate Limits** (con SMTP propio): correos 30 por hora; inicios de sesión y registros, el valor por defecto (30 cada 5 min por IP); refrescos de token, el valor por defecto.
6. **Authentication → Sessions:** «Detect and revoke potentially compromised refresh tokens» activado (intervalo de reutilización 10 s).
   **Authentication → Emails → Reset password:** asunto y texto de `supabase/templates/recovery.html`, con `{{ .Token }}` y sin enlace. Tiene que estar antes de publicar la 0.36.0: sin eso llega un enlace y no hay código que escribir.
7. **Authentication → URL Configuration** (al tener dominio): *Site URL* `https://<dominio>`; *Redirect URLs* exactas, sin comodines: `https://<dominio>` y `http://localhost:5173`.
8. **Vercel** (Production y Preview): `VITE_TURNSTILE_SITE_KEY` con la *site key*.
## Fase 4 — Datos que entran y salen (#13–#17)

### #13 Consultas parametrizadas
- Sin SQL armado con texto del usuario: el cliente usa el constructor de supabase-js (`.eq`, `.in`) y `.rpc`, sin `.or()`, `.filter()` ni `.ilike()` con texto libre; en plpgsql, el SQL dinámico solo usa `%I` con nombres fijos.

### #14 Validar las entradas
- Migración `20261206130000_text_limits` (0.22.1): CHECK con nombre en `players` (nombre y apellidos 1–60, apodo 1–30 o sin apodo, correo ≤ 254), `matches.opponent` (1–80), `competitions.name` (1–60), `seasons.name` (1–20) y `profiles.full_name` (1–100 o vacío). Con `btrim`: un texto solo de espacios cuenta como vacío. Antes se comprobó en la nube (solo `max(char_length(…))`) que ningún dato pasaba de los límites.
- `handle_new_user` recorta a 100 el nombre que manda cualquiera al registrarse y lo deja vacío si viene en blanco: el alta nunca falla por el límite.
- Test `19_text_limits.test.sql`: 16 de 18 en rojo antes de la migración.
- Cliente: los límites viven en `src/domain/text-limits.js`; `maxLength` en los campos del panel y una frase en español por cada CHECK en `errors.js`. Esquemas zod 4 (`src/domain/form-schemas.js`, [doc](https://zod.dev/error-customization)) en ficha, partido, competición y temporada: el formulario explica el primer error antes de enviar. zod solo entra en el chunk diferido del panel.
- Parámetros de la URL: la ficha ya trataba un id que no es un entero positivo como «no encontrado», y los filtros ya cambiaban una temporada o competición inexistente por la de por defecto.

### #15 Contenido del usuario
- Sin HTML de usuario (`dangerouslySetInnerHTML` e `innerHTML`: 0); React escapa. Test en `PlayerScreen.test.jsx`: un apodo `<img src=x onerror=…>` con la animación letra a letra (`SplitText`) se enseña como texto y no crea ninguna imagen. Sin DOMPurify: no hace falta.

### #16 Archivos subidos y #17 datos necesarios
- Sin cambios: bucket de fotos con 2 MB, webp/jpeg/png y solo el staff sube (Fase 0); los errores de Auth ya no enseñan el texto de Supabase (Fase 3).

### Comprobado en el navegador (Supabase local)
- Un nombre de solo espacios en una ficha: el panel lo explica y no guarda. Un apodo con espacios se guarda y la ficha lo anima bien, letra a letra.

### En la nube (2026-12-06)
- Migración aplicada con el MCP de Supabase. Comprobado con consultas de catálogo: los 8 CHECK `*_length` existen y `handle_new_user` recorta el nombre, sin permiso de ejecución para `anon` ni `authenticated`.
- Advisors de seguridad: los mismos de antes (8 × 0029 justificados en la Fase 2 y la protección de contraseñas filtradas), ninguno nuevo.

## Fase 5 — Transporte, cabeceras y dependencias (#18–#20)

### #20 Dependencias
- `npm audit` (2026-12-06): 0 vulnerabilidades de ninguna gravedad en 590 paquetes, también con `--omit=dev`. `package-lock.json` en git, CI con `npm ci`, Dependabot (npm y actions), actions fijadas por SHA y CodeQL.
- CI: paso `npm audit --audit-level=high --omit=dev` tras `npm ci` (job `check`). Sin rojo posible sin instalar algo vulnerable (no se hace): comprobado que corre y sale 0.

### #18 Cabeceras
- Las de la 0.21.2 siguen igual (HSTS 2 años con `includeSubDomains` y **sin `preload`**, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP).
- CSP en **Report-Only** (0.22.2) para la primera preview ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy-Report-Only)): el navegador avisa en la consola de cada violación sin bloquearla. Mientras tanto `frame-ancestors` no protege, pero `X-Frame-Options: DENY` sí. **Bloqueando desde la 0.35.3 (2026-12-26):** la web publicada no daba avisos en las páginas públicas y la app entera (recorrido E2E, captcha, fotos, panel, service worker y Sentry) funciona en local con esta misma CSP bloqueando. Si algo falla en producción, se vuelve atrás con el nombre de la cabecera.

### Pasos en la preview de Vercel (con el propietario; antes de tocar Vercel, parar y avisar)
1. Variables (Production y Preview): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (la `sb_publishable_…`), `VITE_VAPID_PUBLIC_KEY` y `VITE_TURNSTILE_SITE_KEY`.
2. Supabase → Authentication → URL Configuration: *Site URL* y *Redirect URLs* exactas del dominio (solo `https`, más `http://localhost:5173`). Google Cloud: redirect autorizado = callback de Supabase y pantalla de consentimiento publicada.
3. En la preview, con la consola abierta: login con correo y con Google, Turnstile, subir una foto, ficha y gráficas, votar, instalar la PWA y modo sin red (y avisos push si `send-push` está desplegado). Anotar cada aviso `[Report Only]` de la CSP.
4. Cabeceras reales: `curl.exe -I https://<dominio>`. #19 HTTPS: `curl.exe -I http://<dominio>` → `308` a `https`.
5. Con la consola limpia: `Content-Security-Policy-Report-Only` → `Content-Security-Policy` en `vercel.json`, y repetir el punto 3.

## Cierre (2026-12-06)

### Tabla final

| # | Punto | Estado | Cómo queda |
|---|---|---|---|
| 1 | Ocultar API keys | ✅ | Solo `VITE_*` públicas en el bundle; build escaneado sin secretos |
| 2 | Secretos fuera de Git | ✅ | Historial limpio (gitleaks), job `secrets` en el CI, push protection en GitHub |
| 3 | Clave pública para la BD | ✅ / ⏳ | Frontend con `sb_publishable_…`; falta ponerla en Vercel y desactivar las legacy |
| 4 | RLS | ✅ | 12 tablas con RLS; 8 × 0029 justificados; triggers fuera del API |
| 5 | Datos sensibles | ✅ | Correos solo dueño y staff; secretos en Vault y en los secrets de funciones |
| 6 | Auth en el servidor | ✅ | `auth.uid()` y rol de `profiles` en políticas y RPC |
| 7 | Acceso a registros | ✅ | `anon` sin permisos; lo nuevo nace cerrado; matriz por tabla |
| 8 | Campos no manipulables | ✅ | Permisos por columna en `votes`, `profiles` y `season_voters` |
| 9 | Sesión | ✅ / ⏳ | PKCE; falta reutilización de refresh tokens y URLs exactas (Dashboard) |
| 10 | Contraseñas | ✅ / ⏳ | «Confirm email» activo; faltan mínimo 8 con letras y números en el Dashboard |
| 11 | Rate limiting | ✅ / ⏳ | Errores genéricos; faltan SMTP propio y límites (Dashboard) |
| 12 | Bots | ✅ | Turnstile activo en producción desde el 2026-12-26 |
| 13 | Queries parametrizadas | ✅ | Sin SQL armado con texto del usuario |
| 14 | Validar entradas | ✅ | CHECK de longitud, `maxLength` y zod en el panel |
| 15 | Sanitizar contenido | ✅ | Sin HTML de usuario; test XSS del apodo |
| 16 | Archivos subidos | ✅ | 2 MB, webp/jpeg/png, solo staff, recomprimidas |
| 17 | Datos necesarios | ✅ | Sin `select *` ni logs; errores sin detalles técnicos |
| 18 | Cabeceras | ✅ | Todas puestas; la CSP bloquea desde la 0.35.3 |
| 19 | HTTPS | ⏳ | Vercel redirige con 308; comprobar con `curl.exe` en la preview |
| 20 | Dependencias | ✅ | `npm audit` 0 (590 paquetes); paso en el CI; Dependabot y CodeQL |

⏳ = depende del Dashboard o de la preview de Vercel.

### Comprobación final
- Lint sin avisos, 755 tests con cobertura (97 % de líneas) y build correctos. pgTAP 296/296 con las migraciones de la Fase 4 (la última vez que cambió la base de datos).
- `npm audit`: 0 vulnerabilidades, con y sin `--omit=dev`.
- Advisors de seguridad en la nube: solo los 8 × 0029 justificados y la protección de contraseñas filtradas (plan Pro). Los de rendimiento son informativos (claves ajenas sin índice e índices sin usar con pocos datos); no son de seguridad.

### Revisión de seguridad del diff (fases 1–5)
- Sin fallos bloqueantes. Comprobado: el aviso del login no puede borrar el `?code=` antes de que Supabase lo canjee (`App` no monta `Login` hasta que `getSession` termina, y eso espera al canje); el token de Turnstile es de un solo uso; zod va solo en el chunk del panel; ningún secreto en el diff.
- Menores, sin arreglar: los formularios validan con `trim` pero guardan el texto tal cual (espacios al principio o al final se guardan); si un login con Google falla en el mismo navegador con `?code=`, el aviso dice «Correo confirmado», que no encaja del todo.

### Lo que falta en los Dashboards (lo hace el propietario)
1. **Supabase → Authentication:** «Secure email change», contraseña mínima 8 con letras y números, SMTP propio, rate limits, detección de refresh tokens reutilizados y URLs exactas (pasos de la Fase 3).
2. ~~Captcha en Cloudflare, Supabase y Vercel~~: hecho el 2026-12-26.
3. **Supabase → API Keys:** cuando nada use las legacy, desactivarlas.
4. **Vercel:** variables y preview, con los pasos de la Fase 5; después, CSP de vuelta a `Content-Security-Policy`.
5. **Google Cloud:** redirect autorizado y pantalla de consentimiento publicada.

### Riesgos residuales
1. ~~Registro en masa de bots~~: captcha activo desde el 2026-12-26.
2. Con el SMTP de Supabase, la confirmación no llega si el equipo se registra a la vez.
3. ~~La CSP no bloquea nada~~: bloquea desde la 0.35.3.
4. La sesión vive en `localStorage`: un XSS podría leerla; lo mitigan la CSP y que no haya HTML de usuario.
5. Plan gratuito: sin copias descargables y se pausa tras 7 días sin uso.
6. Sin protección de contraseñas filtradas (solo en el plan Pro).
7. ~~Sin «He olvidado mi contraseña»~~: se recupera con un código por correo desde la 0.36.0.
8. Pedir dos códigos seguidos para el mismo correo da «Demasiados intentos» solo si tiene cuenta (límite de Supabase por cuenta): quien lo sepa puede averiguar si un correo está registrado. Lo frena el captcha, uno por petición; no se puede evitar desde la app.
