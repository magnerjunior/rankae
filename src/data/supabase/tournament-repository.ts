import { createAdminAuthClient } from "@/lib/supabase/admin-auth";
import type { Tournament } from "@/domain/tournament/model";

export type TournamentSnapshot = { id: string; revision: number; state: Tournament };
export const tournamentDb = createAdminAuthClient;
export const tournamentServerTime = () => Date.now();

export async function ownerTournament(id: string, owner: string) {
  const { data, error } = await tournamentDb().from("tournaments").select("id,revision,state").eq("id", id).eq("owner_id", owner).maybeSingle();
  if (error) throw new Error("Não foi possível carregar o torneio.");
  return data as TournamentSnapshot | null;
}

export async function deviceTournament(link: string, token: string) {
  const { data, error } = await tournamentDb().rpc("tournament_device_read", { p_link: link, p_token: token });
  if (error) throw new Error("Não foi possível verificar o acesso ao torneio.");
  return data as TournamentSnapshot | null;
}
