-- Mínimo privilegio (hardening #7 y #8): anon no tiene nada en public, las tablas y funciones
-- nuevas nacen cerradas para anon, y authenticated solo escribe las columnas que le tocan.
begin;
\ir ../helpers.psql
select no_plan();

-- anon: ningún permiso en tablas ni secuencias de public (RLS ya lo bloqueaba; esto es la segunda barrera).
select is_empty($$ select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
                     and (has_any_column_privilege('anon', c.oid, 'select') or has_any_column_privilege('anon', c.oid, 'insert')
                       or has_any_column_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete')) $$,
                'anon no tiene permisos en ninguna tabla de public');
select is_empty($$ select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   where n.nspname = 'public' and c.relkind = 'S'
                     and (has_sequence_privilege('anon', c.oid, 'usage') or has_sequence_privilege('anon', c.oid, 'select')
                       or has_sequence_privilege('anon', c.oid, 'update')) $$,
                'anon no tiene permisos en ninguna secuencia de public');

-- Lo que se cree después (como postgres, igual que una migración) nace cerrado para anon.
create table public.t18_new (id int);
create function public.t18_fn() returns int language sql as 'select 1';
select ok(not has_table_privilege('anon', 'public.t18_new', 'select'), 'una tabla nueva no da select a anon');
select ok(not has_table_privilege('anon', 'public.t18_new', 'insert'), 'una tabla nueva no da insert a anon');
select ok(not has_function_privilege('anon', 'public.t18_fn()', 'execute'), 'una función nueva no la ejecuta anon');
select ok(has_table_privilege('authenticated', 'public.t18_new', 'select'), 'authenticated conserva sus permisos por defecto');

-- authenticated: solo las operaciones que alguna política usa.
select ok(not has_table_privilege('authenticated', 'public.profiles', 'insert'), 'nadie inserta perfiles desde la API (los crea el trigger)');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'delete'), 'nadie borra perfiles desde la API');
select ok(not has_any_column_privilege('authenticated', 'public.season_voters', 'update'), 'los votantes de temporada no se editan');

-- Permisos por columna: el resto de columnas las pone la base de datos.
select ok(has_column_privilege('authenticated', 'public.profiles', 'role', 'update'), 'el superadmin puede cambiar el rol');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'email', 'update'), 'nadie cambia el correo de un perfil');
select ok(not has_column_privilege('authenticated', 'public.votes', 'voter_id', 'insert'), 'nadie elige el voter_id');
select ok(has_column_privilege('authenticated', 'public.votes', 'score', 'insert'), 'votar sigue permitido');
select ok(not has_column_privilege('authenticated', 'public.season_voters', 'added_by', 'insert'), 'nadie elige quién añadió al votante');

-- Lo mismo visto como peticiones: el error llega antes de RLS o de los triggers.
select pg_temp.keep('viewer', pg_temp.create_user('t18-viewer@example.com')::text);
select pg_temp.keep('super', pg_temp.create_user('t18-super@example.com', 'superadmin')::text);
select pg_temp.act_as(pg_temp.uid('viewer'));
select throws_ok(format('insert into public.votes (match_id, voter_id, rated_id, score) values (1, %L, 1, 5)', pg_temp.uid('viewer')),
                 '42501', 'permission denied for table votes', 'un voto con voter_id puesto a mano se rechaza');
reset role;
select pg_temp.act_as(pg_temp.uid('super'));
select throws_ok(format('update public.profiles set email = %L where id = %L', 'otro@example.com', pg_temp.uid('super')),
                 '42501', 'permission denied for table profiles', 'ni el superadmin cambia el correo de un perfil');
select throws_ok(format('insert into public.season_voters (season_id, user_id, added_by) values (1, %L, %L)', pg_temp.uid('viewer'), pg_temp.uid('viewer')),
                 '42501', 'permission denied for table season_voters', 'added_by no se puede falsear');
reset role;

-- Las funciones de trigger que siguen en public no se pueden ejecutar desde la API.
select is_empty($$ select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                   where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
                     and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) $$,
                'nadie ejecuta las funciones de trigger de public');

select * from finish();
rollback;
