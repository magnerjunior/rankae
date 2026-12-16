import { connection } from "next/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { adminAuthConfigured } from "@/lib/supabase/admin-auth";
import { tournamentDb } from "@/data/supabase/tournament-repository";
import type { Tournament } from "@/domain/tournament/model";
import { PublicGames, Results } from "@/app/app/torneios/results";
import styles from "@/app/app/torneios/tournament.module.css";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !adminAuthConfigured()) notFound();
  const { data, error } = await tournamentDb().from("tournaments").select("state").eq("id", id).eq("state->>published", "true").maybeSingle();
  if (error) throw new Error("Não foi possível carregar o torneio.");
  if (!data) notFound();
  const state = data.state as Tournament;
  const published = { ...state, games: state.games.map((game) => ({
    ...game, plans: undefined, lineupVersions: undefined, lineups: {},
    events: game.phase === "done" ? game.events : [],
    stints: game.phase === "done" ? game.stints : [],
  })) };
  return <main className={styles.page}>
    <header className={styles.hero}><h1>{state.name}</h1><p>Chaveamento, resultados confirmados e estatísticas.</p></header>
    <PublicGames state={published} />
    <Results state={published} now={0} />
  </main>;
}
