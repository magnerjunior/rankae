import { defensiveAwards, participants, scores, statistics, type Team, type Tournament } from "@/domain/tournament/model";
import styles from "./tournament.module.css";

export function TeamName({ team, placeholder }: { team?: Team; placeholder?: string }) {
  return <span className={styles.teamName}>
    {/* eslint-disable-next-line @next/next/no-img-element -- Escudos já são convertidos e limitados no editor. */}
    {team?.logo && <img src={team.logo} alt="" width={36} height={36} />}
    {team?.name ?? placeholder ?? "A definir"}
  </span>;
}

export function Results({ state, now }: { state: Tournament; now: number }) {
  const rows = statistics(state, now);
  const finished = !!state.games.length && state.games.every((game) => game.phase === "done");
  const { bestDefense, bestKeepers } = defensiveAwards(state);
  const highScore = Math.max(0, ...rows.map((row) => row.goals));
  const topScorers = highScore ? rows.filter((row) => row.goals === highScore) : [];
  const summary = [
    { title: "Assistências", values: rows.map((row) => ({ name: row.name, value: row.assists })), lowest: false },
    { title: "Participações em gols", values: rows.map((row) => ({ name: row.name, value: row.goals + row.assists })), lowest: false },
    { title: "Mais tempo em campo", values: rows.map((row) => ({ name: row.name, value: Math.floor(row.ms / 1000) })), lowest: false },
  ];
  const final = state.games.find((item) => item.name === "Final");
  const third = state.games.find((item) => item.name === "Disputa de terceiro lugar");
  const team = (id?: string) => state.teams.find((item) => item.id === id);
  return <section className={styles.panel}>
    <h2>Resultados e estatísticas</h2>
    {final?.winner && <div className={styles.grid}>
      <div>Campeão <strong><TeamName team={team(final.winner)} /></strong></div>
      <div>Vice-campeão <strong><TeamName team={team(participants(state, final).find((id) => id !== final.winner))} /></strong></div>
      {third?.winner && <div>Terceiro lugar <strong><TeamName team={team(third.winner)} /></strong></div>}
    </div>}
    <div className={styles.grid}>
      <div className={styles.tile}><h3>{finished ? "Premiação de artilharia" : "Artilharia"}</h3>
        <strong>{topScorers.map((row) => row.name).join(", ") || "—"}</strong>
        {highScore > 0 && <span>{highScore} gol(s)</span>}
      </div>
    </div>
    {finished && <div className={styles.grid}>
      <div className={styles.tile}><h3>Melhor goleiro</h3>
        <strong>{bestKeepers.map((row) => row.name).join(", ") || "Aguardando definição"}</strong>
        <span>{state.keeperAward ? "Escolha da organização" : "Menor taxa de gols sofridos por tempo em campo, com minutagem mínima e registros completos."}</span>
      </div>
      <div className={styles.tile}><h3>Defesa menos vazada</h3>
        {bestDefense.map((team) => <p key={team.id}><strong>{team.name}</strong> · {team.conceded} gols sofridos em {team.games} jogo(s)
          {" · "}{(team.conceded / team.games).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} por jogo</p>)}
      </div>
    </div>}
    <div className={styles.grid}>
      {summary.map(({ title, values, lowest }) => {
        const eligible = values.filter((item) => lowest || item.value > 0);
        const best = (lowest ? Math.min : Math.max)(...eligible.map((item) => item.value));
        const leaders = eligible.filter((item) => item.value === best);
        return <div className={styles.tile} key={title}><span>{title}</span>
          <strong>{leaders.map((item) => item.name).join(", ") || "—"}</strong>
        </div>;
      })}
    </div>
    {!!rows.length && <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Estatísticas de todos os atletas">
      <table><thead><tr>{["Atleta", "Equipe", "Gols", "Assist.", "G+A", "Def. pênalti", "Sofridos (GK)", "Amarelos", "Vermelhos", "Tempo"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}><th scope="row">{row.name}</th><td>{row.team}</td><td>{row.goals}</td><td>{row.assists}</td>
          <td>{row.goals + row.assists}</td><td>{row.saves}</td><td>{row.position === "GK" ? row.conceded : "—"}</td>
          <td>{row.yellow}</td><td>{row.red}</td><td>{formatClock(row.ms)}</td></tr>)}</tbody>
      </table>
    </div>}
  </section>;
}

export function formatClock(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}

export function PublicGames({ state }: { state: Tournament }) {
  return <section className={styles.panel}><h2>Partidas</h2><div className={styles.grid}>
    {[...state.games].sort((a, b) => a.order - b.order).map((game) => {
      const [home, away] = participants(state, game);
      return <div className={styles.tile} key={game.id}><strong>{game.order}. {game.name}</strong>
        <TeamName team={state.teams.find((team) => team.id === home)} />
        <span>{game.phase === "done" ? scores(state, game).join(" × ") : "×"}</span>
        <TeamName team={state.teams.find((team) => team.id === away)} />
        {game.phase === "done" && <span>Vencedor: {state.teams.find((team) => team.id === game.winner)?.name}</span>}
      </div>;
    })}
  </div></section>;
}
