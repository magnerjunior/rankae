import { notFound } from "next/navigation";
import { z } from "zod";
import { tournamentServerTime } from "@/data/supabase/tournament-repository";
import { readTournamentDevice } from "@/app/app/torneios/actions";
import { TournamentPin } from "@/app/app/torneios/setup-form";
import { TournamentWorkspace } from "@/app/app/torneios/workspace";
import styles from "@/app/app/torneios/tournament.module.css";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const snapshot = await readTournamentDevice(id);
  return snapshot ? <TournamentWorkspace initial={snapshot} link={id} serverNow={tournamentServerTime()} /> :
    <main className={styles.page}><TournamentPin link={id} /></main>;
}
