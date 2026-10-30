alter table public.profiles
  add column if not exists is_superadmin boolean not null default false;

create or replace function public.is_current_user_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google'
    and exists (
      select 1
      from public.profiles as profile
      where profile.id = (select auth.uid())
        and profile.is_superadmin = true
    );
$$;

revoke all on function public.is_current_user_superadmin() from public;
grant execute on function public.is_current_user_superadmin() to authenticated;

create or replace function public.set_profile_superadmin(
  target_profile_id uuid,
  should_be_superadmin boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_is_superadmin boolean;
  superadmin_count bigint;
begin
  perform profile.id
  from public.profiles as profile
  where profile.is_superadmin = true
  order by profile.id
  for update;

  if not public.is_current_user_superadmin() then
    raise exception 'Only superadmins can change admin roles.'
      using errcode = '42501';
  end if;

  if target_profile_id = (select auth.uid()) and not should_be_superadmin then
    raise exception 'You cannot remove your own superadmin access.'
      using errcode = '42501';
  end if;

  select profile.is_superadmin
  into target_is_superadmin
  from public.profiles as profile
  where profile.id = target_profile_id;

  if not found then
    raise exception 'Profile not found.'
      using errcode = 'P0002';
  end if;

  if not should_be_superadmin and target_is_superadmin then
    select count(*)
    into superadmin_count
    from public.profiles as profile
    where profile.is_superadmin = true;

    if superadmin_count <= 1 then
      raise exception 'At least one superadmin must remain.'
        using errcode = '23514';
    end if;
  end if;

  update public.profiles as profile
  set is_superadmin = should_be_superadmin
  where profile.id = target_profile_id;

  return true;
end;
$$;

revoke all on function public.set_profile_superadmin(uuid, boolean) from public;
grant execute on function public.set_profile_superadmin(uuid, boolean) to authenticated;

grant select on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (first_name, last_name, avatar_url) on public.profiles to authenticated;
grant update, delete on public.generations to authenticated;
grant select on public.caption_votes to authenticated;
grant insert, update on public.caption_votes to authenticated;

drop policy if exists "Users can view their own profile" on public.profiles;
drop policy if exists "Users and superadmins can view profiles" on public.profiles;
create policy "Users and superadmins can view profiles"
on public.profiles for select to authenticated
using ((select auth.uid()) = id or (select public.is_current_user_superadmin()));

drop policy if exists "Users can read their own votes" on public.caption_votes;
drop policy if exists "Users and superadmins can read votes" on public.caption_votes;
create policy "Users and superadmins can read votes"
on public.caption_votes for select to authenticated
using ((select auth.uid()) = user_id or (select public.is_current_user_superadmin()));

drop policy if exists "Superadmins can vote as themselves" on public.caption_votes;
create policy "Superadmins can vote as themselves"
on public.caption_votes for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (select public.is_current_user_superadmin())
);

drop policy if exists "Superadmins can update their own votes" on public.caption_votes;
create policy "Superadmins can update their own votes"
on public.caption_votes for update to authenticated
using (
  user_id = (select auth.uid())
  and (select public.is_current_user_superadmin())
)
with check (
  user_id = (select auth.uid())
  and (select public.is_current_user_superadmin())
);

drop policy if exists "Superadmins can update generations" on public.generations;
create policy "Superadmins can update generations"
on public.generations for update to authenticated
using ((select public.is_current_user_superadmin()))
with check ((select public.is_current_user_superadmin()));

drop policy if exists "Superadmins can create generations" on public.generations;
create policy "Superadmins can create generations"
on public.generations for insert to authenticated
with check ((select public.is_current_user_superadmin()));

drop policy if exists "Superadmins can delete generations" on public.generations;
create policy "Superadmins can delete generations"
on public.generations for delete to authenticated
using ((select public.is_current_user_superadmin()));

drop policy if exists "Superadmins can upload generation photos" on storage.objects;
create policy "Superadmins can upload generation photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'generation-photos'
  and (select public.is_current_user_superadmin())
);

drop policy if exists "Superadmins can delete generation photos" on storage.objects;
create policy "Superadmins can delete generation photos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'generation-photos'
  and (select public.is_current_user_superadmin())
);

create table if not exists public.prompt_chains (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.prompt_chain_steps (
  id uuid primary key default gen_random_uuid(),
  chain_id uuid not null references public.prompt_chains(id) on delete cascade,
  step_order integer not null check (step_order > 0),
  name text not null,
  system_prompt text not null,
  user_prompt_template text not null,
  created_at timestamptz not null default now(),
  unique (chain_id, step_order)
);

create table if not exists public.prompt_chain_mix (
  chain_id uuid primary key references public.prompt_chains(id) on delete cascade,
  weight numeric(8, 3) not null default 1 check (weight >= 0),
  is_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.terms (
  id uuid primary key default gen_random_uuid(),
  term text not null check (length(trim(term)) > 0),
  category text,
  created_at timestamptz not null default now()
);
create unique index if not exists terms_term_lower_unique on public.terms (lower(term));

create table if not exists public.generation_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  prompt text not null,
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'failed', 'cancelled')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.ai_generation_examples (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  prompt text not null,
  output_text text not null,
  image_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.llm_providers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  provider_key text not null unique,
  api_base_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.llm_models (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.llm_providers(id) on delete cascade,
  name text not null,
  model_key text not null,
  max_tokens integer not null default 4096 check (max_tokens > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (provider_id, model_key)
);

create table if not exists public.llm_responses (
  id uuid primary key default gen_random_uuid(),
  generation_request_id uuid references public.generation_requests(id) on delete set null,
  model_id uuid references public.llm_models(id) on delete set null,
  response_text text not null,
  prompt_tokens integer check (prompt_tokens is null or prompt_tokens >= 0),
  completion_tokens integer check (completion_tokens is null or completion_tokens >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.allowed_signup_domains (
  id uuid primary key default gen_random_uuid(),
  domain text not null check (domain = lower(trim(domain)) and position('@' in domain) = 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists allowed_signup_domains_domain_lower_unique
  on public.allowed_signup_domains (lower(domain));

create table if not exists public.whitelisted_emails (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(trim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists whitelisted_emails_email_lower_unique
  on public.whitelisted_emails (lower(email));

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists prompt_chains_touch_updated_at on public.prompt_chains;
create trigger prompt_chains_touch_updated_at
before update on public.prompt_chains
for each row execute function public.touch_updated_at();

drop trigger if exists prompt_chain_mix_touch_updated_at on public.prompt_chain_mix;
create trigger prompt_chain_mix_touch_updated_at
before update on public.prompt_chain_mix
for each row execute function public.touch_updated_at();

create or replace function public.initialize_prompt_chain_mix()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.prompt_chain_mix (chain_id)
  values (new.id)
  on conflict (chain_id) do nothing;
  return new;
end;
$$;
revoke all on function public.initialize_prompt_chain_mix() from public;

drop trigger if exists prompt_chains_initialize_mix on public.prompt_chains;
create trigger prompt_chains_initialize_mix
after insert on public.prompt_chains
for each row execute function public.initialize_prompt_chain_mix();

insert into public.prompt_chain_mix (chain_id)
select chain.id
from public.prompt_chains as chain
on conflict (chain_id) do nothing;

alter table public.prompt_chains enable row level security;
alter table public.prompt_chain_steps enable row level security;
alter table public.prompt_chain_mix enable row level security;
alter table public.terms enable row level security;
alter table public.generation_requests enable row level security;
alter table public.ai_generation_examples enable row level security;
alter table public.llm_providers enable row level security;
alter table public.llm_models enable row level security;
alter table public.llm_responses enable row level security;
alter table public.allowed_signup_domains enable row level security;
alter table public.whitelisted_emails enable row level security;

grant select on public.prompt_chains, public.prompt_chain_steps, public.prompt_chain_mix,
  public.generation_requests, public.llm_responses to authenticated;
grant update on public.prompt_chain_mix to authenticated;
grant select, insert, update, delete on public.terms, public.ai_generation_examples,
  public.llm_providers, public.llm_models, public.allowed_signup_domains,
  public.whitelisted_emails to authenticated;

drop policy if exists "Superadmins can read prompt chains" on public.prompt_chains;
create policy "Superadmins can read prompt chains" on public.prompt_chains
for select to authenticated using ((select public.is_current_user_superadmin()));

drop policy if exists "Superadmins can read prompt chain steps" on public.prompt_chain_steps;
create policy "Superadmins can read prompt chain steps" on public.prompt_chain_steps
for select to authenticated using ((select public.is_current_user_superadmin()));

drop policy if exists "Superadmins can read prompt chain mix" on public.prompt_chain_mix;
create policy "Superadmins can read prompt chain mix" on public.prompt_chain_mix
for select to authenticated using ((select public.is_current_user_superadmin()));
drop policy if exists "Superadmins can update prompt chain mix" on public.prompt_chain_mix;
create policy "Superadmins can update prompt chain mix" on public.prompt_chain_mix
for update to authenticated using ((select public.is_current_user_superadmin()))
with check ((select public.is_current_user_superadmin()));

drop policy if exists "Superadmins can read generation requests" on public.generation_requests;
create policy "Superadmins can read generation requests" on public.generation_requests
for select to authenticated using ((select public.is_current_user_superadmin()));

drop policy if exists "Superadmins can read LLM responses" on public.llm_responses;
create policy "Superadmins can read LLM responses" on public.llm_responses
for select to authenticated using ((select public.is_current_user_superadmin()));

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'terms',
    'ai_generation_examples',
    'llm_providers',
    'llm_models',
    'allowed_signup_domains',
    'whitelisted_emails'
  ]
  loop
    execute format(
      'drop policy if exists %I on public.%I',
      'Superadmins manage ' || table_name,
      table_name
    );
    execute format(
      'create policy %I on public.%I for all to authenticated using ((select public.is_current_user_superadmin())) with check ((select public.is_current_user_superadmin()))',
      'Superadmins manage ' || table_name,
      table_name
    );
  end loop;
end;
$$;

notify pgrst, 'reload schema';
