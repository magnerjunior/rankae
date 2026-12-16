import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ownerTournament } from "@/data/supabase/tournament-repository";
import { requireUserId } from "@/server/auth";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const owner = await requireUserId();
  const snapshot = await ownerTournament(id, owner);
  if (!snapshot) notFound();
  redirect(snapshot.ranka_id ? `/app/rankas/${snapshot.ranka_id}/torneios/${id}` : "/app");
}
