export const positions = {
  "": "Sem posição", GK: "Goleiro", ZAG: "Zagueiro", LE: "Lateral esquerdo", LD: "Lateral direito",
  VOL: "Volante", MC: "Meio-campo", MEI: "Meia-atacante", PE: "Ponta esquerda", PD: "Ponta direita", CA: "Centroavante",
} as const;
export type Position = keyof typeof positions;
export type Player = { id: string; name: string; position: Position };
export type Team = { id: string; name: string; logo: string; players: Player[] };
export type Stint = { player: string; from: number; until: number | null };
export type Incident = {
  id: string; kind: "goal" | "penalty" | "yellow" | "red"; player: string; assist?: string;
  outcome?: "goal" | "missed" | "saved"; keeper?: string; at: number; cancelled?: boolean; dismissed?: boolean;
  team?: string; reportedAfter?: boolean;
};
export type FieldPoint = { x: number; y: number; position: Position };
export type TeamPlan = { bench: string[]; points: Record<string, FieldPoint>; opponents: FieldPoint[] };
export type Timing = { first: number; interval: number; second: number };
export type Game = {
  id: string; name: string; order: number; sources: [Slot, Slot]; phase: "ready" | "first" | "break" | "second" | "review" | "done";
  started: number | null; elapsed: number; firstPlayed: number; stints: Stint[]; lineups: Record<string, string[]>;
  events: Incident[]; winner?: string; timing?: Timing;
  plans?: Record<string, TeamPlan>;
  lineupVersions?: Record<string, string>;
};
type Slot = { team: string } | { game: string; loser?: boolean } | null;
export type Tournament = Timing & {
  name: string; teamCount: number; rosterSize: number; starters: number; teams: Team[]; games: Game[];
  published: boolean;
  keeperAward?: string;
};
export function parseRoster(text: string) {
  return text.split(/\r?\n/).map((line) => line.trim().replace(/^\d+[.\-):\s]+/, "")).filter(Boolean)
    .map((line) => ({ name: line.replace(/^GK(?:\s*[-:]\s*|\s+)/i, "").trim(),
      position: (/^GK(?:\s*[-:]\s*|\s+)/i.test(line) ? "GK" : "") as Position }));
}
export function makeBracket(teams: string[]): Game[] {
  const size = 2 ** Math.ceil(Math.log2(teams.length));
  let seeds = [1, 2];
  for (let roundSize = 4; roundSize <= size; roundSize *= 2) {
    seeds = seeds.flatMap((seed) => [seed, roundSize + 1 - seed]);
  }
  let slots: Slot[] = seeds.map((seed) => teams[seed - 1] ? { team: teams[seed - 1] } : null);
  const games: Game[] = [];
  const add = (name: string, home: Slot, away: Slot): Slot => {
    if (!home || !away) return home ?? away;
    const id = String(games.length + 1);
    games.push({ id, name, order: games.length + 1, sources: [home, away], phase: "ready",
      started: null, elapsed: 0, firstPlayed: 0, stints: [], lineups: {}, events: [] });
    return { game: id };
  };
  for (let count = size; count >= 2; count /= 2) {
    const next: Slot[] = [];
    if (count === 2 && slots.every((slot) => slot && "game" in slot)) {
      const [a, b] = slots as [{ game: string }, { game: string }];
      add("Disputa de terceiro lugar", { ...a, loser: true }, { ...b, loser: true });
    }
    const label = count === 2 ? "Final" : count === 4 ? "Semifinal" : count === 8 ? "Quartas de final" : "Oitavas de final";
    for (let index = 0; index < slots.length; index += 2) {
      next.push(add(count === 2 ? label : label + " " + (index / 2 + 1), slots[index], slots[index + 1]));
    }
    slots = next;
  }
  return games;
}
export function participants(tournament: Tournament, game: Game): (string | undefined)[] {
  return game.sources.map((slot) => {
    if (!slot) return;
    if ("team" in slot) return slot.team;
    const source = tournament.games.find((item) => item.id === slot.game);
    if (!source?.winner) return;
    return slot.loser ? participants(tournament, source).find((team) => team !== source.winner) : source.winner;
  });
}
export function duration(tournament: Tournament, game: Game) {
  const timing = game.timing ?? tournament;
  const minutes = game.phase === "first" ? timing.first : game.phase === "break" ? timing.interval : timing.second;
  return minutes * 60_000;
}
export function elapsed(tournament: Tournament, game: Game, now: number) {
  return Math.min(duration(tournament, game), game.elapsed + (game.started === null ? 0 : Math.max(0, now - game.started)));
}
export function played(tournament: Tournament, game: Game, now: number) {
  if (game.phase === "break") return game.firstPlayed;
  return game.firstPlayed + elapsed(tournament, game, now);
}
export function scores(tournament: Tournament, game: Game) {
  return participants(tournament, game).map((id) => game.events.filter((event) =>
    !event.cancelled && (event.kind === "goal" || event.outcome === "goal")
    && id && eventTeam(tournament, event) === id).length);
}
export function eventTeam(tournament: Tournament, event: Incident) {
  return event.team ?? tournament.teams.find((team) => team.players.some((player) => player.id === event.player))?.id;
}
export function statistics(tournament: Tournament, now: number) {
  const rows = tournament.teams.flatMap((team) => team.players.map((player) => ({
    id: player.id, name: player.name, position: player.position, team: team.name,
    goals: 0, assists: 0, conceded: 0, saves: 0, yellow: 0, red: 0, ms: 0,
  })));
  const byPlayer = new Map(rows.map((row) => [row.id, row]));
  for (const game of tournament.games) {
    for (const stint of game.stints) {
      byPlayer.get(stint.player)!.ms += (stint.until ?? played(tournament, game, now)) - stint.from;
    }
    for (const event of game.events.filter((item) => !item.cancelled)) {
      const row = byPlayer.get(event.player);
      if (row && event.kind === "yellow") row.yellow++;
      if (row && event.kind === "red") row.red++;
      if (event.keeper && event.outcome === "saved") byPlayer.get(event.keeper)!.saves++;
      if (event.kind !== "goal" && event.outcome !== "goal") continue;
      if (row) row.goals++;
      if (event.assist) byPlayer.get(event.assist)!.assists++;
      if (event.keeper) byPlayer.get(event.keeper)!.conceded++;
    }
  }
  return rows.sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name, "pt-BR"));
}

export function defensiveAwards(tournament: Tournament) {
  const completed = tournament.games.filter((game) => game.phase === "done");
  const defensive = tournament.teams.map((team) => {
    const games = completed.filter((game) => participants(tournament, game).includes(team.id));
    const conceded = games.reduce((total, game) => {
      const [home, away] = scores(tournament, game);
      return total + (participants(tournament, game)[0] === team.id ? away : home);
    }, 0);
    return { ...team, games: games.length, conceded };
  }).filter((team) => team.games > 0);
  const bestDefense = defensive.filter((team) => team.conceded === Math.min(...defensive.map((item) => item.conceded)));
  const incomplete = new Set<string>();
  for (const game of completed) {
    for (const event of game.events) {
      if (event.cancelled || event.keeper || (event.kind !== "goal" && event.outcome !== "goal")) continue;
      const opponent = participants(tournament, game).find((team) => team !== eventTeam(tournament, event));
      if (opponent) incomplete.add(opponent);
    }
  }
  const incompleteKeepers = tournament.teams.filter((team) => incomplete.has(team.id)).flatMap((team) => team.players.map((p) => p.id));
  const keepers = statistics({ ...tournament, games: completed }, 0).filter((row) => row.position === "GK");
  const eligible = keepers.filter((row) => row.ms >= (tournament.first + tournament.second) * 60_000
    && !incompleteKeepers.includes(row.id));
  const best = eligible.reduce<(typeof eligible)[number] | undefined>((current, row) =>
    !current || row.conceded * current.ms < current.conceded * row.ms ? row : current, undefined);
  const bestKeepers = tournament.keeperAward ? keepers.filter((row) => row.id === tournament.keeperAward)
    : best ? eligible.filter((row) => row.conceded * best.ms === best.conceded * row.ms) : [];
  return { bestDefense, bestKeepers };
}
