-- =====================================================================
-- Guardar la suscripción Web Push de un dispositivo (docs/SPEC.md §8)
--
-- La PWA llama a save_push_subscription() al activar los avisos.
-- Un insert normal no basta: si en el mismo móvil entró antes otra cuenta, la fila
-- con ese endpoint (único) es suya, RLS no deja verla ni borrarla y el insert
-- chocaría. Esta función se la pasa a la cuenta actual: un dispositivo recibe
-- los avisos de una sola cuenta, la última que los activó.
-- El endpoint es una URL secreta que da el navegador; solo se aceptan https.
-- =====================================================================

create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Hay que iniciar sesión' using errcode = '42501';
  end if;
  -- La Edge Function enviará a esta URL: nada de direcciones internas ni datos enormes.
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000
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

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant  execute on function public.save_push_subscription(text, text, text) to authenticated;
