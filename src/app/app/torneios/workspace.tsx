"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { TournamentSnapshot } from "@/data/supabase/tournament-repository";
import type { Command } from "@/domain/tournament/commands";
import { shareTournament, updateTournament } from "./actions";
import { TournamentFields } from "./setup-form";
import { BulkTeams, TeamCredentials } from "./team-setup-tools";
import { TournamentGuides } from "./guide-copy";
import { ManualDraw, TeamEditor } from "./team-editor";
import { MatchControl } from "./match-control";
import { PublicGames, Results, TeamName } from "./results";
import styles from "./tournament.module.css";

export function TournamentWorkspace({ initial, link, rankaId, serverNow }: { initial: TournamentSnapshot; link?: string; rankaId?: string; serverNow: number }) {
  const router = useRouter();
  const [updated, setUpdated] = useState<{ snapshot: TournamentSnapshot; now: number } | null>(null);
  const [section, setSection] = useState(link || initial.state.games.length ? "games" : "teams");
  const [selectedGame, setSelectedGame] = useState("");
  const [editing, setEditing] = useState<string>();
  const [manual, setManual] = useState(false);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [share, setShare] = useState<{ url: string; pin: string }>();
  const locked = useRef(false);
  const retry = useRef<{ revision: number; input: string; key: string } | null>(null);
  const local = updated && updated.snapshot.revision >= initial.revision ? updated : null;
  const snapshot = local?.snapshot ?? initial;
  const authoritativeNow = Math.max(serverNow, local?.now ?? 0);
  const [offset, setOffset] = useState(0);
  const [viewTime, setViewTime] = useState(serverNow);
  useEffect(() => {
    const clientTime = Date.now();
    requestAnimationFrame(() => {
      setOffset(authoritativeNow - clientTime);
      setViewTime(authoritativeNow);
    });
  }, [authoritativeNow]);
  const { id, state, revision } = snapshot;
  const started = state.games.some((game) => game.phase !== "ready");
  const ordered = [...state.games].sort((a, b) => a.order - b.order);
  const current = ordered.find((game) => game.id === selectedGame) ?? ordered.find((game) => game.phase !== "done") ?? ordered.at(-1);
  const publicPath = "/torneio/" + id;
  const Container = link ? "main" : "section";

  useEffect(() => {
    if (section !== "games") return;
    const interval = window.setInterval(() => {
      if (!document.hidden && !locked.current && !document.activeElement?.matches("input, select, textarea")) router.refresh();
    }, 4000);
    return () => window.clearInterval(interval);
  }, [router, section]);

  async function run(action: Command) {
    if (locked.current) return false;
    locked.current = true;
    setPending(true);
    setNotice("");
    const input = JSON.stringify(action);
    const operation = retry.current?.revision === revision && retry.current.input === input ? retry.current.key : crypto.randomUUID();
    retry.current = { revision, input, key: operation };
    try {
      const result = await updateTournament({ id: link ?? id, delegated: Boolean(link) }, revision, operation, action);
      if (result.snapshot) setUpdated({ snapshot: result.snapshot, now: result.now ?? authoritativeNow });
      if (result.error) {
        setNotice(result.error);
        return false;
      }
      retry.current = null;
      return true;
    } catch {
      setNotice("Conexão indisponível. Tente novamente para confirmar a gravação.");
      return false;
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  async function configureShare(revoke: boolean) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    try {
      const result = await shareTournament(id, revoke);
      if (result.error) setNotice(result.error);
      else if (result.path && result.pin) setShare({ url: new URL(result.path, window.location.origin).href, pin: result.pin });
      else { setShare(undefined); setNotice("Link de operação revogado."); }
    } catch {
      setNotice("Não foi possível confirmar a alteração do link.");
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  return <Container className={styles.page}>
    {!link && rankaId && <Link href={`/app/rankas/${rankaId}/torneios`}>← Torneios do ranka</Link>}
    <header className={styles.hero}><h1>{state.name}</h1>
      <p>{state.teamCount} equipes · Mata-mata · {state.first} + {state.second} min · Intervalo de {state.interval} min</p>
    </header>
    <nav className={styles.nav} aria-label="Torneio">
      {(!link ? [["teams", "Equipes"], ["games", "Partidas"], ["stats", "Estatísticas"], ["settings", "Configurações"], ["share", "Compartilhar"]]
        : [["games", "Partidas"], ["stats", "Estatísticas"]]).map(([value, label]) =>
        <button type="button" key={value} aria-pressed={section === value} onClick={() => {
          setSection(value);
          setViewTime(Date.now() + offset);
        }}>{label}</button>)}
      <button type="button" disabled={pending} onClick={() => router.refresh()}>Atualizar</button>
    </nav>
    {notice && <p role="alert" className={styles.notice}>{notice}</p>}
    {section === "settings" && !link && (
      <form key={revision} className={styles.panel} onSubmit={async (event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const settings = {
          name: String(fields.get("name")), teamCount: Number(fields.get("teamCount")),
          rosterSize: Number(fields.get("rosterSize")), starters: Number(fields.get("starters")),
          first: Number(fields.get("first")), interval: Number(fields.get("interval")), second: Number(fields.get("second")),
        };
        if (state.games.length && settings.teamCount !== state.teamCount
          && !window.confirm("A nova quantidade de equipes exige montar o chaveamento novamente. Continuar?")) return;
        if (state.games.some((game) => Object.keys(game.lineups).length) && settings.teamCount === state.teamCount
          && settings.starters !== state.starters && !window.confirm("O novo número de titulares exige refazer as escalações. Continuar?")) return;
        if (await run({ kind: "settings", settings })) setNotice("Configurações salvas.");
      }}>
        <h2>Configurações do torneio</h2>
        {started ? <p>As configurações gerais fecham após o início do primeiro jogo. Você ainda pode ajustar os tempos de cada partida que estiver no pré-jogo.</p> :
          <>
            <TournamentFields initial={state} />
            <p>Os tempos gerais valem para partidas que usam a duração padrão do torneio.</p>
            <button className={styles.primary} disabled={pending}>Salvar configurações</button>
          </>}
      </form>
    )}
    {section === "teams" && !link && <>
      <section className={styles.panel}><h2>Equipes ({state.teams.length}/{state.teamCount})</h2>
        <div className={styles.grid}>{state.teams.map((team) => <div className={styles.tile} key={team.id}>
          <strong><TeamName team={team} /></strong>
          <span>{team.players.length} atletas</span>
          {!started && <>
            <button disabled={pending} onClick={() => setEditing(team.id)}>Editar elenco</button>
            <button disabled={pending} onClick={async () => {
              const consequence = state.games.length ? " O chaveamento precisará ser montado novamente." : "";
              if (window.confirm(`Remover ${team.name} e seu elenco?${consequence}`) && await run({ kind: "removeTeam", team: team.id })) {
                setEditing(undefined);
                setSelectedGame("");
              }
            }}>Remover equipe</button>
          </>}
        </div>)}</div>
        {!started && state.teams.length < state.teamCount && <button className={styles.primary} onClick={() => setEditing("new")}>Adicionar equipe</button>}
      </section>
      {editing && !started && <TeamEditor key={editing} team={state.teams.find((team) => team.id === editing)}
        count={state.rosterSize} run={run} pending={pending} close={() => setEditing(undefined)} />}
      {!started && state.teams.length < state.teamCount &&
        <BulkTeams existing={state.teams} slots={state.teamCount - state.teams.length} rosterSize={state.rosterSize} pending={pending} run={run} />}
    </>}
    {section === "games" && <>
      {!link && !started && <section className={styles.panel}><h2>Chaveamento</h2>
        {state.teams.length < state.teamCount ? <p>Cadastre as {state.teamCount} equipes para montar os jogos.</p> :
          <>
            <div className={styles.controls}>
              <button disabled={pending} onClick={() => {
                if (!state.games.length || window.confirm("Substituir o chaveamento e as escalações salvas?")) {
                  void run({ kind: "bracket", teams: state.teams.map((team) => team.id), manual: false });
                }
              }}>Sortear confrontos</button>
              <button onClick={() => setManual(!manual)} aria-pressed={manual}>Definir manualmente</button>
            </div>
            {manual && <ManualDraw key={state.teams.map((team) => team.id).join(",")} teams={state.teams} pending={pending} run={async (action) => {
              if (state.games.length && !window.confirm("Substituir o chaveamento e as escalações salvas?")) return false;
              const saved = await run(action);
              if (saved) setManual(false);
              return saved;
            }} />}
          </>}
      </section>}
      {current && <>
        <section className={styles.panel}><h2>Ordem dos jogos</h2>
          <div className={styles.controls}>{ordered.map((game) => <button key={game.id} aria-pressed={game.id === current.id} onClick={() => setSelectedGame(game.id)}>
            {game.order}. {game.name}{game.phase === "done" && " · Finalizada"}
          </button>)}</div>
          {!link && current.phase === "ready" && <label>Posição de {current.name}<select value={current.order} disabled={pending} onChange={(event) =>
            void run({ kind: "order", game: current.id, order: Number(event.target.value) })}>
            {ordered.filter((game) => game.phase === "ready").map((game) => <option key={game.id} value={game.order}>{game.order}</option>)}
          </select></label>}
        </section>
        <MatchControl key={current.id} game={current} state={state} now={viewTime} offset={offset} run={run} pending={pending} canConfigure={!link} />
        <PublicGames state={state} />
      </>}
    </>}
    {section === "stats" && <>
      <Results state={state} now={viewTime} />
      {!link && !!state.games.length && state.games.every((game) => game.phase === "done") &&
        <form className={styles.panel} onSubmit={(event) => {
          event.preventDefault();
          const id = String(new FormData(event.currentTarget).get("keeper") || "");
          void run({ kind: "keeperAward", player: id || null });
        }}>
          <h3>Premiação do goleiro</h3>
          <label>Melhor goleiro<select name="keeper" defaultValue={state.keeperAward ?? ""}>
            <option value="">Usar o critério por tempo em campo</option>
            {state.teams.flatMap((team) => team.players.filter((p) => p.position === "GK").map((p) =>
              <option key={p.id} value={p.id}>{p.name} · {team.name}</option>))}
          </select></label>
          <button disabled={pending}>Salvar premiação</button>
        </form>}
    </>}
    {section === "share" && !link && <>
      <TournamentGuides name={state.name} starters={state.starters} />
      <section className={styles.panel}><h2>Acessos das equipes</h2>
        <p>O capitão prepara a escalação e a tática. O acesso do time acompanha a partida, registra trocas e informa quem fez os gols marcados pela mesa.</p>
        <p>Gerar outro link para a mesma função encerra o acesso anterior.</p>
        <TeamCredentials tournament={id} teams={state.teams} />
      </section>
      <section className={styles.panel}><h2>Resultados públicos</h2>
        <p>O link exibe nomes esportivos e estatísticas das partidas confirmadas. Compartilhe com os participantes cientes da publicação.</p>
        <button disabled={pending} onClick={() => void run({ kind: "publish", value: !state.published })}>
          {state.published ? "Retirar publicação" : "Publicar resultados"}
        </button>
        {state.published && <Link href={publicPath} target="_blank" rel="noreferrer">Abrir página pública</Link>}
        {state.published && <button onClick={() => void navigator.clipboard.writeText(new URL(publicPath, window.location.origin).href)
          .then(() => setNotice("Link público copiado.")).catch(() => setNotice("Abra a página pública para copiar o endereço."))}>Copiar link público</button>}
      </section>
      <section className={styles.panel}><h2>Acesso para operar as partidas</h2>
        <p>O link e o PIN liberam a mesa por até 24 horas. Gerar outro link encerra os acessos anteriores.</p>
        <div className={styles.controls}>
          <button disabled={pending} className={styles.primary} onClick={() => void configureShare(false)}>Gerar link e PIN</button>
          <button disabled={pending} onClick={() => {
            if (window.confirm("Encerrar o acesso dos dispositivos convidados?")) void configureShare(true);
          }}>Revogar link</button>
        </div>
        {share && <>
          <label>Link da mesa<input value={share.url} readOnly onFocus={(event) => event.target.select()} /></label>
          <label>PIN<input value={share.pin} readOnly onFocus={(event) => event.target.select()} /></label>
        </>}
      </section>
    </>}
  </Container>;
}
