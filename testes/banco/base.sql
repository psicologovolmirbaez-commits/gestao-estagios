-- Imita o que o Supabase já traz (papéis, login e armazenamento), para rodar os SQL do projeto em um Postgres 16 vazio.
do $$ declare r text; begin
  foreach r in array array['anon','authenticated','service_role','supabase_auth_admin','authenticator'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute 'create role ' || r; end if;
  end loop;
end $$;
create schema auth; create schema storage;
grant usage on schema auth, public to anon, authenticated;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
grant execute on all functions in schema auth to anon, authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text); alter table storage.objects enable row level security;
