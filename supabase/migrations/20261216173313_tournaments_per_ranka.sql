begin;

alter table public.tournaments
  add column ranka_id uuid references public.rankas(id) on delete set null;

create index tournaments_ranka_created on public.tournaments(ranka_id, created_at desc)
  where ranka_id is not null;

-- A NULL state links an existing tournament. It never moves one between rankas.
create function public.tournament_associate(
  p_id uuid, p_owner uuid, p_ranka uuid, p_state jsonb
) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.rankas r
    join public.organizations o on o.id = r.org_id
    where r.id = p_ranka and o.owner_user_id = p_owner
    for share of r, o;
  if not found then return false; end if;

  if p_state is null then
    update public.tournaments
      set ranka_id = p_ranka
      where id = p_id and owner_id = p_owner and ranka_id is null;
    if found then return true; end if;
  else
    insert into public.tournaments(id, owner_id, ranka_id, state)
      values (p_id, p_owner, p_ranka, p_state)
      on conflict (id) do nothing;
    if found then return true; end if;
  end if;

  return exists (
    select 1 from public.tournaments
    where id = p_id and owner_id = p_owner and ranka_id = p_ranka
  );
end;
$$;

revoke all on function public.tournament_associate(uuid,uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.tournament_associate(uuid,uuid,uuid,jsonb) to service_role;

commit;
