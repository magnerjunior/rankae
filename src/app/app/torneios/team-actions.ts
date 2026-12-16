"use server";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUserId } from "@/server/auth";
import { tournamentDb } from "@/data/supabase/tournament-repository";
import { canTeamCommand, command, transition } from "@/domain/tournament/commands";
import { projectTeamAccess, readTeamAccess, teamCookie } from "@/server/tournament-team-access";

const uuid = z.uuid();
const roleSchema = z.enum(["captain", "bench"]);
const userSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9_.-]{3,40}$/);
const passwordSchema = z.string().min(12).refine((value) => Buffer.byteLength(value) <= 72);
type ShareState = { error?: string; path?: string; revoked?: boolean };

export async function shareTeamAccess(id: string, team: string, role: string, _previous: ShareState, form: FormData): Promise<ShareState> {
  const owner = await requireUserId();
  if (!uuid.safeParse(id).success || !uuid.safeParse(team).success || !roleSchema.safeParse(role).success) return { error: "Equipe indisponível." };
  const revoke = form.get("mode") === "revoke";
  const user = userSchema.safeParse(form.get("username"));
  const password = passwordSchema.safeParse(form.get("password"));
  if (!revoke && (!user.success || !password.success)) return { error: "Use um usuário com 3 a 40 caracteres válidos e senha de pelo menos 12 caracteres (até 72 bytes)." };
  const { data, error } = await tournamentDb().rpc("tournament_team_share", {
    p_id: id, p_owner: owner, p_team: team, p_role: role,
    p_user: revoke ? null : user.data, p_password: revoke ? null : password.data,
  });
  if (error) return { error: "Não foi possível atualizar o acesso da equipe." };
  return revoke ? { revoked: true } : { path: "/torneio/equipe/" + data };
}

export async function unlockTeamAccess(link: string, _previous: string, form: FormData) {
  const user = userSchema.safeParse(form.get("username"));
  const password = passwordSchema.safeParse(form.get("password"));
  if (!uuid.safeParse(link).success || !user.success || !password.success) return "Confira o usuário e a senha.";
  const token = randomBytes(32).toString("base64url");
  const { data } = await tournamentDb().rpc("tournament_team_unlock", {
    p_link: link, p_user: user.data, p_password: password.data, p_token: token,
  });
  if (data !== true) return "Acesso indisponível. Confira as credenciais ou aguarde dez minutos após várias tentativas.";
  (await cookies()).set(teamCookie, token, { path: "/torneio/equipe/" + link, httpOnly: true,
    sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 86_400 });
  redirect("/torneio/equipe/" + link);
}

export async function updateTeamAccess(link: string, revision: number, operation: string, input: unknown) {
  const parsed = command.safeParse(input);
  if (!uuid.safeParse(operation).success || !Number.isSafeInteger(revision) || !parsed.success) return { error: "Dados inválidos." };
  const access = await readTeamAccess(link);
  if (!access) return { error: "O acesso expirou ou foi revogado." };
  const { snapshot, token } = access;
  if (snapshot.revision !== revision) return { view: projectTeamAccess(snapshot), error: "A partida mudou. Confira a atualização e tente novamente." };
  if (!canTeamCommand(snapshot.state, snapshot.role, snapshot.team, parsed.data)) return { error: "Operação indisponível neste acesso." };
  const action = parsed.data;
  if (action.kind !== "plan" && action.kind !== "switch" && action.kind !== "attribution") return { error: "Operação inválida." };

  try {
    transition(snapshot.state, action, Date.now(), operation);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Operação inválida." };
  }
  const payload = action.kind === "plan" ? { ...action.plan, players: action.players, base: action.base }
    : action.kind === "switch" ? { out: action.out, in: action.in }
    : { event: action.event, player: action.player, assist: action.assist };
  const { data, error } = await tournamentDb().rpc("tournament_team_write", {
    p_link: link, p_token: token, p_id: snapshot.id, p_revision: revision, p_key: operation,
    p_game: action.game, p_command: action.kind, p_payload: payload,
  });
  if (error || data === "denied") return { error: "Não foi possível confirmar a alteração. Confira se o acesso continua válido." };
  const current = await readTeamAccess(link);
  return { view: current ? projectTeamAccess(current.snapshot) : undefined,
    error: data === "conflict" ? "A partida mudou. Confira a atualização e tente novamente." : undefined };
}
