begin;

create table private.tournament_team_links (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments on delete cascade,
  team_id uuid not null,
  role text not null check (role in ('captain', 'bench')),
  username text not null,
  password_hash text not null,
  failures int not null default 0,
  blocked_until timestamptz,
  unique (tournament_id, team_id, role)
);
create table private.tournament_team_sessions (
  link_id uuid not null references private.tournament_team_links on delete cascade,
  token_hash bytea not null,
  expires_at timestamptz not null default now() + interval '24 hours',
  primary key (link_id, token_hash)
);
alter table private.tournament_team_links enable row level security;
alter table private.tournament_team_sessions enable row level security;
revoke all on private.tournament_team_links, private.tournament_team_sessions from public, anon, authenticated;

create function public.tournament_team_share(p_id uuid, p_owner uuid, p_team uuid, p_role text, p_user text, p_password text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target public.tournaments; generated uuid;
begin
  select * into target from public.tournaments where id = p_id and owner_id = p_owner for update;
  if not found or coalesce(p_role, '') not in ('captain', 'bench') or not exists (
    select 1 from jsonb_array_elements(target.state->'teams') as team where team->>'id' = p_team::text
  ) then raise exception 'Invalid scope' using errcode = '42501'; end if;
  if p_password is not null and (coalesce(p_user, '') !~ '^[a-z0-9_.-]{3,40}$'
    or char_length(p_password) < 12 or octet_length(p_password) > 72) then
    raise exception 'Invalid credentials' using errcode = '22023';
  end if;
  delete from private.tournament_team_links where tournament_id = p_id and team_id = p_team and role = p_role;
  if p_password is null then return null; end if;
  insert into private.tournament_team_links(tournament_id, team_id, role, username, password_hash)
    values (p_id, p_team, p_role, p_user, extensions.crypt(p_password, extensions.gen_salt('bf', 10)))
    returning id into generated;
  return generated;
end;
$$;

create function public.tournament_team_unlock(p_link uuid, p_user text, p_password text, p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare link private.tournament_team_links; correct boolean;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{43}$' or p_password is null or octet_length(p_password) > 72 then return false; end if;
  select * into link from private.tournament_team_links where id = p_link for update;
  if not found or link.blocked_until > now() then return false; end if;
  correct := extensions.crypt(p_password, link.password_hash) = link.password_hash and coalesce(p_user, '') = link.username;
  if not correct then
    update private.tournament_team_links set
      failures = case when link.blocked_until is not null then 1 else failures + 1 end,
      blocked_until = case when link.blocked_until is null and failures >= 4 then now() + interval '10 minutes' end
      where id = p_link;
    return false;
  end if;
  update private.tournament_team_links set failures = 0, blocked_until = null where id = p_link;
  delete from private.tournament_team_sessions where link_id = p_link and expires_at <= now();
  insert into private.tournament_team_sessions(link_id,token_hash)
    values (p_link,extensions.digest(p_token,'sha256')) on conflict do nothing;
  return true;
end;
$$;

create function private.tournament_team_target(p_link uuid, p_token text)
returns private.tournament_team_links language sql stable set search_path = '' as $$
  select l.* from private.tournament_team_links l
  join private.tournament_team_sessions s on s.link_id=l.id
  where l.id=p_link and s.token_hash=extensions.digest(p_token,'sha256') and s.expires_at>now();
$$;
revoke all on function private.tournament_team_target(uuid,text) from public, anon, authenticated;

create function public.tournament_team_read(p_link uuid, p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',t.id,'state',t.state,'revision',t.revision,'team',l.team_id,'role',l.role)
  from private.tournament_team_target(p_link,p_token) l
  join public.tournaments t on t.id=l.tournament_id
  where exists(select 1 from jsonb_array_elements(t.state->'teams') a where a->>'id'=l.team_id::text);
$$;

create function public.tournament_team_write(p_link uuid, p_token text, p_id uuid, p_revision int,
  p_key uuid, p_game text, p_command text, p_payload jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  target public.tournaments;
  link private.tournament_team_links;
  squad jsonb;
  game jsonb;
  game_index int;
  event_index int;
  incident jsonb;
  side text;
  chosen jsonb;
  substitutes jsonb;
  points jsonb;
  opponents jsonb;
  lineup jsonb;
  stints jsonb;
  leaving text;
  entering text;
  leaving_position text;
  entering_position text;
  phase text;
  timestamp_ms bigint;
  limit_ms bigint;
  match_ms bigint;
begin
  select * into target from public.tournaments where id = p_id for update;
  if not found then return 'denied'; end if;
  link := private.tournament_team_target(p_link, p_token);
  if link.tournament_id is distinct from p_id then return 'denied'; end if;
  if (link.role = 'captain' and p_command is distinct from 'plan')
    or (link.role = 'bench' and coalesce(p_command, '') not in ('switch', 'attribution')) then return 'denied'; end if;
  side := link.team_id::text;
  select team into squad from jsonb_array_elements(target.state->'teams') team where team->>'id' = side;
  if not found then return 'denied'; end if;

  if exists (select 1 from private.tournament_operations where tournament_id = p_id and operation_id = p_key and link_id = p_link)
    then return 'duplicate'; end if;
  if target.revision <> p_revision then return 'conflict'; end if;

  select item, (ordinality - 1)::int into game, game_index
    from jsonb_array_elements(target.state->'games') with ordinality as g(item, ordinality) where item->>'id' = p_game;
  if not found or not exists (
    select 1 from jsonb_array_elements(game->'sources') slot
    where slot->>'team' = side or exists (
      select 1 from jsonb_array_elements(target.state->'games') preceding
      where preceding->>'id' = slot->>'game' and preceding->>'winner' is not null
      and (
        (not coalesce((slot->>'loser')::boolean, false) and preceding->>'winner' = side) or
        (coalesce((slot->>'loser')::boolean, false) and preceding->>'winner' <> side
          and (preceding->'lineups') ? side)
      )
    )
  ) then return 'denied'; end if;

  phase := game->>'phase';
  if p_command = 'plan' then
    if phase <> 'ready' or (game->'lineupVersions'->>side) is distinct from (p_payload->>'base') then return 'conflict'; end if;
    chosen := p_payload->'players';
    substitutes := p_payload->'bench';
    points := p_payload->'points';
    opponents := p_payload->'opponents';
    if coalesce(jsonb_typeof(chosen), '') <> 'array' or coalesce(jsonb_typeof(substitutes), '') <> 'array'
      or coalesce(jsonb_typeof(points), '') <> 'object' or coalesce(jsonb_typeof(opponents), '') <> 'array'
    then return 'denied'; end if;
    if jsonb_array_length(chosen) <> (target.state->>'starters')::int
      or jsonb_array_length(opponents) > 30 or jsonb_array_length(substitutes) > 30
      or (select count(distinct id) from jsonb_array_elements_text(chosen) id) <> jsonb_array_length(chosen)
      or (select count(distinct id) from jsonb_array_elements_text(substitutes) id) <> jsonb_array_length(substitutes)
      or (select count(*) from jsonb_array_elements(squad->'players') p where p->>'position' = 'GK' and chosen ? (p->>'id')) <> 1
      or exists (select 1 from jsonb_array_elements_text(chosen || substitutes) id
        where not exists (select 1 from jsonb_array_elements(squad->'players') p where p->>'id'=id))
      or exists (select 1 from jsonb_array_elements_text(substitutes) id where chosen ? id)
      or exists (select 1 from jsonb_object_keys(points) id where not chosen ? id)
      or (select count(*) from jsonb_object_keys(points)) <> jsonb_array_length(chosen)
      or exists (
        select 1 from (select value as point from jsonb_each(points) union all
          select value from jsonb_array_elements(opponents)) t
        where jsonb_typeof(point) is distinct from 'object'
          or jsonb_typeof(point->'x') is distinct from 'number'
          or jsonb_typeof(point->'y') is distinct from 'number'
          or not coalesce(point->>'position', 'invalid') = any(array['','GK','ZAG','LE','LD','VOL','MC','MEI','PE','PD','CA'])
          or (point - 'x' - 'y' - 'position') <> '{}'::jsonb
          or case when jsonb_typeof(point->'x') = 'number' and jsonb_typeof(point->'y') = 'number'
            then (point->>'x')::numeric not between 0 and 100 or (point->>'y')::numeric not between 0 and 100
            else true end
      ) then return 'denied'; end if;
    lineup := jsonb_build_object('bench', substitutes, 'points', points, 'opponents', opponents);
    game := jsonb_set(game, '{lineups}', coalesce(game->'lineups', '{}'::jsonb) || jsonb_build_object(side, chosen));
    game := jsonb_set(game, '{plans}', coalesce(game->'plans', '{}'::jsonb) || jsonb_build_object(side, lineup));
    game := jsonb_set(game, '{lineupVersions}', coalesce(game->'lineupVersions', '{}'::jsonb) || jsonb_build_object(side, p_key));
  elsif p_command = 'attribution' then
    if phase in ('ready', 'done') then return 'denied'; end if;
    select item, (ordinality - 1)::int into incident, event_index from
      jsonb_array_elements(game->'events') with ordinality as e(item, ordinality) where item->>'id' = p_payload->>'event';
    entering := p_payload->>'player';
    leaving := p_payload->>'assist';
    if not found or incident->>'team' is distinct from side or incident->>'kind' is distinct from 'goal'
      or coalesce(incident->>'player', '') <> '' or coalesce((incident->>'cancelled')::boolean, false)
      or not exists (select 1 from jsonb_array_elements(squad->'players') p where p->>'id'=entering)
      or (leaving is not null and (leaving = entering or not exists (
        select 1 from jsonb_array_elements(squad->'players') p where p->>'id'=leaving
      ))) then return 'denied'; end if;
    incident := incident || jsonb_strip_nulls(jsonb_build_object('player', entering, 'assist', leaving));
    game := jsonb_set(game, array['events',event_index::text], incident);
  elsif p_command = 'switch' then
    if phase not in ('first', 'break', 'second') then return 'denied'; end if;
    leaving := p_payload->>'out';
    entering := p_payload->>'in';
    select p->>'position' into leaving_position from jsonb_array_elements(squad->'players') p where p->>'id'=leaving;
    select p->>'position' into entering_position from jsonb_array_elements(squad->'players') p where p->>'id'=entering;
    if leaving_position is null or entering_position is null or (leaving_position = 'GK') <> (entering_position = 'GK')
      or not exists (select 1 from jsonb_array_elements(game->'stints') s where s->>'player'=leaving and s->>'until' is null)
      or exists (select 1 from jsonb_array_elements(game->'stints') s where s->>'player'=entering and s->>'until' is null)
      or exists (select 1 from jsonb_array_elements(game->'events') e where e->>'player'=entering
        and coalesce((e->>'dismissed')::boolean,false) and not coalesce((e->>'cancelled')::boolean,false))
    then return 'denied'; end if;
    timestamp_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
    limit_ms := coalesce((game->'timing'->>phase)::bigint,(target.state->>phase)::bigint) * 60000;
    match_ms := (game->>'firstPlayed')::bigint;
    if phase <> 'break' then
      match_ms := match_ms + least(limit_ms, (game->>'elapsed')::bigint
        + greatest(0, timestamp_ms - coalesce((game->>'started')::bigint, timestamp_ms)));
    end if;
    select jsonb_agg(case when item->>'player'=leaving and item->>'until' is null
      then item || jsonb_build_object('until', greatest(match_ms, (item->>'from')::bigint)) else item end order by ordinality)
      into stints from jsonb_array_elements(game->'stints') with ordinality as s(item,ordinality);
    stints := stints || jsonb_build_array(jsonb_build_object('player',entering,'from',match_ms,'until',null));
    game := jsonb_set(game, '{stints}', stints);
  else return 'denied';
  end if;

  update public.tournaments set state=jsonb_set(target.state,array['games',game_index::text],game),
    revision=revision+1 where id=p_id;
  insert into private.tournament_operations(tournament_id,operation_id,link_id) values (p_id,p_key,p_link);
  return 'saved';
end;
$$;

revoke all on function public.tournament_team_share(uuid,uuid,uuid,text,text,text),
  public.tournament_team_unlock(uuid,text,text,text), public.tournament_team_read(uuid,text),
  public.tournament_team_write(uuid,text,uuid,int,uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.tournament_team_share(uuid,uuid,uuid,text,text,text),
  public.tournament_team_unlock(uuid,text,text,text), public.tournament_team_read(uuid,text),
  public.tournament_team_write(uuid,text,uuid,int,uuid,text,text,jsonb) to service_role;

commit;
