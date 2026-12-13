-- Votación de 3 días (docs/SPEC.md §6): siempre desde que el admin termina el partido, se juegue cuando se juegue.
begin;
\ir ../helpers.psql
select no_plan();

select pg_temp.keep('season', pg_temp.create_season('TEST 22')::text);
select pg_temp.keep('comp', pg_temp.create_competition('TEST 22 Liga', 'league')::text);
select pg_temp.keep('a', pg_temp.create_player(pg_temp.id('season'), 'A22', 7)::text);

select pg_temp.keep('yesterday', pg_temp.create_match(pg_temp.id('season'), pg_temp.id('comp'), 1, now() - interval '1 day', 3, 1)::text);
select pg_temp.keep('late', pg_temp.create_match(pg_temp.id('season'), pg_temp.id('comp'), 2, now() - interval '20 days', 2, 2)::text);
select pg_temp.play(m, pg_temp.id('a'), 40) from (values (pg_temp.id('yesterday')), (pg_temp.id('late'))) mm(m);

update public.matches set is_finished = true where id in (pg_temp.id('yesterday'), pg_temp.id('late'));
select is((select voting_closes_at from public.matches where id = pg_temp.id('yesterday')), now() + interval '3 days',
          'jugado ayer: la votación dura 3 días desde que se termina');
select is((select voting_closes_at from public.matches where id = pg_temp.id('late')), now() + interval '3 days',
          'jugado hace 20 días: también 3 días desde que se termina');

update public.matches set match_date = now() - interval '2 days' where id = pg_temp.id('yesterday');
select is((select voting_closes_at from public.matches where id = pg_temp.id('yesterday')), now() + interval '3 days',
          'corregir la fecha del partido no mueve el cierre');

select pg_temp.keep('old', pg_temp.create_match(pg_temp.id('season'), pg_temp.id('comp'), 3, now() - interval '30 days', 0, 0, true)::text);
select is((select voting_closes_at from public.matches where id = pg_temp.id('old')), now() - interval '27 days',
          'insertado ya terminado: cierra a los 3 días del partido');

select * from finish();
rollback;
