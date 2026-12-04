-- Capitán de cada temporada: player_seasons.is_captain, lo marca el staff y lo devuelve get_squad_stats.
begin;
\ir ../helpers.psql
select no_plan();

select has_column('public', 'player_seasons', 'is_captain', 'la plantilla de la temporada tiene la marca de capitán');
select col_not_null('public', 'player_seasons', 'is_captain', 'is_captain no admite null');
select col_default_is('public', 'player_seasons', 'is_captain', 'false', 'por defecto nadie es capitán');

select pg_temp.keep('s', pg_temp.create_season('TEST 15')::text);
select pg_temp.keep('a', pg_temp.create_player(pg_temp.id('s'), 'A15', 5)::text);
select pg_temp.keep('b', pg_temp.create_player(pg_temp.id('s'), 'B15', 1)::text);
select pg_temp.keep('admin', pg_temp.create_user('admin15@example.test', 'admin')::text);

-- Un jugador no puede hacerse capitán (RLS: la actualización no toca ninguna fila).
select pg_temp.act_as(pg_temp.user_of(pg_temp.id('a')));
select is_empty($$ update public.player_seasons set is_captain = true
                   where season_id = pg_temp.id('s') and player_id = pg_temp.id('a') returning 1 $$,
                'un jugador no puede marcarse capitán');
reset role;

-- El staff sí, y puede haber más de uno (capitán y segundo capitán).
select pg_temp.act_as(pg_temp.uid('admin'));
update public.player_seasons set is_captain = true where season_id = pg_temp.id('s');
reset role;

select pg_temp.act_as(pg_temp.user_of(pg_temp.id('a')));
select results_eq($$ select nickname, is_captain from public.get_squad_stats(pg_temp.id('s'), null) $$,
                  $$ values ('B15'::text, true), ('A15'::text, true) $$,
                  'get_squad_stats devuelve quién es capitán');
reset role;

select * from finish();
rollback;
