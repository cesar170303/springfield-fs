-- Rankings del club (docs/SPEC.md §8): totales por jugador de todas las temporadas (histórico) o de una, con filtro de
-- competición. Las cuentas son las de get_squad_stats; la diferencia es el alcance y que no lleva dorsal (cambia de
-- una temporada a otra). Salen los convocados al menos una vez en ese alcance, archivados incluidos (con su marca).
-- `team_rated_matches` (igual en todas las filas) son los partidos con votación cerrada del equipo en ese alcance:
-- de ahí sale el mínimo de partidos para el ranking de mejor valorado, así que lo cuenta la base de datos.
create or replace function public.get_rankings(
  p_season_id      bigint default null,   -- null = histórico (todas las temporadas)
  p_competition_id bigint default null    -- null = todas las competiciones
)
returns table (
  player_id          bigint,
  first_name         text,
  last_name          text,
  nickname           text,
  "position"         public.player_position,
  photo_path         text,
  is_archived        boolean,
  matches_played     bigint,
  goals              bigint,
  assists            bigint,
  yellow_cards       bigint,
  red_cards          bigint,
  avg_rating         numeric,
  rated_matches      bigint,
  mvps               bigint,
  team_rated_matches bigint
)
language sql stable security definer set search_path = ''
as $$
  with scope_matches as (
    select m.id
    from public.matches m
    where m.is_finished
      and (p_season_id is null or m.season_id = p_season_id)
      and (p_competition_id is null or m.competition_id = p_competition_id)
  ),
  squad as (
    select ms.player_id,
           count(*) filter (where ms.minutes > 0) as matches_played,
           count(*) filter (where ms.yellow_card)  as yellow_cards,
           count(*) filter (where ms.red_card)     as red_cards
    from public.match_squad ms
    join scope_matches sm on sm.id = ms.match_id
    group by ms.player_id
  ),
  scored as (
    select g.scorer_id as player_id, count(*) as goals
    from public.goals g
    join scope_matches sm on sm.id = g.match_id
    group by g.scorer_id
  ),
  assisted as (
    select g.assist_id as player_id, count(*) as assists
    from public.goals g
    join scope_matches sm on sm.id = g.match_id
    where g.assist_id is not null
    group by g.assist_id
  ),
  ratings as (
    select r.player_id,
           round(avg(r.rating), 2) as avg_rating,   -- cada partido pesa lo mismo
           count(*)                as rated_matches
    from private.match_ratings r
    join scope_matches sm on sm.id = r.match_id
    group by r.player_id
  ),
  mvps as (
    select mv.player_id, count(*) as mvps
    from private.match_mvp mv
    join scope_matches sm on sm.id = mv.match_id
    where mv.player_id is not null
    group by mv.player_id
  ),
  team as (
    select count(distinct r.match_id) as rated
    from private.match_ratings r
    join scope_matches sm on sm.id = r.match_id
  )
  select p.id,
         p.first_name,
         p.last_name,
         p.nickname,
         p.position,
         p.photo_path,
         p.archived_at is not null,
         s.matches_played,
         coalesce(sc.goals, 0),
         coalesce(a.assists, 0),
         s.yellow_cards,
         s.red_cards,
         r.avg_rating,
         coalesce(r.rated_matches, 0),
         coalesce(mv.mvps, 0),
         t.rated
  from squad s
  join public.players p on p.id = s.player_id
  cross join team t
  left join scored sc   on sc.player_id = p.id
  left join assisted a  on a.player_id  = p.id
  left join ratings r   on r.player_id  = p.id
  left join mvps mv     on mv.player_id = p.id;
$$;

-- Solo usuarios registrados, como el resto de las RPC de estadísticas.
revoke execute on function public.get_rankings(bigint, bigint) from public, anon;
grant  execute on function public.get_rankings(bigint, bigint) to authenticated;
