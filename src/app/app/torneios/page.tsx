import Link from "next/link";
import { requireUserId } from "@/server/auth";
import { adminAuthConfigured } from "@/lib/supabase/admin-auth";
import { tournamentDb } from "@/data/supabase/tournament-repository";
import { NewTournament } from "./setup-form";
import styles from "./tournament.module.css";

export default async function Tournaments() {
  const owner = await requireUserId();
  const available = adminAuthConfigured();
  const result = available ? await tournamentDb().from("tournaments").select("id,name:state->>name")
    .eq("owner_id", owner).order("created_at", { ascending: false }) : null;
  return <main className={styles.page}>
    <Link href="/app">← Meus rankas</Link>
    <header className={styles.hero}><h1>Torneios</h1><p>Mata-mata, elencos e estatísticas em um só lugar.</p></header>
    {(!available || result?.error) ? <p role="status">Torneios indisponíveis neste ambiente. Confira a configuração do servidor e do banco.</p> :
      <>
        {!!result?.data?.length && <section className={styles.panel}><h2>Seus torneios</h2>
          <div className={styles.grid}>{result.data.map((item) => <Link className={styles.tile} key={item.id} href={"/app/torneios/" + item.id}>{item.name}</Link>)}</div>
        </section>}
        <NewTournament />
      </>}
  </main>;
}
