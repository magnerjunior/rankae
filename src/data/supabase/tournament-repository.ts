import { createAdminAuthClient } from "@/lib/supabase/admin-auth";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Tournament } from "@/domain/tournament/model";

export type TournamentSnapshot = { id: string; revision: number; state: Tournament; ranka_id?: string | null };
export type TournamentListEntry = { id: string; name: string };
export const tournamentDb = createAdminAuthClient;
export const tournamentServerTime = () => Date.now();

export async function ownedTournamentRanka(client: SupabaseClient, rankaId: string, owner: string) {
  const { data, error } = await client.from("rankas").select("id,name,organizations!inner(owner_user_id)")
    .eq("id", rankaId).eq("organizations.owner_user_id", owner).maybeSingle();
  if (error) throw new Error("Não foi possível conferir o acesso aos torneios do ranka.");
  return data;
}

export async function ownerTournament(id: string, owner: string) {
  const { data, error } = await tournamentDb().from("tournaments").select("id,revision,state,ranka_id").eq("id", id).eq("owner_id", owner).maybeSingle();
  if (error) throw new Error("Não foi possível carregar o torneio.");
  return data as TournamentSnapshot | null;
}

export async function listRankaTournaments(rankaId: string, owner: string) {
  const db = tournamentDb();
  const entries = () => db.from("tournaments").select("id,name:state->>name")
    .eq("owner_id", owner).order("created_at", { ascending: false });
  const [ranka, legacy] = await Promise.all([entries().eq("ranka_id", rankaId), entries().is("ranka_id", null)]);
  if (ranka.error || legacy.error) throw new Error("Não foi possível listar os torneios.");
  return { tournaments: ranka.data as TournamentListEntry[], unassigned: legacy.data as TournamentListEntry[] };
}

export async function associateTournament(id: string, rankaId: string, owner: string, state: Tournament | null) {
  const { data, error } = await tournamentDb().rpc("tournament_associate", {
    p_id: id, p_owner: owner, p_ranka: rankaId, p_state: state,
  });
  return !error && data === true;
}

export async function deviceTournament(link: string, token: string) {
  const { data, error } = await tournamentDb().rpc("tournament_device_read", { p_link: link, p_token: token });
  if (error) throw new Error("Não foi possível verificar o acesso ao torneio.");
  return data as TournamentSnapshot | null;
}
