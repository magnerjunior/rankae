"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { positions, type FieldPoint, type Position, type TeamPlan } from "@/domain/tournament/model";
import type { Command } from "@/domain/tournament/commands";
import { lowercaseUsername } from "@/domain/tournament/credentials";
import type { TeamView } from "@/server/tournament-team-access";
import { unlockTeamAccess, updateTeamAccess } from "./team-actions";
import { formatClock, TeamName } from "./results";
import styles from "./tournament.module.css";

export function GuestLogin({ link }: { link: string }) {
  const [error, submit, pending] = useActionState(unlockTeamAccess.bind(null, link), "");
  return <main className={styles.page}><form className={styles.panel} action={submit}>
    <h1>Acesso da equipe</h1>
    <label>Usuário<input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
      onInput={(event) => { event.currentTarget.value = lowercaseUsername(event.currentTarget.value); }} required /></label>
    <label>PIN ou senha anterior<input name="password" type="password" autoComplete="current-password" required /></label>
    <button className={styles.primary} disabled={pending}>Entrar</button>
    {error && <p role="alert">{error}</p>}
  </form></main>;
}

type Match = TeamView["games"][number];
type Run = (action: Command) => Promise<boolean>;
const phaseNames = { ready: "Pré-jogo", first: "Primeiro tempo", break: "Intervalo", second: "Segundo tempo", review: "Conferência", done: "Finalizada" };
const coordinates = [[50, 90], [31, 69], [69, 69], [14, 47], [86, 47], [50, 42], [50, 19]];
const defaultPositions: Position[] = ["GK", "ZAG", "ZAG", "LE", "LD", "MC", "CA"];

function formation(ids: string[], preset: number) {
  return Object.fromEntries(ids.map((id, index) => {
    const [x, y] = coordinates[index] ?? [12 + index % 7 * 12, 12 + Math.floor(index / 7) * 15];
    return [id, { x, y: index === 0 ? y : Math.max(6, Math.min(86, y + preset)), position: defaultPositions[index] ?? "" }];
  })) as Record<string, FieldPoint>;
}

function Pitch({ ids, team, points, opponents, setPoints, setOpponents }: {
  ids: string[]; team: TeamView["team"]; points: Record<string, FieldPoint>; opponents: FieldPoint[];
  setPoints: (points: Record<string, FieldPoint>) => void; setOpponents: (points: FieldPoint[]) => void;
}) {
  const board = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState("");
  const selection = picked.startsWith("opponent-") ? Number(picked.slice(9)) : -1;
  const selected = selection >= 0 ? opponents[selection] : points[picked];
  function move(id: string, index: number, point: FieldPoint) {
    if (index >= 0) setOpponents(opponents.map((item, i) => i === index ? point : item));
    else setPoints({ ...points, [id]: point });
  }
  const marker = (id: string, index: number, point: FieldPoint, label: string) =>
    <button key={id} type="button" className={styles.marker} data-opponent={index >= 0}
      style={{ left: point.x + "%", top: point.y + "%" }} aria-label={label} aria-pressed={picked === id}
      onPointerDown={(event) => { setPicked(id); event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId) || !board.current) return;
        const rect = board.current.getBoundingClientRect();
        const clamp = (n: number) => Math.max(5, Math.min(95, Math.round(n)));
        move(id, index, { ...point, x: clamp((event.clientX - rect.left) * 100 / rect.width),
          y: clamp((event.clientY - rect.top) * 100 / rect.height) });
      }}
      onClick={() => setPicked(id)}>{index >= 0 ? "○" : team.players.find((p) => p.id === id)?.name.slice(0, 2).toUpperCase()}</button>;
  return <>
    <div ref={board} className={styles.pitch} aria-label="Quadro tático">
      {ids.map((id) => marker(id, -1, points[id], team.players.find((p) => p.id === id)!.name))}
      {opponents.map((point, index) => marker("opponent-" + index, index, point, "Adversário simulado " + (index + 1)))}
    </div>
    {selected && <div className={styles.grid}>
      <label>Horizontal (%)<input type="number" min={0} max={100} value={selected.x} onChange={(e) =>
        move(picked, selection, { ...selected, x: Math.min(100, Math.max(0, Number(e.target.value))) })} /></label>
      <label>Vertical (%)<input type="number" min={0} max={100} value={selected.y} onChange={(e) =>
        move(picked, selection, { ...selected, y: Math.min(100, Math.max(0, Number(e.target.value))) })} /></label>
      {selection < 0 && <label>Posição<select value={selected.position} onChange={(e) =>
        move(picked, selection, { ...selected, position: e.target.value as Position })}>
        {Object.entries(positions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>}
    </div>}
  </>;
}

function Captain({ view, game, run, pending }: { view: TeamView; game: Match; run: Run; pending: boolean }) {
  const { team, starters } = view;
  const roster = team.players;
  const keepers = roster.filter((item) => item.position === "GK");
  const [initialVersion] = useState(game.lineupVersion);
  const [keeper, setKeeper] = useState(game.players.find((id) => keepers.some((item) => item.id === id)) ?? (keepers.length === 1 ? keepers[0].id : ""));
  const [line, setLine] = useState(game.players.filter((id) => !keepers.some((item) => item.id === id)));
  const [points, setPoints] = useState<Record<string, FieldPoint>>(game.plan?.points ?? {});
  const [simulated, setSimulated] = useState<FieldPoint[]>(game.plan?.opponents ?? []);
  const [priority, setPriority] = useState<string[]>(game.plan?.bench ?? []);
  const ids = [keeper, ...line].filter(Boolean);
  const defaults = formation(ids, 0);
  const field = Object.fromEntries(ids.map((id) => [id, points[id] ?? defaults[id]]));
  const bench = [...new Set([...priority, ...roster.map((item) => item.id)])].filter((id) => !ids.includes(id));
  const prior = view.games.filter((item) => item.order < game.order && item.players.length === starters).at(-1);
  if (game.phase !== "ready") return <section className={styles.panel}><p>Escalação fechada para esta partida.</p></section>;
  return <section className={styles.panel}>
    <h2>Titulares e quadro tático</h2>
    <p>{ids.length}/{starters} titulares, incluindo o goleiro. {game.players.length ? "Há uma escalação salva para esta partida." : ""}</p>
    {prior && <button onClick={() => {
      setKeeper(prior.players.find((id) => keepers.some((item) => item.id === id)) ?? "");
      setLine(prior.players.filter((id) => roster.some((item) => item.id === id && item.position !== "GK")));
      setPoints(prior.plan?.points ?? {});
      setSimulated(prior.plan?.opponents ?? []);
      setPriority(prior.plan?.bench ?? []);
    }}>Usar escalação anterior</button>}
    {keepers.length === 1 ? <p>Goleiro titular · {keepers[0].name}</p> : <label>Goleiro titular<select value={keeper} onChange={(e) => setKeeper(e.target.value)}>
      <option value="">Selecione o goleiro</option>{keepers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>}
    <div className={styles.grid}>{roster.filter((item) => item.position !== "GK").map((item) =>
      <label key={item.id} className={styles.check}><input type="checkbox" checked={line.includes(item.id)}
        disabled={!line.includes(item.id) && line.length >= starters - 1}
        onChange={(event) => setLine(event.target.checked ? [...line, item.id] : line.filter((id) => id !== item.id))} />{item.name}</label>)}</div>
    <div className={styles.controls}>
      {[[0, starters === 7 ? "Equilibrado 2–2–1–1" : "Equilibrado"], [12, "Mais defensivo"], [-10, "Mais ofensivo"]].map(([value, label]) =>
        <button key={value} type="button" onClick={() => setPoints(formation(ids, Number(value)))}>{label}</button>)}
      <button aria-pressed={Boolean(simulated.length)} onClick={() => setSimulated(simulated.length ? [] :
        coordinates.slice(0, Math.min(starters, coordinates.length)).map(([x,y]) => ({ x, y: 100-y, position: "" })))}>Adversário simulado</button>
    </div>
    <Pitch ids={ids} team={team} points={field} opponents={simulated} setPoints={setPoints} setOpponents={setSimulated} />
    {!!bench.length && <>
      <h3>Ordem do banco</h3>
      {bench.map((id, index) => <div key={id} className={styles.controls}>
        <span>{index + 1}. {roster.find((item) => item.id === id)?.name}</span>
        {index > 0 && <button type="button" onClick={() => {
          const next = [...bench]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; setPriority(next);
        }}>Subir {roster.find((item) => item.id === id)?.name}</button>}
      </div>)}
      {!!priority.length && <button type="button" onClick={() => setPriority([])}>Usar ordem do elenco</button>}
    </>}
    <button className={styles.primary} disabled={pending || !keeper || ids.length !== starters} onClick={() => {
      const plan: TeamPlan = { bench: priority.length ? bench : [], opponents: simulated, points: field };
      void run({ kind: "plan", game: game.id, team: team.id, base: initialVersion, players: ids, plan });
    }}>Salvar escalação e tática</button>
  </section>;
}

function Bench({ view, game, run, pending }: { view: TeamView; game: Match; run: Run; pending: boolean }) {
  const [out, setOut] = useState("");
  const roster = view.team.players;
  const canSwap = ["first", "second", "break"].includes(game.phase);
  const field = roster.filter((p) => game.field.includes(p.id));
  const order = [...new Set([...game.bench, ...roster.map((p) => p.id)])];
  const reserves = order.map((id) => roster.find((item) => item.id === id)!)
    .filter((p) => !game.field.includes(p.id) && !game.dismissed.includes(p.id));
  return <section className={styles.panel}>
    <h2>Operação da equipe</h2>
    <p>Em campo: {field.map((p) => p.name).join(", ") || "—"}</p>
    <p>Reservas: {reserves.map((p) => p.name).join(", ") || "—"}</p>
    {canSwap && <form className={styles.grid} onSubmit={async (e) => {
      e.preventDefault();
      if (await run({ kind: "switch", game: game.id, out, in: String(new FormData(e.currentTarget).get("in")) })) setOut("");
    }}>
      <label>Sai<select required value={out} onChange={(e) => setOut(e.target.value)}><option value="">Selecione</option>
        {field.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Entra<select name="in" key={out} required><option value="">Selecione</option>
        {reserves.filter((p) => out && (p.position === "GK") === (field.find((q) => q.id === out)?.position === "GK"))
          .map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <button disabled={pending}>Registrar substituição</button>
    </form>}
    {game.phase !== "done" && game.pendingGoals.map((goal) => <form key={goal.id} className={styles.tile} onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      void run({ kind: "attribution", game: game.id, event: goal.id, player: String(data.get("player")), assist: String(data.get("assist") || "") || undefined });
    }}>
      <h3>Gol com autoria pendente · {goal.reportedAfter ? "Conferência" : formatClock(goal.at)}</h3>
      <label>Autor<select name="player" required defaultValue=""><option value="">Selecione</option>
        {roster.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Assistência<select name="assist" defaultValue=""><option value="">Sem assistência</option>
        {roster.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <button disabled={pending}>Atribuir gol</button>
    </form>)}
  </section>;
}

export function GuestWorkspace({ link, initial }: { link: string; initial: TeamView }) {
  const [view, setView] = useState(initial);
  const [selected, setSelected] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [delta, setDelta] = useState(0);
  const received = useRef(0);
  const busy = useRef(false);
  function accept(next: TeamView) {
    received.current = performance.now();
    setDelta(0);
    setView((old) => next.revision >= old.revision ? next : old);
  }
  useEffect(() => {
    received.current = performance.now();
    const controller = new AbortController();
    const tick = window.setInterval(() => setDelta(performance.now() - received.current), 250);
    const refresh = window.setInterval(async () => {
      if (document.hidden || busy.current) return;
      try {
        const response = await fetch("/torneio/equipe/" + link + "/snapshot", { cache: "no-store", signal: controller.signal });
        if (response.status === 401) setRevoked(true);
        if (response.ok && !busy.current) accept(await response.json());
      } catch { /* The current score and clock remain available during reconnection. */ }
    }, initial.role === "bench" ? 2500 : 6000);
    return () => { controller.abort(); clearInterval(tick); clearInterval(refresh); };
  }, [link, initial.role]);
  const game = view.games.find((item) => item.id === selected) ?? view.games.find((item) =>
    item.phase !== "ready" && item.phase !== "done") ?? view.games.find((item) => item.phase === "ready") ?? view.games.at(-1);
  async function run(action: Command) {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    setNotice("");
    try {
      const result = await updateTeamAccess(link, view.revision, crypto.randomUUID(), action);
      if (result.view) accept(result.view);
      setNotice(result.error ?? "Alteração salva.");
      return !result.error;
    } catch {
      setNotice("Falha de conexão. Confira a partida antes de tentar novamente.");
      return false;
    } finally { busy.current = false; setPending(false); }
  }
  if (revoked) return <main className={styles.page}><p>Acesso expirado ou revogado.</p><a href={"/torneio/equipe/" + link}>Voltar ao acesso</a></main>;
  const period = game?.phase === "first" ? "first" : game?.phase === "break" ? "interval" : "second";
  const time = game ? game.timing[period] * 60_000 - game.elapsed - (game.started === null ? 0 : Math.max(0, view.now + delta - game.started)) : 0;
  return <main className={styles.page}>
    <header className={styles.hero}><h1><TeamName team={view.team} /></h1><p>{view.name} · {view.role === "captain" ? "Capitão" : "Equipe"}</p></header>
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {game ? <>
      <nav className={styles.controls} aria-label="Partidas da equipe">{view.games.map((item) =>
        <button key={item.id} aria-pressed={game.id === item.id} onClick={() => setSelected(item.id)}>{item.name}</button>)}</nav>
      <section className={styles.panel}>
        <h2>{game.name}</h2>
        <p>{phaseNames[game.phase]}{["first", "second"].includes(game.phase) && game.started === null ? " · Pausado" : ""}</p>
        {["first", "second", "break"].includes(game.phase) && <strong>{formatClock(Math.ceil(time / 1000) * 1000)}</strong>}
        <p>{view.team.name} {game.score} × {game.opponentScore} {game.opponent ?? "A definir"}</p>
      </section>
      {view.role === "captain" ? <Captain key={game.id + ":" + (game.lineupVersion ?? "")} view={view} game={game} pending={pending} run={run} /> :
        <Bench key={game.id} view={view} game={game} pending={pending} run={run} />}
    </> : <p>A próxima partida aparecerá aqui quando o chaveamento definir a equipe.</p>}
  </main>;
}
