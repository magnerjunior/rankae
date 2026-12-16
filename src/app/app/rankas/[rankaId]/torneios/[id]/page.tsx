import { notFound } from "next/navigation";
import { z } from "zod";
import { ownedTournamentRanka, ownerTournament, tournamentServerTime } from "@/data/supabase/tournament-repository";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";
import { requireUserId } from "@/server/auth";
import { TournamentWorkspace } from "@/app/app/torneios/workspace";

export default async function Page({ params }: { params: Promise<{ rankaId: string; id: string }> }) {
  const { rankaId, id } = await params;
  if (!z.uuid().safeParse(rankaId).success || !z.uuid().safeParse(id).success) notFound();
  const client = await createClient();
  const owner = await requireUserId({ client });
  const [ranka, snapshot] = await Promise.all([ownedTournamentRanka(client, rankaId, owner), ownerTournament(id, owner)]);
  if (!ranka || !snapshot || snapshot.ranka_id !== rankaId) notFound();
  return <AppShell active="torneios" rankaId={rankaId} title={ranka.name} canManageTournaments>
    <TournamentWorkspace initial={snapshot} rankaId={rankaId} serverNow={tournamentServerTime()} />
  </AppShell>;
}
