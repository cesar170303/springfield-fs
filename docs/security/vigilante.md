# Vigilante de accesos

Cada 5 minutos, `pg_cron` llama a la Edge Function `watch-abuse`. Lee la última hora de logs de Supabase, aplica las reglas de `supabase/functions/watch-abuse/rules.ts`, guarda lo anómalo en `private.security_events` y avisa por Sentry.

| Prioridad | Cuándo | Qué hacer |
|---|---|---|
| P1 (`fatal`) | Alguien entra tras muchos fallos, oleada de fallos o permisos de admin nuevos | Mirarlo en cuanto llegue |
| P2 (`error`) | Muchos fallos, peticiones sin permiso o demasiadas peticiones desde una IP; muchas cuentas nuevas | Mirarlo ese día |
| P3 (`warning`) | Resumen de la tarde: gente que no consigue entrar y errores de Auth | Ofrecer ayuda |

**Qué hacer con cada aviso, paso a paso: [`respuesta-ataques.md`](respuesta-ataques.md).**

Los límites de cada regla no están en este repositorio, que es público: van en el secret `WATCH_THRESHOLDS`.

## Ver un aviso

El aviso de Sentry trae `security_event_id`. La IP se queda en la base de datos; en el SQL Editor:

```sql
select * from private.security_events where id = <security_event_id>;
```

Los eventos se borran a los 30 días. No se bloquea a nadie de forma automática: todo el equipo puede compartir la wifi del pabellón.

## Puesta en marcha (en este orden)

1. **Token de logs.** Supabase → *Account → Access Tokens*, limitado a este proyecto y con un solo permiso: *Logs: Read only*. Apunta cuándo caduca.
2. **Secrets.** *Edge Functions → Secrets*: `WATCH_LOGS_TOKEN`, `WATCH_THRESHOLDS` (JSON con los campos de `Thresholds`) y `WATCH_SENTRY_DSN` (el mismo valor que `VITE_SENTRY_DSN`).
3. **Función.** `npx supabase functions deploy watch-abuse --no-verify-jwt`. Comprueba ella la clave.
4. **Migración** `20261225120000_security_events`, que programa la tarea.
5. **Alertas de Sentry.** Que avisen por correo las incidencias de prioridad alta y el monitor `watch-abuse`.

## Si avisa de que falla el vigilante

Mira *Edge Functions → watch-abuse → Logs*:

- `HTTP 401` o `403` al leer los logs: el token ha caducado o perdió el permiso. Crea otro.
- `WATCH_THRESHOLDS`: falta un límite en el secret.
- Sentry deja de recibir señal y la función no tiene llamadas: revisa la tarea `watch-abuse` en `cron.job_run_details`.
