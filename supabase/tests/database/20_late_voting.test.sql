-- Partidos cargados con retraso (docs/SPEC.md §6): si se terminan cuando ya pasó su ventana de 7 días,
-- la votación dura 7 días desde que se terminan. Los terminados a tiempo siguen cerrando a los 7 días del partido.
begin;
\ir ../helpers.psql
select no_plan();

select pg_temp.keep('season', pg_temp.create_season('TEST 20')::text);
select pg_temp.keep('comp', pg_temp.create_competition('TEST 20 Liga', 'league')::text);
select pg_temp.keep('a', pg_temp.create_player(pg_temp.id('season'), 'A20', 7)::text);
select pg_temp.keep('b', pg_temp.create_player(pg_temp.id('season'), 'B20', 8)::text);
select pg_temp.keep('a_user', pg_temp.user_of(pg_temp.id('a'))::text);
select pg_temp.keep('b_user', pg_temp.user_of(pg_temp.id('b'))::text);
select pg_temp.subscribe(pg_temp.uid('a_user'));

-- Sin terminar: sin fecha de cierre.
select pg_temp.keep('late', pg_temp.create_match(pg_temp.id('season'), pg_temp.id('comp'), 1, now() - interval '20 days', 3, 1)::text);
select pg_temp.keep('ontime', pg_temp.create_match(pg_temp.id('season'), pg_temp.id('comp'), 2, now() - interval '2 days', 2, 2)::text);
select pg_temp.play(m, p, 40) from (values (pg_temp.id('late')), (pg_temp.id('ontime'))) mm(m),
                                    (values (pg_temp.id('a')), (pg_temp.id('b'))) pp(p);
select is((select voting_closes_at from public.matches where id = pg_temp.id('late')), null, 'sin terminar no hay fecha de cierre');

-- 1. Terminado a tiempo: cierra a los 7 días del partido.
update public.matches set is_finished = true where id = pg_temp.id('ontime');
select is((select voting_closes_at from public.matches where id = pg_temp.id('ontime')),
          (select match_date + interval '7 days' from public.matches where id = pg_temp.id('ontime')),
          'terminado a tiempo: cierra a los 7 días del partido');

-- 2. Terminado con retraso: 7 días desde ahora.
update public.matches set is_finished = true where id = pg_temp.id('late');
select is((select voting_closes_at from public.matches where id = pg_temp.id('late')), now() + interval '7 days',
          'terminado 20 días después: la votación dura 7 días desde que se termina');

select pg_temp.act_as(pg_temp.uid('a_user'));
select ok(rls.can_vote(pg_temp.id('late'), pg_temp.uid('a_user'), pg_temp.id('b')), 'se puede votar el partido atrasado');
select results_eq($$ select distinct match_id, voting_closes_at from public.get_my_open_votes() where match_id = pg_temp.id('late') $$,
                  $$ values (pg_temp.id('late'), now() + interval '7 days') $$, 'aparece en «Votar» con su fecha de cierre');
insert into public.votes (match_id, rated_id, score) values (pg_temp.id('late'), pg_temp.id('b'), 8);
select results_eq($$ select rating, voting_closes_at from public.get_player_match_log(pg_temp.id('b'), pg_temp.id('season')) where match_id = pg_temp.id('late') $$,
                  $$ values (null::numeric, now() + interval '7 days') $$, 'la ficha no enseña la media con la votación abierta');
select throws_ok($$ update public.matches set voting_closes_at = now() where id = pg_temp.id('late') $$,
                 '42501', null, 'la app no puede cambiar la fecha de cierre');
reset role;

select ok(exists (select 1 from public.claim_pending_notifications() where kind = 'voting_open' and match_id = pg_temp.id('late')),
          'el aviso «Votación abierta» sale para el partido atrasado');

-- 3. Cambiar la fecha de un partido a tiempo mueve su cierre; la de uno atrasado, no.
update public.matches set match_date = now() - interval '3 days' where id = pg_temp.id('ontime');
select is((select voting_closes_at from public.matches where id = pg_temp.id('ontime')), now() + interval '4 days',
          'a tiempo: el cierre sigue a la fecha del partido');
update public.matches set match_date = now() - interval '21 days' where id = pg_temp.id('late');
select is((select voting_closes_at from public.matches where id = pg_temp.id('late')), now() + interval '7 days',
          'atrasado: corregir la fecha no cambia el cierre');

-- 4. Al cerrar (simulado moviendo el cierre como postgres), la media se ve.
update public.matches set voting_closes_at = now() - interval '1 minute' where id = pg_temp.id('late');
select is((select rating from public.get_player_match_log(pg_temp.id('b'), pg_temp.id('season')) where match_id = pg_temp.id('late')),
          8.00, 'con la votación cerrada, la media se ve');

-- 5. Reabrir sin votos borra el cierre; un partido insertado ya terminado usa la fecha del partido.
update public.matches set is_finished = false where id = pg_temp.id('ontime');
select is((select voting_closes_at from public.matches where id = pg_temp.id('ontime')), null, 'reabierto: sin fecha de cierre');
select pg_temp.keep('old', pg_temp.create_match(pg_temp.id('season'), pg_temp.id('comp'), 3, now() - interval '30 days', 0, 0, true)::text);
select is((select voting_closes_at from public.matches where id = pg_temp.id('old')), now() - interval '23 days',
          'insertado ya terminado: cierra a los 7 días del partido');

select * from finish();
rollback;
