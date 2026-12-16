import { NextResponse } from "next/server";
import { projectTeamAccess, readTeamAccess } from "@/server/tournament-team-access";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await readTeamAccess(id);
  const headers = { "Cache-Control": "private, no-store" };
  return access ? NextResponse.json(projectTeamAccess(access.snapshot), { headers })
    : NextResponse.json({ error: "Acesso indisponível." }, { headers, status: 401 });
}
