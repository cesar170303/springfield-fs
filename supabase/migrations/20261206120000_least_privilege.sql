-- Mínimo privilegio (hardening #7 y #8). RLS sigue siendo la barrera principal; esto es la segunda:
-- 1. anon (sin sesión) no tiene permisos en public, ni ahora ni en lo que se cree después.
-- 2. authenticated solo tiene las operaciones que alguna política usa.
-- 3. Permisos por columna: voter_id, added_by y los datos del perfil los pone la base de datos.
-- Forma de alter default privileges: https://supabase.com/docs/guides/api/securing-your-api

-- 1. anon
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

alter default privileges for role postgres in schema public
  revoke select, insert, update, delete on tables from anon;
alter default privileges for role postgres in schema public
  revoke usage, select on sequences from anon;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon;
-- El EXECUTE a PUBLIC es un default global de Postgres: por esquema no se puede quitar (los defaults
-- por esquema se suman a los globales). Afecta a toda función nueva de postgres: en rls y private ya
-- se dan los permisos a mano; en public, authenticated lo sigue recibiendo por el default de Supabase.
alter default privileges for role postgres
  revoke execute on functions from public;

-- 2 y 3. profiles: los crea handle_new_user (security definer); el superadmin solo cambia el rol.
revoke insert, update, delete on public.profiles from authenticated;
grant update (role) on public.profiles to authenticated;

-- season_voters: alta y baja, nunca edición; added_by lo pone el default (auth.uid()).
revoke insert, update on public.season_voters from authenticated;
grant insert (season_id, user_id) on public.season_voters to authenticated;

-- votes: voter_id lo pone el default (auth.uid()); created_at, también.
revoke insert on public.votes from authenticated;
grant insert (match_id, rated_id, score) on public.votes to authenticated;

-- Funciones de trigger: se disparan igual sin EXECUTE; no deben ser llamables como RPC.
revoke execute on function public.validate_goal(), public.validate_match_score(), public.validate_squad_player()
  from public, anon, authenticated;
