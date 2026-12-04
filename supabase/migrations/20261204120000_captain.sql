-- Capitán de cada temporada (docs/SPEC.md §5): una marca en la plantilla de la temporada, porque puede cambiar de un
-- año a otro. Puede haber más de uno (capitán y segundo capitán). La escribe solo el staff: la tabla ya tiene las
-- políticas «Staff actualiza» y «Staff inserta», y no tiene permisos por columna.
alter table public.player_seasons add column is_captain boolean not null default false;

-- get_squad_stats devuelve también la marca. Cambia lo que devuelve, así que hay que borrarla y crearla de nuevo
-- (create or replace no puede cambiar las columnas); el cuerpo es el de 20261114120000 con ps.is_captain al final.
drop function public.get_squad_stats(bigint, bigint);

create function public.get_squad_stats(
  p_season_id      bigint,
  p_competition_id bigint default null
)
returns table (
  player_id        bigint,
  first_name       text,
  last_name        text,
  nickname         text,
  shirt_number     smallint,
  "position"       public.player_position,
  status           public.player_status,
  photo_path       text,
  is_archived      boolean,
  matches_called   bigint,
  matches_played   bigint,
  minutes          bigint,
  goals            bigint,
  assists          bigint,
  penalty_goals    bigint,
  penalties_missed bigint,
  yellow_cards     bigint,
  red_cards        bigint,
  avg_rating       numeric,
  rated_matches    bigint,
  mvps             bigint,
  goals_conceded   bigint,   -- solo porteros
  clean_sheets     bigint,   -- solo porteros
  is_captain       boolean
)
language sql stable security definer set search_path = ''
as $$
  with season_matches as (
    select m.id, m.goals_against
    from public.matches m
    where m.season_id = p_season_id
      and m.is_finished
      and (p_competition_id is null or m.competition_id = p_competition_id)
  ),
  squad as (
    select ms.player_id,
           count(*)                                                  as matches_called,
           count(*) filter (where ms.minutes > 0)                    as matches_played,
           sum(ms.minutes)                                           as minutes,
           count(*) filter (where ms.yellow_card)                    as yellow_cards,
           count(*) filter (where ms.red_card)                       as red_cards,
           sum(sm.goals_against) filter (where ms.minutes > 0)       as goals_conceded,
           count(*) filter (where ms.minutes > 0 and sm.goals_against = 0) as clean_sheets
    from public.match_squad ms
    join season_matches sm on sm.id = ms.match_id
    group by ms.player_id
  ),
  scored as (
    select g.scorer_id as player_id,
           count(*)                                    as goals,
           count(*) filter (where g.type <> 'regular') as penalty_goals
    from public.goals g
    join season_matches sm on sm.id = g.match_id
    group by g.scorer_id
  ),
  assisted as (
    select g.assist_id as player_id, count(*) as assists
    from public.goals g
    join season_matches sm on sm.id = g.match_id
    where g.assist_id is not null
    group by g.assist_id
  ),
  missed as (
    select mp.player_id, count(*) as penalties_missed
    from public.missed_penalties mp
    join season_matches sm on sm.id = mp.match_id
    group by mp.player_id
  ),
  ratings as (
    select r.player_id,
           round(avg(r.rating), 2) as avg_rating,   -- cada partido pesa lo mismo
           count(*)                as rated_matches
    from private.match_ratings r
    join season_matches sm on sm.id = r.match_id
    group by r.player_id
  ),
  mvps as (
    select mv.player_id, count(*) as mvps
    from private.match_mvp mv
    join season_matches sm on sm.id = mv.match_id
    where mv.player_id is not null
    group by mv.player_id
  )
  select p.id,
         p.first_name,
         p.last_name,
         p.nickname,
         ps.shirt_number,
         p.position,
         p.status,
         p.photo_path,
         p.archived_at is not null,
         coalesce(s.matches_called, 0),
         coalesce(s.matches_played, 0),
         coalesce(s.minutes, 0),
         coalesce(sc.goals, 0),
         coalesce(a.assists, 0),
         coalesce(sc.penalty_goals, 0),
         coalesce(mi.penalties_missed, 0),
         coalesce(s.yellow_cards, 0),
         coalesce(s.red_cards, 0),
         r.avg_rating,
         coalesce(r.rated_matches, 0),
         coalesce(mv.mvps, 0),
         case when p.position = 'goalkeeper' then coalesce(s.goals_conceded, 0) end,
         case when p.position = 'goalkeeper' then coalesce(s.clean_sheets, 0) end,
         ps.is_captain
  from public.player_seasons ps
  join public.players p   on p.id = ps.player_id
  left join squad s       on s.player_id  = p.id
  left join scored sc     on sc.player_id = p.id
  left join assisted a    on a.player_id  = p.id
  left join missed mi     on mi.player_id = p.id
  left join ratings r     on r.player_id  = p.id
  left join mvps mv       on mv.player_id = p.id
  where ps.season_id = p_season_id
  order by ps.shirt_number;
$$;

revoke execute on function public.get_squad_stats(bigint, bigint) from public, anon;
grant  execute on function public.get_squad_stats(bigint, bigint) to authenticated;
