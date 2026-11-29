# Auditoría de seguridad del backend — noviembre 2026

**Fecha:** 2026-11-18 · **Alcance:** esquema de Supabase tras las migraciones `20261114120000_initial_schema` y `20261118120000_final_votes_and_guest_voters` · **Entorno:** Supabase local (nada se ha probado contra la nube).

> Todos los hallazgos elegidos están corregidos y aplicados en la nube desde el 2026-11-19 (migraciones `20261118120000` y `20261118130000`).

## Cómo se ha revisado
- `supabase db advisors --type security`: **sin avisos**.
- Revisión manual de RLS, permisos de tablas y funciones, triggers de Auth y Storage.
- Cada hallazgo marcado como «Demostrado» se ha reproducido en local dentro de una transacción deshecha, con los jugadores ficticios del seed.

## Resumen

| # | Gravedad | Hallazgo | Estado |
|---|---|---|---|
| 1 | **Alta** | Cualquier registrado lee el correo de todos los jugadores | **Corregido** |
| 2 | **Alta** (si la confirmación de correo está desactivada) / Media | Suplantación de ficha registrándose con el correo de un jugador sin confirmarlo | **Corregido** (requiere confirmación activada en la nube) |
| 3 | Media (funcional) | El admin no puede cambiar ni borrar fotos | **Corregido** |
| 4 | Media | Las fotos son públicas sin iniciar sesión | **Aceptado**: se mantienen públicas; spec corregida |
| 5 | Media | Borrar una cuenta o una ficha borra sus votos y cambia medias ya cerradas | **Corregido**: no se puede borrar una cuenta con votos |
| 6 | Baja | Permisos sobrantes en tablas (`TRUNCATE`, `TRIGGER`, `REFERENCES`) | **Corregido** |
| 7 | Baja | Funciones auxiliares ejecutables por usuarios anónimos; una sin uso | **Corregido** |
| 8 | Info | Política de contraseñas y confirmación de correo | **Corregido** en la nube (sin protección de contraseñas filtradas: requiere plan de pago) |
| 9 | Info | Con muy pocos votantes, la media puede delatar una nota | **Aceptado**: la media se muestra siempre |

## Hallazgos

### 1. Alta — Correos de los jugadores visibles para cualquier registrado
- **Qué pasa:** la política «Registrados leen» de `players` deja leer **todas** las columnas, incluida `email`. El registro es abierto, así que cualquiera de internet puede crear una cuenta y pedir `GET /rest/v1/players?select=nickname,email`.
- **Demostración:** un usuario recién registrado obtuvo los 8 correos de la plantilla del seed.
- **Impacto:** fuga de datos personales de todo el equipo, en contra de la regla del proyecto sobre correos.
- **Arreglo propuesto:** quitar a `authenticated` el permiso de lectura de la columna `email` (permisos por columna) y que el staff lo lea con una RPC solo para staff. El frontend tendrá que pedir columnas concretas en lugar de `select *`.

### 2. Alta / Media — Suplantación de ficha con un correo sin confirmar
- **Qué pasa:** `handle_new_user` vincula la ficha en cuanto se crea la fila en `auth.users`, y Supabase la crea al registrarse, **antes** de confirmar el correo. Lo mismo hace `link_player_to_user` al crear una ficha.
- **Demostración:** una cuenta con `email_confirmed_at = null` quedó vinculada a la ficha nueva y con rol `player`.
- **Impacto:**
  - Con la confirmación de correo **desactivada**, cualquiera que conozca el correo de un fichaje nuevo se queda con su ficha, vota por él y bloquea al jugador real.
  - Con la confirmación activada, el atacante no puede entrar sin acceso al buzón, pero la ficha queda atada a su cuenta. Si el jugador pulsa el enlace de confirmación que recibe, confirma la cuenta que creó el atacante.
- **Arreglo propuesto:** vincular la ficha **solo cuando el correo esté confirmado**: en el alta si ya viene confirmado (Google) y, si no, al confirmarse (trigger sobre `email_confirmed_at`). `link_player_to_user` solo vincula cuentas confirmadas.
- **Nota:** en esta conversación se sugirió desactivar la confirmación para desarrollar más cómodo. En la nube **debe seguir activada**.

### 3. Media (funcional) — El admin no puede cambiar ni borrar fotos
- **Qué pasa:** `storage.objects` tiene políticas de `insert`, `update` y `delete` para el bucket `player-photos`, pero **ninguna de `select`**. En Postgres, `update` y `delete` solo ven las filas que permite la política de lectura, así que no encuentran ninguna.
- **Impacto:** el admin sube una foto pero no puede reemplazarla ni borrarla desde la app.
- **Arreglo propuesto:** política de `select` en `storage.objects` para el bucket (al menos para el staff). El test `07_storage` ya lo cubre (marcado como TODO).

### 4. Media — Fotos públicas sin sesión
- **Qué pasa:** `player-photos` es un bucket público: cualquiera con la URL ve la foto, sin iniciar sesión. La spec dice a la vez «sin registro no se ve nada» (§2) y «bucket público» (§8).
- **Decisión:** mantenerlo público (URLs directas, más simple y rápido) o hacerlo privado (URLs firmadas que caducan; más trabajo en el frontend).

### 5. Media — Borrar una cuenta o una ficha cambia el pasado
- **Qué pasa:** `votes.voter_id` y `votes.rated_id` borran en cascada. Si se elimina la cuenta de un votante, desaparecen todos sus votos y **cambian medias y MVP de partidos ya cerrados**.
- **Arreglo propuesto:** impedir borrar cuentas o fichas con votos (`on delete restrict`) y usar el archivado, que ya existe para jugadores. Alternativa: conservar los votos anónimos (`voter_id` a null) al borrar la cuenta.

### 6. Baja — Permisos sobrantes en las tablas
- **Qué pasa:** `anon` y `authenticated` tienen `TRUNCATE`, `TRIGGER` y `REFERENCES` en todas las tablas de `public` (permisos por defecto de Supabase). `TRUNCATE` **se salta RLS**.
- **Impacto hoy:** ninguno directo, porque la API REST no puede ejecutar `TRUNCATE`. Es defensa en profundidad por si algún día hay una vía (función, extensión).
- **Arreglo propuesto:** revocarlos en todas las tablas (en `votes` ya se hizo).

### 7. Baja — Funciones auxiliares ejecutables por anónimos
- **Qué pasa:** `app_role`, `is_staff`, `is_superadmin` y `current_player_id` son `security definer` y las puede llamar un visitante sin sesión. Hoy devuelven `null` o `false` para él, así que no filtran nada. `current_player_id` ya no la usa nadie.
- **Arreglo propuesto:** revocar `execute` a `anon` y borrar `current_player_id`.

### 8. Info — Contraseñas y confirmación de correo
- El login acepta contraseñas de 6 caracteres (el mínimo de Auth). Recomendado: 8 o más y, si el plan de Supabase lo permite, la comprobación de contraseñas filtradas.
- Mantener activada la confirmación de correo en la nube (ver hallazgo 2).

### 9. Info — Anonimato con pocos votantes
- Si en un partido votan muy pocos a un jugador (por ejemplo, 1 o 2), su media cerrada puede delatar la nota concreta a quien sepa quién votó.
- **Decisión posible:** no mostrar la media de un partido con menos de N votos (p. ej. 3).

## Lo que está bien
- RLS activado en **todas** las tablas de `public`; las vistas con medias viven en `private`, que ni `anon` ni `authenticated` pueden usar.
- Nadie, ni el admin ni el superadmin, lee votos ajenos; las medias solo salen con la votación cerrada (tests `05`).
- Funciones `security definer` con `search_path` vacío; las RPC de estadísticas y `can_vote` no son ejecutables por anónimos.
- Votos definitivos: sin política ni permiso de cambio o borrado (test `04`).
- Solo el superadmin cambia roles; nadie puede subirse el suyo (test `01`).

## Correcciones (2026-11-18)
Migración `20261118130000_security_hardening.sql`, con tests en rojo antes y en verde después (`02_player_link`, `07_storage`, `08_hardening`):
- **1:** `email` fuera de los permisos de lectura de `players`; el staff lo lee con `get_player_emails()`.
- **2:** la ficha solo se vincula a cuentas con el correo confirmado (al registrarse, al confirmar o al crear la ficha). **Solo protege si la confirmación de correo está activada en la nube**: con ella desactivada, Supabase da el correo por confirmado al registrarse.
- **3:** política de lectura de `storage.objects` para el staff en `player-photos`.
- **5:** `votes.voter_id` con `on delete restrict`.
- **6:** fuera `TRUNCATE`, `TRIGGER` y `REFERENCES` para `anon` y `authenticated`, también en tablas futuras.
- **7:** funciones auxiliares sin `execute` para anónimos; funciones de trigger sin `execute` para nadie; `current_player_id` eliminada.

Tras corregir: `supabase db advisors` (seguridad y rendimiento) sin avisos; la demostración 1 da `permission denied` y la 2 la cubre el test `02_player_link`.

**Aplicado en la nube (2026-11-19):** las dos migraciones nuevas, comprobadas con una consulta (`season_voters` y `get_player_emails()` existen, `current_player_id` ya no, `votes.voter_id` es `uuid`). En Auth: confirmación de correo activada y contraseña mínima de 8 caracteres. La protección de contraseñas filtradas no está disponible en el plan gratuito de Supabase; se revisará si se cambia de plan.

## Revisión con el analizador de la nube (2026-11-19)
El analizador de seguridad del proyecto de la nube (reglas más recientes que las de la CLI local) avisó de 8 funciones `SECURITY DEFINER` ejecutables por cualquier usuario con sesión vía `/rest/v1/rpc/...`. Ninguna respondía nada indebido, pero 4 de ellas solo las usan las políticas RLS por dentro.
- Migración `20261119130000_move_rls_helpers.sql`: `app_role`, `is_staff`, `is_superadmin` y `can_vote` pasan al esquema `rls`, que la API no expone. Comprobado: llamarlas por la API devuelve «función no encontrada» y pedir el esquema `rls` devuelve «esquema no expuesto». En `public` solo quedan las 4 RPC que usa la app (test `08_hardening`).
- Migración `20261119140000_pg_net_extensions_schema.sql`: `pg_net` (de la migración de notificaciones) quedaba en `public`; se reinstala en `extensions` (aviso «Extension in Public»).
- Sin corregir, a propósito: aviso de contraseñas filtradas (plan de pago) y avisos informativos de rendimiento (6 claves foráneas sin índice, 3 índices sin usar), irrelevantes con el volumen de datos de un equipo.
- **Aplicado en la nube (2026-11-20):** `20261119130000`. Comprobado allí: las 4 funciones están en `rls`, las políticas siguen funcionando (prueba actuando como la cuenta existente), la API responde «función no encontrada» para ellas y «esquema no expuesto» para `rls`. El analizador de la nube pasa de 8 a 4 avisos de funciones: las 4 RPC que usa la app, intencionadas. `20261119140000` (pg_net) se aplicará junto con la de notificaciones push.

## Integridad para el panel de admin (2026-11-23)
Migración `20261123172150_admin_integrity.sql`, con el test `11_admin_integrity` en rojo antes y en verde después. **Aplicada en la nube el 2026-11-24**: las 8 funciones son idénticas a las del repositorio, los 6 triggers están activos, las claves de `votes` en `restrict` y `players.user_id` sin permiso de escritura. El analizador solo avisa de las 6 RPC intencionadas y de las contraseñas filtradas (plan de pago).
- **Qué pasaba:** el staff podía borrar votos sin querer. Quitar a un jugador de la convocatoria o borrar un partido los arrastraba en cascada (`on delete cascade`).
- **Arreglo:** las dos claves foráneas de `votes` pasan a `on delete restrict` y unos triggers en `private` dan la frase de cada rechazo. Comprobado también con un voto y un borrado simultáneos.
- **Revisión de código del 2026-11-23** (reproducido en local antes y rechazado después, misma migración):
  - **Autovoto de un admin que juega:** podía desvincularse de su ficha (`players.user_id`), añadirse a `season_voters` y votarse. Ahora el staff no tiene permiso sobre esa columna y solo se elige como votante a un perfil `viewer`.
  - Mover un partido de temporada, o quitar a un asistente de la convocatoria, hacía desaparecer cifras. Ahora se rechaza.
  - Carrera entre votar y reabrir el partido (o quitar los minutos): el voto bloquea el partido y al votado.
- **Aceptado:** una persona puede registrar una segunda cuenta y, si el staff la elige como votante, votar con ella. Elegir a los viewers es responsabilidad del staff.
- **Aceptado:** la frase «ya tiene votos» revela **que** alguien votó, nunca quién ni qué (el recordatorio push ya usa ese dato).
- **Aceptado:** al corregir la fecha de una votación abierta, el staff puede cerrarla antes de tiempo. Después ya no se puede reabrir, así que nadie vota tras ver las medias.

## Entorno local con Docker (2026-11-29)
Revisión de la pila local de Supabase (`npm run db:start`, ADR-0002) y del job `database` del CI. No hay `Dockerfile`: los contenedores los crea la CLI a partir de `supabase/config.toml`.

**Qué expone la pila local** (la propia CLI lo avisa al arrancar):
- Todos sus puertos se publican en `0.0.0.0`, así que se ven desde la red del PC y no solo desde el propio PC: API (54321), Postgres (54322), Studio (54323) y Mailpit (54324).
- Las claves y los secretos son los de por defecto, iguales en todas las instalaciones. Postgres entra con `postgres`/`postgres` como superusuario.
- Studio, pgMeta (`54321/pg/*`, que ejecuta SQL) y analytics no piden contraseña. Quien llegue a uno de esos puertos controla la base de datos local.
- La solución que documenta Supabase (una red de Docker con `com.docker.network.bridge.host_binding_ipv4=127.0.0.1` y `supabase start --network-id`) no funciona con Docker Desktop: en Windows con WSL 2 y la CLI 3.1, el puerto sigue en `0.0.0.0` ([supabase/cli#1397](https://github.com/supabase/cli/issues/1397)). En Windows, lo que lo cierra es el firewall.

**Cambios en `supabase/config.toml`:**
- **`analytics` apagado.**
  - En Windows solo funciona exponiendo el daemon de Docker en `tcp://localhost:2375` sin TLS. Así, cualquier contenedor o programa del PC podría controlar Docker y, con él, el PC.
  - En Linux y macOS monta el socket de Docker dentro del contenedor `vector`, y montarlo `:ro` no lo limita.
  - Consecuencia: las páginas de logs de Studio no funcionan en local.
- **`realtime`, el protocolo S3 y los buckets vectoriales, apagados:** la app no los usa.
- **Studio sin `openai_api_key`:** no se pasan claves del PC a un servicio sin contraseña.
- Se mantienen Studio, Mailpit, Storage, Auth y Edge Runtime.

**En cada PC de desarrollo** (pasos para Windows; en macOS o Linux, lo equivalente con su firewall):
1. **Docker Desktop al día:** como mínimo la 4.98.0, con WSL 3.0.3 o superior. El CVE-2026-112917 necesita las dos. Si alguna vez se generó un paquete de diagnóstico con la 4.96 o anterior, hay que borrarlo (CVE-2026-114409: podía guardar claves y tokens en claro).
2. **Firewall**, en PowerShell como administrador:
   - La primera línea desactiva la regla «Docker Desktop Backend», si existe. Windows la crea cuando alguien acepta su aviso de firewall.
   - La segunda bloquea los puertos de Supabase en todos los perfiles. Un bloqueo gana a cualquier «Permitir».
   ```powershell
   Disable-NetFirewallRule -DisplayName "Docker Desktop Backend"
   New-NetFirewallRule -DisplayName "Supabase local - bloquear acceso desde la red" -Direction Inbound -Action Block -Protocol TCP -LocalPort "54320-54329","8083" -Profile Any
   ```
   El firewall no filtra el tráfico del PC hacia sí mismo, así que Studio y la app siguen funcionando en local. Para comprobarlo, abre `http://<IP del PC>:54323` desde el móvil, en la misma red: no debe cargar. Desde el propio PC no sirve como prueba.
3. **No activar** «Expose daemon on tcp://localhost:2375 without TLS» en Docker Desktop.
4. **Al acabar,** parar la pila (`npm run db:stop`) y cerrar Docker Desktop.

**CI:** `ci.yml` declara `permissions: contents: read` y usa `actions/checkout` con `persist-credentials: false`. `npm ci` ejecuta scripts de dependencias de terceros, y así no encuentran ningún token guardado. El job `database` solo arranca Postgres, Auth y Storage.
Además, las actions de `ci.yml` y `codeql.yml` van fijadas al SHA de su release, con un comentario `# vX.Y.Z` que Dependabot actualiza (un tag se puede mover; un commit, no), y Dependabot espera 7 días (`cooldown`) antes de proponer una versión recién publicada de npm o de una action; las actualizaciones de seguridad no esperan. Se descartó el lockfile de GitHub (`.github/workflows/actions.lock`): las cuatro actions son de GitHub y no usan otras, y obligaría a instalar una extensión de `gh` aún en 0.x.

**Sin cambio:** la CLI, y con ella las imágenes de cada servicio, está fijada en `package-lock.json`, y Dependabot la sube cada semana.
