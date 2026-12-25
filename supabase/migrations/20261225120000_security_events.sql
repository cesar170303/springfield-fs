-- =====================================================================
-- Vigilante de accesos (docs/security/vigilante.md)
--
-- La Edge Function `watch-abuse` lee los logs de Supabase cada 5 minutos, guarda aquí lo
-- anómalo y avisa por Sentry. Los eventos llevan la IP, que es un dato personal: se borran
-- a los 30 días y solo los ve el servidor (y el propietario, desde el Dashboard).
-- =====================================================================

create table private.security_events (
  id          bigint generated always as identity primary key,
  priority    text not null check (priority in ('P1', 'P2', 'P3')),
  rule        text not null,
  dedupe_key  text not null unique,          -- un mismo ataque, un solo aviso
  details     jsonb not null default '{}',
  created_at  timestamptz not null default now(),
  notified_at timestamptz                    -- null: el aviso aún no ha salido
);
alter table private.security_events enable row level security;

-- Guarda lo nuevo y devuelve lo que falta por avisar: si un aviso falló, vuelve a salir.
create function public.record_security_events(p_events jsonb)
returns table (id bigint, priority text, rule text, details jsonb)
language plpgsql security definer set search_path = ''
as $$
begin
  delete from private.security_events e where e.created_at < now() - interval '30 days';

  insert into private.security_events (priority, rule, dedupe_key, details)
  select n.priority, n.rule, n.dedupe_key, n.details
  from jsonb_to_recordset(p_events) as n(priority text, rule text, dedupe_key text, details jsonb)
  on conflict (dedupe_key) do nothing;

  return query
  select e.id, e.priority, e.rule, e.details
  from private.security_events e
  where e.notified_at is null
  order by e.priority, e.id
  limit 20;                                  -- el resto sale en la pasada siguiente
end;
$$;

create function public.mark_security_events_notified(p_ids bigint[])
returns void
language sql security definer set search_path = ''
as $$
  update private.security_events set notified_at = now() where id = any (p_ids) and notified_at is null;
$$;

revoke execute on function public.record_security_events(jsonb), public.mark_security_events_notified(bigint[])
  from public, anon, authenticated;
grant execute on function public.record_security_events(jsonb), public.mark_security_events_notified(bigint[])
  to service_role;

-- Dar permisos de staff avisa siempre, aunque se haga por SQL: los logs no lo cuentan.
create function private.log_staff_role_granted()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into private.security_events (priority, rule, dedupe_key, details)
  values ('P1', 'staff_role_granted', 'staff_role_granted:' || gen_random_uuid(),
          jsonb_build_object('user_id', new.id, 'old_role', old.role, 'new_role', new.role));
  return null;
end;
$$;

create trigger profiles_staff_role_granted
  after update of role on public.profiles
  for each row
  when (new.role in ('admin', 'superadmin') and new.role is distinct from old.role)
  execute function private.log_staff_role_granted();

-- Usa `project_url` y `secret_key` de Vault, como send-push-notifications.
select cron.schedule(
  'watch-abuse',
  '*/5 * * * *',
  $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/watch-abuse',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'secret_key')
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
