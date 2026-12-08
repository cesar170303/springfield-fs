-- Cierre anticipado (docs/SPEC.md §6): en cuanto todos los votantes de la temporada han votado a todos los que
-- jugaron, la votación del partido se cierra y salen las medias. Si falta alguno, sigue abierta hasta su fecha.
begin;
\ir ../helpers.psql
select no_plan();

select pg_temp.keep('season', pg_temp.create_season('TEST 21')::text);
select pg_temp.keep('comp', pg_temp.create_competition('TEST 21 Liga', 'league')::text);
select pg_temp.keep('a', pg_temp.create_player(pg_temp.id('season'), 'A21', 7)::text);
select pg_temp.keep('b', pg_temp.create_player(pg_temp.id('season'), 'B21', 8)::text);
select pg_temp.keep('c', pg_temp.create_player(pg_temp.id('season'), 'C21', 9)::text);              -- votante que no jugó
select pg_temp.keep('n', pg_temp.create_player(pg_temp.id('season'), 'N21', 10, 'universal', false)::text);  -- jugó, sin cuenta
select pg_temp.keep('a_user', pg_temp.user_of(pg_temp.id('a'))::text);
select pg_temp.keep('b_user', pg_temp.user_of(pg_temp.id('b'))::text);
select pg_temp.keep('c_user', pg_temp.user_of(pg_temp.id('c'))::text);
select pg_temp.keep('v_user', pg_temp.create_user('v21@example.com', 'viewer')::text);
insert into public.season_voters (season_id, user_id) values (pg_temp.id('season'), pg_temp.uid('v_user'));
select pg_temp.subscribe(pg_temp.uid('a_user'));

select pg_temp.keep('m', pg_temp.create_match(pg_temp.id('season'), pg_temp.id('comp'), 1, now() - interval '2 days', 3, 1)::text);
select pg_temp.play(pg_temp.id('m'), p, 40) from (values (pg_temp.id('a')), (pg_temp.id('b')), (pg_temp.id('n'))) pp(p);
update public.matches set is_finished = true where id = pg_temp.id('m');

-- Todos menos el último voto del viewer.
select pg_temp.add_vote(pg_temp.id('m'), pg_temp.uid('a_user'), r, 7) from (values (pg_temp.id('b')), (pg_temp.id('n'))) rr(r);
select pg_temp.add_vote(pg_temp.id('m'), pg_temp.uid('b_user'), r, 8) from (values (pg_temp.id('a')), (pg_temp.id('n'))) rr(r);
select pg_temp.add_vote(pg_temp.id('m'), pg_temp.uid('c_user'), r, 6) from (values (pg_temp.id('a')), (pg_temp.id('b')), (pg_temp.id('n'))) rr(r);
select pg_temp.add_vote(pg_temp.id('m'), pg_temp.uid('v_user'), r, 9) from (values (pg_temp.id('a')), (pg_temp.id('b'))) rr(r);

select is((select voting_closes_at from public.matches where id = pg_temp.id('m')),
          (select match_date + interval '7 days' from public.matches where id = pg_temp.id('m')),
          'con un voto pendiente, la votación sigue abierta hasta su fecha');
select is((select rating from public.get_player_match_log(pg_temp.id('a'), pg_temp.id('season')) where match_id = pg_temp.id('m')),
          null, 'y la media no se ve');

-- El último voto, desde la app, cierra la votación.
select pg_temp.act_as(pg_temp.uid('v_user'));
insert into public.votes (match_id, rated_id, score) values (pg_temp.id('m'), pg_temp.id('n'), 9);
reset role;

select is((select voting_closes_at from public.matches where id = pg_temp.id('m')), now(),
          'cuando han votado todos, la votación se cierra en ese momento');
select is((select rating from public.get_player_match_log(pg_temp.id('a'), pg_temp.id('season')) where match_id = pg_temp.id('m')),
          7.67, 'y la media se ve');
select pg_temp.act_as(pg_temp.uid('a_user'));
select is_empty($$ select 1 from public.get_my_open_votes() where match_id = pg_temp.id('m') $$, 'ya no aparece en «Votar»');
select throws_ok($$ insert into public.votes (match_id, rated_id, score) values (pg_temp.id('m'), pg_temp.id('n'), 5) $$,
                 '42501', null, 'ya no se puede votar');
reset role;
select ok(exists (select 1 from public.claim_pending_notifications() where kind = 'voting_closed' and match_id = pg_temp.id('m')),
          'sale el aviso «Votación cerrada»');

select * from finish();
rollback;
