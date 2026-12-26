-- Dựng các phần tối thiểu mà Supabase có sẵn (vai trò, auth.uid, quyền mặc định) để thử migration trên Postgres thường.
do $$ begin
  create role anon nologin; create role authenticated nologin; create role authenticator login password 'test' noinherit;
  grant anon, authenticated to authenticator;
exception when duplicate_object then null; end $$;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb ->> 'sub', '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create publication supabase_realtime;
