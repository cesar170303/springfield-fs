-- =====================================================================
-- Votación de 3 días (docs/SPEC.md §6)
--
-- La votación dura 3 días desde que el admin termina el partido (antes, 7 días desde la fecha del
-- partido, o desde que se terminaba si se cargaba tarde). Corregir la fecha del partido ya no mueve
-- el cierre. El cierre anticipado (todos han votado) no cambia.
-- =====================================================================

create or replace function private.set_voting_closes_at()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not new.is_finished then
    new.voting_closes_at := null;
  elsif tg_op = 'INSERT' then
    -- Insertado ya terminado (solo datos de prueba o carga directa): ventana desde la fecha del partido.
    new.voting_closes_at := new.match_date + interval '3 days';
  elsif not old.is_finished then
    new.voting_closes_at := now() + interval '3 days';
  end if;
  return new;
end;
$$;

revoke execute on function private.set_voting_closes_at() from public, anon, authenticated;

-- Las votaciones abiertas con la ventana de 7 días se recortan a 3 (desde que empezó su ventana).
-- Si eso ya ha pasado, se cierran ahora: salen las medias, el MVP y el aviso «Votación cerrada».
update public.matches
   set voting_closes_at = greatest(voting_closes_at - interval '4 days', now())
 where is_finished
   and now() < voting_closes_at;
