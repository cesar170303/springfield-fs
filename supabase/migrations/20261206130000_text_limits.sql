-- Límites de texto (hardening fase 4, #14). Test: 19_text_limits.
-- Los formularios ya limitan, pero quien llame a la API directamente se los salta: aquí manda la base de datos.
-- btrim: un texto solo de espacios cuenta como vacío. Los nombres de las restricciones los traduce errors.js.

alter table public.players
  add constraint players_first_name_length check (char_length(btrim(first_name)) between 1 and 60),
  add constraint players_last_name_length  check (char_length(btrim(last_name)) between 1 and 60),
  -- Sin apodo es null, no un texto vacío.
  add constraint players_nickname_length   check (nickname is null or char_length(btrim(nickname)) between 1 and 30),
  add constraint players_email_length      check (email is null or char_length(email) <= 254);

alter table public.matches
  add constraint matches_opponent_length check (char_length(btrim(opponent)) between 1 and 80);

alter table public.competitions
  add constraint competitions_name_length check (char_length(btrim(name)) between 1 and 60);

alter table public.seasons
  add constraint seasons_name_length check (char_length(btrim(name)) between 1 and 20);

alter table public.profiles
  add constraint profiles_full_name_length check (full_name is null or char_length(btrim(full_name)) between 1 and 100);

-- El nombre del perfil sale de los metadatos que manda cualquiera al registrarse: se recorta para que el alta
-- nunca falle por el límite de arriba. `create or replace` conserva los permisos (nadie la ejecuta desde la API).
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')), 100), '')
  );

  if new.email_confirmed_at is not null then
    perform private.link_account_to_player(new.id, new.email);
  end if;

  return new;
end;
$$;
