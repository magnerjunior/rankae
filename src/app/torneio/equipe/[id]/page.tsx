import { notFound } from "next/navigation";
import { z } from "zod";
import { projectTeamAccess, readTeamAccess } from "@/server/tournament-team-access";
import { GuestLogin, GuestWorkspace } from "@/app/app/torneios/guest-workspace";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const access = await readTeamAccess(id);
  return access ? <GuestWorkspace link={id} initial={projectTeamAccess(access.snapshot)} /> : <GuestLogin link={id} />;
}
