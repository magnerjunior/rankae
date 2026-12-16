import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUserId } from "@/server/auth";
import { adminAuthConfigured } from "@/lib/supabase/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { listRankaTournaments } from "@/data/supabase/tournament-repository";
import { LinkExistingTournament, NewTournament } from "@/app/app/torneios/setup-form";
import styles from "@/app/app/torneios/tournament.module.css";

export default async function Tournaments({ params }: { params: Promise<{ rankaId: string }> }) {
  const { rankaId } = await params;
  if (!z.uuid().safeParse(rankaId).success) notFound();
  const client = await createClient();
  const owner = await requireUserId({ client });
  const { data: ranka, error } = await client.from("rankas")
    .select("id,name,organizations!inner(owner_user_id)").eq("id", rankaId).eq("organizations.owner_user_id", owner).maybeSingle();
  if (error) throw new Error("Não foi possível abrir o ranka.");
  if (!ranka) notFound();

  const collection = adminAuthConfigured() ? await listRankaTournaments(rankaId, owner) : null;
  const base = "/app/rankas/" + rankaId;
  const path = base + "/torneios";
  return <main className={styles.page}>
    <Link href={base}>← {ranka.name}</Link>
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
  </main>;
}
