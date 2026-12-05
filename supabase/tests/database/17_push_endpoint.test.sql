-- Pentest 2026-12: la Edge Function send-push envía a la URL guardada en push_subscriptions.
-- Solo se aceptan los servicios push de los navegadores, y solo a través de save_push_subscription.
begin;
\ir ../helpers.psql
select no_plan();

select pg_temp.keep('eva', pg_temp.create_user('eva17@example.com')::text);
select pg_temp.act_as(pg_temp.uid('eva'));

-- Los servicios push reales (Chrome, Firefox, Safari y Edge).
select lives_ok($$ select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/17a', 'k', 'a') $$, 'Chrome (FCM)');
select lives_ok($$ select public.save_push_subscription('https://updates.push.services.mozilla.com/wpush/v2/17b', 'k', 'a') $$, 'Firefox');
select lives_ok($$ select public.save_push_subscription('https://web.push.apple.com/17c', 'k', 'a') $$, 'Safari');
select lives_ok($$ select public.save_push_subscription('https://wns2-par02p.notify.windows.com/w/?token=17d', 'k', 'a') $$, 'Edge (WNS)');

-- Cualquier otro destino, no.
select throws_ok($$ select public.save_push_subscription('https://10.0.0.1/interno', 'k', 'a') $$,
                 '22023', null, 'no acepta una IP privada');
select throws_ok($$ select public.save_push_subscription('https://atacante.test/x', 'k', 'a') $$,
                 '22023', null, 'no acepta un servidor cualquiera');
select throws_ok($$ select public.save_push_subscription('https://fcm.googleapis.com.atacante.test/x', 'k', 'a') $$,
                 '22023', null, 'no acepta un dominio que empieza como uno válido');
select throws_ok($$ select public.save_push_subscription('https://fcm.googleapis.com@atacante.test/x', 'k', 'a') $$,
                 '22023', null, 'no acepta usuario@host para colar otro servidor');

-- Sin la RPC no se escribe: el insert y el update directos se saltarían la comprobación.
select throws_ok($$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
                    values (auth.uid(), 'https://fcm.googleapis.com/fcm/send/17e', 'k', 'a') $$,
                 '42501', null, 'no se inserta directamente en la tabla');
select throws_ok($$ update public.push_subscriptions set endpoint = 'http://127.0.0.1/x' $$,
                 '42501', null, 'no se cambia directamente una suscripción');
select isnt_empty($$ delete from public.push_subscriptions where endpoint like '%/17a' returning id $$,
                   'sí puede borrar la suya al desactivar los avisos');
reset role;

-- Y la propia tabla lo impide, aunque llegue por otra vía.
select throws_ok($$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
                    values (pg_temp.uid('eva'), 'https://atacante.test/x', 'k', 'a') $$,
                 '23514', null, 'la tabla rechaza un destino que no es un servicio push');

select * from finish();
rollback;
