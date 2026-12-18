begin;

do $$
declare
  primary_admin_id uuid;
  primary_admin_email constant text := 'upa.ucs@hotmail.com';
begin
  select id
  into primary_admin_id
  from auth.users
  where lower(email) = primary_admin_email
  limit 1;

  if primary_admin_id is null then
    raise exception 'Create and verify the Auth user upa.ucs@hotmail.com before applying clinical settings access.';
  end if;

  update public.upa_user_profiles
  set is_primary_admin = false,
      updated_by = primary_admin_id,
      updated_at = now()
  where is_primary_admin
    and id <> primary_admin_id;

  insert into public.upa_user_profiles (
    id,
    email,
    full_name,
    role,
    is_active,
    can_view_indicators,
    is_primary_admin,
    updated_by
  )
  values (
    primary_admin_id,
    primary_admin_email,
    'Administrador UPA',
    'admin',
    true,
    true,
    true,
    primary_admin_id
  )
  on conflict (id) do update
  set email = excluded.email,
      role = excluded.role,
      is_active = excluded.is_active,
      can_view_indicators = excluded.can_view_indicators,
      is_primary_admin = excluded.is_primary_admin,
      updated_by = excluded.updated_by,
      updated_at = now();

  insert into public.upa_authorized_users (user_id, enabled)
  values (primary_admin_id, true)
  on conflict (user_id) do update
  set enabled = true;
end
$$;

create table if not exists public.upa_clinical_settings (
  system_id text primary key check (system_id in ('processo', 'sae')),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid not null references auth.users(id)
);

insert into public.upa_clinical_settings (
  system_id,
  payload,
  updated_at,
  updated_by
)
select
  'processo',
  jsonb_object_agg(setting.key, setting.value),
  source.updated_at,
  source.updated_by
from public.processo_enfermagem as source
cross join lateral jsonb_each(
  case
    when jsonb_typeof(source.payload) = 'object' then source.payload
    else '{}'::jsonb
  end
) as setting(key, value)
where setting.key in ('saeConfig', 'saeEdicoes', 'saeOcultos', 'saeCampos')
group by source.updated_at, source.updated_by
on conflict (system_id) do nothing;

insert into public.upa_clinical_settings (
  system_id,
  payload,
  updated_at,
  updated_by
)
select
  'sae',
  jsonb_object_agg(setting.key, setting.value),
  source.updated_at,
  source.updated_by
from public.sae_enfermagem as source
cross join lateral jsonb_each(
  case
    when jsonb_typeof(source.payload) = 'object' then source.payload
    else '{}'::jsonb
  end
) as setting(key, value)
where setting.key in ('saeConfig', 'saeEdicoes', 'saeOcultos', 'saeCampos')
group by source.updated_at, source.updated_by
on conflict (system_id) do nothing;

update public.upa_clinical_settings
set payload = jsonb_set(
  payload,
  '{saeConfig}',
  to_jsonb(((payload ->> 'saeConfig')::jsonb - 'senha')::text)
)
where jsonb_typeof(payload -> 'saeConfig') = 'string';

update public.processo_enfermagem
set payload = payload - 'saeConfig' - 'saeEdicoes' - 'saeOcultos' - 'saeCampos'
where jsonb_typeof(payload) = 'object'
  and payload ?| array['saeConfig', 'saeEdicoes', 'saeOcultos', 'saeCampos'];

update public.sae_enfermagem
set payload = payload - 'saeConfig' - 'saeEdicoes' - 'saeOcultos' - 'saeCampos'
where jsonb_typeof(payload) = 'object'
  and payload ?| array['saeConfig', 'saeEdicoes', 'saeOcultos', 'saeCampos'];

alter table public.upa_clinical_settings enable row level security;
alter table public.upa_clinical_settings force row level security;
revoke all on table public.upa_clinical_settings from anon, public, authenticated;
grant select, insert, update on table public.upa_clinical_settings to authenticated;

do $$
declare
  existing_policy text;
begin
  for existing_policy in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'upa_clinical_settings'
  loop
    execute format(
      'drop policy %I on public.upa_clinical_settings',
      existing_policy
    );
  end loop;
end
$$;

create policy "authorized users can read clinical settings"
  on public.upa_clinical_settings
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.upa_authorized_users
      where user_id = (select auth.uid())
        and enabled
    )
  );

create policy "primary administrator can insert clinical settings"
  on public.upa_clinical_settings
  for insert
  to authenticated
  with check (
    updated_by = (select auth.uid())
    and lower((select auth.jwt() ->> 'email')) = 'upa.ucs@hotmail.com'
    and exists (
      select 1
      from public.upa_user_profiles
      where id = (select auth.uid())
        and lower(email) = 'upa.ucs@hotmail.com'
        and is_primary_admin
        and is_active
        and role = 'admin'
    )
    and exists (
      select 1
      from public.upa_authorized_users
      where user_id = (select auth.uid())
        and enabled
    )
  );

create policy "primary administrator can update clinical settings"
  on public.upa_clinical_settings
  for update
  to authenticated
  using (
    lower((select auth.jwt() ->> 'email')) = 'upa.ucs@hotmail.com'
    and exists (
      select 1
      from public.upa_user_profiles
      where id = (select auth.uid())
        and lower(email) = 'upa.ucs@hotmail.com'
        and is_primary_admin
        and is_active
        and role = 'admin'
    )
    and exists (
      select 1
      from public.upa_authorized_users
      where user_id = (select auth.uid())
        and enabled
    )
  )
  with check (
    updated_by = (select auth.uid())
    and lower((select auth.jwt() ->> 'email')) = 'upa.ucs@hotmail.com'
    and exists (
      select 1
      from public.upa_user_profiles
      where id = (select auth.uid())
        and lower(email) = 'upa.ucs@hotmail.com'
        and is_primary_admin
        and is_active
        and role = 'admin'
    )
    and exists (
      select 1
      from public.upa_authorized_users
      where user_id = (select auth.uid())
        and enabled
    )
  );

notify pgrst, 'reload schema';
commit;
