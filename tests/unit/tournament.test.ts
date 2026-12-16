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
