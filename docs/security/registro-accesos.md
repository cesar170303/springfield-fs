# Registro de accesos: cómo ayudar a quien no puede entrar

Cuando falla un acceso, el login enseña un **código de ayuda** (`5AFE-0C12`). Con él se encuentra ese intento exacto.

## 1. En Sentry (el motivo)

*Explore → Logs* y busca `help_code:5AFE-0C12`. Cada intento es un evento estructurado:

```json
{
  "timestamp": "2026-12-25T10:00:00.000Z",
  "level": "warn",
  "event": "access.sign_in.failed",
  "login_method": "email",
  "error_code": "invalid_creds",
  "trace_id": "5afe0c12aabbccddeeff001122334455",
  "correlation_id": "0b8e1234-…",
  "help_code": "5AFE-0C12",
  "app_version": "0.34.0"
}
```

Para ver todo lo que hizo esa persona (otros intentos, la vuelta de Google), busca su `correlation_id`.

| Evento | Cuándo |
|---|---|
| `access.sign_in.succeeded` / `.failed` | Entrar con contraseña (y Google, si falla antes de salir de la app) |
| `access.sign_in.started` | Sale hacia Google |
| `access.sign_up.succeeded` / `.failed` | Registro |
| `access.recovery_code.requested` / `.failed` | Pide el código para cambiar la contraseña (también si el correo no tiene cuenta) |
| `access.recovery.succeeded` / `.failed` | Usa el código y guarda la contraseña nueva |
| `access.redirect.failed` | Vuelve de Google o de un enlace de correo sin sesión |
| `access.captcha.failed` | El captcha no carga |

Si no aparece, puede ser un bloqueador de anuncios o que no tuviera conexión: sigue por Supabase.

## 2. En Supabase (la petición)

Solo guarda 1 día en el plan gratuito. En *Explorer → Run SQL*, origen *Logs*, con el código en minúsculas y sin guion:

```sql
select timestamp, log_attributes['request.path'] as ruta,
  log_attributes['response.status_code'] as estado,
  log_attributes['request_id'] as request_id
from logs
where source = 'edge_logs' and startsWith(log_attributes['trace_id'], '5afe0c12')
order by timestamp desc limit 20
```

El `request_id` lleva a lo que anotó Auth de esa misma petición:

```sql
select timestamp, event_message
from logs
where source = 'auth_logs' and log_attributes['request_id'] = '<request_id>'
limit 20
```

## 3. Qué responder

| `error_code` | Qué le pasa |
|---|---|
| `invalid_creds` | Correo o contraseña mal, o la cuenta es de Google |
| `email_not_confirmed` | No ha pulsado el enlace del correo; que mire en spam |
| `otp_expired` | El enlace o el código caducó, ya se usó o está mal escrito; que pida otro |
| `same_pass`, `weak_pass` | La contraseña nueva es la de antes o es floja; que elija otra |
| `code_not_exchanged` | Abrió el enlace en otro navegador; que entre con su contraseña |
| `captcha_failed`, `captcha_unavailable` | El captcha no pasa o no carga: bloqueador, VPN o Cloudflare caído |
| `over_request_rate_limit`, `over_email_send_rate_limit` | Demasiados intentos; que espere |
| `offline` | Sin conexión en su móvil |
| `server_error` | Fallo de Supabase: mira sus logs y [status.supabase.com](https://status.supabase.com) |

Sentry borra los valores que contienen «password», «credentials» o «auth», así que esos códigos de Supabase llegan cambiados: `invalid_credentials` es `invalid_creds`, `weak_password` es `weak_pass` y `oauth` es `google`.

## Reglas

- Nunca se registran el correo, la contraseña, tokens ni votos. `accessEvent` (`src/domain/access-event.js`) es una lista cerrada de campos: si añades uno, comprueba que no identifica a nadie.
- El código no da acceso a nada: es seguro enviarlo por WhatsApp.
- El código tampoco demuestra quién lo manda. Explica el motivo solo a alguien del equipo, por el canal de siempre; a un desconocido no le digas si un correo tiene cuenta, si está confirmado o si la contraseña era buena.
- Nunca cambies un correo, una ficha o un rol porque alguien mande un código.
- Son datos del navegador y cualquiera puede falsearlos: sirven para ayudar, no para decidir que hay un ataque.
