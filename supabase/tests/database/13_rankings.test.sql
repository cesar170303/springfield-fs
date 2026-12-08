-- Rankings del club: get_rankings (histórico de todas las temporadas o una sola, con filtro de competición).
begin;
\ir ../helpers.psql
select no_plan();

select pg_temp.keep('s1', pg_temp.create_season('TEST 13 A')::text);
select pg_temp.keep('s2', pg_temp.create_season('TEST 13 B')::text);
select pg_temp.keep('league', pg_temp.create_competition('TEST 13 Liga', 'league')::text);
select pg_temp.keep('cup', pg_temp.create_competition('TEST 13 Copa', 'cup')::text);
select pg_temp.keep('a', pg_temp.create_player(pg_temp.id('s1'), 'A13', 7)::text);
select pg_temp.keep('b', pg_temp.create_player(pg_temp.id('s1'), 'B13', 9)::text);
select pg_temp.keep('x', pg_temp.create_player(pg_temp.id('s1'), 'X13', 11)::text);
-- En la segunda temporada siguen A y B (con otro dorsal); X ya no.
insert into public.player_seasons (season_id, player_id, shirt_number)
values (pg_temp.id('s2'), pg_temp.id('a'), 10), (pg_temp.id('s2'), pg_temp.id('b'), 4);
-- Un viewer votante que no vota: si no, m4 se cerraría al votar B (cierre anticipado).
insert into public.season_voters (season_id, user_id) values (pg_temp.id('s2'), pg_temp.create_user('viewer13@example.com'));

-- Temporada A, liga (cerrada): 3-0. A marca 2 (B asiste uno), X ve amarilla. Notas: A 8 y 9 → 8,5 (MVP); B 6; X 7.
select pg_temp.keep('m1', pg_temp.create_match(pg_temp.id('s1'), pg_temp.id('league'), 1, now() - interval '400 days', 3, 0, true)::text);
select pg_temp.play(pg_temp.id('m1'), pg_temp.id('a'), 40);
select pg_temp.play(pg_temp.id('m1'), pg_temp.id('b'), 40);
select pg_temp.play(pg_temp.id('m1'), pg_temp.id('x'), 30, p_yellow => true);
insert into public.goals (match_id, scorer_id, assist_id) values (pg_temp.id('m1'), pg_temp.id('a'), pg_temp.id('b'));
insert into public.goals (match_id, scorer_id) values (pg_temp.id('m1'), pg_temp.id('a'));
select pg_temp.add_vote(pg_temp.id('m1'), pg_temp.user_of(pg_temp.id('b')), pg_temp.id('a'), 8);
select pg_temp.add_vote(pg_temp.id('m1'), pg_temp.user_of(pg_temp.id('x')), pg_temp.id('a'), 9);
select pg_temp.add_vote(pg_temp.id('m1'), pg_temp.user_of(pg_temp.id('a')), pg_temp.id('b'), 6);
select pg_temp.add_vote(pg_temp.id('m1'), pg_temp.user_of(pg_temp.id('a')), pg_temp.id('x'), 7);

-- Temporada A, copa (cerrada): 1-0. B marca y A asiste; X convocado sin jugar. Notas: B 9 (MVP); A 7.
select pg_temp.keep('m2', pg_temp.create_match(pg_temp.id('s1'), pg_temp.id('cup'), 1, now() - interval '390 days', 1, 0, true)::text);
select pg_temp.play(pg_temp.id('m2'), pg_temp.id('a'), 40);
select pg_temp.play(pg_temp.id('m2'), pg_temp.id('b'), 40);
select pg_temp.play(pg_temp.id('m2'), pg_temp.id('x'), 0);
insert into public.goals (match_id, scorer_id, assist_id) values (pg_temp.id('m2'), pg_temp.id('b'), pg_temp.id('a'));
select pg_temp.add_vote(pg_temp.id('m2'), pg_temp.user_of(pg_temp.id('a')), pg_temp.id('b'), 9);
select pg_temp.add_vote(pg_temp.id('m2'), pg_temp.user_of(pg_temp.id('b')), pg_temp.id('a'), 7);

-- Temporada B, liga (cerrada): 2-1. A marca; B ve roja. Notas: A 6; B 8 (MVP).
select pg_temp.keep('m3', pg_temp.create_match(pg_temp.id('s2'), pg_temp.id('league'), 1, now() - interval '30 days', 2, 1, true)::text);
select pg_temp.play(pg_temp.id('m3'), pg_temp.id('a'), 40);
select pg_temp.play(pg_temp.id('m3'), pg_temp.id('b'), 20, p_red => true);
insert into public.goals (match_id, scorer_id) values (pg_temp.id('m3'), pg_temp.id('a'));
select pg_temp.add_vote(pg_temp.id('m3'), pg_temp.user_of(pg_temp.id('b')), pg_temp.id('a'), 6);
select pg_temp.add_vote(pg_temp.id('m3'), pg_temp.user_of(pg_temp.id('a')), pg_temp.id('b'), 8);

-- Temporada B, liga, terminada hace 2 días (votación abierta): A marca. Su nota (10) aún no cuenta.
select pg_temp.keep('m4', pg_temp.create_match(pg_temp.id('s2'), pg_temp.id('league'), 2, now() - interval '2 days', 1, 0, true)::text);
select pg_temp.play(pg_temp.id('m4'), pg_temp.id('a'), 40);
insert into public.goals (match_id, scorer_id) values (pg_temp.id('m4'), pg_temp.id('a'));
select pg_temp.add_vote(pg_temp.id('m4'), pg_temp.user_of(pg_temp.id('b')), pg_temp.id('a'), 10);

-- Temporada B, liga, sin terminar: no cuenta.
select pg_temp.keep('m5', pg_temp.create_match(pg_temp.id('s2'), pg_temp.id('league'), 3, now() - interval '1 day')::text);
select pg_temp.play(pg_temp.id('m5'), pg_temp.id('a'), 40);

-- X deja el equipo: se archiva, pero conserva su historial.
update public.players set archived_at = now() where id = pg_temp.id('x');

select pg_temp.act_as(pg_temp.user_of(pg_temp.id('b')));
create temp table all_time as select * from public.get_rankings();
create temp table season_a as select * from public.get_rankings(current_setting('t.s1')::bigint);
create temp table season_b as select * from public.get_rankings(current_setting('t.s2')::bigint);
create temp table all_time_cup as select * from public.get_rankings(null, current_setting('t.cup')::bigint);
create temp table season_a_league as
  select * from public.get_rankings(current_setting('t.s1')::bigint, current_setting('t.league')::bigint);
reset role;

-- Histórico: suma las dos temporadas, solo partidos terminados.
select results_eq(
  $$ select nickname, is_archived, matches_played, goals, assists, yellow_cards, red_cards, avg_rating, rated_matches, mvps
     from all_time where player_id in (pg_temp.id('a'), pg_temp.id('b'), pg_temp.id('x')) order by nickname $$,
  $$ values ('A13', false, 4::bigint, 4::bigint, 1::bigint, 0::bigint, 0::bigint, 7.17, 3::bigint, 1::bigint),
            ('B13', false, 3::bigint, 1::bigint, 1::bigint, 0::bigint, 1::bigint, 7.67, 3::bigint, 2::bigint),
            ('X13', true, 1::bigint, 0::bigint, 0::bigint, 1::bigint, 0::bigint, 7.00, 1::bigint, 0::bigint) $$,
  'histórico: suma de todas las temporadas; la media pesa igual cada partido; el archivado sale marcado');
select is((select distinct team_rated_matches from all_time),
          (select count(distinct r.match_id) from private.match_ratings r),
          'histórico: partidos con votación cerrada del equipo, de todas las temporadas');
select is((select count(distinct team_rated_matches) from all_time), 1::bigint,
          'team_rated_matches es el mismo en todas las filas');

-- Una temporada.
select results_eq(
  $$ select nickname, matches_played, goals, assists, avg_rating, mvps, team_rated_matches from season_a order by nickname $$,
  $$ values ('A13', 2::bigint, 2::bigint, 1::bigint, 7.75, 1::bigint, 2::bigint),
            ('B13', 2::bigint, 1::bigint, 1::bigint, 7.50, 1::bigint, 2::bigint),
            ('X13', 1::bigint, 0::bigint, 0::bigint, 7.00, 0::bigint, 2::bigint) $$,
  'una temporada: solo sus partidos');
select results_eq($$ select nickname, goals, avg_rating, team_rated_matches from season_b order by nickname $$,
                  $$ values ('A13', 2::bigint, 6.00, 1::bigint), ('B13', 0::bigint, 8.00, 1::bigint) $$,
                  'quien no estuvo convocado en esa temporada no sale; la nota abierta no cuenta pero el gol sí');

-- Filtro de competición, también en el histórico.
select results_eq($$ select nickname, matches_played, goals, assists, team_rated_matches from all_time_cup order by nickname $$,
                  $$ values ('A13', 1::bigint, 0::bigint, 1::bigint, 1::bigint),
                            ('B13', 1::bigint, 1::bigint, 0::bigint, 1::bigint),
                            ('X13', 0::bigint, 0::bigint, 0::bigint, 1::bigint) $$,
                  'histórico filtrado por competición');
select results_eq($$ select nickname, goals, team_rated_matches from season_a_league order by nickname $$,
                  $$ values ('A13', 2::bigint, 1::bigint), ('B13', 0::bigint, 1::bigint), ('X13', 0::bigint, 1::bigint) $$,
                  'temporada y competición a la vez');

-- Sin sesión no se puede llamar.
select pg_temp.act_as_anon();
select throws_ok('select * from public.get_rankings()', '42501', null, 'sin sesión no se pueden leer los rankings');
reset role;

select * from finish();
rollback;
