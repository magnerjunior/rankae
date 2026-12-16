"use client";

import { useActionState, useRef } from "react";
import { createTournament, unlockTournament } from "./actions";
import styles from "./tournament.module.css";

export function NewTournament() {
  const [error, action, pending] = useActionState(createTournament, "");
  const id = useRef<string | null>(null);
  return <form action={(data) => {
    id.current ??= crypto.randomUUID();
    data.set("id", id.current);
    action(data);
  }} className={styles.panel}>
    <h2>Novo torneio</h2>
    <label>Nome do torneio<input name="name" required minLength={2} maxLength={100} placeholder="Ex.: Copa de quarta" /></label>
    <div className={styles.grid}>
      <label>Equipes<input type="number" name="teamCount" min={2} max={16} defaultValue={4} required /></label>
      <label>Atletas por elenco<input type="number" name="rosterSize" min={1} max={30} defaultValue={8} required /></label>
      <label>Titulares por equipe<input type="number" name="starters" min={1} max={30} defaultValue={5} required /></label>
      <label>Primeiro tempo (min)<input type="number" name="first" min={1} max={120} defaultValue={15} required /></label>
      <label>Intervalo (min)<input type="number" name="interval" min={0} max={60} defaultValue={5} required /></label>
      <label>Segundo tempo (min)<input type="number" name="second" min={1} max={120} defaultValue={15} required /></label>
    </div>
    <button disabled={pending}>Criar torneio</button>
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
