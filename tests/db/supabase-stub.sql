-- Etterligner det Supabase har på plass før våre migrasjoner kjører:
-- rollene anon, authenticated og service_role, auth.users og auth.uid().
-- Brukes bare i testene (PGlite). Kjøres aldri mot Supabase.
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
create table auth.users (
  id    uuid primary key default gen_random_uuid(),
  email text unique,
  created_at timestamptz default now()
);

create function auth.uid() returns uuid language sql stable as $$
  select nullif(
    coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    ), '')::uuid
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

-- Lagring (Storage): bare det tilgangsreglene våre bruker.
create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner_id text default (auth.uid())::text,
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
-- Som i Supabase: mappenavnene i stien, uten filnavnet.
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
grant select on storage.buckets to anon, authenticated;
grant execute on function storage.foldername(text) to anon, authenticated;

-- pg_net (nettkall fra databasen). I testene svarer ingen: kallene legges i en kø,
-- og testen legger selv inn svaret i net._http_response.
create schema net;
create table net.http_request_queue (id bigserial primary key, url text, headers jsonb);
create table net._http_response (id bigint primary key, status_code int, content text,
                                 timed_out boolean default false, error_msg text, created timestamptz default now());
create function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}',
                             timeout_milliseconds int default 5000) returns bigint
language sql as $$ insert into net.http_request_queue (url, headers) values (url, headers) returning id $$;
