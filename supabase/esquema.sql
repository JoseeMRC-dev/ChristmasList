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

-- Huella del navegador que creó la lista, para el máximo de listas gratis
alter table privado.listas add column if not exists creador bytea;
create index if not exists listas_creador on privado.listas (creador);

-- Límites que se pueden cambiar sin tocar el código. Por ejemplo, para dar 5 listas gratis:
--   update privado.ajustes set listas_gratis = 5;
create table if not exists privado.ajustes (
  unica boolean primary key default true check (unica),
  listas_gratis int not null default 3,
  sal bytea not null default extensions.gen_random_bytes(32)
);
insert into privado.ajustes default values on conflict do nothing;

-- Uso reciente de cada conexión, contra abusos. No se guarda la dirección IP, solo su huella, y se borra a las 24 horas.
create table if not exists privado.usos (
  huella bytea not null,
  accion text not null,
  hora timestamptz not null,
  cantidad int not null,
  primary key (huella, accion, hora)
);
create index if not exists usos_hora on privado.usos (hora);

-- Permisos para enviar por correo los enlaces de una lista. No se guarda a quién.
create table if not exists privado.correos (
  permiso uuid primary key default gen_random_uuid(),
  lista_id uuid not null references privado.listas on delete cascade,
  creado timestamptz not null default now(),
  usado boolean not null default false
);
create index if not exists correos_lista on privado.correos (lista_id);

create index if not exists regalos_lista on privado.regalos (lista_id, creado);

alter table privado.listas enable row level security;
alter table privado.regalos enable row level security;
alter table privado.ajustes enable row level security;
alter table privado.usos enable row level security;
alter table privado.correos enable row level security;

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

-- Suma un uso a la conexión que llama y da error si se pasa del máximo por hora o por día.
create or replace function privado.gastar(p_accion text, p_cantidad int, p_hora int, p_dia int) returns void
language plpgsql set search_path = '' as $$
declare
  cabeceras json := nullif(current_setting('request.headers', true), '')::json;
  -- Las dos las escribe la red de Supabase; de x-forwarded-for solo es fiable la última
  texto text := coalesce(cabeceras->>'cf-connecting-ip', btrim(split_part(cabeceras->>'x-forwarded-for', ',', -1)));
  ip inet;
  v_huella bytea;
  ahora timestamptz := date_trunc('hour', now());
  en_hora bigint;
  en_dia bigint;
begin
  begin ip := texto::inet; exception when others then return; end;
  if ip is null then return; end if;
  -- En IPv6 cada casa tiene millones de direcciones: se cuenta el bloque entero
  if family(ip) = 6 then ip := network(set_masklen(ip, 64)); end if;
  select sha256(a.sal || convert_to(host(ip), 'UTF8')) into v_huella from privado.ajustes a;

  delete from privado.usos where hora < now() - interval '24 hours';
  insert into privado.usos as u values (v_huella, p_accion, ahora, p_cantidad)
  on conflict (huella, accion, hora) do update set cantidad = u.cantidad + excluded.cantidad
  returning cantidad into en_hora;
  select sum(cantidad) into en_dia from privado.usos where huella = v_huella and accion = p_accion;
  if en_hora > p_hora or en_dia > p_dia then raise exception 'DEMASIADO_USO'; end if;
end $$;

-- ---------- Funciones que usa la web ----------

drop function if exists public.crear_lista(text, text);
create or replace function public.crear_lista(p_tipo text, p_nombre text, p_creador uuid default null) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_codigo text := privado.nuevo_codigo(10);
  v_edicion text := privado.nuevo_codigo(20);
  v_creador bytea := sha256(convert_to(p_creador::text, 'UTF8'));
begin
  -- Muchos móviles comparten la misma conexión, así que el tope por conexión es amplio
  perform privado.gastar('listas', 1, 30, 100);
  if v_creador is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_creador::text, 0)); -- dos a la vez no se saltan el máximo
    if (select count(*) from privado.listas where creador = v_creador) >= (select listas_gratis from privado.ajustes) then
      raise exception 'LIMITE_LISTAS';
    end if;
  end if;
  insert into privado.listas (tipo, nombre, codigo, clave_edicion, creador)
  values (p_tipo, btrim(p_nombre), v_codigo, privado.huella(v_edicion), v_creador);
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
  perform privado.gastar('kb', 1 + coalesce(char_length(p_foto), 0) / 1000, 15000, 40000); -- tamaño de lo guardado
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

-- La web pide un permiso y nuestro servidor lo gasta al enviar. Así los topes se cuentan aquí:
-- 5 correos por hora y conexión (15 al día), 5 al día por lista y 95 al día en total (Resend da 100 gratis).
create or replace function public.pedir_correo(p_codigo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  l privado.listas := privado.lista_editable(p_codigo);
  v uuid;
begin
  perform privado.gastar('correos', 1, 5, 15);
  delete from privado.correos where creado < now() - interval '24 hours';
  if (select count(*) from privado.correos where lista_id = l.id) >= 5 then raise exception 'DEMASIADO_USO'; end if;
  insert into privado.correos (lista_id) values (l.id) returning permiso into v;
  return v;
end $$;

create or replace function public.usar_correo(p_codigo text, p_permiso uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare l privado.listas := privado.lista_editable(p_codigo);
begin
  perform pg_advisory_xact_lock(hashtextextended('correos', 0));
  if (select count(*) from privado.correos where usado and creado > now() - interval '24 hours') >= 95 then raise exception 'SIN_CORREOS'; end if;
  update privado.correos set usado = true
  where permiso = p_permiso and lista_id = l.id and not usado and creado > now() - interval '10 minutes';
  if not found then raise exception 'SIN_PERMISO'; end if;
  return json_build_object('tipo', l.tipo, 'nombre', l.nombre, 'codigo', l.codigo);
end $$;

-- ---------- Permisos ----------
revoke all on all tables in schema privado from public, anon, authenticated;
revoke all on all functions in schema privado from public, anon, authenticated;
do $$
declare f regprocedure;
begin
  foreach f in array array[
    'public.crear_lista(text,text,uuid)', 'public.ver_lista(text)', 'public.abrir_lista(text)',
    'public.cambiar_nombre(text,text)', 'public.borrar_lista(text)',
    'public.guardar_regalo(text,uuid,text,text,text,text)', 'public.borrar_regalo(text,uuid)',
    'public.pedir_correo(text)', 'public.usar_correo(text,uuid)'
  ]::regprocedure[] loop
    execute format('revoke all on function %s from public, authenticated', f);
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
