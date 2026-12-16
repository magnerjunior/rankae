import { notFound } from "next/navigation";
import { z } from "zod";
import { ownerTournament, tournamentServerTime } from "@/data/supabase/tournament-repository";
import { requireUserId } from "@/server/auth";
import { TournamentWorkspace } from "../workspace";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const owner = await requireUserId();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const snapshot = await ownerTournament(id, owner);
  if (!snapshot) notFound();
  return <TournamentWorkspace initial={snapshot} serverNow={tournamentServerTime()} />;
}
