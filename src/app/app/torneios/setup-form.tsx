"use client";

import { useActionState, useRef } from "react";
import { createTournament, linkExistingTournament, unlockTournament } from "./actions";
import type { TournamentListEntry } from "@/data/supabase/tournament-repository";
import type { Tournament } from "@/domain/tournament/model";
import styles from "./tournament.module.css";

export function TournamentFields({ initial }: { initial?: Tournament }) {
  return <>
    <label>Nome do torneio<input name="name" required minLength={2} maxLength={100} defaultValue={initial?.name} placeholder="Ex.: Copa de quarta" /></label>
    <div className={styles.grid}>
      <label>Equipes<input type="number" name="teamCount" min={2} max={16} defaultValue={initial?.teamCount ?? 4} required /></label>
      <label>Limite de atletas no elenco<input type="number" name="rosterSize" min={1} max={30} defaultValue={initial?.rosterSize ?? 8} required /></label>
      <label>Titulares por equipe<input type="number" name="starters" min={1} max={30} defaultValue={initial?.starters ?? 5} required /></label>
      <label>Primeiro tempo (min)<input type="number" name="first" min={1} max={120} defaultValue={initial?.first ?? 15} required /></label>
      <label>Intervalo (min)<input type="number" name="interval" min={0} max={60} defaultValue={initial?.interval ?? 5} required /></label>
      <label>Segundo tempo (min)<input type="number" name="second" min={1} max={120} defaultValue={initial?.second ?? 15} required /></label>
    </div>
    <p>O goleiro está incluído na quantidade de titulares.</p>
  </>;
}

export function NewTournament({ rankaId }: { rankaId: string }) {
  const [error, action, pending] = useActionState(createTournament.bind(null, rankaId), "");
  const id = useRef<string | null>(null);
  return <form action={(data) => {
    id.current ??= crypto.randomUUID();
    data.set("id", id.current);
    action(data);
  }} className={styles.panel}>
    <h2>Novo torneio</h2>
    <TournamentFields />
    <button disabled={pending}>Criar torneio</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

export function LinkExistingTournament({ rankaId, rankaName, tournaments }: {
  rankaId: string; rankaName: string; tournaments: TournamentListEntry[];
}) {
  const [error, action, pending] = useActionState(linkExistingTournament.bind(null, rankaId), "");
  return <form action={action} className={styles.panel}>
    <h2>Vincular torneio existente</h2>
    <label>Torneio sem ranka<select name="tournamentId" defaultValue="" required>
      <option value="" disabled>Selecione</option>
      {tournaments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <button disabled={pending}>Vincular a {rankaName}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

export function TournamentPin({ link }: { link: string }) {
  const [error, action, pending] = useActionState(unlockTournament.bind(null, link), "");
  return <form action={action} className={styles.panel}>
    <h2>Acesso à mesa</h2>
    <label>PIN de quatro números<input name="pin" inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} required /></label>
    <button disabled={pending}>Abrir controle das partidas</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}
