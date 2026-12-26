# Guía de respuesta: qué hacer cuando llega una alerta

El [vigilante](vigilante.md) avisa por correo. Esta guía dice qué hacer después: **mirar → cortar → arreglar → apuntar**. Los SQL van en Supabase → *SQL Editor*, salvo que ponga *Logs*.

## 1. Mirar el aviso

Abre el aviso en Sentry y copia `security_event_id`:

```sql
select created_at, priority, rule, details from private.security_events where id = <security_event_id>;
```

| `rule` | Qué significa | Ve a |
|---|---|---|
| `staff_role_granted` | Alguien tiene permisos de admin nuevos | [A](#a-permisos-de-admin-nuevos) |
| `success_after_failures` | Muchos fallos y, al final, ha entrado | [B](#b-alguien-ha-entrado-tras-muchos-fallos) |
| `failed_logins_total`, `failed_logins_ip` | Prueban contraseñas | [C](#c-prueban-contraseñas) |
| `signup_burst` | Muchas cuentas nuevas | [D](#d-muchas-cuentas-nuevas) |
| `denied_ip`, `request_flood_ip` | Piden cosas sin permiso o demasiadas cosas | [E](#e-peticiones-raras-o-demasiadas) |
| `daily_digest` | Gente que no consigue entrar | [Ayudar con el código](registro-accesos.md) |

Antes de cortar nada, piensa si puede ser alguien del equipo: en el pabellón, todos comparten la IP de la wifi. Pregunta por el canal de siempre. **Con un P1, si no lo aclaras en unos minutos, corta la cuenta primero y pregunta después:** cortar se puede deshacer.

## 2. Según el aviso

### A. Permisos de admin nuevos

¿Los has dado tú? Entonces no hay nada que hacer. Si no, mira quién tiene permisos (la cuenta del aviso es el `user_id` de `details`):

```sql
select id, email, role from public.profiles where role in ('admin', 'superadmin');
```

1. [Corta la cuenta](#cortar-una-cuenta) que ha recibido los permisos.
2. Desde la app solo puede darlos un superadmin. Si no has sido tú, puede que hayan entrado en tu cuenta: cambia la contraseña de tu correo, de Google, de GitHub y de Supabase, y cierra las sesiones abiertas.
3. Sigue con [Después de un acceso](#3-después-de-un-acceso).

### B. Alguien ha entrado tras muchos fallos

Lo más normal es que alguien no recordara su contraseña. Mira qué cuentas han entrado desde esa IP:

```sql
select u.email, p.role, s.created_at, s.user_agent
from auth.sessions s
join auth.users u on u.id = s.user_id
join public.profiles p on p.id = s.user_id
where host(s.ip) = '<ip>'
order by s.created_at desc;
```

Pregunta a esa persona si ha sido ella. Si dice que no, o no contesta y es admin, [corta la cuenta](#cortar-una-cuenta) y sigue con [Después de un acceso](#3-después-de-un-acceso). Si no sale ninguna, esa sesión ya está cerrada o ha cambiado de IP: busca por la hora del aviso.

### C. Prueban contraseñas

1. Mira con el SQL de [B](#b-alguien-ha-entrado-tras-muchos-fallos) que desde esa IP no ha entrado nadie.
2. Comprueba que el captcha sigue activo: Supabase → *Authentication → Attack Protection*.
3. Si siguen durante horas, baja el límite de inicios de sesión en *Authentication → Rate Limits*. Vuelve a subirlo cuando paren.

### D. Muchas cuentas nuevas

1. ¿Has invitado a alguien hoy? Si no, cierra el registro: *Authentication → Sign In / Providers → Allow new users to sign up*. Quien ya tiene cuenta sigue entrando.
2. Mira cuáles son. No salen las que ya están unidas a una ficha:

   ```sql
   select u.id, u.email, u.created_at, u.email_confirmed_at is not null as confirmado
   from auth.users u
   where u.created_at > now() - interval '24 hours'
     and not exists (select 1 from public.players p where p.user_id = u.id)
   order by u.created_at desc;
   ```

3. Borra las que no conozcas, una a una, en *Authentication → Users*. **Borrar no se puede deshacer:** si dudas, [corta la cuenta](#cortar-una-cuenta).
4. Vuelve a abrir el registro.

### E. Peticiones raras o demasiadas

Mira qué ha pedido esa IP. En *Explorer → Run SQL*, origen *Logs* (solo guarda 1 día):

```sql
select log_attributes['request.method'] as metodo, log_attributes['request.path'] as ruta,
  log_attributes['response.status_code'] as estado, count(*) as veces, max(timestamp) as ultima
from logs
where source = 'edge_logs' and log_attributes['request.headers.cf_connecting_ip'] = '<ip>'
group by metodo, ruta, estado
order by veces desc limit 50
```

- **Todo `401` o `403`:** los permisos lo han parado. Apúntalo y nada más.
- **Las mismas rutas con `200`, desde alguien del equipo:** puede ser un fallo de la app en bucle. Que la cierre, y busca la causa.
- **Cambios (`POST`, `PATCH`, `DELETE`) aceptados que nadie reconoce:** trátalo como un acceso, [B](#b-alguien-ha-entrado-tras-muchos-fallos). Ojo: las consultas de la app a `/rest/v1/rpc/…` también son `POST`.
- **La app no carga:** en Vercel, *Firewall → Attack Challenge Mode* protege la web. Si el ataque va directo a Supabase, escribe a su soporte. Como último recurso, pausar el proyecto en Supabase lo apaga todo, también para el equipo.

## Cortar una cuenta

Cierra sus sesiones, impide que vuelva a entrar, anula su contraseña y le quita los permisos de admin. Cambia solo el correo:

```sql
do $$
declare
  v_id uuid := (select id from auth.users where email = lower('<correo>'));
begin
  if v_id is null then raise exception 'No hay ninguna cuenta con ese correo'; end if;

  update public.profiles set role = 'viewer' where id = v_id and role in ('admin', 'superadmin');
  update auth.users set banned_until = now() + interval '10 years', encrypted_password = '' where id = v_id;
  delete from auth.sessions where user_id = v_id;
end $$;
```

Los permisos de admin se pierden al momento. Lo demás puede tardar hasta una hora, lo que dura el pase que ya tenía su navegador.

**Para devolverle el acceso**, cuando esté aclarado y hayas hablado con esa persona (no por un mensaje, que puede ser del intruso):

```sql
update auth.users set banned_until = null where email = lower('<correo>');
```

La contraseña antigua ya no vale: que entre con Google y ese mismo correo, o que ponga una nueva en «¿Has olvidado tu contraseña?». Si el intruso tenía su correo, antes debe recuperarlo: el código llega ahí. Si era admin, dale otra vez los permisos en la app (*Admin → Usuarios*); llegará un aviso `staff_role_granted`, que es el tuyo. Si era el único superadmin, solo se puede por SQL (`docs/SPEC.md` §9).

## 3. Después de un acceso

Solo si alguien de fuera ha llegado a entrar:

1. **Qué ha tocado.** Usa el SQL de [E](#e-peticiones-raras-o-demasiadas) con su IP. Hazlo el mismo día: los logs se borran. Repasa en la app los partidos, los goles y los usuarios.
2. **Qué ha visto.** Cualquier cuenta ve nombres, fotos y estadísticas; una de admin, también los correos.
3. **Protección de datos.** Si ha visto datos personales, hay **72 horas** desde que te enteras para avisar a la [AEPD](https://www.aepd.es), salvo que sea improbable que suponga un riesgo para esas personas. Si el riesgo es alto, hay que avisarlas también a ellas. Apunta la hora y, si dudas, consúltalo.
4. **Claves.** Si se ha podido filtrar la clave secreta, cámbiala en *Project Settings → API Keys* y en Vault (`secret_key`). Las Edge Functions buscan la que se llama `default` (`secretKey` en `supabase/functions/send-push/deliver.ts`): si la nueva se llama de otra forma, cámbialo ahí y despliega las dos. Borra la vieja solo cuando el vigilante y los avisos push respondan 200 con la nueva.

## 4. Apuntarlo

Guarda en un sitio privado (**nunca en este repositorio, que es público**) cuándo empezó, cuándo te enteraste, cuándo lo cortaste, qué pasó y qué cambiarías. Apunta también las falsas alarmas: si una se repite, hay que ajustar `WATCH_THRESHOLDS`.
