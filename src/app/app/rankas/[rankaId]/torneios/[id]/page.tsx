import { notFound } from "next/navigation";
import { z } from "zod";
import { ownerTournament, tournamentServerTime } from "@/data/supabase/tournament-repository";
import { requireUserId } from "@/server/auth";
import { TournamentWorkspace } from "@/app/app/torneios/workspace";

export default async function Page({ params }: { params: Promise<{ rankaId: string; id: string }> }) {
  const { rankaId, id } = await params;
  if (!z.uuid().safeParse(rankaId).success || !z.uuid().safeParse(id).success) notFound();
  const owner = await requireUserId();
  const snapshot = await ownerTournament(id, owner);
  if (!snapshot || snapshot.ranka_id !== rankaId) notFound();
  return <TournamentWorkspace initial={snapshot} rankaId={rankaId} serverNow={tournamentServerTime()} />;
}
