"use client";

import { useActionState, useState } from "react";
import { shareTeamAccess } from "./team-actions";
import type { Team } from "@/domain/tournament/model";
import { parseTeams } from "@/domain/tournament/bulk-import";
import { lowercaseUsername } from "@/domain/tournament/credentials";
import type { Command, TeamRole } from "@/domain/tournament/commands";
import styles from "./tournament.module.css";

export function TeamCredentials({ tournament, teams }: { tournament: string; teams: Team[] }) {
  if (!teams.length) return <p>Cadastre as equipes para gerar os acessos.</p>;
  return <div className={styles.grid}>{teams.map((team) => <details key={team.id} className={styles.tile}>
    <summary>{team.name}</summary>
    <CredentialForm tournament={tournament} team={team.id} role="captain" title="Link de capitão" />
    <CredentialForm tournament={tournament} team={team.id} role="bench" title="Link do time" />
  </details>)}</div>;
}

function CredentialForm({ tournament, team, role, title }: { tournament: string; team: string; role: TeamRole; title: string }) {
  const [result, submit, pending] = useActionState(shareTeamAccess.bind(null, tournament, team, role), {});
  const [copied, setCopied] = useState(false);
  return <form action={submit} className={styles.panel}>
    <h3>{title}</h3>
    <label>Usuário<input name="username" autoComplete="off" autoCapitalize="none" spellCheck={false}
      onInput={(event) => { event.currentTarget.value = lowercaseUsername(event.currentTarget.value); }}
      minLength={3} maxLength={40} placeholder="Ex.: equipe.azul" required /></label>
    <label>PIN de quatro números<input name="password" type="password" inputMode="numeric" autoComplete="new-password"
      pattern="[0-9]{4}" minLength={4} maxLength={4} required /></label>
    <div className={styles.controls}>
      <button disabled={pending}>Gerar link</button>
      <button disabled={pending} name="mode" value="revoke" formNoValidate onClick={(event) => {
        if (!window.confirm("Revogar este acesso e encerrar as sessões abertas?")) event.preventDefault();
      }}>Revogar</button>
    </div>
    {result.path && <>
      <a href={result.path} target="_blank" rel="noreferrer">{title} gerado · Abrir em outra aba</a>
      <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(new URL(result.path!, window.location.origin).href); setCopied(true); }
        catch { setCopied(false); }
      }}>{copied ? "Link copiado" : "Copiar link"}</button>
    </>}
    {result.revoked && <p role="status">Acesso revogado.</p>}
    {result.error && <p role="alert">{result.error}</p>}
  </form>;
}

export function BulkTeams({ existing, slots, rosterSize, pending, run }: {
  existing: Team[]; slots: number; rosterSize: number; pending: boolean; run: (action: Command) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<ReturnType<typeof parseTeams> | null>(null);
  const problems: string[] = [];
  if (preview) {
    if (!preview.length || preview.length > slots) problems.push("Confira a quantidade de equipes disponíveis.");
    const names = new Set(existing.map((team) => team.name.toLowerCase()));
    for (const team of preview) {
      if (team.name.length < 2 || team.name.length > 100 || names.has(team.name.toLowerCase())) problems.push("Confira o nome da equipe " + team.name + ".");
      names.add(team.name.toLowerCase());
      if (!team.players.length || team.players.length > rosterSize || team.players.some((p) => p.name.length < 2 || p.name.length > 100)) {
        problems.push("Confira os atletas de " + team.name + ".");
      }
    }
  }
  return <details className={styles.panel}>
    <summary>Colar lista de equipes</summary>
    <label>Primeira linha do bloco: nome do time. Deixe uma linha em branco entre os times.
      <textarea value={text} maxLength={8000} onChange={(event) => { setText(event.target.value); setPreview(null); }}
        placeholder={"Equipe Azul\n1. João\n2. Pedro\n\nEquipe Verde\n1. Lucas\n2. Gabriel"} />
    </label>
    <button type="button" onClick={() => setPreview(parseTeams(text))}>Ver prévia</button>
    {preview && <>
      <div className={styles.grid}>{preview.map((team, index) => <div className={styles.tile} key={index}>
        <strong>{team.name}</strong><span>{team.players.length} atletas</span>
        <ul>{team.players.map((p, i) => <li key={i}>{p.name}{p.position === "GK" && " · Goleiro"}</li>)}</ul>
      </div>)}</div>
      {problems.length > 0 && <p role="alert">{problems.join(" ")}</p>}
      <button type="button" className={styles.primary} disabled={pending || problems.length > 0} onClick={async () => {
        const teams = preview.map((item) => ({ ...item, id: crypto.randomUUID(), logo: "",
          players: item.players.map((p) => ({ ...p, id: crypto.randomUUID() })) }));
        if (await run({ kind: "bulkTeams", teams })) { setText(""); setPreview(null); }
      }}>Importar equipes</button>
    </>}
  </details>;
}
