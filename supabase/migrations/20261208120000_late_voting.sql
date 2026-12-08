-- =====================================================================
-- Votación de los partidos cargados con retraso (docs/SPEC.md §6)
--
-- La fecha de cierre de la votación se guarda en el partido (`voting_closes_at`) en vez de
-- calcularse en cada sitio como `match_date + 7 días`:
--   · terminado a tiempo: cierra a los 7 días del partido (como hasta ahora);
--   · terminado cuando ya pasó esa ventana (partidos de la temporada cargados después): 7 días
--     desde que se termina, para que también tengan notas y MVP.
-- La calcula la base de datos; la app no puede escribirla.
-- =====================================================================

alter table public.matches add column voting_closes_at timestamptz;

update public.matches set voting_closes_at = match_date + interval '7 days' where is_finished;


-- ---------------------------------------------------------------------
-- 1. Trigger que pone la fecha de cierre
-- ---------------------------------------------------------------------
create function private.set_voting_closes_at()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not new.is_finished then
    new.voting_closes_at := null;
  elsif tg_op = 'INSERT' then
    -- Insertado ya terminado (solo datos de prueba o carga directa): ventana desde la fecha del partido.
    new.voting_closes_at := new.match_date + interval '7 days';
  elsif not old.is_finished then
    new.voting_closes_at := case when now() < new.match_date + interval '7 days'
                                 then new.match_date + interval '7 days'
                                 else now() + interval '7 days' end;
  elsif new.match_date is distinct from old.match_date
        and old.voting_closes_at = old.match_date + interval '7 days' then
    -- La ventana salía de la fecha del partido: la sigue. La de un partido atrasado no se mueve.
    new.voting_closes_at := new.match_date + interval '7 days';
  end if;
  return new;
end;
$$;

revoke execute on function private.set_voting_closes_at() from public, anon, authenticated;

-- Se dispara antes que matches_protect_votes (orden alfabético), que ya ve la fecha de cierre nueva.
create trigger matches_compute_voting_window
  before insert or update on public.matches
  for each row execute function private.set_voting_closes_at();

-- La app escribe todas las columnas del partido menos esta (y las que pone la base de datos).
revoke update on public.matches from authenticated;
grant update (season_id, competition_id, round, match_date, opponent, goals_for, goals_against,
              is_finished, mvp_override_player_id, venue, is_home)
  on public.matches to authenticated;


-- ---------------------------------------------------------------------
-- 2. Reabrir una votación cerrada rompería el anonimato
-- ---------------------------------------------------------------------
create or replace function private.protect_voted_match()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.votes v where v.match_id = old.id) then
    if tg_op = 'DELETE' then
      raise exception 'No se puede borrar un partido que ya tiene votos';
    end if;
    if old.is_finished and not new.is_finished then
      raise exception 'No se puede reabrir un partido que ya tiene votos';
    end if;
    -- Reabrir una votación cerrada rompería el anonimato: las medias ya se han visto.
    if now() >= old.voting_closes_at and now() < new.voting_closes_at then
      raise exception 'La votación de este partido ya se cerró: esa fecha la volvería a abrir';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;


-- ---------------------------------------------------------------------
-- 3. Todo lo que miraba `match_date + 7 días` pasa a mirar `voting_closes_at`
-- ---------------------------------------------------------------------
create or replace view private.match_ratings as
select v.match_id,
       v.rated_id as player_id,
       avg(v.score) as rating,
       count(*)     as votes_count
from public.votes v
join public.matches m on m.id = v.match_id
where m.is_finished
  and now() >= m.voting_closes_at
group by v.match_id, v.rated_id;

create or replace function rls.can_vote(p_match_id bigint, p_voter_id uuid, p_rated_id bigint)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
        -- se vota en nombre propio
        p_voter_id = auth.uid()
    -- partido terminado, votación abierta y el votante es de esa temporada:
    -- jugador de la plantilla no archivado, o viewer elegido por el staff
    and exists (
          select 1
          from public.matches m
          where m.id = p_match_id
            and m.is_finished
            and now() < m.voting_closes_at
            and (exists (select 1
                         from public.players p
                         join public.player_seasons ps on ps.player_id = p.id and ps.season_id = m.season_id
                         where p.user_id = p_voter_id and p.archived_at is null)
                 or exists (select 1
                            from public.season_voters sv
                            where sv.season_id = m.season_id and sv.user_id = p_voter_id)))
    -- el votado jugó al menos un minuto
    and exists (
          select 1 from public.match_squad ms
          where ms.match_id = p_match_id and ms.player_id = p_rated_id and ms.minutes > 0)
    -- sin autovoto
    and not exists (
          select 1 from public.players p
          where p.id = p_rated_id and p.user_id = p_voter_id),
    false);
$$;

create or replace function public.get_player_match_log(
  p_player_id      bigint,
  p_season_id      bigint,
  p_competition_id bigint default null   -- null = todas las competiciones
)
returns table (
  match_id         bigint,
  match_date       timestamptz,
  competition_type public.competition_type,
  label            text,
  opponent         text,
  minutes          int,
  goals            bigint,
  assists          bigint,
  goals_conceded   int,           -- solo porteros
  rating           numeric,       -- null mientras la votación está abierta
  is_mvp           boolean,
  voting_closes_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select m.id,
         m.match_date,
         c.type,
         case c.type
           when 'league' then 'J' || m.round
           when 'cup'    then 'Copa J' || m.round
           else               'Amistoso J' || m.round
         end,
         m.opponent,
         ms.minutes::int,
         (select count(*) from public.goals g where g.match_id = m.id and g.scorer_id = p_player_id),
         (select count(*) from public.goals g where g.match_id = m.id and g.assist_id = p_player_id),
         case when p.position = 'goalkeeper' then m.goals_against::int end,
         round(r.rating, 2),
         coalesce(mv.player_id = p_player_id, false),
         m.voting_closes_at
  from public.match_squad ms
  join public.matches m      on m.id = ms.match_id
  join public.competitions c on c.id = m.competition_id
  join public.players p      on p.id = ms.player_id
  left join private.match_ratings r on r.match_id = m.id and r.player_id = ms.player_id
  left join private.match_mvp mv    on mv.match_id = m.id
  where ms.player_id = p_player_id
    and ms.minutes > 0
    and m.season_id = p_season_id
    and m.is_finished
    and (p_competition_id is null or m.competition_id = p_competition_id)
  order by m.match_date desc;
$$;

create or replace function public.get_my_open_votes()
returns table (
  match_id         bigint,
  match_date       timestamptz,
  label            text,
  opponent         text,
  goals_for        int,
  goals_against    int,
  voting_closes_at timestamptz,
  player_id        bigint,
  nickname         text,
  first_name       text,
  player_position  public.player_position,
  photo_path       text,
  shirt_number     int,
  minutes          int,
  goals            bigint,
  assists          bigint,
  goals_conceded   int,           -- solo porteros
  my_score         numeric        -- null = aún no le has votado
)
language sql stable security invoker set search_path = ''
as $$
  select m.id,
         m.match_date,
         case c.type
           when 'league' then 'J' || m.round
           when 'cup'    then 'Copa J' || m.round
           else               'Amistoso J' || m.round
         end,
         m.opponent,
         m.goals_for::int,
         m.goals_against::int,
         m.voting_closes_at,
         p.id,
         p.nickname,
         p.first_name,
         p.position,
         p.photo_path,
         ps.shirt_number::int,
         ms.minutes::int,
         (select count(*) from public.goals g where g.match_id = m.id and g.scorer_id = p.id),
         (select count(*) from public.goals g where g.match_id = m.id and g.assist_id = p.id),
         case when p.position = 'goalkeeper' then m.goals_against::int end,
         v.score
  from public.matches m
  join public.competitions c   on c.id = m.competition_id
  join public.match_squad ms   on ms.match_id = m.id and ms.minutes > 0
  join public.players p        on p.id = ms.player_id
  left join public.player_seasons ps on ps.player_id = p.id and ps.season_id = m.season_id
  left join public.votes v     on v.match_id = m.id and v.rated_id = p.id and v.voter_id = (select auth.uid())
  where m.is_finished
    and now() < m.voting_closes_at
    and rls.can_vote(m.id, (select auth.uid()), p.id)
  order by m.voting_closes_at, p.id;
$$;

create or replace function public.claim_pending_notifications()
returns table (
  kind            text,
  match_id        bigint,
  user_id         uuid,
  title           text,
  body            text,
  subscription_id bigint,
  endpoint        text,
  p256dh          text,
  auth            text
)
language plpgsql security definer set search_path = ''
as $$
begin
  return query
  with due as (
    select m.id as match_id, k.kind, m.opponent
    from public.matches m
    cross join (values ('voting_open'), ('voting_reminder'), ('voting_closed')) k(kind)
    where m.is_finished
      and case k.kind
            when 'voting_open'     then now() < m.voting_closes_at
            when 'voting_reminder' then now() >= m.voting_closes_at - interval '1 day' and now() < m.voting_closes_at
            when 'voting_closed'   then now() >= m.voting_closes_at and now() < m.voting_closes_at + interval '1 day'
          end
      and not exists (select 1 from private.notifications_sent s where s.match_id = m.id and s.kind = k.kind)
  ),
  claimed as (
    insert into private.notifications_sent (match_id, kind)
    select d.match_id, d.kind from due d
    on conflict do nothing
    returning notifications_sent.match_id, notifications_sent.kind
  ),
  recipients as (
    select c.match_id, c.kind, r.user_id
    from claimed c
    cross join lateral (
      select v.user_id from private.match_voters(c.match_id) v          where c.kind = 'voting_open'
      union
      select v.user_id from private.match_pending_voters(c.match_id) v  where c.kind = 'voting_reminder'
      union
      select p.id      from public.profiles p                           where c.kind = 'voting_closed'
    ) r
  )
  select r.kind,
         r.match_id,
         r.user_id,
         case r.kind
           when 'voting_open'     then 'Votación abierta'
           when 'voting_reminder' then 'Queda 1 día para votar'
           else coalesce(mvp_name.name || ', MVP del partido', 'Votación cerrada')
         end,
         case r.kind
           when 'voting_open'     then 'Ya puedes votar a tus compañeros del partido contra ' || d.opponent || '.'
           when 'voting_reminder' then 'Te falta votar a algún compañero del partido contra ' || d.opponent || '.'
           else coalesce(mvp_name.name || ' es el MVP del partido contra ' || d.opponent || '.',
                         'Ya están las notas del partido contra ' || d.opponent || '.')
         end,
         s.id,
         s.endpoint,
         s.p256dh,
         s.auth
  from recipients r
  join due d on d.match_id = r.match_id and d.kind = r.kind
  join public.push_subscriptions s on s.user_id = r.user_id
  left join lateral (
    select coalesce(pl.nickname, pl.first_name) as name
    from private.match_mvp mv
    join public.players pl on pl.id = mv.player_id
    where mv.match_id = r.match_id
  ) mvp_name on r.kind = 'voting_closed';
end;
$$;
