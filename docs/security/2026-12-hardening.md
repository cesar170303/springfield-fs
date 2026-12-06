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
