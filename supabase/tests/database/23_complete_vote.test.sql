-- Votación completa o nada (docs/SPEC.md §6): la app guarda de una vez las notas de todos los compañeros que jugaron;
-- si falta alguno, no se guarda ninguna.
begin;
\ir ../helpers.psql
select no_plan();

select pg_temp.keep('season', pg_temp.create_season('TEST 23')::text);
select pg_temp.keep('comp', pg_temp.create_competition('TEST 23 Liga', 'league')::text);
select pg_temp.keep('a', pg_temp.create_player(pg_temp.id('season'), 'A23', 7)::text);
select pg_temp.keep('b', pg_temp.create_player(pg_temp.id('season'), 'B23', 8)::text);
select pg_temp.keep('c', pg_temp.create_player(pg_temp.id('season'), 'C23', 9)::text);
select pg_temp.keep('d', pg_temp.create_player(pg_temp.id('season'), 'D23', 10)::text);  -- convocado, 0 minutos
select pg_temp.keep('a_user', pg_temp.user_of(pg_temp.id('a'))::text);
select pg_temp.keep('b_user', pg_temp.user_of(pg_temp.id('b'))::text);
select pg_temp.keep('m', pg_temp.create_match(pg_temp.id('season'), pg_temp.id('comp'), 1, now() - interval '1 day', 1, 0, true)::text);
select pg_temp.play(pg_temp.id('m'), p, 40) from (values (pg_temp.id('a')), (pg_temp.id('b')), (pg_temp.id('c'))) pp(p);
select pg_temp.play(pg_temp.id('m'), pg_temp.id('d'), 0);

-- A tiene que votar a B y a C.
select pg_temp.act_as(pg_temp.uid('a_user'));
select throws_ok($$ insert into public.votes (match_id, rated_id, score) values (pg_temp.id('m'), pg_temp.id('b'), 9) $$,
                 'P0001', 'La votación se guarda entera y te falta algún compañero: vuelve a cargarla',
                 'votar solo a uno se rechaza');
select is_empty($$ select 1 from public.votes $$, 'y no queda guardado ningún voto');
select lives_ok($$ insert into public.votes (match_id, rated_id, score)
                   values (pg_temp.id('m'), pg_temp.id('b'), 9), (pg_temp.id('m'), pg_temp.id('c'), 6) $$,
                'las notas de todos a la vez se guardan (sin contarse a uno mismo ni a quien no jugó)');
select is((select count(*)::int from public.votes), 2, 'con sus dos votos');
reset role;

-- Quien ya tenía votos de antes completa los que le faltan.
select pg_temp.add_vote(pg_temp.id('m'), pg_temp.uid('b_user'), pg_temp.id('a'), 7);
select pg_temp.act_as(pg_temp.uid('b_user'));
select lives_ok($$ insert into public.votes (match_id, rated_id, score) values (pg_temp.id('m'), pg_temp.id('c'), 8) $$,
                'una votación a medias de antes se puede completar');
reset role;

select * from finish();
rollback;
