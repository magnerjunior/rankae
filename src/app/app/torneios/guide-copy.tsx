"use client";

import { useState } from "react";
import { tournamentGuides } from "@/domain/tournament/guides";
import styles from "./tournament.module.css";

function CopyGuide({ title, message }: { title: string; message: string }) {
  const [status, setStatus] = useState("");
  return <details className={styles.tile}>
    <summary>{title}</summary>
    <label>Texto para compartilhar
      <textarea readOnly rows={8} value={message} onFocus={(event) => event.currentTarget.select()} />
    </label>
    <div className={styles.controls}>
      <button type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(message);
          setStatus("Texto copiado.");
        } catch {
          setStatus("Selecione o texto acima e use a opção Copiar do seu dispositivo.");
        }
      }}>Copiar tutorial</button>
      {status && <span role="status">{status}</span>}
    </div>
  </details>;
}

export function TournamentGuides({ name, starters }: { name: string; starters: number }) {
  return <section className={styles.panel}>
    <h2>Tutoriais para copiar</h2>
    <p>Escolha o texto para cada público. Envie os dados de acesso aos responsáveis em privado.</p>
    <div className={styles.grid}>
      {tournamentGuides(name, starters).map((guide) => <CopyGuide key={guide.title} {...guide} />)}
    </div>
  </section>;
}
