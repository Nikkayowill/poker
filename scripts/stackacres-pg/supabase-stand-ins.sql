-- Just enough of what Supabase provides for every migration to apply to a plain Postgres.
-- For the throwaway database in ./check.sh only. Never run this against a real project.
do $$ begin
 if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
 if not exists (select 1 from pg_roles where rolname='supabase_admin') then create role supabase_admin nologin; end if;
 if not exists (select 1 from pg_roles where rolname='supabase_auth_admin') then create role supabase_auth_admin nologin; end if;
end $$;
create schema if not exists extensions; create extension if not exists pgcrypto with schema extensions;
create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb, created_at timestamptz default now(), last_sign_in_at timestamptz, is_anonymous boolean, email_confirmed_at timestamptz, deleted_at timestamptz, banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
create function auth.role() returns text language sql stable as 'select current_user::text';
create function auth.jwt() returns jsonb language sql stable as 'select ''{}''::jsonb';
create schema storage; create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[], owner uuid, created_at timestamptz default now(), updated_at timestamptz);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text, metadata jsonb, created_at timestamptz default now());
create function storage.foldername(name text) returns text[] language sql immutable as 'select string_to_array(name, ''/'')';
alter table storage.objects enable row level security;
create schema realtime; create table realtime.messages(id uuid default gen_random_uuid(), topic text, extension text, payload jsonb, event text, private boolean, inserted_at timestamp default now());
alter table realtime.messages enable row level security;
create function realtime.send(jsonb, text, text, boolean default true) returns void language sql as '';
create function realtime.topic() returns text language sql stable as 'select current_setting(''realtime.topic'', true)';
create publication supabase_realtime;
create schema cron; create table cron.job(jobid bigserial primary key, jobname text, schedule text, command text);
create function cron.schedule(text, text, text) returns bigint language sql as 'insert into cron.job(jobname,schedule,command) values($1,$2,$3) returning jobid';
create function cron.unschedule(text) returns boolean language sql as 'delete from cron.job where jobname=$1; select true';
create function cron.unschedule(bigint) returns boolean language sql as 'delete from cron.job where jobid=$1; select true';
alter database :"dbname" set search_path = "$user", public, extensions;
grant usage on schema public, extensions, auth to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create function public.rls_auto_enable() returns event_trigger language plpgsql as 'begin end';
create table cron.job_run_details(runid bigserial, jobid bigint, start_time timestamptz, end_time timestamptz, status text);
