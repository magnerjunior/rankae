"use server";

import { randomBytes, randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUserId } from "@/server/auth";
import { adminAuthConfigured } from "@/lib/supabase/admin-auth";
import { tournamentDb, associateTournament, ownerTournament, deviceTournament } from "@/data/supabase/tournament-repository";
import { command, setup, transition } from "@/domain/tournament/commands";

const uuid = z.uuid();
const cookieName = "rankae-tournament-device";

export async function createTournament(rankaId: string, _previous: string, form: FormData) {
  const owner = await requireUserId();
  const parsed = setup.safeParse({
    name: form.get("name"), teamCount: Number(form.get("teamCount")), rosterSize: Number(form.get("rosterSize")),
    starters: Number(form.get("starters")), first: Number(form.get("first")), interval: Number(form.get("interval")),
    second: Number(form.get("second")),
  });
  const id = uuid.safeParse(form.get("id"));
  if (!parsed.success || !id.success || !uuid.safeParse(rankaId).success) return "Confira o ranka e os dados do torneio.";
  if (!await associateTournament(id.data, rankaId, owner, { ...parsed.data, teams: [], games: [], published: false })) {
    return "Não foi possível criar o torneio neste ranka.";
  }
  redirect(`/app/rankas/${rankaId}/torneios/${id.data}`);
}

export async function linkExistingTournament(rankaId: string, _previous: string, form: FormData) {
  const owner = await requireUserId();
  const id = uuid.safeParse(form.get("tournamentId"));
  if (!id.success || !uuid.safeParse(rankaId).success) return "Selecione um torneio e um ranka válidos.";
  if (!await associateTournament(id.data, rankaId, owner, null)) return "Não foi possível vincular o torneio a este ranka.";
  redirect(`/app/rankas/${rankaId}/torneios/${id.data}`);
}

export async function readTournamentDevice(link: string) {
  if (!uuid.safeParse(link).success) return null;
  const token = (await cookies()).get(cookieName)?.value;
  return token ? deviceTournament(link, token) : null;
}

export async function updateTournament(ref: { id: string; delegated: boolean }, revision: number, operation: string, input: unknown) {
  if (!uuid.safeParse(ref.id).success || !uuid.safeParse(operation).success || !Number.isSafeInteger(revision)) return { error: "Dados inválidos." };
  const parsed = command.safeParse(input);
  if (!parsed.success) return { error: "Confira os dados da operação." };
  const action = parsed.data;
  const owner = ref.delegated ? null : await requireUserId();
  const token = ref.delegated ? (await cookies()).get(cookieName)?.value : null;
  if (ref.delegated && (!token || ["settings", "team", "bulkTeams", "removeTeam", "plan", "bracket", "publish", "keeperAward", "order", "timing"].includes(action.kind))) {
    return { error: "Esta operação exige acesso do organizador." };
  }
  const snapshot = owner ? await ownerTournament(ref.id, owner) : await deviceTournament(ref.id, token!);
  if (!snapshot) return { error: "O acesso expirou ou foi revogado." };
  const db = tournamentDb();
  if (snapshot.revision !== revision) {
    const { data } = await db.rpc("tournament_operation_exists", { p_id: snapshot.id, p_key: operation });
    return { snapshot, error: data === true ? undefined : "Outra pessoa atualizou o torneio. Confira a tela e tente novamente.", now: Date.now() };
  }
  if (action.kind === "bracket" && !action.manual) {
    for (let index = action.teams.length - 1; index > 0; index--) {
      const other = randomInt(index + 1);
      [action.teams[index], action.teams[other]] = [action.teams[other], action.teams[index]];
    }
  }
  const now = Date.now();
  let state;
  try {
    state = transition(snapshot.state, action, now, operation);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Operação inválida." };
  }
  const { data, error } = await db.rpc("tournament_write", {
    p_id: snapshot.id, p_owner: owner, p_link: ref.delegated ? ref.id : null, p_token: token ?? null,
    p_revision: revision, p_key: operation, p_state: state,
  });
  if (error) return { error: "Não foi possível confirmar a gravação. Tente novamente." };
  if (data === "denied") return { error: "O acesso expirou ou foi revogado." };
  const updated = data === "saved" && snapshot.revision === revision
    ? { ...snapshot, state, revision: revision + 1 }
    : owner ? await ownerTournament(ref.id, owner) : await deviceTournament(ref.id, token!);
  return { snapshot: updated, now: Date.now(), error: data === "conflict" ? "Outra pessoa atualizou o torneio. Confira a tela e tente novamente." : undefined };
}

export async function shareTournament(id: string, revoke: boolean) {
  if (!uuid.safeParse(id).success) return { error: "Torneio inválido." };
  const owner = await requireUserId();
  const pin = revoke ? null : String(randomInt(10_000)).padStart(4, "0");
  const { data, error } = await tournamentDb().rpc("tournament_share", { p_id: id, p_owner: owner, p_pin: pin });
  if (error) return { error: "Não foi possível atualizar o link." };
  return pin ? { path: "/torneio/operar/" + data, pin } : { revoked: true };
}

export async function unlockTournament(link: string, _previous: string, form: FormData) {
  if (!adminAuthConfigured()) return "A mesa está indisponível neste ambiente.";
  if (!uuid.safeParse(link).success || !z.string().regex(/^\d{4}$/).safeParse(form.get("pin")).success) return "Informe o PIN de quatro números.";
  const token = randomBytes(32).toString("base64url");
  const { data } = await tournamentDb().rpc("tournament_unlock", { p_link: link, p_pin: form.get("pin"), p_token: token });
  if (data !== true) return "Link ou PIN inválido. Após cinco tentativas, aguarde dez minutos.";
  (await cookies()).set(cookieName, token, { path: "/torneio/operar/" + link, httpOnly: true,
    sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 86_400 });
  redirect("/torneio/operar/" + link);
}
