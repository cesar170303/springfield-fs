-- Límites de texto (hardening fase 4, #14): la base de datos rechaza textos vacíos o enormes
-- aunque alguien se salte el formulario y llame a la API directamente.
begin;
\ir ../helpers.psql
select no_plan();

select pg_temp.keep('season', pg_temp.create_season('TEST 19')::text);
select pg_temp.keep('comp', pg_temp.create_competition('TEST 19 Liga', 'league')::text);
select pg_temp.keep('match', pg_temp.create_match(pg_temp.id('season'), pg_temp.id('comp'), 1, now() + interval '3 days')::text);
select pg_temp.keep('player', pg_temp.create_player(pg_temp.id('season'), 'P19', 19)::text);
select pg_temp.keep('admin', pg_temp.create_user('admin19@example.com', 'admin')::text);

-- El staff, que es quien escribe estas tablas, choca con los límites (23514 = check_violation).
select pg_temp.act_as(pg_temp.uid('admin'));

select throws_ok(format($$ update public.players set first_name = %L where id = pg_temp.id('player') $$, repeat('a', 61)),
  '23514', null, 'nombre de más de 60 caracteres: rechazado');
select throws_ok($$ update public.players set first_name = '  ' where id = pg_temp.id('player') $$,
  '23514', null, 'nombre en blanco: rechazado');
select lives_ok(format($$ update public.players set first_name = %L where id = pg_temp.id('player') $$, repeat('a', 60)),
  'nombre de 60 caracteres: vale');

select throws_ok(format($$ update public.players set last_name = %L where id = pg_temp.id('player') $$, repeat('a', 61)),
  '23514', null, 'apellidos de más de 60 caracteres: rechazados');
select throws_ok($$ update public.players set last_name = '' where id = pg_temp.id('player') $$,
  '23514', null, 'apellidos vacíos: rechazados');

select throws_ok(format($$ update public.players set nickname = %L where id = pg_temp.id('player') $$, repeat('a', 31)),
  '23514', null, 'apodo de más de 30 caracteres: rechazado');
select throws_ok($$ update public.players set nickname = ' ' where id = pg_temp.id('player') $$,
  '23514', null, 'apodo en blanco: rechazado (sin apodo es null)');
select lives_ok($$ update public.players set nickname = null where id = pg_temp.id('player') $$,
  'sin apodo: vale');

select throws_ok(format($$ update public.players set email = %L where id = pg_temp.id('player') $$, repeat('a', 250) || '@x.es'),
  '23514', null, 'correo de más de 254 caracteres: rechazado');

select throws_ok(format($$ update public.matches set opponent = %L where id = pg_temp.id('match') $$, repeat('a', 81)),
  '23514', null, 'rival de más de 80 caracteres: rechazado');
select throws_ok($$ update public.matches set opponent = '   ' where id = pg_temp.id('match') $$,
  '23514', null, 'rival en blanco: rechazado');

select throws_ok(format($$ update public.competitions set name = %L where id = pg_temp.id('comp') $$, repeat('a', 61)),
  '23514', null, 'competición de más de 60 caracteres: rechazada');
select throws_ok($$ update public.competitions set name = ' ' where id = pg_temp.id('comp') $$,
  '23514', null, 'competición en blanco: rechazada');

select throws_ok(format($$ update public.seasons set name = %L where id = pg_temp.id('season') $$, repeat('a', 21)),
  '23514', null, 'temporada de más de 20 caracteres: rechazada');
select throws_ok($$ update public.seasons set name = '' where id = pg_temp.id('season') $$,
  '23514', null, 'temporada vacía: rechazada');
reset role;

-- El nombre del perfil lo elige cualquiera al registrarse (metadatos de Auth): se recorta, nunca hace fallar el alta.
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000019', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'largo19@example.com', jsonb_build_object('full_name', repeat('n', 5000)));
select is((select char_length(full_name) from public.profiles where id = '00000000-0000-0000-0000-000000000019'),
  100, 'un nombre enorme al registrarse se guarda recortado a 100');

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000119', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'blanco19@example.com', jsonb_build_object('full_name', '   '));
select is((select full_name from public.profiles where id = '00000000-0000-0000-0000-000000000119'),
  null, 'un nombre en blanco al registrarse se guarda vacío (null)');

select throws_ok(format($$ update public.profiles set full_name = %L where id = '00000000-0000-0000-0000-000000000019' $$, repeat('n', 101)),
  '23514', null, 'el perfil no admite más de 100 caracteres de nombre');

select * from finish();
rollback;
