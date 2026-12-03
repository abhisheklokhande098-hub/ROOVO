-- ROOVO CATCH-UP / REPAIR  (safe to run more than once)
-- Paste ALL of this into Supabase > SQL Editor > New query > Run.
-- It brings an existing ROOVO database up to date (adds missing columns and rules), then repairs users and plans.
-- Do NOT run this on an empty project: use supabase/ALL_MIGRATIONS.sql there.
-- ======================= provider registration repair =======================
-- The remaining sections assume the base profile and verification types exist.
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
    select 1 from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = auth.uid()
      and p.role = 'admin'
      and lower(u.email) = 'abhisheklokhande098@gmail.com'
  )
$$;

create or replace function public.my_provider_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.provider_profiles where user_id = auth.uid() limit 1
$$;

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
grant usage on schema public to authenticated;
grant select, insert, update on table public.provider_profiles to authenticated;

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


-- ======================= 0003_extras.sql =======================
-- 0003_extras.sql : run AFTER 0001 and 0002
alter table bookings add column if not exists cancel_requested boolean not null default false;
alter table bookings add column if not exists cancel_reason text;
alter table support_tickets add column if not exists admin_reply text;

insert into storage.buckets(id,name,public) values ('vehicle-docs','vehicle-docs',false) on conflict do nothing;
drop policy if exists vdocs_owner on storage.objects;
create policy vdocs_owner on storage.objects for all
  using (bucket_id='vehicle-docs' and ((storage.foldername(name))[1]=auth.uid()::text or is_admin()))
  with check (bucket_id='vehicle-docs' and ((storage.foldername(name))[1]=auth.uid()::text or is_admin()));
drop policy if exists img_delete on storage.objects;
create policy img_delete on storage.objects for delete
  using (bucket_id='vehicle-images' and (storage.foldername(name))[1]=auth.uid()::text);

create index if not exists idx_bookings_cancel on bookings(cancel_requested) where cancel_requested;
create index if not exists idx_payments_status on booking_payments(status);
create index if not exists idx_notifications_user on notifications(user_id, is_read);


-- ======================= 0004_launch.sql =======================
-- 0004_launch.sql : safe to run more than once
alter table profiles add column if not exists is_blocked boolean not null default false;

-- blocked customers cannot create bookings (also enforced in code)
drop policy if exists b_insert on bookings;
create policy b_insert on bookings for insert
  with check (customer_id = auth.uid() and status = 'requested'
              and not exists (select 1 from profiles where id = auth.uid() and is_blocked));

-- database-backed rate limiter (works on serverless; only the server can call it)
create table if not exists rate_limits (key text not null, hit_at timestamptz not null default now());
create index if not exists idx_rate_limits on rate_limits(key, hit_at);
alter table rate_limits enable row level security;  -- no policies: browsers cannot touch it

create or replace function rate_limit_hit(p_key text, p_max int, p_window int) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if random() < 0.02 then delete from rate_limits where hit_at < now() - interval '1 day'; end if;
  select count(*) into n from rate_limits where key = p_key and hit_at > now() - make_interval(secs => p_window);
  if n >= p_max then return false; end if;
  insert into rate_limits(key) values (p_key);
  return true;
end $$;
revoke all on function rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function rate_limit_hit(text, int, int) to service_role;


-- ======================= 0005_provider_payments.sql =======================
-- 0005_provider_payments.sql : safe to run more than once
alter table provider_profiles add column if not exists plan_rank int not null default 0;   -- 0 Basic, 1 Professional, 2 Premium (used for search ranking)
alter table subscriptions add column if not exists reminder_sent_at timestamptz;
alter table bookings add column if not exists customer_phone text;
create unique index if not exists ux_subtx_order on subscription_transactions(gateway_order_id) where gateway_order_id is not null;

update provider_profiles p set plan_rank = coalesce((
  select case m.code when 'premium' then 2 when 'professional' then 1 else 0 end
  from subscriptions s join membership_plans m on m.id = s.plan_id
  where s.provider_id = p.id and s.status in ('trialing','active') order by s.created_at desc limit 1), 0);
-- Free provider trials are no longer offered.
delete from platform_settings where key = 'trial_days';

-- Make newly created/repaired tables visible to Supabase's REST API.
notify pgrst, 'reload schema';


-- ======================= 0006_terms_acceptance.sql =======================
-- 0006_terms_acceptance.sql : safe to run more than once
alter table profiles add column if not exists terms_accepted_at timestamptz;
alter table profiles add column if not exists terms_version text;
alter table provider_profiles add column if not exists provider_terms_accepted_at timestamptz;
alter table provider_profiles add column if not exists provider_terms_version text;

create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, full_name, terms_accepted_at, terms_version)
  values (new.id, new.raw_user_meta_data->>'full_name',
          nullif(new.raw_user_meta_data->>'terms_accepted_at', '')::timestamptz,
          new.raw_user_meta_data->>'terms_version');
  return new;
end $$;


-- ======================= 0007_security_hardening.sql =======================
-- 0007_security_hardening.sql : safe to run more than once.
-- Closes gaps where a logged-in user could call the database API directly (bypassing our website) and
-- insert or change protected fields: verification status, featured flag, plan rank, document review, etc.

create or replace function is_privileged() returns boolean language sql stable as $$
  select current_user in ('postgres', 'supabase_admin', 'service_role') or coalesce(auth.role(), '') = 'service_role' or is_admin()
$$;

-- customers cannot unblock themselves or change their role
create or replace function guard_profile_update() returns trigger language plpgsql as $$
begin
  if (new.role is distinct from old.role or new.is_blocked is distinct from old.is_blocked) and not is_privileged() then
    raise exception 'not allowed';
  end if;
  return new;
end $$;

-- providers: new rows always start as "submitted"; plan rank / approval fields are admin-only
create or replace function guard_provider_write() returns trigger language plpgsql as $$
begin
  if is_privileged() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'submitted'; new.plan_rank := 0; new.approved_at := null; new.admin_notes := null;
  elsif new.plan_rank is distinct from old.plan_rank or new.approved_at is distinct from old.approved_at or new.admin_notes is distinct from old.admin_notes then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_provider_write on provider_profiles;
create trigger trg_guard_provider_write before insert or update on provider_profiles for each row execute function guard_provider_write();

-- vehicles: new rows always start as "submitted" and not featured; featured flag is admin-only
create or replace function guard_vehicle_write() returns trigger language plpgsql as $$
begin
  if is_privileged() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'submitted'; new.is_featured := false;
  elsif new.is_featured is distinct from old.is_featured then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_vehicle_write on vehicles;
create trigger trg_guard_vehicle_write before insert or update on vehicles for each row execute function guard_vehicle_write();

-- documents: only admins can set review status, reviewer or notes
create or replace function guard_doc_write() returns trigger language plpgsql as $$
begin
  if is_privileged() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'submitted'; new.reviewed_by := null; new.reviewer_notes := null;
  elsif new.status is distinct from old.status or new.reviewed_by is distinct from old.reviewed_by or new.reviewer_notes is distinct from old.reviewer_notes then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_provider_docs on provider_documents;
create trigger trg_guard_provider_docs before insert or update on provider_documents for each row execute function guard_doc_write();
drop trigger if exists trg_guard_vehicle_docs on vehicle_documents;
create trigger trg_guard_vehicle_docs before insert or update on vehicle_documents for each row execute function guard_doc_write();

-- bookings: the provider is always the vehicle's owner, the vehicle must be live, and new bookings start as "requested"
create or replace function guard_booking_insert() returns trigger language plpgsql as $$
declare v_provider uuid; v_status verification_status;
begin
  if is_privileged() then return new; end if;
  select provider_id, status into v_provider, v_status from vehicles where id = new.vehicle_id;
  if v_provider is null or v_status <> 'verified' then raise exception 'vehicle not available'; end if;
  new.provider_id := v_provider; new.status := 'requested'; new.cancel_requested := false;
  return new;
end $$;
drop trigger if exists trg_guard_booking_insert on bookings;
create trigger trg_guard_booking_insert before insert on bookings for each row execute function guard_booking_insert();

-- reviews: the vehicle always comes from the booking being reviewed
create or replace function guard_review_insert() returns trigger language plpgsql as $$
begin
  if is_privileged() then return new; end if;
  select vehicle_id into new.vehicle_id from bookings where id = new.booking_id;
  new.customer_id := auth.uid();
  return new;
end $$;
drop trigger if exists trg_guard_review_insert on reviews;
create trigger trg_guard_review_insert before insert on reviews for each row execute function guard_review_insert();

-- uploads: size and file-type limits enforced by storage itself
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'vehicle-images';
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png'] where id in ('provider-docs', 'vehicle-docs');


-- ======================= repair =======================
-- every login gets a profile row
insert into profiles (id, full_name)
select u.id, u.raw_user_meta_data->>'full_name' from auth.users u where not exists (select 1 from profiles p where p.id = u.id);
-- anyone who owns a business profile is a provider
update profiles set role = 'provider' where role = 'customer' and id in (select user_id from provider_profiles);
-- no free trial: end any trial that is still running, then recompute search ranking
update subscriptions set status = 'expired' where is_trial = true and status = 'trialing';
update provider_profiles p set plan_rank = coalesce((
  select case m.code when 'premium' then 2 when 'professional' then 1 else 0 end
  from subscriptions s join membership_plans m on m.id = s.plan_id
  where s.provider_id = p.id and s.status in ('trialing','active') order by s.created_at desc limit 1), 0);
