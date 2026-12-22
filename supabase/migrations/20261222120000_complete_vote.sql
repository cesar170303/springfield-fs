-- =====================================================================
-- Votación completa o nada (docs/SPEC.md §6)
--
-- La app envía en un solo insert las notas de todos los compañeros que jugaron. Si al votante le
-- falta alguno, no se guarda ninguna: nadie puede votar solo a quien le cae bien, tampoco llamando
-- a la API a mano.
-- Va por sentencia, no por fila: así mira el resultado cuando ya están dentro todos los votos.
-- =====================================================================

create function private.require_complete_vote()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1
             from (select distinct n.match_id, n.voter_id from new_votes n) n
             where n.voter_id in (select p.user_id from private.match_pending_voters(n.match_id) p)) then
    raise exception 'La votación se guarda entera y te falta algún compañero: vuelve a cargarla';
  end if;
  return null;
end;
$$;

revoke execute on function private.require_complete_vote() from public, anon, authenticated;

-- Solo para lo que llega de la app: el seed y las cargas directas pueden dejar votaciones a medias.
create trigger votes_require_complete
  after insert on public.votes
  referencing new table as new_votes
  for each statement
  when (current_user = 'authenticated')
  execute function private.require_complete_vote();
