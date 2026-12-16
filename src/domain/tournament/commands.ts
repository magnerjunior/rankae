import { z } from "zod";
import { elapsed, duration, eventTeam, makeBracket, participants, played, positions, scores, type Tournament } from "./model";

const id = z.uuid();
const name = z.string().trim().min(2).max(100);
const minutes = z.number().int().min(1).max(120);
const timing = z.object({ first: minutes, second: minutes, interval: z.number().int().min(0).max(60) });
export const setup = z.object({
  name, teamCount: z.number().int().min(2).max(16), rosterSize: z.number().int().min(1).max(30),
  starters: z.number().int().min(1).max(30),
}).extend(timing.shape).refine((data) => data.starters <= data.rosterSize);

const team = z.object({
  id, name, logo: z.string().max(42_000).regex(/^(?:data:image\/webp;base64,[A-Za-z0-9+/]+={0,2})?$/),
  players: z.array(z.object({ id, name, position: z.enum(Object.keys(positions) as (keyof typeof positions)[]) })).min(1).max(30),
});
const gameId = z.string().regex(/^\d{1,2}$/);
const point = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100),
  position: z.enum(Object.keys(positions) as (keyof typeof positions)[]) });
export const command = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("settings"), settings: setup }),
  z.object({ kind: z.literal("team"), team }),
  z.object({ kind: z.literal("bulkTeams"), teams: z.array(team).min(1).max(16) }),
  z.object({ kind: z.literal("removeTeam"), team: id }),
  z.object({ kind: z.literal("bracket"), teams: z.array(id).min(2).max(16), manual: z.boolean() }),
  z.object({ kind: z.literal("publish"), value: z.boolean() }),
  z.object({ kind: z.literal("keeperAward"), player: id.nullable() }),
  z.object({ kind: z.literal("order"), game: gameId, order: z.number().int().min(1).max(16) }),
  z.object({ kind: z.literal("timing"), game: gameId, timing }),
  z.object({ kind: z.literal("lineup"), game: gameId, team: id, players: z.array(id).min(1).max(30) }),
  z.object({ kind: z.literal("plan"), game: gameId, team: id, base: id.nullable(),
    players: z.array(id).min(1).max(30),
    plan: z.object({ bench: z.array(id).max(30), points: z.record(id, point), opponents: z.array(point).max(30) }) }),
  z.object({ kind: z.enum(["start", "pause", "resume", "advance", "end"]), game: gameId }),
  z.object({ kind: z.literal("quickGoal"), game: gameId, team: id }),
  z.object({ kind: z.literal("attribution"), game: gameId, event: id, player: id, assist: id.optional() }),
  z.object({ kind: z.literal("finish"), game: gameId, winner: id.optional() }),
  z.object({ kind: z.literal("switch"), game: gameId, out: id, in: id }),
  z.object({ kind: z.literal("incident"), game: gameId, type: z.enum(["goal", "penalty", "yellow", "red"]),
    player: id, assist: id.optional(), outcome: z.enum(["goal", "missed", "saved"]).optional() }),
  z.object({ kind: z.literal("undo"), game: gameId, event: id }),
]);
export type Command = z.infer<typeof command>;
export type TeamRole = "captain" | "bench";
export function canTeamCommand(state: Tournament, role: TeamRole, teamId: string, action: Command) {
  if (role === "captain") return action.kind === "plan" && action.team === teamId;
  if (action.kind === "switch") return Boolean(state.teams.find((team) => team.id === teamId)?.players.some((p) => p.id === action.out));
  if (action.kind !== "attribution") return false;
  const event = state.games.find((game) => game.id === action.game)?.events.find((item) => item.id === action.event);
  return Boolean(event && !event.player && eventTeam(state, event) === teamId);
}
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function transition(current: Tournament, action: Command, now: number, eventId: string): Tournament {
  const state = structuredClone(current);
  if (action.kind === "publish") {
    state.published = action.value;
    return state;
  }
  if (action.kind === "keeperAward") {
    check(state.games.length && state.games.every((game) => game.phase === "done"), "Finalize as partidas antes da premiação.");
    check(!action.player || state.teams.some((team) => team.players.some((p) => p.id === action.player && p.position === "GK")),
      "Selecione um goleiro inscrito.");
    if (action.player) state.keeperAward = action.player;
    else delete state.keeperAward;
    return state;
  }
  const begun = state.games.some((game) => game.phase !== "ready");
  if (action.kind === "settings") {
    check(!begun, "Edite as configurações gerais antes do primeiro jogo.");
    const settings = action.settings;
    check(settings.teamCount >= state.teams.length, "Remova as equipes excedentes na aba Equipes antes de reduzir a quantidade.");
    check(state.teams.every((team) => team.players.length <= settings.rosterSize),
      "Reduza os elencos na aba Equipes antes de diminuir o limite de atletas.");
    if (settings.teamCount !== state.teamCount) state.games = [];
    if (settings.starters !== state.starters) {
      for (const game of state.games) {
        for (const team of Object.keys(game.lineups)) (game.lineupVersions ??= {})[team] = eventId;
        game.lineups = {};
        delete game.plans;
      }
    }
    return { ...state, ...settings };
  }
  if (action.kind === "removeTeam") {
    check(!begun, "Remova equipes antes do primeiro jogo.");
    check(state.teams.some((team) => team.id === action.team), "Equipe indisponível.");
    state.teams = state.teams.filter((team) => team.id !== action.team);
    state.games = [];
    return state;
  }
  if (action.kind === "team") {
    check(!begun, "Salve os elencos antes do início do torneio. Durante o torneio, ajuste a escalação de cada partida.");
    const index = state.teams.findIndex((item) => item.id === action.team.id);
    check(index >= 0 || state.teams.length < state.teamCount, "Limite de equipes atingido.");
    check(action.team.players.length <= state.rosterSize, "Confira o limite de atletas no elenco.");
    check(action.team.players.some((player) => player.position === "GK"), "Marque pelo menos um goleiro.");
    check(!state.teams.some((item) => item.id !== action.team.id && item.name.toLowerCase() === action.team.name.toLowerCase()), "Use nomes distintos para as equipes.");
    const ids = [...state.teams.filter((item) => item.id !== action.team.id).flatMap((item) => item.players.map((player) => player.id)),
      ...action.team.players.map((player) => player.id)];
    check(new Set(ids).size === ids.length, "Atletas duplicados.");
    if (index < 0) state.teams.push(action.team);
    else state.teams[index] = action.team;
    for (const game of state.games) {
      delete game.lineups[action.team.id];
      if (game.plans) delete game.plans[action.team.id];
      (game.lineupVersions ??= {})[action.team.id] = eventId;
    }
    return state;
  }
  if (action.kind === "bulkTeams") {
    check(new Set(action.teams.map((team) => team.id)).size === action.teams.length
      && action.teams.every((team) => !state.teams.some((item) => item.id === team.id)), "A importação deve adicionar equipes novas.");
    return action.teams.reduce((draft, team) => transition(draft, { kind: "team", team }, now, eventId), state);
  }
  if (action.kind === "bracket") {
    check(!begun, "O chaveamento já está em andamento.");
    check(action.teams.length === state.teamCount && new Set(action.teams).size === state.teamCount
      && action.teams.every((id) => state.teams.some((item) => item.id === id)), "Inclua cada equipe uma vez.");
    let seeded = action.teams;
    if (action.manual) {
      const draw = makeBracket(action.teams);
      const teamSlots = draw.flatMap((game) => game.sources.flatMap((slot) => slot && "team" in slot ? [slot.team] : []));
      seeded = action.teams.map((id) => action.teams[teamSlots.indexOf(id)]);
    }
    state.games = makeBracket(seeded);
    return state;
  }
  const game = state.games.find((item) => item.id === action.game);
  check(game, "Partida indisponível.");
  const sides = participants(state, game);
  const teamOf = (id: string) => state.teams.find((team) => team.players.some((player) => player.id === id));
  const open = (id: string) => game.stints.find((stint) => stint.player === id && stint.until === null);
  const matchTime = played(state, game, now);
  const onField = game.phase === "first" || game.phase === "second";
  if (action.kind === "order") {
    const other = state.games.find((item) => item.order === action.order);
    check(other?.phase === "ready" && game.phase === "ready", "Altere a ordem apenas entre jogos ainda não iniciados.");
    [game.order, other.order] = [other.order, game.order];
    check(state.games.every((item) => item.sources.every((slot) => !slot || !("game" in slot)
      || state.games.find((source) => source.id === slot.game)!.order < item.order)), "Mantenha cada partida após os jogos que definem suas equipes.");
  } else if (action.kind === "timing") {
    check(game.phase === "ready", "Ajuste os tempos antes de iniciar a partida.");
    game.timing = action.timing;
  } else if (action.kind === "lineup" || action.kind === "plan") {
    const roster = state.teams.find((team) => team.id === action.team)?.players;
    check(game.phase === "ready" && sides.includes(action.team) && roster, "Escalação indisponível.");
    check(action.players.length === state.starters && new Set(action.players).size === action.players.length
      && action.players.every((id) => roster.some((player) => player.id === id))
      && roster.filter((player) => player.position === "GK" && action.players.includes(player.id)).length === 1,
      "Selecione o número de titulares configurado, com exatamente um goleiro.");
    game.lineups[action.team] = action.players;
    if (action.kind === "plan") {
      check((game.lineupVersions?.[action.team] ?? null) === action.base, "Outra pessoa alterou a escalação. Reabra a partida para revisar.");
      const { bench, points } = action.plan;
      check(new Set(bench).size === bench.length && bench.every((id) => !action.players.includes(id) && roster.some((p) => p.id === id))
        && Object.keys(points).length === action.players.length && action.players.every((id) => points[id]), "Confira as posições e a ordem do banco.");
      (game.plans ??= {})[action.team] = action.plan;
    } else if (game.plans) delete game.plans[action.team];
    (game.lineupVersions ??= {})[action.team] = eventId;
  } else if (action.kind === "start") {
    const next = state.games.filter((item) => item.phase !== "done").sort((a, b) => a.order - b.order)[0];
    check(next?.id === game.id && game.phase === "ready" && sides.every((id) => id && game.lineups[id]), "Escale os dois times e respeite a ordem dos jogos.");
    game.phase = "first";
    game.started = now;
    game.stints = sides.flatMap((id) => game.lineups[id!].map((player) => ({ player, from: 0, until: null })));
  } else if (action.kind === "pause") {
    check(onField && game.started !== null, "O tempo de jogo não está correndo.");
    game.elapsed = elapsed(state, game, now);
    game.started = null;
  } else if (action.kind === "resume") {
    check(onField && game.started === null && game.elapsed < duration(state, game), "O tempo precisa estar pausado e ter saldo.");
    game.started = now;
  } else if (action.kind === "end") {
    check(onField || game.phase === "break", "Partida indisponível para encerramento.");
    game.firstPlayed = matchTime;
    game.elapsed = 0;
    game.started = null;
    game.phase = "review";
  } else if (action.kind === "advance") {
    check(onField || game.phase === "break", "O jogo não está entre tempos.");
    if (game.phase === "first") {
      game.firstPlayed = matchTime;
      game.phase = "break";
      game.elapsed = 0;
      game.started = now;
    } else if (game.phase === "break") {
      game.phase = "second";
      game.elapsed = 0;
      game.started = now;
    } else {
      game.elapsed = elapsed(state, game, now);
      game.phase = "review";
      game.started = null;
    }
  } else if (action.kind === "finish") {
    check(game.phase === "review", "Encerre os dois tempos antes de confirmar o resultado.");
    const [home, away] = scores(state, game);
    const winner = home === away ? action.winner : sides[home > away ? 0 : 1];
    check(winner && sides.includes(winner), "Selecione a equipe que venceu o desempate.");
    game.winner = winner;
    game.phase = "done";
    for (const stint of game.stints) if (stint.until === null) stint.until = matchTime;
  } else if (action.kind === "switch") {
    const outgoing = open(action.out);
    const team = teamOf(action.out);
    const incoming = team?.players.find((player) => player.id === action.in);
    check((onField || game.phase === "break") && outgoing && incoming && !open(action.in)
      && !game.events.some((event) => event.player === action.in && event.dismissed && !event.cancelled),
      "Confira titular, reserva e cartões antes de substituir.");
    check((team?.players.find((player) => player.id === action.out)?.position === "GK") === (incoming.position === "GK"),
      "Troque goleiro por goleiro e jogador de linha por jogador de linha.");
    outgoing.until = matchTime;
    game.stints.push({ player: incoming.id, from: matchTime, until: null });
  } else if (action.kind === "quickGoal") {
    check((onField || game.phase === "break" || game.phase === "review") && sides.includes(action.team), "Escolha uma equipe desta partida.");
    check(game.events.length < 500, "Limite de eventos da partida atingido.");
    const opponent = state.teams.find((team) => sides.includes(team.id) && team.id !== action.team);
    const keeper = game.phase === "review" ? undefined : opponent?.players.find((p) => p.position === "GK" && open(p.id))?.id;
    game.events.push({ id: eventId, kind: "goal", team: action.team, player: "", at: matchTime, keeper,
      reportedAfter: game.phase === "review" });
  } else if (action.kind === "attribution") {
    const event = game.events.find((item) => item.id === action.event && !item.cancelled);
    check(game.phase !== "done" && event && (event.kind === "goal" || event.outcome === "goal"), "Gol indisponível para atribuição.");
    const team = eventTeam(state, event);
    check(team && teamOf(action.player)?.id === team && (!action.assist
      || (action.assist !== action.player && teamOf(action.assist)?.id === team)), "Use atletas inscritos na equipe que marcou.");
    event.player = action.player;
    event.assist = action.assist;
  } else if (action.kind === "incident") {
    const player = open(action.player);
    const team = teamOf(action.player);
    check((onField || game.phase === "review" || game.phase === "break") && player && team, "Escolha um atleta em campo.");
    check(game.events.length < 500, "Limite de eventos da partida atingido.");
    const opponent = state.teams.find((item) => sides.includes(item.id) && item.id !== team.id);
    const keeper = opponent?.players.find((item) => item.position === "GK" && open(item.id));
    const assist = action.type === "goal" ? action.assist : undefined;
    check(!assist || (assist !== action.player && open(assist) && teamOf(assist)?.id === team.id), "Escolha outro atleta em campo da mesma equipe.");
    const outcome = action.type === "penalty" ? action.outcome : undefined;
    check(action.type !== "penalty" || (outcome && (outcome !== "saved" || keeper)), "Confira o resultado e o goleiro do pênalti.");
    const dismissed = action.type === "red" || (action.type === "yellow" && game.events.some((item) => item.player === action.player && item.kind === "yellow" && !item.cancelled));
    if (dismissed) player.until = matchTime;
    game.events.push({ id: eventId, kind: action.type, player: action.player, assist, outcome, at: matchTime,
      keeper: action.type === "goal" || outcome === "goal" || outcome === "saved" ? keeper?.id : undefined, dismissed });
  } else if (action.kind === "undo") {
    const event = game.events.find((item) => item.id === action.event && !item.cancelled);
    check(game.phase !== "done" && event, "Este evento não pode mais ser corrigido.");
    if (event.kind === "yellow" && !event.dismissed) {
      check(!game.events.some((item) => item.player === event.player && item.kind === "yellow" && item.dismissed && !item.cancelled),
        "Corrija o segundo amarelo antes de corrigir o primeiro.");
    }
    if (event.dismissed) {
      check(game.events.filter((item) => !item.cancelled).at(-1) === event, "Para corrigir a expulsão, corrija primeiro os eventos posteriores.");
      const stint = game.stints.findLast((item) => item.player === event.player && item.until === event.at);
      check(stint && !open(event.player), "Não foi possível restaurar o atleta.");
      stint.until = null;
    }
    event.cancelled = true;
  }
  return state;
}
