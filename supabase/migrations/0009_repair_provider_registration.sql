-- Repair provider registration where the provider tables were not exposed to
-- PostgREST or were omitted from a partially applied database setup.
do $$
begin
  create type verification_status as enum (
    'draft', 'submitted', 'under_review', 'verified', 'rejected', 'suspended'
  );
exception
  when duplicate_object then null;
end $$;

create table if not exists public.provider_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  business_name text not null,
  description text,
  address text,
  city text not null default 'Pune',
  gstin text,
  contact_phone text,
  contact_email text,
  status verification_status not null default 'draft',
  admin_notes text,
  approved_at timestamptz,
  plan_rank int not null default 0,
  provider_terms_accepted_at timestamptz,
  provider_terms_version text,
  created_at timestamptz not null default now()
);

create table if not exists public.provider_documents (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  doc_type text not null,
  storage_path text not null,
  status verification_status not null default 'submitted',
  reviewer_notes text,
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

alter table public.provider_profiles
  add column if not exists plan_rank int not null default 0,
  add column if not exists provider_terms_accepted_at timestamptz,
  add column if not exists provider_terms_version text;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  )
$$;

create or replace function public.is_privileged() returns boolean
language sql stable as $$
  select current_user in ('postgres', 'supabase_admin', 'service_role')
    or coalesce(auth.role(), '') = 'service_role'
    or public.is_admin()
$$;

create or replace function public.my_provider_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.provider_profiles where user_id = auth.uid() limit 1
$$;

create or replace function public.guard_provider_write() returns trigger
language plpgsql as $$
begin
  if public.is_privileged() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'submitted';
    new.plan_rank := 0;
    new.approved_at := null;
    new.admin_notes := null;
  elsif new.status is distinct from old.status
    or new.plan_rank is distinct from old.plan_rank
    or new.approved_at is distinct from old.approved_at
    or new.admin_notes is distinct from old.admin_notes then
    raise exception 'not allowed';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_provider_write on public.provider_profiles;
create trigger trg_guard_provider_write
  before insert or update on public.provider_profiles
  for each row execute function public.guard_provider_write();

create or replace function public.guard_provider_doc_write() returns trigger
language plpgsql as $$
begin
  if public.is_privileged() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'submitted';
    new.reviewed_by := null;
    new.reviewer_notes := null;
  elsif new.status is distinct from old.status
    or new.reviewed_by is distinct from old.reviewed_by
    or new.reviewer_notes is distinct from old.reviewer_notes then
    raise exception 'not allowed';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_provider_docs on public.provider_documents;
create trigger trg_guard_provider_docs
  before insert or update on public.provider_documents
  for each row execute function public.guard_provider_doc_write();

alter table public.provider_profiles enable row level security;
alter table public.provider_documents enable row level security;

drop policy if exists pp_public on public.provider_profiles;
create policy pp_public on public.provider_profiles
  for select using (status = 'verified' or user_id = auth.uid() or public.is_admin());
drop policy if exists pp_insert on public.provider_profiles;
create policy pp_insert on public.provider_profiles
  for insert with check (user_id = auth.uid());
drop policy if exists pp_update on public.provider_profiles;
create policy pp_update on public.provider_profiles
  for update using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists pd_all on public.provider_documents;
create policy pd_all on public.provider_documents
  for all using (provider_id = public.my_provider_id() or public.is_admin())
  with check (provider_id = public.my_provider_id() or public.is_admin());

insert into public.membership_plans(code, name, price_inr_monthly, max_vehicles, features)
values
  ('basic', 'Basic', 0, 3, '{"dashboard":false,"analytics":false,"featured":false}'),
  ('professional', 'Professional', 999, 25, '{"dashboard":true,"analytics":true,"featured":false,"visibility":"improved"}'),
  ('premium', 'Premium', 1999, 100, '{"dashboard":true,"analytics":"advanced","featured":true,"visibility":"priority"}')
on conflict (code) do nothing;

notify pgrst, 'reload schema';
