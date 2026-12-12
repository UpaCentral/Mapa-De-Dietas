create table if not exists public.upa_user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null check (length(btrim(full_name)) >= 3),
  cpf text unique check (cpf is null or cpf ~ '^[0-9]{11}$'),
  phone text,
  role text not null default 'user' check (role in ('admin', 'user')),
  is_active boolean not null default true,
  can_view_indicators boolean not null default false,
  is_primary_admin boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    not is_primary_admin
    or (role = 'admin' and is_active and can_view_indicators)
  )
);

create index if not exists upa_user_profiles_created_by_idx
  on public.upa_user_profiles (created_by);
create index if not exists upa_user_profiles_updated_by_idx
  on public.upa_user_profiles (updated_by);
create index if not exists upa_user_profiles_active_admin_idx
  on public.upa_user_profiles (role, is_active)
  where role = 'admin' and is_active;
create unique index if not exists upa_user_profiles_single_primary_admin_idx
  on public.upa_user_profiles (is_primary_admin)
  where is_primary_admin;

alter table public.upa_user_profiles enable row level security;
alter table public.upa_user_profiles force row level security;
revoke all on table public.upa_user_profiles from anon, public, authenticated;
grant select on table public.upa_user_profiles to authenticated;
grant all on table public.upa_user_profiles to service_role;

drop policy if exists "users can read their own UPA profile"
  on public.upa_user_profiles;
create policy "users can read their own UPA profile"
  on public.upa_user_profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

insert into public.upa_user_profiles (
  id,
  email,
  full_name,
  role,
  is_active,
  can_view_indicators
)
select
  auth_user.id,
  lower(auth_user.email),
  coalesce(nullif(split_part(auth_user.email, '@', 1), ''), 'Usuário UPA'),
  'user',
  authorized_user.enabled,
  false
from auth.users as auth_user
join public.upa_authorized_users as authorized_user
  on authorized_user.user_id = auth_user.id
where auth_user.email is not null
  and lower(auth_user.email) <> '__ADMIN_EMAIL__'
on conflict (id) do nothing;

grant select, insert, update
  on table public.upa_authorized_users
  to service_role;

do $$
declare
  primary_admin_id uuid;
  primary_admin_email text := '__ADMIN_EMAIL__';
begin
  if primary_admin_email = '__ADMIN_EMAIL__' then
    raise exception 'Replace __ADMIN_EMAIL__ with the email of an existing Auth user before running this script.';
  end if;

  select id
  into primary_admin_id
  from auth.users
  where lower(email) = lower(primary_admin_email)
  limit 1;

  if primary_admin_id is null then
    raise exception 'Create or verify the configured administrator Auth user before running this script.';
  end if;

  insert into public.upa_user_profiles (
    id,
    email,
    full_name,
    role,
    is_active,
    can_view_indicators,
    is_primary_admin
  )
  values (
    primary_admin_id,
    lower(primary_admin_email),
    'Administrador UPA',
    'admin',
    true,
    true,
    true
  )
  on conflict (id) do update
  set email = excluded.email,
      role = 'admin',
      is_active = true,
      can_view_indicators = true,
      is_primary_admin = true,
      updated_by = primary_admin_id,
      updated_at = now();

  insert into public.upa_authorized_users (user_id, enabled)
  values (primary_admin_id, true)
  on conflict (user_id) do update
  set enabled = true;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.upa_user_profiles'::regclass
      and conname = 'upa_user_profiles_required_contact_check'
  ) then
    alter table public.upa_user_profiles
      add constraint upa_user_profiles_required_contact_check
      check (
        is_primary_admin
        or (
          cpf is not null
          and phone is not null
          and length(btrim(phone)) > 0
        )
      ) not valid;
  end if;
end
$$;

do $$
declare
  table_name text;
  indicator_access_policy text :=
    'exists (
      select 1
      from public.upa_user_profiles as user_profile
      where user_profile.id = (select auth.uid())
        and user_profile.is_active
        and user_profile.can_view_indicators
    )';
begin
  foreach table_name in array array[
    'eventos_adversos',
    'pesquisa_satisfacao'
  ]
  loop
    if to_regclass(format('public.%I', table_name)) is null then
      raise exception 'Required indicator table public.% is missing.', table_name;
    end if;

    execute format(
      'alter table public.%I enable row level security',
      table_name
    );
    execute format(
      'revoke select on table public.%I from anon, public',
      table_name
    );
    execute format(
      'grant select on table public.%I to authenticated',
      table_name
    );
    execute format(
      'drop policy if exists "indicator access required" on public.%I',
      table_name
    );
    execute format(
      'drop policy if exists "indicator access restriction" on public.%I',
      table_name
    );
    execute format(
      'create policy "indicator access required" on public.%I as permissive for select to authenticated using (%s)',
      table_name,
      indicator_access_policy
    );
    execute format(
      'create policy "indicator access restriction" on public.%I as restrictive for select to authenticated using (%s)',
      table_name,
      indicator_access_policy
    );
  end loop;
end
$$;

notify pgrst, 'reload schema';
