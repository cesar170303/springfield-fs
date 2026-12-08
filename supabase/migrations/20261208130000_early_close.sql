-- =====================================================================
-- Cierre anticipado de la votación (docs/SPEC.md §6)
--
-- En cuanto todos los votantes de la temporada (plantilla no archivada con cuenta y viewers elegidos)
-- han votado a todos los que jugaron, la votación del partido se cierra en ese momento: salen las
-- medias, el MVP y el aviso «Votación cerrada». Si falta alguno, cierra en su fecha, como siempre.
-- El anonimato no cambia: las medias salen de golpe con todos los votos dentro.
-- =====================================================================

create function private.close_voting_when_complete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- shortcut: dos últimos votos a la vez no se ven entre sí y ninguno cierra; entonces cierra en su fecha.
  if not exists (select 1 from private.match_pending_voters(new.match_id)) then
    update public.matches
       set voting_closes_at = now()
     where id = new.match_id
       and now() < voting_closes_at;
  end if;
  return null;
end;
$$;

revoke execute on function private.close_voting_when_complete() from public, anon, authenticated;

create trigger votes_close_when_complete
  after insert on public.votes
  for each row execute function private.close_voting_when_complete();

-- Los partidos abiertos en los que ya ha votado todo el mundo no recibirán más votos: se cierran ahora.
update public.matches m
   set voting_closes_at = now()
 where m.is_finished
   and now() < m.voting_closes_at
   and not exists (select 1 from private.match_pending_voters(m.id));
