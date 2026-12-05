-- Pabellón y local/visitante de cada partido, para la pantalla «Partidos» (docs/SPEC.md).
-- Las políticas de matches ya cubren las columnas nuevas: todos los registrados leen, solo el staff escribe.
alter table public.matches
  add column venue   text check (venue is null or char_length(btrim(venue)) between 1 and 120),
  add column is_home boolean not null default true;
