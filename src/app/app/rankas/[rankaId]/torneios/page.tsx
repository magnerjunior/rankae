import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUserId } from "@/server/auth";
import { adminAuthConfigured } from "@/lib/supabase/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { listRankaTournaments, ownedTournamentRanka } from "@/data/supabase/tournament-repository";
import { AppShell } from "@/components/app-shell";
import { LinkExistingTournament, NewTournament } from "@/app/app/torneios/setup-form";
import styles from "@/app/app/torneios/tournament.module.css";

export default async function Tournaments({ params }: { params: Promise<{ rankaId: string }> }) {
  const { rankaId } = await params;
  if (!z.uuid().safeParse(rankaId).success) notFound();
  const client = await createClient();
  const owner = await requireUserId({ client });
  const ranka = await ownedTournamentRanka(client, rankaId, owner);
  if (!ranka) notFound();

  const collection = adminAuthConfigured() ? await listRankaTournaments(rankaId, owner) : null;
  const base = "/app/rankas/" + rankaId;
  const path = base + "/torneios";
  return <AppShell active="torneios" rankaId={rankaId} title={ranka.name} canManageTournaments>
    <section className={styles.page}>
    <header className={styles.hero}><h1>Torneios</h1><p>{ranka.name}</p></header>
    {!collection ? <p role="status">Torneios indisponíveis neste ambiente.</p> : <>
      <section className={styles.panel}><h2>Torneios deste ranka</h2>
        {collection.tournaments.length ? <div className={styles.grid}>{collection.tournaments.map((item) =>
          <Link className={styles.tile} key={item.id} href={path + "/" + item.id}>{item.name}</Link>
        )}</div> : <p>Este ranka ainda não tem torneios.</p>}
      </section>
      <NewTournament rankaId={rankaId} />
      {!!collection.unassigned.length && <LinkExistingTournament rankaId={rankaId} rankaName={ranka.name} tournaments={collection.unassigned} />}
    </>}
    </section>
  </AppShell>;
}
