-- Suscripción Web Push desde la PWA: save_push_subscription (docs/SPEC.md §8, «Notificaciones push»).
begin;
\ir ../helpers.psql
select no_plan();

select pg_temp.keep('ana', pg_temp.create_user('ana14@example.com')::text);
select pg_temp.keep('bea', pg_temp.create_user('bea14@example.com')::text);

-- Ana activa los avisos en su móvil.
select pg_temp.act_as(pg_temp.uid('ana'));
select lives_ok($$ select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/14-movil', 'k1', 'a1') $$,
                'un usuario guarda la suscripción de su dispositivo');
select results_eq($$ select endpoint, p256dh, auth from public.push_subscriptions $$,
                  $$ values ('https://fcm.googleapis.com/fcm/send/14-movil', 'k1', 'a1') $$,
                  've su suscripción guardada');

-- Volver a guardar el mismo dispositivo (claves renovadas) no duplica la fila.
select lives_ok($$ select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/14-movil', 'k2', 'a2') $$,
                'guardar otra vez el mismo dispositivo no falla');
select results_eq($$ select p256dh, auth from public.push_subscriptions $$, $$ values ('k2', 'a2') $$,
                  'se actualizan las claves, sin duplicar');
reset role;

-- En el mismo móvil entra Bea: el dispositivo pasa a ser suyo y Ana deja de recibir sus avisos.
select pg_temp.act_as(pg_temp.uid('bea'));
select lives_ok($$ select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/14-movil', 'k3', 'a3') $$,
                'otra cuenta en el mismo dispositivo puede activar los avisos');
select results_eq($$ select endpoint from public.push_subscriptions $$, $$ values ('https://fcm.googleapis.com/fcm/send/14-movil') $$,
                  'la suscripción es ahora de la nueva cuenta');
reset role;
select is((select user_id from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/14-movil'),
          pg_temp.uid('bea'), 'el dispositivo pertenece solo a la última cuenta');

-- Ana ya no la ve ni la puede borrar (RLS).
select pg_temp.act_as(pg_temp.uid('ana'));
select is_empty($$ select 1 from public.push_subscriptions $$, 'Ana no ve la suscripción de Bea');
select is_empty($$ delete from public.push_subscriptions returning id $$, 'Ana no puede borrar la suscripción de Bea');
reset role;

-- Bea la quita al desactivar los avisos.
select pg_temp.act_as(pg_temp.uid('bea'));
select isnt_empty($$ delete from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/14-movil' returning id $$,
                  'Bea borra su propia suscripción');
reset role;

-- Solo direcciones https: la Edge Function enviará a ellas.
select pg_temp.act_as(pg_temp.uid('ana'));
select throws_ok($$ select public.save_push_subscription('http://localhost:54321/rest', 'k', 'a') $$,
                 '22023', null, 'no se acepta una dirección que no sea https');
select throws_ok($$ select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/14-x', '', 'a') $$,
                 '22023', null, 'no se acepta una suscripción sin claves');
reset role;

-- Sin sesión no se guarda nada.
select pg_temp.act_as_anon();
select throws_ok($$ select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/14-anon', 'k', 'a') $$,
                 '42501', null, 'un anónimo no puede guardar suscripciones');
reset role;

select * from finish();
rollback;
