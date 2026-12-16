import { cookies } from "next/headers";
import { z } from "zod";
import { tournamentDb } from "@/data/supabase/tournament-repository";
import type { TournamentSnapshot } from "@/data/supabase/tournament-repository";
import type { TeamRole } from "@/domain/tournament/commands";
import { eventTeam, participants, scores } from "@/domain/tournament/model";

export const teamCookie = "rankae-tournament-team";
export type TeamAccess = TournamentSnapshot & { role: TeamRole; team: string };

export async function readTeamAccess(link: string) {
  if (!z.uuid().safeParse(link).success) return null;
  const token = (await cookies()).get(teamCookie)?.value;
  if (!token) return null;
  const { data, error } = await tournamentDb().rpc("tournament_team_read", { p_link: link, p_token: token });
  if (error) throw new Error("Não foi possível abrir o acesso da equipe.");
  return data ? { token, snapshot: data as TeamAccess } : null;
}

export function projectTeamAccess(snapshot: TeamAccess) {
  const { state, team, role } = snapshot;
  const own = state.teams.find((item) => item.id === team)!;
  const ids = new Set(own.players.map((item) => item.id));
  const games = state.games.filter((game) => participants(state, game).includes(team))
    .sort((a, b) => a.order - b.order)
    .map((game) => {
      const sides = participants(state, game);
      return {
        id: game.id, name: game.name, order: game.order, phase: game.phase,
        started: game.started, elapsed: game.elapsed,
        timing: game.timing ?? { first: state.first, second: state.second, interval: state.interval },
        opponent: state.teams.find((item) => item.id === sides.find((side) => side !== team))?.name,
        score: scores(state, game)[sides.indexOf(team)], opponentScore: scores(state, game)[1 - sides.indexOf(team)],
        players: game.lineups[team] ?? [],
        lineupVersion: game.lineupVersions?.[team] ?? null,
        plan: role === "captain" ? game.plans?.[team] : undefined,
        bench: game.plans?.[team]?.bench ?? [],
        field: game.stints.filter((item) => ids.has(item.player) && item.until === null).map((item) => item.player),
        dismissed: game.events.filter((item) => item.dismissed && !item.cancelled && ids.has(item.player)).map((item) => item.player),
        pendingGoals: game.events.filter((item) => !item.cancelled && !item.player && eventTeam(state, item) === team &&
          (item.kind === "goal" || item.outcome === "goal")).map(({ id, at, reportedAfter }) => ({ id, at, reportedAfter })),
      };
    });
  return { name: state.name, role, team: own, starters: state.starters, games, revision: snapshot.revision, now: Date.now() };
}

export type TeamView = ReturnType<typeof projectTeamAccess>;
