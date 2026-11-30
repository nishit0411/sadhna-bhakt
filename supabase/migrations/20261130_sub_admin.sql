-- Sub Admin (view-only admin)
-- Run once in Supabase → SQL Editor. Safe to re-run. Adds a role value and
-- widens READ policies only; no data is changed or deleted.
--
--   admin     = Super Admin (unchanged — full access)
--   sub_admin = sees everything an admin sees, cannot write anything
--
-- Every write policy keeps using public.is_admin() (role = 'admin' only), so a
-- sub_admin gets no insert/update/delete on other people's rows. The /api/admin
-- functions also reject every non-GET request from a sub_admin.

-- 1. Allow the new role value.
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.profiles add constraint profiles_role_check
  check (role in ('devotee', 'admin', 'mentor', 'sub_admin'));

-- 2. Read-access helper: Super Admin or Sub Admin.
create or replace function public.is_admin_reader()
returns boolean
language sql
security definer set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role in ('admin', 'sub_admin')
  );
$$;

-- 3. SELECT policies: same as before, with is_admin() widened to is_admin_reader().
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (id = auth.uid() or public.is_admin_reader() or mentor_id = auth.uid());

drop policy if exists "sadhana_select_own_or_admin" on public.sadhana_records;
create policy "sadhana_select_own_or_admin"
  on public.sadhana_records for select
  using (
    devotee_id = auth.uid()
    or public.is_admin_reader()
    or exists (
      select 1 from public.profiles p
      where p.id = sadhana_records.devotee_id and p.mentor_id = auth.uid()
    )
  );

drop policy if exists "audit_select_admin" on public.admin_audit_log;
create policy "audit_select_admin" on public.admin_audit_log
  for select using (public.is_admin_reader());

-- 4. Make someone a Sub Admin (or use User Management → user → Access level):
-- update public.profiles set role = 'sub_admin' where email = 'person@example.com';
