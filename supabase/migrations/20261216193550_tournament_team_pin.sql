begin;

create or replace function public.tournament_team_share(p_id uuid, p_owner uuid, p_team uuid, p_role text, p_user text, p_password text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target public.tournaments; generated uuid;
begin
  select * into target from public.tournaments where id = p_id and owner_id = p_owner for update;
  if not found or coalesce(p_role, '') not in ('captain', 'bench') or not exists (
    select 1 from jsonb_array_elements(target.state->'teams') as team where team->>'id' = p_team::text
  ) then raise exception 'Invalid scope' using errcode = '42501'; end if;
  if p_password is not null and (lower(btrim(coalesce(p_user, ''))) !~ '^[a-z0-9_.-]{3,40}$'
    or p_password !~ '^[0-9]{4}$') then
    raise exception 'Invalid credentials' using errcode = '22023';
  end if;
  delete from private.tournament_team_links where tournament_id = p_id and team_id = p_team and role = p_role;
  if p_password is null then return null; end if;
  insert into private.tournament_team_links(tournament_id, team_id, role, username, password_hash)
    values (p_id, p_team, p_role, lower(btrim(p_user)), extensions.crypt(p_password, extensions.gen_salt('bf', 10)))
    returning id into generated;
  return generated;
end;
$$;

create or replace function public.tournament_team_unlock(p_link uuid, p_user text, p_password text, p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare link private.tournament_team_links; correct boolean;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{43}$' or p_password is null or octet_length(p_password) > 72 then return false; end if;
  select * into link from private.tournament_team_links where id = p_link for update;
  if not found or link.blocked_until > now() then return false; end if;
  correct := extensions.crypt(p_password, link.password_hash) = link.password_hash and lower(btrim(coalesce(p_user, ''))) = link.username;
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

commit;
