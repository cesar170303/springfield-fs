-- =====================================================================
-- Avisos push: solo se envían a los servicios push de los navegadores
-- (pentest local 2026-12, docs/security/2026-12-pentest.md)
--
-- La Edge Function send-push hace una petición a cada endpoint guardado. Antes
-- valía cualquier https (también IPs privadas) y, con un insert directo en la
-- tabla, incluso http: un usuario registrado podía hacer que la función llamara
-- a la dirección que quisiera (SSRF).
-- =====================================================================

-- Chrome, Samsung, Opera y Brave (FCM) · Firefox · Safari · Edge (WNS).
-- Tras el host va siempre «/»: así no cuela «host-válido.otro.com» ni «host-válido@otro.com».
alter table public.push_subscriptions
  add constraint push_subscriptions_endpoint_host check (
    endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
  );

-- Solo se escribe con save_push_subscription (que valida); borrar la propia sigue permitido.
revoke insert, update on public.push_subscriptions from authenticated;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Hay que iniciar sesión' using errcode = '42501';
  end if;
  if p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
     or length(p_endpoint) > 1000
     or coalesce(length(p_p256dh), 0) not between 1 and 200
     or coalesce(length(p_auth), 0) not between 1 and 100 then
    raise exception 'Suscripción push no válida' using errcode = '22023';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;
