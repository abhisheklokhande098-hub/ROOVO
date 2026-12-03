-- Remove the obsolete provider trial setting and restrict database admin access
-- to the single configured administrator account.
delete from public.platform_settings where key = 'trial_days';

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

notify pgrst, 'reload schema';
