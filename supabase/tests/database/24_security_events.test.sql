-- Eventos de seguridad: quién puede tocarlos, que no se repiten, que un aviso fallido se reintenta y que se borran.
begin;
\ir ../helpers.psql
select no_plan();

-- Permisos: solo el servidor.
select ok(not has_function_privilege('anon', 'public.record_security_events(jsonb)', 'execute'), 'un anónimo no registra eventos');
select ok(not has_function_privilege('authenticated', 'public.record_security_events(jsonb)', 'execute'), 'un usuario no registra eventos');
select ok(has_function_privilege('service_role', 'public.record_security_events(jsonb)', 'execute'), 'el servidor sí los registra');
select ok(not has_function_privilege('anon', 'public.mark_security_events_notified(bigint[])', 'execute'), 'un anónimo no silencia avisos');
select ok(not has_function_privilege('authenticated', 'public.mark_security_events_notified(bigint[])', 'execute'), 'un usuario no silencia avisos');
select ok(has_function_privilege('service_role', 'public.mark_security_events_notified(bigint[])', 'execute'), 'el servidor sí los marca');
select ok(not has_table_privilege('authenticated', 'private.security_events', 'select'), 'un usuario no lee los eventos');
select ok(not has_table_privilege('anon', 'private.security_events', 'select'), 'un anónimo no lee los eventos');

-- Los que haya creado el seed al nombrar admins no cuentan aquí.
select public.mark_security_events_notified(array(select id from private.security_events));
select pg_temp.keep('event', '[{"priority": "P2", "rule": "failed_logins_ip", "dedupe_key": "k24", "details": {"ip": "203.0.113.7", "count": 9}}]');

-- Un evento nuevo queda pendiente de avisar.
select results_eq($$ select priority, rule, details ->> 'ip' from public.record_security_events(current_setting('t.event')::jsonb) $$,
                  $$ values ('P2', 'failed_logins_ip', '203.0.113.7') $$, 'un evento nuevo se devuelve para avisar');

-- Si el aviso no llegó a salir, vuelve a salir en la siguiente pasada, sin duplicarse.
select is((select count(*)::int from public.record_security_events(current_setting('t.event')::jsonb)), 1, 'sin marcar, se reintenta');
select is((select count(*)::int from private.security_events where dedupe_key = 'k24'), 1, 'la misma clave no entra dos veces');

-- Marcado, ya no vuelve.
select public.mark_security_events_notified(array(select id from private.security_events));
select is_empty($$ select * from public.record_security_events(current_setting('t.event')::jsonb) $$, 'avisado una vez, no se repite');

-- Prioridad inventada: se rechaza.
select throws_ok($$ select * from public.record_security_events('[{"priority": "P9", "rule": "x", "dedupe_key": "k9", "details": {}}]') $$,
                 '23514', null, 'solo hay P1, P2 y P3');

-- A los 30 días se borran (la IP es un dato personal).
update private.security_events set created_at = now() - interval '31 days' where dedupe_key = 'k24';
select public.record_security_events('[]');
select is((select count(*)::int from private.security_events where dedupe_key = 'k24'), 0, 'a los 30 días se borran');

-- Dar permisos de staff es siempre P1, venga de donde venga.
select pg_temp.keep('u', pg_temp.create_user('u24@example.com')::text);
create function pg_temp.role_events() returns bigint language sql as
$$ select count(*) from private.security_events where details ->> 'user_id' = current_setting('t.u') $$;
update public.profiles set role = 'player' where id = pg_temp.uid('u');
select is(pg_temp.role_events(), 0::bigint, 'pasar a jugador no avisa');
update public.profiles set role = 'admin' where id = pg_temp.uid('u');
select results_eq($$ select priority, rule, details ->> 'new_role' from private.security_events where details ->> 'user_id' = current_setting('t.u') $$,
                  $$ values ('P1', 'staff_role_granted', 'admin') $$, 'pasar a admin avisa con P1');
update public.profiles set role = 'admin' where id = pg_temp.uid('u');
select is(pg_temp.role_events(), 1::bigint, 'guardar el mismo rol no avisa otra vez');
update public.profiles set role = 'player' where id = pg_temp.uid('u');
select is(pg_temp.role_events(), 1::bigint, 'quitar el rol no avisa');

select is((select schedule from cron.job where jobname = 'watch-abuse'), '*/5 * * * *', 'el vigilante corre cada 5 minutos');

select * from finish();
rollback;
