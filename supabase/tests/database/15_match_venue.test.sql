-- Pabellón y local/visitante de cada partido (pantalla «Partidos», docs/SPEC.md).
-- Todos los registrados los leen; solo el staff los escribe.
begin;
\ir ../helpers.psql
select no_plan();

select has_column('public', 'matches', 'venue', 'matches tiene pabellón');
select col_is_null('public', 'matches', 'venue', 'el pabellón es opcional');
select has_column('public', 'matches', 'is_home', 'matches dice si jugamos en casa');
select col_not_null('public', 'matches', 'is_home', 'local/visitante siempre tiene valor');
select col_default_is('public', 'matches', 'is_home', 'true', 'por defecto, en casa');

select pg_temp.keep('season', pg_temp.create_season('TEST 15')::text);
select pg_temp.keep('comp', pg_temp.create_competition('TEST 15 Liga', 'league')::text);
select pg_temp.keep('match', pg_temp.create_match(pg_temp.id('season'), pg_temp.id('comp'), 1, now() + interval '3 days')::text);
select pg_temp.keep('player', pg_temp.create_player(pg_temp.id('season'), 'P15', 7)::text);
select pg_temp.keep('admin', pg_temp.create_user('admin15@example.com', 'admin')::text);

select throws_ok($$ update public.matches set venue = '   ' where id = pg_temp.id('match') $$,
  '23514', null, 'un pabellón vacío no vale');

-- El staff escribe los dos campos.
select pg_temp.act_as(pg_temp.uid('admin'));
select lives_ok($$ update public.matches set venue = 'Pabellón Las Peñuelas', is_home = false where id = pg_temp.id('match') $$,
  'el staff guarda pabellón y local/visitante');
reset role;

-- Un jugador los lee, pero no los cambia (RLS ignora su update).
select pg_temp.act_as(pg_temp.user_of(pg_temp.id('player')));
select results_eq($$ select venue, is_home from public.matches where id = pg_temp.id('match') $$,
  $$ values ('Pabellón Las Peñuelas'::text, false) $$, 'un jugador ve pabellón y local/visitante');
update public.matches set venue = 'Otro', is_home = true where id = pg_temp.id('match');
reset role;
select results_eq($$ select venue, is_home from public.matches where id = pg_temp.id('match') $$,
  $$ values ('Pabellón Las Peñuelas'::text, false) $$, 'un jugador no puede cambiarlos');

select * from finish();
rollback;
