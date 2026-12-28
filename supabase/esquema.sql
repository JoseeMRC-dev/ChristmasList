-- Starwished: base de datos.
-- Pégalo entero en Supabase > SQL Editor y pulsa Run. Se puede ejecutar más de una vez.
--
-- Las tablas viven en el esquema "privado", que la API no publica: la web solo puede
-- usar las funciones de abajo, y todas exigen el código de una lista. No hay ninguna
-- forma de listar las listas de los demás.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists privado;
revoke all on schema privado from public;

create table if not exists privado.listas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('deseos', 'reyes')),
  nombre text not null check (char_length(nombre) between 1 and 60),
  codigo text not null unique,                 -- para compartir: solo ver
  clave_edicion bytea not null unique,         -- huella del código privado (no se guarda el código)
  creada timestamptz not null default now()
);

create table if not exists privado.regalos (
  id uuid primary key default gen_random_uuid(),
  lista_id uuid not null references privado.listas on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 120),
  enlace text check (enlace ~* '^https?://' and char_length(enlace) <= 2000),
  foto text check (
    (foto ~* '^https?://' and char_length(foto) <= 2000)
    or (foto ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' and char_length(foto) <= 200000)
  ),
  detalles text check (char_length(detalles) <= 200),
  creado timestamptz not null default now()
);
create index if not exists regalos_lista on privado.regalos (lista_id, creado);

alter table privado.listas enable row level security;
alter table privado.regalos enable row level security;

-- ---------- Funciones internas ----------

-- Código aleatorio sin caracteres que se confunden (0/O, 1/I). 5 bits por letra.
create or replace function privado.nuevo_codigo(largo int) returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', (get_byte(b.bytes, i) & 31) + 1, 1), '' order by i)
  from (select extensions.gen_random_bytes(largo) as bytes) b, generate_series(0, largo - 1) i
$$;

create or replace function privado.limpiar(codigo text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(codigo, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create or replace function privado.huella(codigo text) returns bytea
language sql immutable set search_path = '' as $$
  select sha256(convert_to(privado.limpiar(codigo), 'UTF8'))
$$;

create or replace function privado.lista_editable(p_codigo text) returns privado.listas
language plpgsql set search_path = '' as $$
declare l privado.listas;
begin
  select * into l from privado.listas where clave_edicion = privado.huella(p_codigo) for update;
  if not found then raise exception 'NO_EXISTE'; end if;
  return l;
end $$;

create or replace function privado.regalo_json(r privado.regalos) returns json
language sql immutable set search_path = '' as $$
  select json_build_object('id', r.id, 'nombre', r.nombre, 'enlace', r.enlace, 'foto', r.foto, 'detalles', r.detalles)
$$;

create or replace function privado.regalos_json(lista uuid) returns json
language sql stable set search_path = '' as $$
  select coalesce(json_agg(privado.regalo_json(r) order by r.creado, r.id), '[]'::json)
  from privado.regalos r where r.lista_id = lista
$$;

-- ---------- Funciones que usa la web ----------

create or replace function public.crear_lista(p_tipo text, p_nombre text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_codigo text := privado.nuevo_codigo(10);
  v_edicion text := privado.nuevo_codigo(20);
begin
  insert into privado.listas (tipo, nombre, codigo, clave_edicion)
  values (p_tipo, btrim(p_nombre), v_codigo, privado.huella(v_edicion));
  return json_build_object('codigo', v_codigo, 'codigo_edicion', v_edicion);
end $$;

create or replace function public.ver_lista(p_codigo text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare l privado.listas;
begin
  select * into l from privado.listas where codigo = privado.limpiar(p_codigo);
  if not found then raise exception 'NO_EXISTE'; end if;
  return json_build_object('tipo', l.tipo, 'nombre', l.nombre, 'regalos', privado.regalos_json(l.id));
end $$;

create or replace function public.abrir_lista(p_codigo text) returns json
language plpgsql security definer set search_path = '' as $$
declare l privado.listas := privado.lista_editable(p_codigo);
begin
  return json_build_object('tipo', l.tipo, 'nombre', l.nombre, 'codigo', l.codigo, 'regalos', privado.regalos_json(l.id));
end $$;

create or replace function public.cambiar_nombre(p_codigo text, p_nombre text) returns void
language plpgsql security definer set search_path = '' as $$
declare l privado.listas := privado.lista_editable(p_codigo);
begin
  update privado.listas set nombre = btrim(p_nombre) where id = l.id;
end $$;

create or replace function public.borrar_lista(p_codigo text) returns void
language plpgsql security definer set search_path = '' as $$
declare l privado.listas := privado.lista_editable(p_codigo);
begin
  delete from privado.listas where id = l.id;
end $$;

-- Sin p_id crea un regalo; con p_id lo modifica.
create or replace function public.guardar_regalo(
  p_codigo text, p_id uuid, p_nombre text, p_enlace text, p_foto text, p_detalles text
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  l privado.listas := privado.lista_editable(p_codigo);
  r privado.regalos;
begin
  if p_id is null then
    if (select count(*) from privado.regalos where lista_id = l.id) >= 60 then
      raise exception 'LISTA_LLENA';
    end if;
    insert into privado.regalos (lista_id, nombre, enlace, foto, detalles)
    values (l.id, btrim(p_nombre), nullif(p_enlace, ''), nullif(p_foto, ''), nullif(btrim(p_detalles), ''))
    returning * into r;
  else
    update privado.regalos
    set nombre = btrim(p_nombre), enlace = nullif(p_enlace, ''), foto = nullif(p_foto, ''), detalles = nullif(btrim(p_detalles), '')
    where id = p_id and lista_id = l.id
    returning * into r;
    if not found then raise exception 'REGALO_NO_EXISTE'; end if;
  end if;
  return privado.regalo_json(r);
end $$;

create or replace function public.borrar_regalo(p_codigo text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l privado.listas := privado.lista_editable(p_codigo);
begin
  delete from privado.regalos where id = p_id and lista_id = l.id;
end $$;

-- ---------- Permisos ----------
revoke all on all tables in schema privado from public, anon, authenticated;
revoke all on all functions in schema privado from public, anon, authenticated;
do $$
declare f regprocedure;
begin
  foreach f in array array[
    'public.crear_lista(text,text)', 'public.ver_lista(text)', 'public.abrir_lista(text)',
    'public.cambiar_nombre(text,text)', 'public.borrar_lista(text)',
    'public.guardar_regalo(text,uuid,text,text,text,text)', 'public.borrar_regalo(text,uuid)'
  ]::regprocedure[] loop
    execute format('revoke all on function %s from public, authenticated', f);
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
