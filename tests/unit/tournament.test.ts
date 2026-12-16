import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { command, setup, transition, type Command } from "../../src/domain/tournament/commands";
import { elapsed, makeBracket, parseRoster, participants, scores, statistics, type Tournament } from "../../src/domain/tournament/model";

function fixture() {
  const teams = ["A", "B", "C", "D"].map((name) => ({
    id: randomUUID(), name, logo: "", players: ["Keeper", "Striker", "Wing", "Reserve"].map((player, index) =>
      ({ id: randomUUID(), name: name + " " + player, position: index === 0 ? "GK" as const : "" as const })),
  }));
  const state: Tournament = { name: "Copa", teamCount: 4, rosterSize: 4, starters: 3, first: 1, second: 1, interval: 1, teams, games: [], published: false };
  const ids = teams.map((team) => team.id);
  return { state: transition(state, { kind: "bracket", teams: ids, manual: true }, 0, randomUUID()), ids, teams };
}

describe("torneio", () => {
  it("mantém numeração separada da escalação e reconhece GK", () => {
    expect(parseRoster("1. GK - Ana\n2- João\n03) Bia")).toEqual([
      { name: "Ana", position: "GK" }, { name: "João", position: "" }, { name: "Bia", position: "" },
    ]);
  });

  it("aceita intervalo zero e aplica os tempos escolhidos para a partida", () => {
    const { state } = fixture();
    const timing = { first: 4, interval: 0, second: 7 };
    expect(setup.safeParse({ ...state, ...timing }).success).toBe(true);
    const update = command.parse({ kind: "timing", game: "1", timing });
    const updated = transition(state, update, 0, randomUUID());
    expect(updated.games[0].timing).toEqual(timing);
    expect(updated.games[1].timing).toBeUndefined();
  });

  it("edita os padrões e titulares depois de criar o torneio sem refazer confrontos", () => {
    const { state, teams } = fixture();
    const game = state.games[0];
    const gameTiming = { first: 7, second: 7, interval: 0 };
    const customized = transition(state, { kind: "timing", game: game.id, timing: gameTiming }, 0, randomUUID());
    const withLineup = transition(customized, {
      kind: "lineup", game: game.id, team: teams[0].id, players: teams[0].players.slice(0, 3).map((player) => player.id),
    }, 0, randomUUID());
    const result = transition(withLineup, {
      kind: "settings", settings: setup.parse({ ...state, name: "Nova copa", first: 10, second: 10, starters: 4 }),
    }, 0, randomUUID());
    expect(result).toMatchObject({ name: "Nova copa", first: 10, second: 10, starters: 4 });
    expect(result.teams).toEqual(teams);
    expect(result.games[0]).toMatchObject({ id: game.id, timing: gameTiming });
    expect(result.games[0].lineups).toEqual({});
    expect(withLineup.games[0].lineups[teams[0].id]).toHaveLength(3);
  });

  it("permite reduzir elencos e equipes explicitamente antes de ajustar os limites", () => {
    const { state, teams } = fixture();
    const settings = setup.parse({ ...state, teamCount: 3, rosterSize: 3 });
    expect(() => transition(state, { kind: "settings", settings }, 0, randomUUID())).toThrow(/Remova as equipes/);
    let draft = transition(state, { kind: "removeTeam", team: teams[3].id }, 0, randomUUID());
    expect(() => transition(draft, { kind: "settings", settings }, 0, randomUUID())).toThrow(/Reduza os elencos/);
    for (const team of draft.teams) {
      draft = transition(draft, { kind: "team", team: { ...team, players: team.players.slice(0, 3) } }, 0, randomUUID());
    }
    const result = transition(draft, { kind: "settings", settings }, 0, randomUUID());
    expect(result.teams.map((team) => team.players.length)).toEqual([3, 3, 3]);
    expect(result.games).toEqual([]);
  });

  it("rejeita mudar as regras gerais após o início e aceita configurar um jogo futuro", () => {
    const { state, teams } = fixture();
    let current = state;
    for (const team of teams.slice(0, 2)) {
      current = transition(current, {
        kind: "lineup", game: "1", team: team.id, players: team.players.slice(0, 3).map((player) => player.id),
      }, 0, randomUUID());
    }
    current = transition(current, { kind: "start", game: "1" }, 10, randomUUID());
    expect(() => transition(current, { kind: "settings", settings: setup.parse({ ...state, first: 2 }) }, 11, randomUUID())).toThrow(/primeiro jogo/);
    const future = transition(current, { kind: "timing", game: "2", timing: { first: 3, second: 3, interval: 1 } }, 11, randomUUID());
    expect(future.games[0]).toEqual(current.games[0]);
    expect(future.games[1].timing?.first).toBe(3);
  });

  it("aceita de 2 a 16 equipes e usa folgas sem criar jogos fictícios", () => {
    for (let count = 2; count <= 16; count++) {
      const ids = Array.from({ length: count }, (_, index) => String(index + 1));
      const games = makeBracket(ids);
      expect(games).toHaveLength(count - 1 + Number(count >= 4));
      expect(games.flatMap((game) => game.sources.flatMap((slot) => slot && "team" in slot ? [slot.team] : [])).sort()).toEqual(ids.sort());
    }
  });

  it("respeita ordem manual e encaminha vencedores à final e derrotados ao terceiro lugar", () => {
    let { state } = fixture();
    const { ids, teams } = { ids: state.teams.map((team) => team.id), teams: state.teams };
    expect(participants(state, state.games[0])).toEqual(ids.slice(0, 2));
    expect(participants(state, state.games[1])).toEqual(ids.slice(2));
    const send = (command: Command, now = 0) => { state = transition(state, command, now, randomUUID()); };
    expect(() => send({ kind: "order", game: "4", order: 1 })).toThrow();
    send({ kind: "order", game: "2", order: 1 });
    for (const game of ["2", "1"]) {
      const side = participants(state, state.games.find((item) => item.id === game)!);
      for (const team of teams.filter((item) => side.includes(item.id))) {
        send({ kind: "lineup", game, team: team.id, players: team.players.slice(0, 3).map((item) => item.id) });
      }
      send({ kind: "start", game });
      for (const time of [60_000, 120_000, 180_000]) send({ kind: "advance", game }, time);
      expect(() => send({ kind: "finish", game }, 180_000)).toThrow(/desempate/);
      send({ kind: "finish", game, winner: side[0] }, 180_000);
    }
    expect(participants(state, state.games[2])).toEqual([ids[1], ids[3]]);
    expect(participants(state, state.games[3])).toEqual([ids[0], ids[2]]);
  });

  it("deriva gols, assistências, defesas e minutos com pausa, substituição, expulsão e correção", () => {
    let { state } = fixture();
    const game = "1";
    const [home, away] = state.teams;
    const [homeKeeper, striker, wing, reserve] = home.players;
    const [awayKeeper] = away.players;
    const send = (command: Command, now = 0, key = randomUUID()) => { state = transition(state, command, now, key); return key; };
    expect(() => send({ kind: "lineup", game, team: home.id, players: [striker.id, wing.id, reserve.id] })).toThrow(/goleiro/);
    for (const team of [home, away]) send({ kind: "lineup", game, team: team.id, players: team.players.slice(0, 3).map((item) => item.id) });
    send({ kind: "start", game });
    send({ kind: "pause", game }, 10_000);
    expect(elapsed(state, state.games[0], 20_000)).toBe(10_000);
    send({ kind: "resume", game }, 20_000);
    send({ kind: "incident", game, type: "goal", player: striker.id, assist: wing.id }, 21_000);
    const penalty = send({ kind: "incident", game, type: "penalty", player: striker.id, outcome: "goal" }, 22_000);
    send({ kind: "undo", game, event: penalty }, 23_000);
    send({ kind: "incident", game, type: "penalty", player: striker.id, outcome: "saved" }, 23_000);
    send({ kind: "switch", game, out: wing.id, in: reserve.id }, 30_000);
    const firstYellow = send({ kind: "incident", game, type: "yellow", player: reserve.id }, 31_000);
    send({ kind: "incident", game, type: "yellow", player: reserve.id }, 35_000);
    expect(() => send({ kind: "undo", game, event: firstYellow }, 36_000)).toThrow(/segundo amarelo/);
    expect(() => send({ kind: "incident", game, type: "goal", player: reserve.id }, 36_000)).toThrow(/em campo/);
    for (const time of [70_000, 130_000, 190_000]) send({ kind: "advance", game }, time);
    send({ kind: "finish", game }, 190_000);
    expect(scores(state, state.games[0])).toEqual([1, 0]);
    const rows = statistics(state, 200_000);
    const row = (id: string) => rows.find((item) => item.id === id);
    expect(row(striker.id)).toMatchObject({ goals: 1, ms: 120_000 });
    expect(row(wing.id)).toMatchObject({ assists: 1, ms: 20_000 });
    expect(row(reserve.id)).toMatchObject({ yellow: 2, ms: 5_000 });
    expect(row(awayKeeper.id)).toMatchObject({ conceded: 1, saves: 1 });
    expect(row(homeKeeper.id)).toMatchObject({ conceded: 0, ms: 120_000 });
  });
});
