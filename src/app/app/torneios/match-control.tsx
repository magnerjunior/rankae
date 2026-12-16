"use client";

import { useEffect, useState } from "react";
import { duration, elapsed, participants, positions, scores, type Game, type Incident, type Team, type Tournament } from "@/domain/tournament/model";
import type { Command } from "@/domain/tournament/commands";
import { formatClock, TeamName } from "./results";
import styles from "./tournament.module.css";

type Run = (action: Command) => Promise<boolean>;
const phases = { ready: "Pré-jogo", first: "Primeiro tempo", break: "Intervalo", second: "Segundo tempo", review: "Conferir resultado", done: "Finalizada" };
const labels = { goal: "Gol", penalty: "Pênalti", yellow: "Amarelo", red: "Vermelho" };
const outcomes = { goal: "Convertido", saved: "Defendido", missed: "Perdido" };

function Clock({ state, game, now, offset }: { state: Tournament; game: Game; now: number; offset: number }) {
  const [currentTime, setCurrentTime] = useState<number>();
  const running = game.started !== null;
  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => setCurrentTime(Date.now() + offset), 200);
    return () => window.clearInterval(interval);
  }, [running, offset]);
  return <strong>{formatClock(Math.ceil((duration(state, game) - elapsed(state, game, Math.max(now, currentTime ?? 0))) / 1000) * 1000)}</strong>;
}

function Lineup({ team, game, required, run, pending }: { team: Team; game: Game; required: number; run: Run; pending: boolean }) {
  const [selection, setSelection] = useState(game.lineups[team.id] ?? []);
  return <form className={styles.tile} onSubmit={(event) => {
    event.preventDefault(); void run({ kind: "lineup", game: game.id, team: team.id, players: selection });
  }}>
    <strong><TeamName team={team} /></strong>
    <p>{selection.length}/{required} titulares · {game.lineups[team.id] ? "Escalação salva" : "Selecione os titulares"}</p>
    {team.players.map((player) => <label key={player.id} className={styles.check}>
      <input type="checkbox" checked={selection.includes(player.id)} onChange={(event) => setSelection(event.target.checked
        ? [...selection, player.id] : selection.filter((id) => id !== player.id))} />
      {player.name} {(game.plans?.[team.id]?.points[player.id]?.position || player.position)
        && "· " + positions[game.plans?.[team.id]?.points[player.id]?.position || player.position]}
    </label>)}
    <button disabled={pending || selection.length !== required}>Salvar escalação</button>
  </form>;
}

function MatchEvents({ game, teams, run, pending }: { game: Game; teams: Team[]; run: Run; pending: boolean }) {
  const [type, setType] = useState<Incident["kind"] | null>(null);
  const [player, setPlayer] = useState("");
  const [outcome, setOutcome] = useState<Incident["outcome"]>("goal");
  const field = teams.flatMap((team) => team.players.filter((item) => game.stints.some((stint) => stint.player === item.id && stint.until === null))
    .map((item) => ({ ...item, team: team.id, label: item.name + " · " + team.name })));
  const displayName = (id?: string) => teams.flatMap((team) => team.players).find((item) => item.id === id)?.name;
  const pendingCount = game.events.filter((event) => !event.cancelled && !event.player && event.kind === "goal").length;
  return <section className={styles.panel}>
    <h3>Eventos da partida</h3>
    {game.phase !== "done" && <>
      <div className={styles.controls}>{teams.map((team) =>
        <button className={styles.primary} key={team.id} disabled={pending}
          onClick={() => void run({ kind: "quickGoal", game: game.id, team: team.id })}>+ Gol · {team.name}</button>)}</div>
      {pendingCount > 0 && <p role="status">Gols com autoria pendente: {pendingCount}</p>}
    </>}
    {game.phase !== "done" && <div className={styles.controls}>{(Object.keys(labels) as Incident["kind"][]).map((key) =>
      <button key={key} aria-pressed={type === key} onClick={() => { setType(type === key ? null : key); setPlayer(""); }}>
        {key === "yellow" || key === "red" ? "Cartão " : ""}{labels[key]}
      </button>)}</div>}
    {type && game.phase !== "done" && <form className={styles.grid} onSubmit={async (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      if (await run({ kind: "incident", game: game.id, type, player,
        assist: String(data.get("assist") ?? "") || undefined, outcome: type === "penalty" ? outcome : undefined })) setType(null);
    }}>
      <label>{type === "penalty" ? "Batedor" : "Atleta em campo"}<select required value={player} onChange={(event) => setPlayer(event.target.value)}>
        <option value="">Selecione</option>{field.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select></label>
      {type === "goal" && <label>Assistência<select key={player} name="assist"><option value="">Sem assistência</option>
        {field.filter((item) => item.id !== player && item.team === field.find((item) => item.id === player)?.team)
          .map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {type === "penalty" && <label>Resultado<select value={outcome} onChange={(event) => setOutcome(event.target.value as Incident["outcome"])}>
        {Object.entries(outcomes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>}
      {type === "penalty" && outcome === "saved" && player && <p>Defesa de {field.find((item) => item.position === "GK"
        && item.team !== field.find((candidate) => candidate.id === player)?.team)?.name ?? "goleiro indisponível"}</p>}
      <button className={styles.primary} disabled={pending}>Registrar {labels[type].toLowerCase()}</button>
    </form>}
    {!game.events.some((item) => !item.cancelled) && <p>Nenhum evento registrado.</p>}
    {game.events.filter((item) => !item.cancelled).slice().reverse().map((item) => <div className={styles.controls} key={item.id}>
      <span>{item.reportedAfter ? "Conferência" : formatClock(item.at)} · {labels[item.kind]} · {displayName(item.player) ??
        (teams.find((team) => team.id === item.team)?.name ?? "") + " · Autoria pendente"}
        {item.dismissed && " · Expulsão"}
        {item.outcome && " · " + outcomes[item.outcome]}
        {item.assist && " · Assistência de " + displayName(item.assist)}
        {item.outcome === "saved" && item.keeper && " por " + displayName(item.keeper)}</span>
      {game.phase !== "done" && <button disabled={pending} onClick={() => {
        if (window.confirm("Corrigir este evento?")) void run({ kind: "undo", game: game.id, event: item.id });
      }}>Corrigir</button>}
      {game.phase !== "done" && (item.kind === "goal" || item.outcome === "goal") && <details>
        <summary>Autor e assistência</summary>
        <GoalAttribution game={game.id} event={item} team={teams.find((team) => team.id === item.team ||
          team.players.some((player) => player.id === item.player))} run={run} pending={pending} />
      </details>}
    </div>)}
  </section>;
}

function GoalAttribution({ game, event, team, run, pending }: {
  game: string; event: Incident; team?: Team; run: Run; pending: boolean;
}) {
  if (!team) return null;
  return <form className={styles.grid} onSubmit={(submission) => {
    submission.preventDefault();
    const data = new FormData(submission.currentTarget);
    void run({ kind: "attribution", game, event: event.id, player: String(data.get("player")),
      assist: String(data.get("assist") || "") || undefined });
  }}>
    <label>Autor<select name="player" required defaultValue={event.player}><option value="">Selecione</option>
      {team.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label>Assistência<select name="assist" defaultValue={event.assist ?? ""}><option value="">Sem assistência</option>
      {team.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <button disabled={pending}>Salvar autoria</button>
  </form>;
}

function Subs({ team, game, run, pending }: { team: Team; game: Game; run: Run; pending: boolean }) {
  const [out, setOut] = useState("");
  const field = team.players.filter((item) => game.stints.some((stint) => stint.player === item.id && stint.until === null));
  const order = [...new Set([...(game.plans?.[team.id]?.bench ?? []), ...team.players.map((item) => item.id)])];
  const bench = order.map((id) => team.players.find((item) => item.id === id)!).filter((item) =>
    !field.includes(item) && !game.events.some((event) => event.player === item.id && event.dismissed && !event.cancelled));
  return <form className={styles.tile} onSubmit={async (event) => {
    event.preventDefault();
    const replacement = String(new FormData(event.currentTarget).get("replacement") ?? "");
    if (await run({ kind: "switch", game: game.id, out, in: replacement })) setOut("");
  }}>
    <strong><TeamName team={team} /></strong>
    <p>Em campo: {field.map((item) => item.name).join(", ") || "—"}</p>
    <p>Reservas: {bench.map((item) => item.name).join(", ") || "—"}</p>
    <label>Sai<select value={out} onChange={(event) => setOut(event.target.value)} required>
      <option value="">Selecione</option>{field.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <label>Entra<select key={out} name="replacement" required><option value="">Selecione</option>
      {bench.filter((item) => out && (item.position === "GK") === (field.find((player) => player.id === out)?.position === "GK"))
        .map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <button disabled={pending}>Confirmar substituição</button>
  </form>;
}

export function MatchControl({ game, state, now, offset, pending, run, canConfigure }: {
  game: Game; state: Tournament; now: number; offset: number; pending: boolean; run: Run; canConfigure: boolean;
}) {
  const teams = participants(state, game).map((id) => state.teams.find((team) => team.id === id));
  const known = teams.filter((team): team is Team => Boolean(team));
  const score = scores(state, game);
  const next = [...state.games].sort((a, b) => a.order - b.order).find((item) => item.phase !== "done");
  const timed = game.phase === "first" || game.phase === "second" || game.phase === "break";
  const timing = game.timing ?? state;
  return <>
    <section className={styles.panel}>
      <h2>{game.name}</h2>
      <div className={styles.score + " " + styles.tile}>
        <span>{phases[game.phase]}{timed && game.started === null && " · Pausado"}</span>
        {timed && <Clock state={state} game={game} now={now} offset={offset} />}
        <div className={styles.controls}><TeamName team={teams[0]} /><b>{score.join(" × ")}</b><TeamName team={teams[1]} /></div>
        {game.phase === "done" && <span>Vencedor: {known.find((team) => team.id === game.winner)?.name}</span>}
      </div>
      {game.phase === "ready" && <>
        <p>{timing.first} + {timing.second} min de jogo · Intervalo de {timing.interval} min</p>
        {canConfigure && <details>
          <summary>Ajustar tempos desta partida</summary>
          <form className={styles.grid} onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            void run({ kind: "timing", game: game.id, timing: {
              first: Number(fields.get("first")), interval: Number(fields.get("interval")), second: Number(fields.get("second")),
            } });
          }}>
            <label>Primeiro tempo (min)<input type="number" name="first" min={1} max={120} defaultValue={timing.first} required /></label>
            <label>Intervalo (min)<input type="number" name="interval" min={0} max={60} defaultValue={timing.interval} required /></label>
            <label>Segundo tempo (min)<input type="number" name="second" min={1} max={120} defaultValue={timing.second} required /></label>
            <button disabled={pending}>Salvar tempos</button>
          </form>
        </details>}
        <div className={styles.grid}>{known.map((team) => <Lineup key={team.id + "-" + (game.lineups[team.id] ?? []).join(",")}
          team={team} game={game} required={state.starters} pending={pending} run={run} />)}</div>
        {known.length < 2 && <p>Aguardando os jogos anteriores.</p>}
        {next?.id === game.id && known.length === 2 && known.every((team) => game.lineups[team.id]) &&
          <button className={styles.primary} disabled={pending} onClick={() => void run({ kind: "start", game: game.id })}>Iniciar partida</button>}
      </>}
      {timed && <div className={styles.controls}>
        {game.phase !== "break" && <button disabled={pending} onClick={() => void run({ kind: game.started === null ? "resume" : "pause", game: game.id })}>
          {game.started === null ? "Retomar" : "Pausar"}</button>}
        <button className={styles.primary} disabled={pending} onClick={() => {
          if (window.confirm("Avançar para a próxima etapa da partida?")) void run({ kind: "advance", game: game.id });
        }}>{game.phase === "first" ? "Ir para intervalo" : game.phase === "break" ? "Iniciar segundo tempo" : "Encerrar segundo tempo"}</button>
        {game.phase !== "second" && <button disabled={pending} onClick={() => {
          if (window.confirm("Encerrar a partida agora e conferir o resultado?")) void run({ kind: "end", game: game.id });
        }}>Encerrar partida</button>}
      </div>}
      {game.phase === "review" && <form className={styles.controls} onSubmit={(event) => {
        event.preventDefault();
        const winner = String(new FormData(event.currentTarget).get("winner") ?? "");
        if (window.confirm("Confirmar o resultado e avançar no chaveamento?")) void run({ kind: "finish", game: game.id, winner: winner || undefined });
      }}>
        <p>Confira o placar e os gols abaixo. Você pode registrar gols faltantes antes de confirmar.</p>
        {score[0] === score[1] && <label>Vencedor do desempate<select name="winner" required><option value="">Selecione</option>
          {known.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>}
        <button className={styles.primary} disabled={pending}>Confirmar resultado</button>
      </form>}
    </section>
    {game.phase !== "ready" && <MatchEvents game={game} teams={known} pending={pending} run={run} />}
    {timed && <section className={styles.panel}><h3>Substituições</h3>
      <div className={styles.grid}>{known.map((team) => <Subs key={team.id} team={team} game={game} pending={pending} run={run} />)}</div>
    </section>}
  </>;
}
