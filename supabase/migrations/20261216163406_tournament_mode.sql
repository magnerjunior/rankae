begin;

create table public.tournaments (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  revision integer not null default 0,
  state jsonb not null check (jsonb_typeof(state) = 'object')
);
create index tournaments_owner_created on public.tournaments(owner_id, created_at desc);
alter table public.tournaments enable row level security;
revoke all on public.tournaments from public, anon, authenticated;
grant select, insert, update on public.tournaments to service_role;

create table private.tournament_operations (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  operation_id uuid not null,
  owner_id uuid,
  link_id uuid,
  created_at timestamptz not null default now(),
  check ((owner_id is null) <> (link_id is null)),
  primary key (tournament_id, operation_id)
);
create table private.tournament_access (
  tournament_id uuid primary key references public.tournaments(id) on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  pin_hash text not null,
  expires_at timestamptz not null default now() + interval '24 hours',
  failures int not null default 0,
  blocked_until timestamptz
);
create table private.tournament_devices (
  link_id uuid not null references private.tournament_access(id) on delete cascade,
  token_hash bytea not null,
  primary key (link_id, token_hash)
);
alter table private.tournament_operations enable row level security;
alter table private.tournament_access enable row level security;
alter table private.tournament_devices enable row level security;
revoke all on private.tournament_operations, private.tournament_access, private.tournament_devices from public, anon, authenticated;

create function public.tournament_share(p_id uuid, p_owner uuid, p_pin text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare link_id uuid;
begin
  if p_pin is not null and p_pin !~ '^[0-9]{4}$' then return null; end if;
  perform 1 from public.tournaments where id = p_id and owner_id = p_owner for update;
  if not found then raise exception using errcode = '42501', message = 'Tournament access denied'; end if;
  delete from private.tournament_access where tournament_id = p_id;
  if p_pin is null then return null; end if;
  insert into private.tournament_access(tournament_id, pin_hash)
    values (p_id, extensions.crypt(p_pin, extensions.gen_salt('bf', 10))) returning id into link_id;
  return link_id;
end;
$$;

create function public.tournament_unlock(p_link uuid, p_pin text, p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare link private.tournament_access;
begin
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' or coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{43}$' then return false; end if;
  select * into link from private.tournament_access where id = p_link and expires_at > now() for update;
  if not found or link.blocked_until > now() then return false; end if;
  if extensions.crypt(p_pin, link.pin_hash) <> link.pin_hash then
    update private.tournament_access set failures = case when link.blocked_until is not null then 1 else failures + 1 end,
      blocked_until = case when link.blocked_until is null and failures >= 4 then now() + interval '10 minutes' end
      where id = p_link;
    return false;
  end if;
  update private.tournament_access set failures = 0, blocked_until = null where id = p_link;
  insert into private.tournament_devices values (p_link, extensions.digest(p_token, 'sha256')) on conflict do nothing;
  return true;
end;
$$;

create function private.tournament_link_target(p_link uuid, p_token text) returns uuid
language sql stable set search_path = '' as $$
  select l.tournament_id from private.tournament_access l
    join private.tournament_devices d on d.link_id = l.id
    where l.id = p_link and l.expires_at > clock_timestamp()
      and d.token_hash = extensions.digest(p_token, 'sha256');
$$;
revoke all on function private.tournament_link_target(uuid,text) from public, anon, authenticated;

create function public.tournament_device_read(p_link uuid, p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'state', state, 'revision', revision)
    from public.tournaments where id = private.tournament_link_target(p_link, p_token);
$$;

create function public.tournament_write(p_id uuid, p_owner uuid, p_link uuid, p_token text,
  p_revision int, p_key uuid, p_state jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare target public.tournaments;
begin
  select * into target from public.tournaments where id = p_id for update;
  if not found or not coalesce(
    (p_owner is not null and p_owner = target.owner_id) or
    (p_link is not null and private.tournament_link_target(p_link, p_token) = p_id), false
  ) then return 'denied'; end if;
  if exists (select 1 from private.tournament_operations where tournament_id = p_id and operation_id = p_key) then return 'duplicate'; end if;
  if target.revision <> p_revision then return 'conflict'; end if;
  update public.tournaments set state = p_state, revision = revision + 1 where id = p_id;
  insert into private.tournament_operations(tournament_id, operation_id, owner_id, link_id)
    values (p_id, p_key, p_owner, case when p_owner is null then p_link end);
  return 'saved';
end;
$$;

create function public.tournament_operation_exists(p_id uuid, p_key uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.tournament_operations where tournament_id = p_id and operation_id = p_key);
$$;

revoke all on function public.tournament_share(uuid,uuid,text), public.tournament_unlock(uuid,text,text),
  public.tournament_device_read(uuid,text), public.tournament_write(uuid,uuid,uuid,text,int,uuid,jsonb),
  public.tournament_operation_exists(uuid,uuid) from public, anon, authenticated;
grant execute on function public.tournament_share(uuid,uuid,text), public.tournament_unlock(uuid,text,text),
  public.tournament_device_read(uuid,text), public.tournament_write(uuid,uuid,uuid,text,int,uuid,jsonb),
  public.tournament_operation_exists(uuid,uuid) to service_role;

commit;
