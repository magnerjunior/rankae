"use client";

import { useState } from "react";
import { parseRoster, positions, type Player, type Position, type Team } from "@/domain/tournament/model";
import type { Command } from "@/domain/tournament/commands";
import styles from "./tournament.module.css";

async function compressLogo(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error("Selecione PNG, JPEG ou WebP de até 5 MB.");
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 128 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const output = canvas.toDataURL("image/webp", .8);
    if (!output.startsWith("data:image/webp;base64,") || output.length > 42_000) throw new Error("Não foi possível preparar o escudo.");
    return output;
  } finally {
    image.close();
  }
}

export function TeamEditor({ team, count, run, pending, close }: {
  team?: Team; count: number; run: (action: Command) => Promise<boolean>; pending: boolean; close: () => void;
}) {
  const [name, setName] = useState(team?.name ?? "");
  const [logo, setLogo] = useState(team?.logo ?? "");
  const [players, setPlayers] = useState<Player[]>(team?.players ?? []);
  const [list, setList] = useState("");
  const [error, setError] = useState("");
  const [imagePending, setImagePending] = useState(false);
  return <form className={styles.panel} onSubmit={async (event) => {
    event.preventDefault();
    if (!players.length || players.length > count) { setError("Adicione de 1 a " + count + " atletas."); return; }
    if (await run({ kind: "team", team: { id: team?.id ?? crypto.randomUUID(), name, logo, players } })) close();
  }}>
    <h2>{team ? "Editar equipe" : "Nova equipe"}</h2>
    <label>Nome da equipe<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} minLength={2} /></label>
    <label>Escudo<input type="file" accept="image/png,image/jpeg,image/webp" disabled={imagePending} onChange={async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      setImagePending(true);
      setError("");
      try { setLogo(await compressLogo(file)); }
      catch (error) { setError(error instanceof Error ? error.message : "Arquivo inválido."); }
      finally { setImagePending(false); }
    }} /></label>
    {logo && <button type="button" onClick={() => setLogo("")}>Remover escudo</button>}
    <label>Lista de atletas<textarea value={list} onChange={(event) => setList(event.target.value)}
      maxLength={5000} placeholder={"1. GK - João\n2. Pedro\n3. Marcos"} /></label>
    <p>Use uma linha por atleta e marque goleiros com GK. A numeração serve para organizar a lista. Faça a escalação na partida.</p>
    <div className={styles.controls}>
      <button type="button" disabled={!list.trim()} onClick={() => {
        const imported = parseRoster(list);
        if (!imported.length || imported.length > count || imported.some((item) => item.name.length < 2 || item.name.length > 100)) {
          setError("Confira a quantidade e os nomes da lista."); return;
        }
        setError("");
        setPlayers(imported.map((item) => ({ ...item, id: crypto.randomUUID() })));
        setList("");
      }}>Usar lista como elenco</button>
      <button type="button" disabled={players.length >= count} onClick={() => {
        setPlayers([...players, { id: crypto.randomUUID(), name: "", position: "" }]);
      }}>Adicionar atleta</button>
    </div>
    <h3>Elenco ({players.length}/{count})</h3>
    <div className={styles.fieldList}>{players.map((player, index) => <div key={player.id}>
      <label>Atleta {index + 1}<input required minLength={2} maxLength={100} value={player.name} onChange={(event) =>
        setPlayers(players.map((item) => item.id === player.id ? { ...item, name: event.target.value } : item))} /></label>
      <label>Posição<select value={player.position} onChange={(event) =>
        setPlayers(players.map((item) => item.id === player.id ? { ...item, position: event.target.value as Position } : item))}>
        {Object.entries(positions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <button type="button" onClick={() => setPlayers(players.filter((item) => item.id !== player.id))}>Remover atleta {index + 1}</button>
    </div>)}</div>
    {error && <p role="alert" className={styles.notice}>{error}</p>}
    <div className={styles.controls}><button disabled={pending || imagePending} className={styles.primary}>Salvar equipe</button>
      <button type="button" onClick={close}>Cancelar</button></div>
  </form>;
}

export function ManualDraw({ teams, run, pending }: { teams: Team[]; run: (action: Command) => Promise<boolean>; pending: boolean }) {
  const [ids, setIds] = useState(teams.map((team) => team.id));
  return <div className={styles.panel}><h3>Chaveamento manual</h3>
    <p>Com quatro equipes, as vagas 1 e 2 formam a primeira semifinal. As vagas 3 e 4 formam a segunda.</p>
    <div className={styles.grid}>
      {ids.map((id, index) => <label key={index}>Vaga {index + 1}<select value={id} onChange={(event) => {
        setIds(ids.map((item, position) => position === index ? event.target.value : item === event.target.value ? id : item));
      }}>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>)}
    </div>
    <button disabled={pending} onClick={() => void run({ kind: "bracket", manual: true, teams: ids })}>Salvar chaveamento manual</button>
  </div>;
}
